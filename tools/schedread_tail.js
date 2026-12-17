/* __GC_PATCH_SCHEDREAD__ — 📅 READ THE SCHEDULE IN THE JOB'S FILES (owner 12/11: "i posted tentative schedules or schedules in those zip
   files documents and posted to the job, it should read the schedule and transfer it to schedules" + "when a schedule is superseded …
   remove ALL the old version's dates … read schedules from any format").
   · Which papers: a job file whose name says schedule / key dates / milestones / look-ahead / N-week / timeline / Gantt / baseline / NTP /
     substantial completion (never a schedule of values, pay / draw schedule, panel / door / finish / hardware … schedules), any format
     the CRM already reads: PDF (the server's reader doc-post "text" — fonts decoded; a scan / photo only when that existing reader is set
     up — then the page's own window._gcPdfText), Word .docx (table rows kept together; window._gcDocxText as the fallback), Excel / CSV
     (SheetJS, the same copy the 📦 ZIP import loads, and its column guessing _gcZipImport.rowsToItems), text / e-mail (.txt .eml .md
     .html), and the job's own notes / daily notes when they read as a schedule. An old Word .doc has no reader here: it is listed, not read.
   · Versions (ONE helper, srCurrent): the papers of one schedule (same name without numbers / dates / NEW / draft / rev words; any "key
     dates" paper is one schedule, any look-ahead another) → the newest one that is not SUPERSEDED is read; the others are listed as older.
   · What is read: each dated line / row → name, start, end (or one date), who (super / sub / trade) when the line names one. A date needs
     its year — nothing is guessed: a line that has a task but no readable date (TBD, "mid January", 12/8 without a year) goes in the
     review card as "couldn't read a date" and is NOT added.
   · Where it goes: the job's Schedule as 📋 Tentative entries (scope tentative, assigned to the job's PM, "📄 From <file>"), never shown
     to the customer or subs until staff decide (customerVisible false, tentShow false). Staff ✅ Confirm all / ✅ one → 🏢 Active Company,
     or ✖ Dismiss (archived, never deleted). Ids are stable (job + paper + item name): reading the same paper again moves its dates (an
     entry a person changed is left alone) and archives what is no longer on it. A NEWER version replaces the old one: every entry of the
     old version is archived ("Replaced by <new file> · <date>") and the new version's dates go in. The 📦 import's / the document
     reader's own rows from the same paper are archived the same way (a person's own entries are never touched).
   · When: right after the 📦 ZIP / folder import posts files to a job, and the "📅 Read schedule from files" button in the job's Files &
     Docs (for papers posted before). Both show the review card: "Found 14 dates in Key Dates Schedule (Dec 1 2026) → added to Tentative".
   · Admins, the office and PMs (by role). No texts / e-mails, no pop-ups, no new timer that calls the cloud (the 1.5 s loop only looks
     at the page). Never shows prices.
   Console: window._gcSchedRead = { readJob(pid, o), parse(text), current(docs), family(name), confirm(ids), dismiss(ids), open(pid), state() } */
(function(){
'use strict';
if (window.__GC_SCHEDREAD__) return; window.__GC_SCHEDREAD__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function hash(t){ var h = 5381; t = String(t); for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function warn(e){ try { console.warn('[GC schedule reader]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function projects(){ return arr(crm().projects); }
function proj(pid){ return projects().filter(function(p){ return String(p.id) === String(pid); })[0] || null; }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return e && low(u.email) === e; })[0] || null; }
function myName(){ var u = meU(); if (u && s(u.name)) return s(u.name); try { return s(localStorage.getItem('grayco_user')) || myEmail() || 'staff'; } catch (e) { return myEmail() || 'staff'; } }
function role(){ try { if (W._gcRP && typeof W._gcRP.role === 'function') { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} var u = meU(); return s(u && u.role); }
/* admins, the office and PMs (an APM counts) — by role, never by name; the 📦 import's own rule when it is on the page */
function canUse(){
  if (!myEmail()) return false;
  try { if (W._gcZipImport && typeof W._gcZipImport.canImport === 'function') return !!W._gcZipImport.canImport(); } catch (e) {}
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  var r = role(), u = meU();
  return /^(office|admin)|project manager|^pm$|^apm$|assistant\s*(pm|project)/i.test(r) || !!(u && (low(u.payType) === 'owner' || /^(office|admin)|project manager/i.test(s(u.role))));
}
function sched(){ return arr(crm().schedule); }
function pidOf(r){ return s(r && (r.pid != null && r.pid !== '' ? r.pid : (r.projectId || r.jobId))); }
function live(r){ return !!r && r.deleted !== true && r.archived !== true && r._deleted !== true; }
function md(d){ if (!/^\d{4}-\d{2}-\d{2}/.test(s(d))) return s(d); var x = new Date(s(d).slice(0, 10) + 'T12:00:00'); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.getDay()] + ' ' + (x.getMonth() + 1) + '/' + x.getDate() + '/' + String(x.getFullYear()).slice(2); }

/* ═════ 1. which papers ═════ */
function docPid(d){ return s(d && (d.pid != null && d.pid !== '' ? d.pid : (d.projectId || d.jobId))); }
function docName(d){ return s(d && (d.name || d.fileName || d.title)); }
function docExt(d){ var m = /\.([a-z0-9]{2,5})$/i.exec(docName(d)) || /\.([a-z0-9]{2,5})$/i.exec(s(d && d.ref)); return m ? m[1].toLowerCase() : ''; }
function nmz(t){ return ' ' + low(t).replace(/\.[a-z0-9]{2,5}$/, '').replace(/[_]+/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
var NAME_RX = /schedul|key ?dates?|milestones?|look ?ahead|\b\d{1,2} ?(week|wk)s?\b|timeline|gantt|baseline|\bntp\b|notice to proceed|substantial completion/;
var NAME_NOT = /schedule of values|\bsov\b|\bpay(ment)? ?schedule|draw schedule|fee schedule|rate schedule|price schedule|(panel|door|window|finish|finishes|hardware|fixture|lighting|equipment|room|colou?r|paint|wall type|insurance|depreciation|lintel|beam|footing|column|louver|toilet accessor(y|ies)) schedules?|invoice|pay ?app|\bw ?9\b|\bcoi\b/;
var READ_EXT = /^(pdf|docx|doc|xlsx|xlsm|xls|csv|txt|text|eml|md|htm|html|jpg|jpeg|png|webp)$/;
function isSchedName(n){ var t = nmz(n); return NAME_RX.test(t) && !NAME_NOT.test(t); }
function isSchedDoc(d){ return !!d && d.deleted !== true && d._deleted !== true && READ_EXT.test(docExt(d)) && isSchedName(docName(d)); }

/* ── versions: ONE helper (a parallel branch builds full document versions; this is the simple rule) ──
   family = the paper's name without numbers, dates and version words; any "key dates" paper is one schedule, any look-ahead another.
   current = per family, the newest paper that is not SUPERSEDED: not superseded › NEW / FINAL / REV n / UPDATED › plain › draft / early /
   tentative › the latest date in its name › the latest upload. */
var SUPER_RX = /supersed|\bobsolete\b|\bvoid(ed)?\b|\bold version\b|\bdo not use\b|\breplaced\b/;
var DRAFT_RX = /\b(tentative|proposed|preliminary|prelim|draft|early|estimated)\b/;
var MON_W = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
function family(name){
  var t = nmz(name);
  if (/key ?dates?/.test(t)) return 'key dates';
  if (/look ?ahead|\b\d{1,2} ?(week|wk)s?\b/.test(t)) return 'look ahead';
  t = t.replace(new RegExp('\\b' + MON_W + '\\s+\\d{1,2}(st|nd|rd|th)?\\s+\\d{2,4}\\b', 'g'), ' ').replace(/\b\d+\b/g, ' ')
       .replace(/\b(new|newest|latest|current|updated?|revised|rev|r|v|version|final|draft|early|tentative|proposed|preliminary|prelim|superseded|old|copy|signed|issued|for|review)\b/g, ' ')
       .replace(/\s+/g, ' ').trim();
  return t || 'schedule';
}
function nameDate(name){
  var t = nmz(name), m, best = '';
  var rx = new RegExp('\\b(' + MON_W + ')\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s+(\\d{4})\\b', 'g');
  while ((m = rx.exec(t))) { var y = ymd(m[1] + ' ' + m[2] + ', ' + m[3]); if (y > best) best = y; }
  var rx2 = /\b(\d{1,2}) (\d{1,2}) (\d{4}|\d{2})\b/g;
  while ((m = rx2.exec(t))) { var y2 = ymd(m[1] + '/' + m[2] + '/' + m[3]); if (y2 > best) best = y2; }
  return best;
}
function isSuperseded(d){ return !!d && (d.superseded === true || !!s(d.supersededBy) || SUPER_RX.test(nmz(docName(d)))); }
function isDraftName(n){ return DRAFT_RX.test(nmz(n)); }
function verRank(d){
  var n = nmz(docName(d));
  var mark = /\b(new|newest|latest|current|final|updated?|revised|rev ?\d*|r\d+|v\d+)\b/.test(n) ? 3 : (DRAFT_RX.test(n) ? 1 : 2);
  return [isSuperseded(d) ? 0 : 1, mark, nameDate(docName(d)), s(d.uploadedAt || d.savedAt || d.createdAt || d.uploaded || d.updatedAt)];
}
function cmpRank(a, b){ var x = verRank(a), y = verRank(b); for (var i = 0; i < x.length; i++) { if (x[i] > y[i]) return -1; if (x[i] < y[i]) return 1; } return 0; }
function famOf(d){ return /^note_/.test(s(d && d.id)) ? 'note:' + s(d.id) : family(docName(d)); }   /* each job note is its own paper */
function srCurrent(docs){
  var fam = {}, out = { current: [], older: [] };
  arr(docs).forEach(function(d){ var f = famOf(d); (fam[f] = fam[f] || []).push(d); });
  Object.keys(fam).forEach(function(f){
    var L = fam[f].slice().sort(cmpRank), top = L[0];
    if (isSuperseded(top)) { L.forEach(function(d){ out.older.push({ d: d, fam: f, by: null, why: 'SUPERSEDED' }); }); return; }
    out.current.push({ d: top, fam: f });
    L.slice(1).forEach(function(d){ out.older.push({ d: d, fam: f, by: top, why: isSuperseded(d) ? 'SUPERSEDED' : 'an older version' }); });
  });
  return out;
}

/* ═════ 2. the words of a paper (the readers the CRM already has) ═════ */
function docsNow(){
  return Promise.resolve(typeof W.idbGet === 'function' ? W.idbGet('projectDocs') : null).catch(function(){ return null; }).then(function(all){
    var a = Array.isArray(all) ? all : [], b = arr(crm().projectDocs || W._gcProjectDocs), h = {}, out = [];
    a.concat(b).forEach(function(d){ if (d && d.id && !h[d.id]) { h[d.id] = 1; out.push(d); } });
    return out;
  });
}
function hasFile(d){ return /^sb:crm-files\//.test(s(d && d.ref)) || /^data:/i.test(s(d && (d.data || d.url))) || (d && typeof d.text === 'string' && !!s(d.text)); }
async function blobOf(d){
  if (/^sb:crm-files\//.test(s(d.ref))) { if (typeof W._gcFileBlob !== 'function') throw new Error('the file store is not on this page'); return await W._gcFileBlob(d.ref); }
  var r = await W.fetch(s(d.data || d.url)); return await r.blob();
}
/* the server's reader (doc-post "text": the PDF's own words with its fonts decoded; a scan / photo only when that reader is set up) */
async function serverText(d){
  if (!/^sb:crm-files\/[0-9a-f]{64}\.[a-z0-9]{1,8}$/.test(s(d.ref)) || W.__GC_SR_LOCAL__) return '';
  try {
    var r = await W.fetch('/.netlify/functions/doc-post', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'text', items: [{ ref: s(d.ref), name: docName(d), mime: s(d.type) }] }) });
    if (!r || !r.ok) return '';
    var j = await r.json(), it = j && j.ok ? (Array.isArray(j.items) ? j.items[0] : null) : null;
    return it && it.ok ? s(it.text) : '';
  } catch (e) { return ''; }
}
function latin(u8){ var out = '', i, n = u8.length; for (i = 0; i < n; i += 8192) out += String.fromCharCode.apply(null, u8.subarray(i, Math.min(n, i + 8192))); return out; }
async function inflateRaw(u8){
  if (typeof W.DecompressionStream !== 'function') return null;
  try { var ds = new W.DecompressionStream('deflate-raw'); var ab = await new Response(new Blob([u8]).stream().pipeThrough(ds)).arrayBuffer(); return new Uint8Array(ab); } catch (e) { return null; }
}
/* one file out of a .docx (a zip), by the central directory */
async function zipEntry(u8, wanted){
  var str = latin(u8), eocd = str.lastIndexOf('PK\x05\x06'); if (eocd < 0) return null;
  var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true);
  for (var k = 0; k < n && p + 46 <= u8.length; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    var meth = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    if (wanted.test(str.substr(p + 46, nl))) {
      var st = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true), data = u8.subarray(st, st + csize);
      var out = meth === 8 ? await inflateRaw(data) : (meth === 0 ? data : null);
      return out ? new TextDecoder('utf-8').decode(out) : null;
    }
    p += 46 + nl + el + cl;
  }
  return null;
}
function xmlText(x){ return s(String(x).replace(/<w:tab[^>]*\/>/g, ' ').replace(/<w:br[^>]*\/>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ')); }
/* Word: paragraphs as lines, a table row as ONE line (cells joined with " | ") */
async function docxLines(u8){
  var xml = await zipEntry(u8, /^word\/document\.xml$/);
  if (!xml) return null;
  var body = xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, function(t){
    return '<w:p>' + (t.match(/<w:tr[\s>][\s\S]*?<\/w:tr>/g) || []).map(function(tr){ return (tr.match(/<w:tc[\s>][\s\S]*?<\/w:tc>/g) || []).map(function(tc){ return xmlText(tc.replace(/<\/w:p>/g, ' ')); }).join(' | '); }).join('</w:p><w:p>') + '</w:p>';
  });
  return (body.match(/<w:p[\s>][\s\S]*?<\/w:p>|<w:p\/>/g) || []).map(xmlText).filter(Boolean);
}
var XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', XLSX_SRI = 'sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw', xlP = null;   /* the 📦 import's own copy */
function loadXlsx(){
  if (W.XLSX && W.XLSX.read) return Promise.resolve(W.XLSX);
  if (xlP) return xlP;
  xlP = new Promise(function(res, rej){ var sc = D.createElement('script'); sc.src = XLSX_URL; sc.integrity = XLSX_SRI; sc.crossOrigin = 'anonymous'; sc.onload = function(){ W.XLSX && W.XLSX.read ? res(W.XLSX) : rej(new Error('the Excel reader did not load')); }; sc.onerror = function(){ xlP = null; rej(new Error('the Excel reader could not be loaded')); }; D.head.appendChild(sc); });
  return xlP;
}
function csvRows(txt){
  var rows = [], row = [], cur = '', q = false, sep = ',', first = String(txt).split(/\r?\n/)[0] || '';
  if ((first.match(/;/g) || []).length > (first.match(/,/g) || []).length) sep = ';'; else if ((first.match(/\t/g) || []).length > (first.match(/,/g) || []).length) sep = '\t';
  for (var i = 0; i < txt.length; i++) { var c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; continue; }
    if (c === '"') q = true; else if (c === sep) { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += c; }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
function qpDecode(t){ return String(t).replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, function(_, h){ return String.fromCharCode(parseInt(h, 16)); }); }
function htmlText(t){ return String(t).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|div|tr|li|h\d)>|<br\s*\/?>/gi, '\n').replace(/<\/t[dh]>/gi, ' | ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'); }
function emlText(t){ var i = t.search(/\r?\n\r?\n/); var head = i > 0 ? t.slice(0, i) : '', body = i > 0 ? t.slice(i) : t; if (/quoted-printable/i.test(head) || /quoted-printable/i.test(body.slice(0, 2000))) body = qpDecode(body); if (/text\/html/i.test(head) && !/text\/plain/i.test(body)) body = htmlText(body); var subj = /^subject:\s*(.+)$/im.exec(head); return (subj ? subj[1] + '\n' : '') + body.replace(/^--[^\n]*$|^content-[a-z-]+:[^\n]*$/gim, ''); }
/* → { lines: [...], rows: [[cells]] | null, via, why } */
async function wordsOf(d){
  var ext = docExt(d);
  if (typeof d.text === 'string' && s(d.text)) return { lines: d.text.split(/\r?\n/), rows: null, via: 'text' };
  if (ext === 'doc') return { lines: [], rows: null, via: '', why: 'an old Word .doc — save it as .docx or PDF and post it again' };
  if (/^(pdf|jpe?g|png|webp)$/.test(ext)) {
    var t = await serverText(d);
    if (!t && ext === 'pdf') { var b = await blobOf(d); if (b.size > 25 * 1048576) return { lines: [], via: '', why: 'too big to read here' }; if (typeof W._gcPdfText === 'function') t = s(await W._gcPdfText(new Uint8Array(await b.arrayBuffer()))); }
    return { lines: String(t || '').split(/\r?\n/), rows: null, via: t ? 'pdf' : '', why: t ? '' : (ext === 'pdf' ? 'no words in the file (a scan?) — the dates were not read' : 'a photo — the dates were not read') };
  }
  var bl = await blobOf(d); if (bl.size > 25 * 1048576) return { lines: [], via: '', why: 'too big to read here' };
  var u8 = new Uint8Array(await bl.arrayBuffer());
  if (ext === 'docx') { var L = await docxLines(u8); if (!L && typeof W._gcDocxText === 'function') L = s(await W._gcDocxText(u8)).split(/\n/); return { lines: L || [], rows: null, via: 'docx' }; }
  if (/^xls/.test(ext)) {
    try { var XL = await loadXlsx(), wb = XL.read(u8, { type: 'array', cellDates: true, raw: false }), rows = [];
      wb.SheetNames.forEach(function(n){ var ws = wb.Sheets[n]; if (ws && ws['!ref'] && !rows.length) rows = XL.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false, blankrows: false }); });
      return { lines: rows.map(function(r){ return (r || []).map(s).filter(Boolean).join(' | '); }), rows: rows, via: 'xlsx' };
    } catch (e) { warn(e); if (typeof W._gcXlsxText === 'function') return { lines: [s(await W._gcXlsxText(u8))], rows: null, via: 'xlsx' }; throw e; }
  }
  var txt = new TextDecoder('utf-8').decode(u8);
  if (ext === 'csv') { var cr = csvRows(txt); return { lines: cr.map(function(r){ return r.map(s).filter(Boolean).join(' | '); }), rows: cr, via: 'csv' }; }
  if (ext === 'eml') txt = emlText(txt); else if (/^html?$/.test(ext)) txt = htmlText(txt);
  return { lines: txt.split(/\r?\n/), rows: null, via: 'text' };
}

/* ═════ 3. the dated items ═════ */
var MONS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
function p2(n){ return String(n).padStart(2, '0'); }
function ymd(v){   /* the 📦 import's date reader when it is on the page (one rule), else the same rules here */
  try { if (W._gcZipImport && typeof W._gcZipImport.ymd === 'function') return s(W._gcZipImport.ymd(v)); } catch (e) {}
  var t = low(v).replace(/^(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*\.?,?\s+/, ''), m, y, mo, da;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t))) { y = +m[1]; mo = +m[2]; da = +m[3]; }
  else if ((m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})$/.exec(t))) { y = +(m[3].length === 2 ? '20' + m[3] : m[3]); mo = +m[1]; da = +m[2]; }
  else if ((m = new RegExp('^(' + MON_W + ')\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4}|\\d{2})$').exec(t))) { mo = MONS[m[1].slice(0, 4)] || MONS[m[1].slice(0, 3)]; da = +m[2]; y = +(m[3].length === 2 ? '20' + m[3] : m[3]); }
  else if ((m = new RegExp('^(\\d{1,2})[\\s\\-](' + MON_W + ')\\.?[\\s\\-,]+(\\d{4}|\\d{2})$').exec(t))) { mo = MONS[m[2].slice(0, 4)] || MONS[m[2].slice(0, 3)]; da = +m[1]; y = +(m[3].length === 2 ? '20' + m[3] : m[3]); }
  else return '';
  if (!(y >= 2020 && y <= 2099 && mo >= 1 && mo <= 12 && da >= 1 && da <= 31)) return '';
  var dt = new Date(y, mo - 1, da); return dt.getMonth() === mo - 1 ? y + '-' + p2(mo) + '-' + p2(da) : '';
}
var WD = '(?:(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*\\.?,?\\s+)?';
var DATE_SRC = WD + '(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[\\/\\-.]\\d{1,2}[\\/\\-.](?:\\d{4}|\\d{2})(?![\\d\\/])|' + MON_W + '\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{1,2}(?:st|nd|rd|th)?[\\s\\-]' + MON_W + '\\.?[\\s\\-,]+(?:\\d{4}|\\d{2}))(?![a-z\\d])';
/* a date with no year (12/8, Dec 8), TBD, "mid January", "week of" — never turned into a date */
var PART_RX = new RegExp('\\b(tbd|t\\.b\\.d\\.?|tba|to be (scheduled|determined|confirmed)|pending|asap|week of|(early|mid|late)[\\s\\-]+' + MON_W + '|q[1-4]\\b|' + MON_W + '\\.?\\s+\\d{1,2}(st|nd|rd|th)?\\b|\\b\\d{1,2}\\/\\d{1,2}\\b)', 'i');
var NOT_ACT = /^(activity|activities|task|tasks|task name|activity name|description|item|items|milestone|milestones|name|start|start date|finish|finish date|end|end date|date|dates|duration|id|wbs|printed|print date|run date|data date|revised|revision|rev|issued|issue date|updated|as of|prepared|prepared by|page|project|project name|job|job name|report|layout|filter|total float|resource|who|responsible|notes?|key dates|key dates schedule|schedule|tentative schedule|project schedule|construction schedule|master schedule|baseline schedule|look ahead|owner|architect|contractor|general contractor|subject|from|to|sent|cc|date sent)\b\s*[:#\-]?\s*$|\bpage \d+ of \d+\b|^(printed|print date|run date|data date|revised|revision|issued|issue date|updated|as of|prepared|date sent|sent|from|to|subject|project|job|owner|client|location|address|site|architect|contractor|gc|phone|attn)\b\s*[:\-]/i;
var HEAD_RX = /^(\d+\s+)?(new\s+)?(-\s*)?(key dates|(project |construction |tentative |master |baseline |job |proposed |preliminary )?schedule)\b/i;
var KEY_RX = /\b(notice to proceed|ntp|mobiliz\w*|kick.?off|pre.?con\w*|start|substantial(ly)? complet\w*|final complet\w*|completion|punch|walk.?through|inspection|inspect\w*|deliver(y|ies)|milestone|permit|turn.?over|move.?in|close.?out|dry.?in|occupancy|bid|award)\b/i;
var KEY_ONLY = /\b(notice to proceed|ntp|mobiliz\w*|kick.?off|pre.?con\w*|substantial(ly)? complet\w*|final complet\w*|completion|walk.?through|inspection|milestone|turn.?over|move.?in|close.?out|occupancy|start of (work|construction)|project (start|finish))\b/i;
var TRADES = ['demolition', 'demo', 'framing', 'roofing', 'siding', 'gutters', 'windows', 'doors', 'insulation', 'drywall', 'painting', 'paint', 'flooring', 'tile', 'cabinets', 'countertops', 'trim', 'electrical', 'plumbing', 'hvac', 'mechanical', 'concrete', 'foundation', 'masonry', 'landscaping', 'excavation', 'sitework', 'abatement', 'carpentry', 'fencing', 'steel', 'sprinkler', 'fire alarm', 'low voltage', 'glazing', 'millwork', 'paving', 'asphalt'];
var WHO_RX = /\b(super(?:intendent)?s?|subs?|sub ?contractors?|by|crew|responsible|resp|trade|who|foreman|pm|lead|vendor)\s*[:=\-–]\s*(.+)$/i;
var DUR_RX = /\b\d+(?:\.\d+)?\s*(?:d|days?|cd|wd|work ?days?|cal(?:endar)? ?days?|wks?|weeks?|mos?|months?|hrs?|h)\b\.?/gi;
function tradeIn(t){ var x = ' ' + low(t).replace(/[^a-z ]/g, ' ') + ' '; return TRADES.filter(function(w){ return x.indexOf(' ' + w + ' ') >= 0; })[0] || ''; }
function clean(t){
  return s(String(t || '').replace(/\.{2,}|…+|_{2,}/g, ' ').replace(DUR_RX, ' ').replace(/^[\s|•*\-–—:;,.()#]*(?:(?:[A-Z]{0,4}[\-.]?\d+(?:[.\-]\d+)*|\d+)[\s.)\-:|]+(?=[A-Za-z]))?/, '')
    .replace(/\s(from|to|thru|through|on|begins?|starts?)\s*$/i, '').replace(/[\s|•*\-–—:;,.(]+$/, '').replace(/^[\s|•*\-–—:;,.)]+/, '').replace(/\s*\|\s*\|+\s*/g, ' | ').replace(/\s+/g, ' '));
}
var BYLINE = /^(prepared|printed|issued|revised|updated|sent|created|generated|submitted|approved)\s+(by|on|for)\b/i;
function actish(t){ return /[a-z].*[a-z].*[a-z]/i.test(t) && t.length <= 120 && !NOT_ACT.test(t) && !HEAD_RX.test(t) && !BYLINE.test(t) && !/^(phone|fax|email|e-mail|www\.|http)/i.test(t) && !/@/.test(t); }
/* a range with one year ("Dec 1 – 15, 2026", "Dec 28 – Jan 8, 2027", "12/1 - 12/15/2026"): the year written once is the year of both */
function shareYear(l){
  l = l.replace(new RegExp('\\b(' + MON_W + ')\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:-|–|—|to|thru|through)\\s*(?:(' + MON_W + ')\\.?\\s+)?(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b', 'gi'), function(_, m1, d1, m2, d2, y){
    var a = MONS[low(m1).slice(0, 4)] || MONS[low(m1).slice(0, 3)], b = m2 ? (MONS[low(m2).slice(0, 4)] || MONS[low(m2).slice(0, 3)]) : a, y1 = +y - (a > b ? 1 : 0);
    return a + '/' + d1 + '/' + y1 + ' - ' + b + '/' + d2 + '/' + y;
  });
  return l.replace(/\b(\d{1,2})\/(\d{1,2})\s*(?:-|–|—|to|thru)\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, function(_, a, d1, b, d2, y){ return a + '/' + d1 + '/' + (+y - (+a > +b ? 1 : 0)) + ' - ' + b + '/' + d2 + '/' + y; });
}
function datesIn(l){ var rx = new RegExp(DATE_SRC, 'gi'), m, out = []; while ((m = rx.exec(l))) { var d = ymd(m[0].replace(/\.$/, '').replace(/(\d)(st|nd|rd|th)\b/i, '$1')); if (d) out.push({ d: d, i: m.index, n: m[0].length }); } return out; }
function splitWho(t){
  var m = WHO_RX.exec(t); if (m && m.index > 2) return { t: clean(t.slice(0, m.index)), who: clean(m[2]) };
  if (t.indexOf(' | ') > 0) { var c = t.split(' | ').map(clean).filter(Boolean); if (c.length > 1) return { t: c[0], who: c.slice(1).join(' · ') }; }
  return { t: clean(t), who: '' };
}
/* text lines → { items: [{ t, s, e, who, trade, key }], unsure: [{ t, why }] } */
function parse(input){
  var lines = (Array.isArray(input) ? input : String(input || '').split(/\r?\n/)).map(function(l){ return shareYear(String(l == null ? '' : l).replace(/\t/g, ' | ').replace(/[  ]+/g, ' ').trim()); }).filter(Boolean);
  var items = [], unsure = [], seen = {}, pend = null, lastCell = null;
  function add(t, a, b, who, line){
    var sw = splitWho(t); t = sw.t; who = clean(who || sw.who);
    if (!actish(t)) return false;
    if (who && (!/[a-z]{2}/i.test(who) || NOT_ACT.test(who) || who.length > 80)) who = '';
    var k = low(t) + '|' + a; if (seen[k]) return true; seen[k] = 1;
    items.push({ t: t.slice(0, 120), s: a, e: b && b > a ? b : '', who: who, trade: tradeIn(t) || tradeIn(who), key: KEY_ONLY.test(t) });
    return items[items.length - 1];
  }
  lines.forEach(function(l){
    var ds = datesIn(l);
    var rest = l; ds.slice().reverse().forEach(function(x){ rest = rest.slice(0, x.i) + ' \u0001 ' + rest.slice(x.i + x.n); });
    if (ds.length) {
      var parts = rest.split('\u0001'), pre = clean(parts[0]), post = clean(parts[parts.length - 1]);
      var a = ds[0].d, b = ds[1] ? ds[1].d : '';
      if (actish(splitWho(pre).t)) { add(pre, a, b, actish(post) || /[a-z]{3}/i.test(post) ? post : '', l); pend = null; return; }
      if (!pre.replace(/[\s|]/g, '') && actish(splitWho(post).t)) { add(post, a, b, '', l); pend = null; return; }
      if (!pre.replace(/[\s|]/g, '') && !post.replace(/[\s|]/g, '') && pend) { var it = add(pend.t, a, b, '', l); lastCell = it && it !== true && !it.e ? it : null; pend = null; return; }   /* cell per line: the task, then its dates */
      if (!pre.replace(/[\s|]/g, '') && !post.replace(/[\s|]/g, '') && lastCell && !b && a > lastCell.s) { lastCell.e = a; lastCell = null; return; }   /* … and its finish on the next line */
      pend = null; lastCell = null; return;
    }
    var c = clean(l); lastCell = null;
    if (pend && !/[a-z]{3}/i.test(c)) return;   /* a number / duration cell between a task and its dates */
    if (pend && pend.key && pend.t.length <= 70) unsure.push({ t: pend.t, why: 'no date on it' });
    pend = null;
    if (!actish(splitWho(c).t)) return;
    if (PART_RX.test(l)) { var m = PART_RX.exec(l); unsure.push({ t: splitWho(clean(l.slice(0, m.index) || l)).t || c, why: /tbd|t\.b\.d|tba|to be|pending|asap/i.test(m[0]) ? 'says ' + s(m[0]).toUpperCase().replace(/\.$/, '') : (/\d/.test(m[0]) && !/q[1-4]/i.test(m[0]) ? '“' + s(m[0]) + '” has no year' : '“' + s(m[0]) + '” is not a date') }); return; }
    pend = { t: c, key: KEY_RX.test(c) };
  });
  if (pend && pend.key && pend.t.length <= 70) unsure.push({ t: pend.t, why: 'no date on it' });
  var uh = {}; unsure = unsure.filter(function(u){ var t = splitWho(u.t).t; if (!actish(t)) return false; u.t = t.slice(0, 120); var k = low(u.t); if (uh[k] || items.some(function(x){ return low(x.t) === k; })) return false; uh[k] = 1; return true; });
  return { items: items.slice(0, 300), unsure: unsure.slice(0, 40) };
}
/* a table: the 📦 import's column guessing (task / start / finish / duration / super / sub / trade), else its lines */
function parseRows(rows, lines){
  var a = parse(lines), b = [];
  try { if (W._gcZipImport && typeof W._gcZipImport.rowsToItems === 'function') b = W._gcZipImport.rowsToItems(rows) || []; } catch (e) { warn(e); }
  if (b.length > a.items.length) a.items = b.map(function(x){ return { t: s(x.t), s: x.s, e: x.e || '', who: s(x.who), trade: s(x.trade) || tradeIn(x.t), key: KEY_ONLY.test(x.t) }; });
  return a;
}

/* ═════ 4. on the job's Schedule ═════ */
function pmOf(p){ return s(p && (p.pm || p.projectManager || p.pmName)); }
function idOf(pid, docKey, t, n){ return 'SR_' + hash(pid + '|' + docKey + '|' + low(t).replace(/[^a-z0-9]+/g, ' ').trim() + (n > 1 ? '|' + n : '')); }
function snapOf(r){ return { t: s(r.title), d: s(r.date), e: s(r.endDateSch) }; }
function handEdited(r){
  if (r.source === 'schedread') { var sn = r.srSnap; return !!sn && (s(r.title) !== sn.t || s(r.date) !== sn.d || s(r.endDateSch) !== sn.e); }
  if (r.docSnap) { var d = r.docSnap; return s(r.title) !== s(d.title) || s(r.date).slice(0, 10) !== s(d.date); }
  var c = Date.parse(s(r.createdAt)), u = Date.parse(s(r.updatedAt));
  return isFinite(c) && isFinite(u) && u - c > 60000;
}
var MACHINE = /^(zip-import|job-doc|sched-doc)$/;
/* an archived entry's wording differs from the live one: the CRM's duplicate sweep merges schedule rows with the same wording + day +
   job, and would otherwise fold a new version's entry (same name, same date) into the archived old one — and it would vanish */
function arcDesc(r, why){ return '(archived · ' + why + ') ' + s(r.title); }
function writeSched(fn){
  try { var fg = W.__gcFG; if (fg && fg.dirty) fg.dirty.schedule = Date.now(); } catch (e) {}
  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('schedule read from files'); } catch (e) {}
  var save = function(out){ try { if (W._crm) W._crm.schedule = out; } catch (e) {} try { if (W.idbSet) W.idbSet('schedule', out); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('schedule', out); } catch (e) {} return out; };
  var done = false;
  try { if (typeof W._setSchedule === 'function') W._setSchedule(function(prev){ var out = fn(Array.isArray(prev) ? prev.slice() : sched().slice()); done = true; return save(out); }); } catch (e) { warn(e); }
  if (!done) save(fn(sched().slice()));
  later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
}
/* one paper's items → the job's Schedule (fn is idempotent: it runs on the list React holds and on the page's copy) */
/* ── patch SCHEDREAD2 (owner 12/11): Tentative from a paper = KEY DATES ONLY — the job's start (always, when the paper has one), its
   finish / substantial / final completion, and every inspection. The in-between activities are not added; the card lists them
   ("Other activities (N) — not added") and the job's Schedule tab ＋ Add to schedule → New job schedule starts from them. ── */
var K_START = /\b(notice to proceed|ntp|mobiliz\w*|commence\w*|kick.?off|ground.?break\w*|(project|job|construction|work) start|start (of )?(work|construction|project|job)|start date|begin (work|construction)|start)\b/i;
var K_FINISH = /\b(substantial(ly)? complet\w*|final complet\w*|completion|(project|job|construction) (end|finish|complete)|finish date|end date|close.?out|turn.?over|certificate of occupancy|occupancy|move.?in)\b/i;
var K_INSP = /\binspect\w*|\bfire marshal\b/i;
function keyKind(t){ return K_INSP.test(t) ? 'inspection' : (K_FINISH.test(t) ? 'finish' : (K_START.test(t) ? 'start' : '')); }
function splitKey(items){
  var key = [], other = [];
  items.forEach(function(it){ var k = keyKind(it.t); if (k) key.push(Object.assign({}, it, { kind: k, key: true })); else other.push(it); });
  if (items.length && !key.some(function(x){ return x.kind === 'start'; })) {   /* no start line: the paper's first date is the job's start */
    var first = items.slice().sort(function(a, b){ return a.s < b.s ? -1 : a.s > b.s ? 1 : 0; })[0];
    key.unshift({ t: 'Job start — ' + first.t, s: first.s, e: '', who: first.who, trade: first.trade, kind: 'start', key: true, fromFirst: true });
  }
  return { key: key, other: other };
}
/* the CRM's statuses: approved / active / won → firm; lost / no-bid / cancelled / archived / deleted → off the schedule */
var FIRM_RX = /^(approved|active|won|awarded|in[ _-]?progress|scheduled|contract(ed)?|signed|under contract)$/i;
var LOST_RX = /lost|no.?bid|declin|cancel|dead|archiv|delet|reject|withdrawn/i;
function jobFirm(p){ return !!p && !jobGone(p) && FIRM_RX.test(s(p.status)); }
function jobGone(p){ return !!p && (p.deleted === true || p._deleted === true || p.archived === true || LOST_RX.test(s(p.status))); }
var FIRM_NOTE = ' · became firm when job went active';
function apply(pid, cur, R, fam, famDocs){
  var p = proj(pid) || {}, at = nowIso(), by = myName(), d = cur.d, file = docName(d) || 'job notes', docKey = s(d.id) || hash(file);
  var draft = isDraftName(file) || R.draft, firm = jobFirm(p), seenN = {}, recs = R.items.map(function(it){
    var k = low(it.t); seenN[k] = (seenN[k] || 0) + 1;
    return { id: idOf(pid, docKey, it.t, seenN[k]), pid: String(pid), title: it.t, desc: it.t + ' — 📄 ' + file, date: it.s, endDateSch: it.e || '', time: '', endTime: '', assignee: pmOf(p), crew: it.who || '', trade: it.trade || '', vendor: '',
      type: it.key ? 'milestone' : 'work', keyDate: !!it.key, address: s(p.address), notes: '📄 From ' + file + (it.who ? ' · Who: ' + it.who : '') + (draft ? ' · draft / tentative paper' : '') + (firm ? FIRM_NOTE : ''), srKind: it.kind || '',
      scope: firm ? 'company' : 'tentative', tentative: !firm, firmAt: firm ? at : undefined, firmWhy: firm ? 'the job is ' + low(p.status) : undefined, tentShow: false, customerVisible: false, notify: false, source: 'schedread', fromFile: file, fromDocId: s(d.id), srFamily: fam, srKey: String(pid) + '|' + k, srDraft: !!draft,
      srSnap: { t: it.t, d: it.s, e: it.e || '' }, by: by, createdBy: by, createdAt: at, updatedAt: at };
  });
  var famIds = {}, famFiles = {}; famDocs.forEach(function(x){ if (s(x.id)) famIds[s(x.id)] = 1; famFiles[low(docName(x))] = 1; });
  var rep = { added: 0, moved: 0, replaced: 0, gone: 0, kept: [], had: 0, dup: 0, replacedFiles: {} };
  var fn = function(list){
    var byId = {}; list.forEach(function(r){ if (r && r.id) byId[r.id] = r; });
    var want = {}; recs.forEach(function(r){ want[r.id] = r; });
    var person = {}; list.forEach(function(r){ if (live(r) && pidOf(r) === String(pid) && r.source !== 'schedread' && !MACHINE.test(s(r.source))) person[low(r.title) + '|' + s(r.date).slice(0, 10)] = 1; });
    var R2 = { added: 0, moved: 0, replaced: 0, gone: 0, kept: [], had: 0, dup: 0, swapped: 0, replacedFiles: {} };
    var out = list.map(function(r){
      if (!r || pidOf(r) !== String(pid) || !live(r)) return r;
      var mine = r.source === 'schedread' && s(r.srFamily) === fam, other = MACHINE.test(s(r.source)) && ((s(r.fromDocId) && famIds[s(r.fromDocId)]) || famFiles[low(r.fromFile)]);
      if (!mine && !other) return r;
      if (mine && s(r.fromDocId) === s(d.id) && want[r.id]) {   /* the same paper: move its dates (a person's change is kept) */
        var n = want[r.id]; if (handEdited(r)) { R2.kept.push(r.title); return r; }
        if (s(r.date) === n.date && s(r.endDateSch) === n.endDateSch && s(r.title) === n.title) { R2.had++; return r; }
        R2.moved++; return Object.assign({}, r, { desc: n.desc, title: n.title, date: n.date, endDateSch: n.endDateSch, crew: n.crew || r.crew, srSnap: n.srSnap, movedAt: at, movedBy: by, moveWhy: 'read again from ' + file, updatedAt: at });
      }
      if (handEdited(r)) { R2.kept.push(r.title); return r; }
      var same = other && ((s(r.fromDocId) && s(r.fromDocId) === s(d.id)) || low(r.fromFile) === low(file));
      if (same) { R2.swapped++; return Object.assign({}, r, { desc: arcDesc(r, 'read again by the schedule reader'), archived: true, deleted: true, archivedAt: at, archivedBy: by, replacedBy: s(d.id) || file, archiveWhy: 'Read again by the schedule reader (📄 ' + file + ') · ' + at.slice(0, 10), updatedAt: at }); }
      var newer = !(mine && s(r.fromDocId) === s(d.id));
      if (newer) { R2.replaced++; R2.replacedFiles[s(r.fromFile) || 'the earlier schedule'] = 1; } else R2.gone++;
      return Object.assign({}, r, { desc: arcDesc(r, newer ? 'replaced by ' + file : 'no longer in ' + file), archived: true, deleted: true, archivedAt: at, archivedBy: by, replacedBy: s(d.id) || file,
        archiveWhy: newer ? 'Replaced by ' + file + ' · ' + at.slice(0, 10) : 'No longer in ' + file + ' · ' + at.slice(0, 10), updatedAt: at });
    });
    recs.forEach(function(n){
      if (byId[n.id]) return;   /* on the list already — live, or dismissed / archived by a person (never brought back) */
      if (person[low(n.title) + '|' + n.date]) { R2.dup++; return; }   /* a person typed the same entry */
      R2.added++; out.push(n);
    });
    rep = R2;
    return out;
  };
  writeSched(fn);
  return { recs: recs, rep: rep, draft: draft };
}
function setRows(ids, patchFn){
  var h = {}; ids.forEach(function(i){ h[i] = 1; }); var n = 0;
  writeSched(function(list){ n = 0; return list.map(function(r){ if (!r || !h[r.id]) return r; n++; return Object.assign({}, r, patchFn(r), { updatedAt: nowIso() }); }); });
  return n;
}
function confirmIds(ids){ if (!canUse()) return 0; var by = myName(), at = nowIso(); return setRows(ids, function(){ return { scope: 'company', tentative: false, confirmedBy: by, confirmedAt: at }; }); }
function dismissIds(ids){ if (!canUse()) return 0; var by = myName(), at = nowIso(); return setRows(ids, function(r){ return { desc: arcDesc(r, 'dismissed'), archived: true, deleted: true, archivedBy: by, archivedAt: at, dismissedBy: by, archiveWhy: 'Dismissed by ' + by + ' · ' + at.slice(0, 10) }; }); }

/* ═════ 5. read a job ═════ */
var LS_OTHER = 'gc_schedread_other';
function otherAll(){ try { return JSON.parse(localStorage.getItem(LS_OTHER) || '{}') || {}; } catch (e) { return {}; } }
function otherSave(o){ try { localStorage.setItem(LS_OTHER, JSON.stringify(o)); } catch (e) {} }
var LS = 'gc_schedread_v1', ST8 = { busy: {}, runs: 0, last: {}, errs: [] };
function lsJ(){ try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { return {}; } }
function lsS(o){ try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) {} }
function label(file){
  var base = s(file).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/^\s*\d+\s*[-_.]?\s*/, '').replace(/\b(new|early|draft|tentative|final|superseded)\b/ig, ' ').replace(/[_]+/g, ' ');
  var dt = new RegExp('\\b' + MON_W + '\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}\\b', 'i').exec(base);
  var core = (dt ? base.replace(dt[0], ' ') : base).replace(/\s*[-–—]\s*(?=[-–—]|$)/g, ' ').replace(/^[\s\-–—]+|[\s\-–—]+$/g, '').replace(/\s+[-–—]\s+[-–—]\s+/g, ' - ').replace(/\s+/g, ' ');
  core = core.replace(/\s*[-–—]\s*$/, '').replace(/^\s*[-–—]\s*/, '');
  return (core || s(file)) + (dt ? ' (' + dt[0].replace(/\b([a-z])/g, function(c){ return c.toUpperCase(); }) + ')' : '');
}
/* the job's notes / daily notes that read as a schedule (each note its own paper) */
var NOTE_SCHED = /schedul|key dates?|milestone|look.?ahead|tentative|\bntp\b|notice to proceed|substantial completion/i;
function notesOf(p){
  var out = [], pid = s(p.id);
  var push = function(id, t, when){ t = s(t); if (t.length >= 20 && NOTE_SCHED.test(t)) out.push({ id: 'note_' + hash(pid + '|' + id), name: 'Job notes' + (when ? ' (' + s(when).slice(0, 10) + ')' : ''), text: t, pid: pid, uploadedAt: s(when) }); };
  var nt = p.notes;
  if (typeof nt === 'string') push('notes', nt, ''); else arr(nt).forEach(function(x, i){ push('n' + (x.id || i), x.text || x.note || x.body, x.at || x.date); });
  arr(p.noteLog).forEach(function(x, i){ push('l' + (x.id || i), x.text || x.note || x.body, x.at || x.date); });
  var logs = arr(p.dailyLogs); try { logs = logs.concat(arr(JSON.parse(localStorage.getItem('gc_daily_logs') || '[]')).filter(function(x){ return s(x.pid) === pid; })); } catch (e) {}
  logs.forEach(function(x, i){ push('d' + (x.id || i), [x.notes, x.work, x.workDone, x.text, x.note].filter(function(v){ return typeof v === 'string'; }).join('\n'), x.date || x.at); });
  return out;
}
/* o: { force (read every schedule paper again), only: [doc ids] (the papers an import just posted), notes (also the job's notes) } */
async function readJob(pid, o){
  o = o || {}; pid = String(pid);
  var p = proj(pid), res = { pid: pid, job: s(p && p.name), at: nowIso(), files: [], err: '' };
  if (!p) { res.err = 'job not found'; return res; }
  if (!canUse()) { res.err = 'reading schedules is for admins, the office and PMs'; return res; }
  if (ST8.busy[pid]) { res.err = 'already reading'; return res; }
  ST8.busy[pid] = true; ST8.runs++;
  try {
    var all = (await docsNow()).filter(function(d){ return docPid(d) === pid && isSchedDoc(d) && hasFile(d); });
    if (o.notes !== false) all = all.concat(notesOf(p));
    var V = srCurrent(all), led = lsJ();
    V.older.forEach(function(x){ res.files.push({ file: docName(x.d), label: label(docName(x.d)), docId: s(x.d && x.d.id), state: 'older', why: x.why, by: x.by ? docName(x.by) : '' }); });
    for (var i = 0; i < V.current.length; i++) {
      var c = V.current[i], d = c.d, file = docName(d), key = pid + '|' + (s(d.id) || hash(file));
      if (o.only && o.only.indexOf(s(d.id)) < 0 && !o.force) continue;
      if (!o.force && led[key] && led[key].ver === s(d.updatedAt || d.uploadedAt)) continue;   /* read before on this computer */
      var f = { file: file, label: label(file), docId: s(d.id), state: 'none', n: 0, unsure: [], why: '' };
      try {
        var w = await wordsOf(d);
        var R = w.rows ? parseRows(w.rows, w.lines) : parse(w.lines);
        R.draft = DRAFT_RX.test(nmz(file)) || /\b(tentative|draft|preliminary|proposed)\b/i.test(w.lines.slice(0, 12).join(' '));
        var enough = R.items.length >= 2 || (R.items.length === 1 && isSchedName(file));
        f.unsure = R.unsure; f.why = w.why || '';
        if (!enough) { f.state = w.why ? 'unreadable' : 'none'; if (!w.why && R.items.length === 1) f.unsure = [{ t: R.items[0].t, why: 'only one date found — not read as a schedule' }].concat(R.unsure); }
        else {
          var famDocs = all.filter(function(x){ return famOf(x) === c.fam; });
          var SK = splitKey(R.items), all0 = R.items;
          var A = apply(pid, c, { items: SK.key, draft: R.draft }, c.fam, famDocs);
          f.state = 'read'; f.n = SK.key.length; f.total = all0.length; f.draft = A.draft; f.firm = jobFirm(p); f.ids = A.recs.map(function(r){ return r.id; });
          f.items = SK.key; f.other = SK.other; f.rep = A.rep;
          if (SK.other.length) { var ob = otherAll(); ob[pid] = { file: file, docId: s(d.id), at: res.at, items: SK.other.slice(0, 200) }; otherSave(ob); }
        }
        led[key] = { ver: s(d.updatedAt || d.uploadedAt), at: res.at, n: f.n, state: f.state }; lsS(led);
      } catch (e) { warn(e); f.state = 'unreadable'; f.why = 'could not be opened (' + s(e && e.message || e).slice(0, 80) + ')'; ST8.errs.push(f.why); }
      res.files.push(f);
    }
  } catch (e) { warn(e); res.err = s(e && e.message || e); }
  finally { delete ST8.busy[pid]; }
  /* the counts as the list has them now (React applies the update on its next render) */
  await new Promise(function(r){ later(r, 60); });
  res.files.forEach(function(f){ if (f.rep) { f.added = f.rep.added; f.moved = f.rep.moved; f.replaced = f.rep.replaced; f.gone = f.rep.gone; f.kept = f.rep.kept; f.replacedFiles = Object.keys(f.rep.replacedFiles); delete f.rep; } });
  ST8.last[pid] = res;
  return res;
}

/* ═════ 6. the review card ═════ */
function css(){
  if (D.getElementById('gc-schedread-css')) return;
  var st = D.createElement('style'); st.id = 'gc-schedread-css';
  st.textContent = '#gc-schedread-card{position:fixed;inset:0;z-index:100060;background:rgba(15,23,42,.28);display:flex;align-items:flex-start;justify-content:center;padding:40px 12px;overflow:auto;font:13px/1.45 Inter,-apple-system,Arial,sans-serif;color:#1f2937}' +
    '#gc-schedread-card .bx{background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 18px 50px rgba(15,23,42,.18);width:min(760px,100%);padding:16px 18px}' +
    '#gc-schedread-card h3{margin:0 0 4px;font-size:16px}#gc-schedread-card .mut{color:#64748b;font-size:12px}' +
    '#gc-schedread-card .fl{border-top:1px solid #eef2f7;padding:10px 0}#gc-schedread-card .hd{font-weight:700;font-size:14px}' +
    '#gc-schedread-card table{width:100%;border-collapse:collapse;margin-top:6px}#gc-schedread-card td{padding:4px 6px;border-top:1px solid #f1f5f9;vertical-align:top}' +
    '#gc-schedread-card .st{font-size:11px;font-weight:700;border-radius:10px;padding:1px 7px;white-space:nowrap}#gc-schedread-card .t{background:#fef3c7;color:#92400e}#gc-schedread-card .c{background:#dcfce7;color:#166534}#gc-schedread-card .a{background:#f1f5f9;color:#64748b}' +
    '#gc-schedread-card button{font:600 12px Inter,Arial,sans-serif;border-radius:7px;padding:5px 10px;cursor:pointer;border:1px solid #cbd5e1;background:#fff;color:#334155}' +
    '#gc-schedread-card button.go{background:#16a34a;border-color:#16a34a;color:#fff}#gc-schedread-card button.sm{padding:2px 7px;font-size:11px}' +
    '#gc-schedread-card .un{background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:6px 10px;margin-top:6px}' +
    '.gc-sr-btn{font:600 11px Inter,Arial,sans-serif;border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:6px;padding:4px 9px;cursor:pointer}' +
    '#gc-sr-strip{margin:6px 0 10px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:7px 12px;font:12.5px Inter,Arial,sans-serif;color:#78350f;display:flex;gap:8px;flex-wrap:wrap;align-items:center}' +
    '#gc-sb-panel{margin:4px 0 12px;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;font:13px Inter,Arial,sans-serif;color:#1f2937}#gc-sb-panel .mut{color:#64748b;font-size:12px}' +
    '#gc-sb-panel button{font:600 12px Inter,Arial,sans-serif;border-radius:7px;padding:5px 10px;cursor:pointer;border:1px solid #cbd5e1;background:#fff;color:#334155}#gc-sb-panel button.on{background:#eff6ff;border-color:#3b82f6;color:#1d4ed8}#gc-sb-panel button.go{background:#16a34a;border-color:#16a34a;color:#fff}#gc-sb-panel button[disabled]{opacity:.5;cursor:not-allowed}#gc-sb-panel button.x{padding:3px 8px}' +
    '#gc-sb-panel .sbm{margin:8px 0;display:flex;gap:6px;align-items:center;flex-wrap:wrap}#gc-sb-panel .sbf{display:flex;gap:6px;flex-wrap:wrap;align-items:center}#gc-sb-panel input,#gc-sb-panel select{font:13px Inter,Arial,sans-serif;border:1px solid #cbd5e1;border-radius:6px;padding:5px 7px;background:#fff;color:#1f2937}' +
    '#gc-sb-panel .sbt{width:100%;border-collapse:collapse}#gc-sb-panel .sbt th{text-align:left;font-size:11px;color:#64748b;padding:3px 4px}#gc-sb-panel .sbt td{padding:3px 4px}#gc-sb-panel .sbt input[data-sbr="t"]{width:100%;min-width:160px}' +
    '#gc-sb-panel .ok{margin-top:8px;color:#166534;font-weight:600}#gc-sb-panel .sbs{margin-top:10px;padding-top:8px;border-top:1px solid #eef2f7;display:flex;gap:6px;flex-wrap:wrap;align-items:center}#gc-sb-panel .chip{background:#f1f5f9;border-radius:10px;padding:2px 8px;font-size:12px}' +
    '#gc-sb-panel .sbw{overflow-x:auto;max-width:100%}#gc-sb-panel .sbt select{max-width:190px}#gc-sb-panel .sbt input[type=date]{width:136px}#gc-sb-panel .sbt input[data-sbr="t"]{min-width:150px}#gc-sb-panel .sbt td{vertical-align:top}' +
    '#gc-sb-panel .hol{color:#9b3b30;font-size:11px;margin-top:2px}#gc-sb-panel .dly,.gc-sb-dchip{background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;border-radius:999px;padding:1px 8px;font:600 11.5px Inter,Arial,sans-serif;margin-left:6px}' +
    '#gc-sb-panel .sbd{margin-top:8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px}#gc-sb-panel .sbp{margin-top:6px;font-size:12px;line-height:1.6}#gc-sb-panel .sbdoc{margin-top:10px;padding-top:8px;border-top:1px solid #eef2f7}#gc-sb-panel .sbdoc .ok a{font-weight:600;color:#1d4ed8;margin-left:4px}' +
    '.gc-sb-main{background:#16a34a!important;border-color:#16a34a!important;color:#fff!important}' +
    '#gc-sr-strip button{font:600 11px Inter,Arial,sans-serif;border:1px solid #f59e0b;background:#fff;color:#92400e;border-radius:6px;padding:3px 9px;cursor:pointer}';
  D.head.appendChild(st);
}
function rowsFor(pid){ return sched().filter(function(r){ return r && r.source === 'schedread' && pidOf(r) === String(pid); }); }
function stateOf(r){ return !live(r) ? 'a' : (r.scope === 'tentative' || r.tentative === true ? 't' : 'c'); }
/* patch OPENPDF (owner 12/17: "anytime it says pdf … I can read and check things"): the paper's name opens it (window.GCOpen) */
function fl(f, text){ var G = W.GCOpen; if (!G || !f) return esc(text); var d = s(f.docId) ? G.doc(f.docId) : null; return d ? G.link(d, text) : s(f.docId) ? '<a href="#" role="button" class="gcop-a" data-gcop-doc="' + esc(f.docId) + '">' + esc(text) + '</a>' : esc(text); }
function fileLine(f){
  if (f.state === 'older') return '<div class="fl" data-sr-file="older"><span class="mut">🗂 ' + fl(f, f.file) + ' — ' + esc(f.why) + (f.by ? ', ' + esc(f.by) + ' is read instead' : '') + ' (not read)</span></div>';
  if (f.state !== 'read') {
    return '<div class="fl" data-sr-file="' + esc(f.state) + '"><div class="hd">📄 ' + fl(f, f.label) + '</div><div class="mut">' + (f.why ? esc(f.why) : 'No dated schedule lines found in ' + fl(f, f.file) + ' — nothing added.') + '</div>' + unsureHtml(f.unsure) + '</div>';
  }
  var tail = [];
  if (f.added != null && f.added < f.n) tail.push((f.n - f.added) + ' on the Schedule already');
  if (f.moved) tail.push(f.moved + ' moved to the paper\'s new dates');
  if (f.replaced) tail.push(f.replaced + ' date' + (f.replaced === 1 ? '' : 's') + ' from ' + esc((f.replacedFiles || []).join(', ')) + ' taken off (archived)');
  if (f.gone) tail.push(f.gone + ' no longer on the paper (archived)');
  if (f.kept && f.kept.length) tail.push(f.kept.length + ' kept because someone changed them');
  return '<div class="fl" data-sr-file="read" data-sr-doc="' + esc(f.docId) + '"><div class="hd" data-sr-head>Found ' + f.n + ' key date' + (f.n === 1 ? '' : 's') + ' in ' + fl(f, f.label) + (f.firm ? ' → on the schedule (the job is active — firm)' : ' → added to Tentative') + (f.draft ? ' <span class="st t">draft / tentative paper</span>' : '') + '</div>' +
    '<div class="mut">📄 From ' + fl(f, f.file) + ' · start, finish and inspections only' + (tail.length ? ' · ' + tail.join(' · ') : '') + '</div>' + unsureHtml(f.unsure) + otherHtml(f.other) + '</div>';
}
function otherHtml(o){
  if (!o || !o.length) return '';
  return '<details class="oth" data-sr-other style="margin-top:6px"><summary style="cursor:pointer;color:#475569;font-weight:600">Other activities (' + o.length + ') — not added</summary><div class="mut" style="margin:4px 0 2px">Use them in the job\'s Schedule tab → ＋ Add to schedule → New job schedule.</div>' +
    o.map(function(x){ return '• ' + esc(md(x.s)) + (x.e ? ' – ' + esc(md(x.e)) : '') + ' ' + esc(x.t) + (x.who ? ' <span class="mut">(' + esc(x.who) + ')</span>' : ''); }).join('<br>') + '</details>';
}
function unsureHtml(u){
  if (!u || !u.length) return '';
  return '<div class="un" data-sr-unsure><b>Couldn\'t read a date</b> — not added (nothing was guessed):<br>' + u.map(function(x){ return '• ' + esc(x.t) + ' <span class="mut">(' + esc(x.why) + ')</span>'; }).join('<br>') + '</div>';
}
function cardBody(pid, res){
  var p = proj(pid) || {}, L = rowsFor(pid).sort(function(a, b){ return s(a.date).localeCompare(s(b.date)); });
  var ids = res ? [].concat.apply([], res.files.map(function(f){ return f.ids || []; })) : null;
  var show = L.filter(function(r){ return ids ? ids.indexOf(r.id) >= 0 : live(r); });
  var tent = show.filter(function(r){ return stateOf(r) === 't'; });
  var h = '<h3>📅 Schedule from job files — ' + esc(s(p.name) || 'Job') + '</h3><div class="mut">Dates read from the papers posted to this job. They wait on the 📋 Tentative tab (assigned to ' + esc(pmOf(p) || 'the job\'s PM') + ') — nobody is told anything until you confirm.</div>';
  if (res) { h += res.files.length ? res.files.map(fileLine).join('') : '<div class="fl mut">No schedule papers on this job' + (res.err ? ' (' + esc(res.err) + ')' : '') + ' — a paper is looked at when its name says schedule, key dates, milestones or look-ahead.</div>'; }
  if (show.length) {
    h += '<div class="fl"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><b>' + show.length + ' date' + (show.length === 1 ? '' : 's') + ' on the Schedule</b>' +
      (tent.length ? '<button type="button" class="go" data-sr-all>✅ Confirm all (' + tent.length + ') → Active Company</button>' : '') + '</div><table>' +
      show.map(function(r){ var st = stateOf(r);
        return '<tr data-sr-row="' + esc(r.id) + '"><td style="white-space:nowrap">' + esc(md(r.date)) + (r.endDateSch ? ' – ' + esc(md(r.endDateSch)) : '') + '</td><td><b>' + esc(r.title) + '</b>' + (r.crew ? '<div class="mut">👷 ' + esc(r.crew) + '</div>' : '') + '<div class="mut">📄 From ' + esc(r.fromFile) + '</div></td>' +
          '<td><span class="st ' + st + '">' + (st === 't' ? '📋 Tentative' : st === 'c' ? '🏢 Active Company' : 'archived') + '</span></td><td style="white-space:nowrap">' +
          (st === 't' ? '<button type="button" class="sm" data-sr-ok="' + esc(r.id) + '">✅ Confirm</button> ' : '') + (st !== 'a' ? '<button type="button" class="sm" data-sr-x="' + esc(r.id) + '">✖ Dismiss</button>' : '<span class="mut">' + esc(r.archiveWhy || '') + '</span>') + '</td></tr>'; }).join('') + '</table></div>';
  }
  h += '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px"><button type="button" data-sr-close>Close</button></div>';
  return h;
}
function openCard(pid, res){
  if (!canUse()) return null;
  css(); pid = String(pid);
  var ov = D.getElementById('gc-schedread-card');
  if (!ov) { ov = D.createElement('div'); ov.id = 'gc-schedread-card'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Schedule from job files'); D.body.appendChild(ov); }
  ov.__pid = pid; ov.__res = res || ov.__res || ST8.last[pid] || null; if (ov.__res && ov.__res.pid !== pid) ov.__res = null;
  var paint = function(){ ov.innerHTML = '<div class="bx">' + cardBody(pid, ov.__res) + '</div>'; };
  paint();
  ov.onclick = function(e){
    var t = e.target; if (t === ov) { ov.remove(); return; }
    var b = t.closest ? t.closest('button') : null; if (!b) return;
    if (b.hasAttribute('data-sr-close')) { ov.remove(); return; }
    if (b.hasAttribute('data-sr-all')) { var ids = [].slice.call(ov.querySelectorAll('[data-sr-ok]')).map(function(x){ return x.getAttribute('data-sr-ok'); }); confirmIds(ids); }
    else if (b.hasAttribute('data-sr-ok')) confirmIds([b.getAttribute('data-sr-ok')]);
    else if (b.hasAttribute('data-sr-x')) dismissIds([b.getAttribute('data-sr-x')]);
    else return;
    later(paint, 80);
  };
  return ov;
}
async function readAndShow(pid, o){
  var ov = openCard(pid, { pid: String(pid), files: [], at: nowIso() }); if (!ov) return null;
  ov.querySelector('.bx').innerHTML = '<h3>📅 Reading the schedule papers…</h3><div class="mut">' + esc(s((proj(pid) || {}).name)) + '</div>';
  var res = await readJob(pid, Object.assign({ force: true }, o || {}));
  openCard(pid, res);
  return res;
}

/* ═════ 7. on the page: the button, the Tentative tab's note, after an import ═════ */
function paintButton(){
  var op = W._gcOpenProject, pid = op && op.id ? String(op.id) : '';
  var host = D.querySelector('[data-gc-addlink]'); host = host ? host.parentNode : null;
  var old = D.getElementById('gc-sr-read');
  if (!pid || !host || !canUse()) { if (old) old.remove(); return; }
  if (old && old.parentNode === host && old.__pid === pid) return;
  if (old) old.remove();
  css();
  var b = D.createElement('button'); b.type = 'button'; b.id = 'gc-sr-read'; b.className = 'gc-sr-btn'; b.__pid = pid; b.setAttribute('data-gc-keep', '1');
  b.textContent = '📅 Read schedule from files'; b.title = 'Read the schedule papers posted to this job and put their dates on the 📋 Tentative tab';
  b.onclick = function(){ readAndShow(pid); };
  host.insertBefore(b, host.firstChild);
}
var TAB = 'mine';
D.addEventListener('click', function(e){
  try { var b = e.target && e.target.closest ? e.target.closest('button') : null; if (!b) return; var t = s(b.textContent);
    if (/^📋 Tentative/.test(t)) TAB = 'tentative'; else if (/^(👤|🔒|🏢 Active Company|👁 Everything)/.test(t)) TAB = 'other'; } catch (x) {}
}, true);
function onSchedulePage(){ return [].slice.call(D.querySelectorAll('h1')).some(function(h){ return /^Schedule\b/.test(s(h.textContent)); }); }
function paintStrip(){
  var el = D.getElementById('gc-sr-strip');
  var tabBtn = [].slice.call(D.querySelectorAll('button')).filter(function(b){ return /^📋 Tentative/.test(s(b.textContent)); })[0];
  if (!canUse() || TAB !== 'tentative' || !tabBtn || !onSchedulePage()) { if (el) el.remove(); return; }
  var by = {}; sched().forEach(function(r){ if (r && r.source === 'schedread' && live(r) && (r.scope === 'tentative' || r.tentative === true)) { var k = pidOf(r); by[k] = (by[k] || 0) + 1; } });
  var pids = Object.keys(by);
  if (!pids.length) { if (el) el.remove(); return; }
  var sig = pids.map(function(k){ return k + ':' + by[k]; }).join(',');
  if (!el) { css(); el = D.createElement('div'); el.id = 'gc-sr-strip'; el.setAttribute('data-gc-keep', '1'); el.onclick = function(e){ var b = e.target.closest && e.target.closest('[data-sr-open]'); if (b) openCard(b.getAttribute('data-sr-open')); }; }
  if (el.__sig !== sig) {
    var n = pids.reduce(function(a, k){ return a + by[k]; }, 0);
    el.innerHTML = '<b>📄 ' + n + ' date' + (n === 1 ? '' : 's') + ' read from job files</b> <span>— waiting to be confirmed:</span> ' + pids.map(function(k){ var p = proj(k); return '<button type="button" data-sr-open="' + esc(k) + '">' + esc(s(p && p.name) || 'Job') + ' (' + by[k] + ') · Review</button>'; }).join(' ');
    el.__sig = sig;
  }
  var row = tabBtn.parentNode; if (row && el.previousElementSibling !== row) row.parentNode.insertBefore(el, row.nextSibling);
}
/* the Schedule list: "📄 From <file>" under the title of an entry read from a paper (the page only; repainted when the list redraws) */
function ownText(td){ return s([].slice.call(td.childNodes).filter(function(n){ return !(n.nodeType === 1 && n.classList && n.classList.contains('gc-sr-from')); }).map(function(n){ return n.textContent; }).join(' ')); }
function paintFrom(){
  if (!canUse() || !onSchedulePage()) return;
  var map = {}, any = false;
  sched().forEach(function(r){ if (r && (r.source === 'schedread' || r.source === 'autokey') && live(r)) { var p = proj(pidOf(r)), k = low(r.title); (map[k] = map[k] || []).push({ job: low(p && p.name), f: r.source === 'autokey' ? '⚙ Auto from ' + s(r.autoFrom) + (r.suggested ? ' · Suggested — not required' : r.fyi ? ' · FYI' : '') : '📄 From ' + s(r.fromFile) }); any = true; } });
  if (!any) return;
  [].slice.call(D.querySelectorAll('main table, #root table')).forEach(function(tb){
    var hd = [].slice.call((tb.querySelector('thead tr') || tb.querySelector('tr') || { children: [] }).children).map(function(c){ return low(c.textContent); });
    var ti = hd.indexOf('title'), pi = hd.indexOf('project'); if (ti < 0 || pi < 0) return;
    [].slice.call(tb.querySelectorAll('tbody tr')).forEach(function(tr){
      var td = tr.children[ti], pj = tr.children[pi]; if (!td || !pj) return;
      var pt = low(pj.textContent), hit = (map[low(ownText(td))] || []).filter(function(x){ return x.job && pt.indexOf(x.job) === 0; })[0];   /* the project cell also carries PO / 💬 / 📸 chips */
      var f = hit ? hit.f : '', el = td.querySelector('.gc-sr-from');
      if (!f) { if (el) el.remove(); return; }
      if (el && el.__f === f) return;
      if (!el) { el = D.createElement('div'); el.className = 'gc-sr-from'; el.style.cssText = 'font-size:10.5px;font-weight:400;color:#64748b;margin-top:1px'; td.appendChild(el); }
      el.textContent = f; el.__f = f;
    });
  });
}
/* the 📦 import posted files: read the schedule papers it put on each job (the import's own sheet stays as it is) */
var ZSIG = '';
function watchImport(){
  var Z = W._gcZipImport, st = null; try { st = Z && Z.state ? Z.state() : null; } catch (e) { st = null; }
  if (!st || !st.done) return;
  var rows = (st.rows || []).filter(function(r){ return r && r.pid; }), sig = rows.map(function(r){ return r.pid + '/' + r.name + '/' + r.size; }).join('|');
  if (!sig || sig === ZSIG) return; ZSIG = sig;
  var pids = {}; rows.forEach(function(r){ if (isSchedName(r.name) && READ_EXT.test(docExt({ name: r.name }))) (pids[r.pid] = pids[r.pid] || []).push(r); });
  var list = Object.keys(pids); if (!list.length || !canUse()) return;
  later(async function(){
    var docs = await docsNow(), out = [];
    for (var i = 0; i < list.length; i++) {
      var pid = list[i], names = pids[pid].map(function(r){ return low(r.name); });
      var only = docs.filter(function(d){ return docPid(d) === String(pid) && names.indexOf(low(docName(d))) >= 0; }).map(function(d){ return s(d.id); });
      var res = await readJob(pid, { only: only, notes: false });
      if (res.files.some(function(f){ return f.state !== 'older'; })) out.push(res);
    }
    ST8.lastImport = out.map(function(r){ return { pid: r.pid, files: r.files.map(function(f){ return { file: f.file, state: f.state, n: f.n || 0, added: f.added || 0, unsure: (f.unsure || []).length }; }) }; });
    if (out.length) openCard(out[0].pid, out[0]);   /* the first job's card; the others: their 📅 button / the Tentative tab's note */
  }, 1200);
}
/* the archived entries this reader made (replaced / dismissed / no longer on the paper) are off every Schedule tab — the records are kept */
function srHidden(r){ return !!r && (r.archived === true || r.deleted === true) && (r.source === 'schedread' || r.source === 'schedbuild' || r.source === 'autokey' || (!!r.archiveWhy && (!!r._autoBookend || !!r.editedBy || /Removed in the job schedule|^Job /.test(s(r.archiveWhy)))) || (!!r.replacedBy && MACHINE.test(s(r.source)))); }
(function wrapVis(n){
  var V = W._gcSchedVisible;
  if (typeof V !== 'function') { if ((n || 0) < 40) later(function(){ wrapVis((n || 0) + 1); }, 500); return; }
  if (V.__sr) return;
  var WM = typeof WeakMap === 'function' ? new WeakMap() : null;
  var V2 = function(list){
    var out = V.apply(this, arguments);
    if (!Array.isArray(out)) return out;
    if (WM) { var c = WM.get(out); if (c) return c; }
    var res = out.some(srHidden) ? out.filter(function(r){ return !srHidden(r); }) : out;
    if (WM) { try { WM.set(out, res); } catch (e) {} }
    return res;
  };
  Object.keys(V).forEach(function(k){ V2[k] = V[k]; }); V2.__sr = 1; W._gcSchedVisible = V2;
})();
/* the "📋 Tentative (N)" tab count: the Schedule counted only bid jobs' items there, while the tab lists every tentative item too
   (these read from papers, the 📦 import's, the Tentative schedules a person typed) — "(0)" next to a full list. The count goes
   through PREBIDSCHED's hook (_gcPrebidSched.extra, added to the tab's own count); this adds the tentative items the tab shows that
   the native count left out, with the same job / person filters. */
function bidJob(pid, js){ return !!pid && js.some(function(j){ return j && String(j.id) === String(pid) && j.status === 'bidding'; }); }
function tentExtra(sched, pidF){
  var js = projects(), jf = W._gcSchedJobFilter, pf = Array.isArray(W._gcSchedPersonFilter) ? W._gcSchedPersonFilter : [];
  return arr(sched).filter(function(r){
    if (pidF && r.pid !== pidF) return false;
    if (jf && r.pid !== jf) return false;
    if (pf.length && !pf.some(function(nm){ return r.assignee === nm || r.by === nm || r.schedFor === nm; })) return false;
    return r.scope === 'tentative' && !bidJob(r.pid, js);
  }).length;
}
(function wrapCount(n){
  var P = W._gcPrebidSched;
  if (!P || typeof P.extra !== 'function') { if ((n || 0) < 60) later(function(){ wrapCount((n || 0) + 1); }, 500); return; }
  if (P.extra.__sr) return;
  var E = P.extra;
  var E2 = function(U, who, sched, pidF){ var x = 0; try { x = +E.apply(this, arguments) || 0; } catch (e) { warn(e); } if (U !== 'tentative') return x; try { return x + tentExtra(sched, pidF); } catch (e) { warn(e); return x; } };
  E2.__sr = 1; P.extra = E2;
})();
/* ═════ 8. the job's status decides (patch SCHEDREAD2) ═════
   lost / no-bid / cancelled / archived / deleted → its Tentative entries read from papers are archived (never purged);
   approved / active / won → they move to the regular schedule (🏢 Active Company), confirmed by themselves: "📄 From <file> · became
   firm when job went active". Only entries this reader made; a person's own entries are never touched. Looks at the page's own copy. */
function statusSweep(){
  if (!canUse()) return 0;
  var L = sched(), gone = {}, firm = {}, n = 0;
  L.forEach(function(r){
    if (!r || r.source !== 'schedread' || !live(r) || !(r.scope === 'tentative' || r.tentative === true)) return;
    var p = proj(pidOf(r)); if (!p) return;
    if (jobGone(p)) gone[r.id] = p; else if (jobFirm(p)) firm[r.id] = p;
  });
  var ids = Object.keys(gone).concat(Object.keys(firm)); if (!ids.length) return 0;
  var at = nowIso(), by = myName();
  writeSched(function(list){ return list.map(function(r){
    if (!r || !r.id) return r;
    if (gone[r.id] && live(r)) { n++; var p = gone[r.id], why = 'Job ' + (p.deleted === true || p._deleted === true ? 'deleted' : p.archived === true ? 'archived' : low(p.status)); return Object.assign({}, r, { desc: arcDesc(r, why), archived: true, deleted: true, archivedAt: at, archivedBy: by, archiveWhy: why + ' · ' + at.slice(0, 10), updatedAt: at }); }
    if (firm[r.id] && live(r) && (r.scope === 'tentative' || r.tentative === true)) { n++; return Object.assign({}, r, { scope: 'company', tentative: false, firmAt: at, firmBy: by, firmWhy: 'the job went ' + low(firm[r.id].status), confirmedBy: 'job went active', confirmedAt: at, notes: s(r.notes).indexOf(FIRM_NOTE) >= 0 ? r.notes : s(r.notes) + FIRM_NOTE, updatedAt: at }); }
    return r;
  }); });
  return ids.length;
}

/* ═════ 9. the job's Schedule tab: ＋ Add to schedule (patch SCHEDREAD2 + SCHEDREAD3) ═════
   · One entry — name, a date or a date range, who (the PM / staff, or a sub on this job).
   · Job schedule — the whole job schedule in one table, editable at any time (activity, start, end, who, phase): the entries already on
     the job + new rows (started from the paper's "Other activities" when there are some); ＋ row / ✕ (a removed entry is archived,
     never purged); saved together. Approved / active / won jobs only ("Only for approved or active jobs" otherwise).
   · ⏱ Delay / move on any row: N work days (Mon–Fri, the default) or calendar days; "Move just this" or "Move this and everything
     after it" (this job only — a person's entries on other jobs are never moved); a preview before saving and ↩ Undo after. Each delay
     is kept on the job (schedDelays: reason, days, who, when): "⏱ Delays (N, +X days)".
   · 📄 Super's schedule (🔒 CRM only — the sub portal may still be picked in Files & Docs) and 📄 Customer schedule (the normal
     🔒 / 👁 / 📣 choice) — one PDF each, in the job's company letterhead, saved to Files & Docs; a new one archives the older one.
   · Holidays: an inspection within 5 work days of a busy holiday period gets "Inspections may be delayed around <holiday>".
   · Subs on this job — the job's own subs (awarded / in progress / complete on its Subs tab, never prices) + the ones added here.
   Nothing is sent to anyone: a sub picked here is kept on the entry as schedSubId / schedSubName (the sub texts and the portals read
   the entry's vendor / subId — those are set only when staff assign the sub in the regular editor). 📣 on the customer schedule is
   DOCSHARE's own path: one ✅ Approvals card, nothing goes out until it is approved there. */
var SB = { pid: '', el: null, mode: '', rows: [], msg: '', removed: [], dl: null, undo: null, share: 'portal', how: null, doc: null, busy: '', pick: '' };
function jobSubs(p){
  var out = [], seen = {};
  arr(p && p.subs).forEach(function(x){ if (/rejected|removed|bidding/i.test(s(x.status))) return; var k = low(x.name || x.company); if (!k || seen[k]) return; seen[k] = 1; out.push({ id: s(x.subId || x.id), name: s(x.name || x.company), trade: s(x.trade), from: s(x.status) || 'job' }); });
  var ls = SB.subsLocal && p && SB.subsLocal[String(p.id)]; arr(ls && ls.length > arr(p.schedSubs).length ? ls : p && p.schedSubs).forEach(function(x){ var k = low(x.name); if (!k || seen[k]) return; seen[k] = 1; out.push({ id: s(x.id), name: s(x.name), trade: s(x.trade), from: 'added here' }); });
  return out;
}
function approvedSubs(){
  var seen = {}, out = [];
  arr(crm().subs).forEach(function(x){
    var nm = s(x.company || x.name); if (!nm || x.archived === true || x.deleted === true || x.active === false || /inactive|archiv|denied|rejected|do not use|blocked/i.test(s(x.status))) return;
    if (x.approved === false || x.isSub === false) return;
    var k = low(nm); if (seen[k]) return; seen[k] = 1; out.push({ id: s(x.id), name: nm, trade: s(x.trade || (Array.isArray(x.trades) ? x.trades.join(', ') : '')) });
  });
  return out.sort(function(a, b){ return a.name.localeCompare(b.name); });
}
function subRec(id, name){ return arr(crm().subs).filter(function(x){ return (id && s(x.id) === s(id)) || (name && low(x.company || x.name) === low(name)); })[0] || null; }
function staff(){ return arr(crm().users).filter(function(u){ return u.active !== false && s(u.name); }).map(function(u){ return s(u.name); }); }
function whoLabel(v){ var m = /^s:([^:]*):(.+)$/.exec(v || ''), u = /^u:(.+)$/.exec(v || ''); return m ? m[2] : u ? u[1] : ''; }
function whoOptions(p, sel){
  var pm = pmOf(p), st = staff().filter(function(n){ return n !== pm; }), subs = jobSubs(p), found = !sel;
  var opt = function(v, l){ if (v === sel) found = true; return '<option value="' + esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + l + '</option>'; };
  var o = (pm ? '<optgroup label="PM">' + opt('u:' + pm, esc(pm) + ' (PM)') + '</optgroup>' : '') +
    (st.length ? '<optgroup label="Crew / staff">' + st.map(function(n){ return opt('u:' + n, esc(n)); }).join('') + '</optgroup>' : '') +
    (subs.length ? '<optgroup label="Subs on this job">' + subs.map(function(x){ return opt('s:' + (x.id || '') + ':' + x.name, esc(x.name) + (x.trade ? ' — ' + esc(x.trade) : '')); }).join('') + '</optgroup>' : '');
  return '<option value="">— who —</option>' + (found ? '' : '<option value="' + esc(sel) + '" selected>' + esc(whoLabel(sel) || sel) + '</option>') + o;
}
function whoMatch(p, who){   /* a "who" read from a paper ("Sub: Sample Demo Co", "Super: Demo Super") → a picker value when it names someone here */
  var w = low(String(who || '').replace(/^\s*(super(intendent)?s?|subs?|sub ?contractors?|by|crew|who)\s*[:\-]\s*/i, '')); if (!w) return '';
  var sb = jobSubs(p).filter(function(x){ return low(x.name) === w; })[0]; if (sb) return 's:' + (sb.id || '') + ':' + sb.name;
  var u = staff().concat(pmOf(p) ? [pmOf(p)] : []).filter(function(n){ return low(n) === w; })[0]; return u ? 'u:' + u : '';
}
function entryOf(p, name, a, b, who, by, at, mode, ph){
  var rec = { id: 'SB_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), pid: String(p.id), title: s(name).slice(0, 120), desc: s(name).slice(0, 120), date: a, endDateSch: b && b > a ? b : '', time: '', endTime: '', type: 'work',
    assignee: '', vendor: '', address: s(p.address), scope: 'company', tentative: false, customerVisible: false, notify: false, source: 'schedbuild', buildMode: mode, by: by, createdBy: by, createdAt: at, updatedAt: at, notes: '' };
  var m = /^s:([^:]*):(.+)$/.exec(who || ''), u = /^u:(.+)$/.exec(who || '');
  if (m) { rec.schedSubId = m[1]; rec.schedSubName = m[2]; rec.notes = '👷 Sub: ' + m[2] + ' · '; }
  else if (u) rec.assignee = u[1];
  if (ph) rec.schedPhase = ph;
  rec.notes += 'Added in the job\'s Schedule tab' + (mode === 'bulk' ? ' (Job schedule)' : '');
  return rec;
}
function addEntries(recs){ var h = {}; writeSched(function(list){ list.forEach(function(r){ if (r && r.id) h[r.id] = 1; }); return list.concat(recs.filter(function(r){ return !h[r.id]; })); }); return recs.length; }

/* ── the job's entries (this job only; a person's private 👤 entries are not part of the job schedule) ── */
function d10(v){ var t = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ''; }
function jobRows(pid){
  return sched().filter(function(r){ return live(r) && pidOf(r) === String(pid) && r.scope !== 'personal' && d10(r.date); })
    .sort(function(a, b){ return d10(a.date) < d10(b.date) ? -1 : d10(a.date) > d10(b.date) ? 1 : s(a.title).localeCompare(s(b.title)); });
}
function whoOf(r){
  if (s(r.schedSubName)) return 's:' + s(r.schedSubId) + ':' + s(r.schedSubName);
  if (s(r.vendor) || s(r.subName)) return 's:' + s(r.subId) + ':' + s(r.vendor || r.subName);
  return s(r.assignee) ? 'u:' + s(r.assignee) : '';
}
/* phases: Start-up / Rough-in / Finishes / Closeout — by the activity's words (a row's own pick wins); no match → the row before's */
var PHASES = ['Start-up', 'Rough-in', 'Finishes', 'Closeout'];
var PH_RX = [['Closeout', /punch|final (clean|inspect|walk)|clean.?up|close.?out|walk.?through|substantial|complet|turn.?over|occupancy|move.?in|demobiliz|warranty/i],
  ['Finishes', /drywall|sheetrock|paint|floor|\blvt\b|carpet|tile|ceiling|trim|millwork|cabinet|counter|door|hardware|finish|fixture|appliance|casework|wallcover|signage|landscap/i],
  ['Rough-in', /rough|fram|plumb|electric|hvac|mechanical|duct|insulat|sheathing|roof|window|foundation|footing|concrete|slab|steel|masonry|sprinkler|fire alarm|low.?volt|underground/i],
  ['Start-up', /notice to proceed|\bntp\b|mobiliz|permit|demo|site|start|kick.?off|layout|protection|abatement|excavat|survey|pre.?con|submittal|commence/i]];
function phaseOfTitle(t){ for (var i = 0; i < PH_RX.length; i++) if (PH_RX[i][1].test(t)) return PH_RX[i][0]; return ''; }
function withPhases(rows){ var last = 'Start-up'; rows.forEach(function(r){ r.auto = phaseOfTitle(r.t) || last; r.phase = PHASES.indexOf(r.ph) >= 0 ? r.ph : r.auto; last = r.phase; }); return rows; }
function rowOf(r){ var x = { id: s(r.id), t: s(r.title), a: d10(r.date), b: d10(r.endDateSch), w: whoOf(r), ph: s(r.schedPhase), note: s(r.notes), tent: r.scope === 'tentative' || r.tentative === true, src: s(r.source) }; x.orig = { t: x.t, a: x.a, b: x.b, w: x.w, ph: x.ph }; return x; }
function sbLoad(p){
  var rows = jobRows(p.id).map(rowOf), o = otherAll()[String(p.id)], seen = {};
  rows.forEach(function(r){ seen[low(r.t)] = 1; });
  SB.pre = 0;
  if (o && o.items && o.items.length && !o.used) o.items.forEach(function(x){ if (seen[low(x.t)]) return; seen[low(x.t)] = 1; SB.pre++; rows.push({ id: '', t: x.t, a: d10(x.s), b: d10(x.e), w: whoMatch(p, x.who), ph: '' }); });
  if (!rows.length) rows = [{ id: '', t: '', a: '', b: '', w: '', ph: '' }, { id: '', t: '', a: '', b: '', w: '', ph: '' }, { id: '', t: '', a: '', b: '', w: '', ph: '' }];
  SB.rows = rows; SB.removed = []; SB.dl = null;
}

/* ═════ 10. holidays (US, computed here — no outside service) ═════ */
function p2(n){ return (n < 10 ? '0' : '') + n; }
function isoOf(x){ return x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()); }
function dt(d){ return new Date(d + 'T12:00:00'); }
function nthDow(y, m, dow, n){ var x = new Date(y, m, 1, 12); var add = (dow - x.getDay() + 7) % 7; x.setDate(1 + add + (n - 1) * 7); return x; }
function lastDow(y, m, dow){ var x = new Date(y, m + 1, 0, 12); x.setDate(x.getDate() - ((x.getDay() - dow + 7) % 7)); return x; }
function easter(y){ var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return new Date(y, mo - 1, da, 12); }
function plus(x, n){ var y = new Date(x.getTime()); y.setDate(y.getDate() + n); return y; }
function addWork(d, n){ var x = dt(d), step = n < 0 ? -1 : 1, k = Math.abs(n); while (k > 0) { x.setDate(x.getDate() + step); var g = x.getDay(); if (g !== 0 && g !== 6) k--; } return isoOf(x); }
function addDays(d, n, unit){ if (!d10(d) || !n) return d; if (unit === 'cal') return isoOf(plus(dt(d), n)); return addWork(d, n); }
var HOL = {};
function holidays(y){
  if (HOL[y]) return HOL[y];
  var e = easter(y), th = nthDow(y, 10, 4, 4), r = function(n, a, b){ return { n: n, a: isoOf(a), b: isoOf(b || a) }; };
  return (HOL[y] = [
    r('Christmas / New Year’s', new Date(y - 1, 11, 20, 12), new Date(y, 0, 2, 12)),
    r('Martin Luther King Jr. Day', nthDow(y, 0, 1, 3)), r('Presidents Day', nthDow(y, 1, 1, 3)),
    r('Good Friday / Easter', plus(e, -2), plus(e, 1)), r('Memorial Day', lastDow(y, 4, 1)),
    r('July 4th', new Date(y, 6, 1, 12), new Date(y, 6, 7, 12)), r('Labor Day', nthDow(y, 8, 1, 1)),
    r('Thanksgiving', plus(th, -1), plus(th, 4)), r('Christmas / New Year’s', new Date(y, 11, 20, 12), new Date(y + 1, 0, 2, 12))]);
}
/* the holiday period(s) a day is within 5 work days of ('' when none) */
function holidayNear(d){
  d = d10(d); if (!d) return ''; var y = +d.slice(0, 4), out = [];
  [y - 1, y, y + 1].forEach(function(yy){ holidays(yy).forEach(function(h){ if (d >= addWork(h.a, -5) && d <= addWork(h.b, 5) && out.indexOf(h.n) < 0) out.push(h.n); }); });
  return out.join(' / ');
}
function holidaysIn(a, b){ if (!d10(a) || !d10(b)) return []; var out = []; for (var y = +a.slice(0, 4); y <= +b.slice(0, 4); y++) holidays(y).forEach(function(h){ if (h.a <= b && h.b >= a && out.indexOf(h.n) < 0) out.push(h.n); }); return out; }
var HOL_NOTE = function(h){ return 'Inspections may be delayed around ' + h + ' — city/county offices often close or run behind.'; };
var HOL_CUST = 'Holiday period — inspection dates may shift.';
function isInsp(t){ return keyKind(t) === 'inspection'; }

/* ═════ 11. ⏱ Delay / move ═════ */
function delaysOf(p){ var L = arr(p && p.schedDelays).filter(function(d){ return d.undone !== true; }); return { n: L.length, days: L.reduce(function(a, d){ return a + (+d.days || 0); }, 0), list: L }; }
function delaysText(p){ var D0 = delaysOf(p); return D0.n ? '⏱ Delays (' + D0.n + ', ' + (D0.days >= 0 ? '+' : '') + D0.days + ' day' + (Math.abs(D0.days) === 1 ? '' : 's') + ')' : ''; }
function delayPlan(pid, rowId, n, unit, scope){
  var rows = jobRows(pid), me = rows.filter(function(r){ return r.id === rowId; })[0]; if (!me || !n) return [];
  var d0 = d10(me.date), pick = scope === 'after' ? rows.filter(function(r){ return r.id === rowId || d10(r.date) > d0; }) : [me];
  return pick.map(function(r){ var a = d10(r.date), b = d10(r.endDateSch); return { id: r.id, t: s(r.title), a: a, b: b, a2: addDays(a, n, unit), b2: b ? addDays(b, n, unit) : '', kind: keyKind(s(r.title)) }; });
}
function patchJobNow(p, patch, why){ try { if (typeof W._gcxPatchJob === 'function') W._gcxPatchJob(String(p.id), patch, why); } catch (x) { warn(x); } try { Object.keys(patch).forEach(function(k){ p[k] = patch[k]; }); } catch (x) {} }
function delaySave(p, dl){
  var plan = delayPlan(p.id, dl.id, dl.n, dl.unit, dl.scope); if (!plan.length) return null;
  var at = nowIso(), by = myName(), map = {}; plan.forEach(function(x){ map[x.id] = x; });
  writeSched(function(list){ return list.map(function(r){ var x = r && map[r.id]; if (!x || !live(r) || pidOf(r) !== String(p.id)) return r; return Object.assign({}, r, { date: x.a2 + s(r.date).slice(10), endDateSch: x.b2 || r.endDateSch || '', movedBy: by, movedAt: at, updatedAt: at }); }); });
  var me = map[dl.id], rec = { id: 'DL_' + Date.now().toString(36), rowId: dl.id, title: me.t, days: dl.n, unit: dl.unit, scope: dl.scope, reason: s(dl.why).slice(0, 300), by: by, at: at, moved: plan.length, from: me.a, to: me.a2 };
  patchJobNow(p, { schedDelays: arr(p.schedDelays).concat([rec]).slice(-100) }, 'schedule delay: ' + me.t + ' ' + (dl.n > 0 ? '+' : '') + dl.n + (dl.unit === 'cal' ? ' calendar' : ' work') + ' days');
  SB.undo = { id: rec.id, plan: plan, pid: String(p.id) };
  return rec;
}
function delayUndo(p){
  var u = SB.undo; if (!u || u.pid !== String(p.id)) return 0; var map = {}, n = 0; u.plan.forEach(function(x){ map[x.id] = x; });
  var at = nowIso(), by = myName();
  writeSched(function(list){ return list.map(function(r){ var x = r && map[r.id]; if (!x || !live(r) || d10(r.date) !== x.a2) return r; n++; return Object.assign({}, r, { date: x.a + s(r.date).slice(10), endDateSch: x.b || '', movedBy: by, movedAt: at, updatedAt: at }); }); });
  patchJobNow(p, { schedDelays: arr(p.schedDelays).map(function(d){ return d.id === u.id ? Object.assign({}, d, { undone: true, undoneAt: at, undoneBy: by }) : d; }) }, 'schedule delay undone');
  SB.undo = null; return n || u.plan.length;
}

/* ═════ 12. 📄 the schedule documents (super's + customer's) — one data set, two versions ═════ */
var SHOWN = W.__gcSrDocs = W.__gcSrDocs || {};
function residential(p){ return /resid|insur|home|house|single.?family/i.test([p.projectType, p.type, p.jobType, p.sector].map(s).join(' ')) && !/commercial|multi.?family|apartment/i.test(s(p.projectType)); }
function coId(p){ try { return s(W._gcCo && W._gcCo.ofJob ? W._gcCo.ofJob(p) : p.companyId) || 'construction'; } catch (e) { return 'construction'; } }
var LOGO_PATH = { construction: '/grayco-logo-wide.jpg', mitigation: '/img/grayco-mitigation-logo.png', environmental: '/img/grayco-environmental-logo.png' };
var LOGO_URI = {};
function coInfo(p){
  var id = coId(p); if (!LOGO_PATH[id]) id = 'construction';
  var c = {}; try { c = (W._gcCo && W._gcCo.get ? W._gcCo.get(id) : null) || {}; } catch (e) {}
  return { id: id, legal: s(c.legal) || { construction: 'GrayCo Construction Services, LLC', mitigation: 'GrayCo Mitigation, LLC', environmental: 'GrayCo Environmental, LLC' }[id], short: { construction: 'GrayCo Construction Services', mitigation: 'GrayCo Mitigation', environmental: 'GrayCo Environmental' }[id] };
}
/* the company logo as a data URI (so the PDF has it offline) */
function logoUri(id){
  if (LOGO_URI[id]) return Promise.resolve(LOGO_URI[id]);
  var fb = function(){ var x = ''; try { x = id === 'construction' ? s(W.GC_LOGO_PRINT) : ''; } catch (e) {} return /^data:image\//.test(x) ? x : ''; };
  return W.fetch(LOGO_PATH[id] || LOGO_PATH.construction).then(function(r){ if (!r.ok) throw new Error('logo ' + r.status); return r.blob(); }).then(function(b){
    return new Promise(function(res){ var fr = new FileReader(); fr.onload = function(){ res(String(fr.result || '')); }; fr.onerror = function(){ res(''); }; fr.readAsDataURL(b); });
  }).then(function(u){ u = /^data:image\//.test(u) ? u : fb(); if (u) LOGO_URI[id] = u; return u; }, function(){ return fb(); });
}
function fmtL(d){ var x = dt(d); return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][x.getMonth()] + ' ' + x.getDate(); }
function fmtY(d){ return d10(d) ? fmtL(d) + ', ' + d.slice(0, 4) : '—'; }
function workDays(a, b){ var n = 0; for (var x = dt(a), e = dt(b || a); x <= e; x.setDate(x.getDate() + 1)) { var g = x.getDay(); if (g && g < 6) n++; } return n; }
function cleanNote(t){ return s(t).replace(/^👷 Sub: [^·]+· ?/, '').replace(/Added in the job's Schedule tab( \(Job schedule\))?/, '').replace(/^[\s·]+|[\s·]+$/g, ''); }
/* the data both versions are made from */
function docData(p){
  var R = withPhases(jobRows(p.id).map(rowOf)), live2 = R.filter(function(r){ return !r.tent; });
  var all = R.map(function(r){
    var m = /^s:([^:]*):(.+)$/.exec(r.w), u = /^u:(.+)$/.exec(r.w), sb = m ? subRec(m[1], m[2]) : null, k = keyKind(r.t);
    var trade = sb ? s(sb.trade || (Array.isArray(sb.trades) ? sb.trades[0] : '')) : '', b = r.b && r.b > r.a ? r.b : r.a;
    return { t: r.t, a: r.a, b: b, days: workDays(r.a, b), kind: k === 'inspection' ? 'insp' : (k ? 'key' : ''), phase: r.phase, tent: r.tent, note: cleanNote(r.note),
      who: m ? (trade || 'Sub') : u ? 'GrayCo crew' : '', whoSub: m ? m[2] : u ? u[1] : '', hol: k === 'inspection' ? holidayNear(r.a) : '' };
  });
  var key = function(L, rx){ return L.filter(function(r){ return rx.test(r.t); }); };
  var span = function(L){ var a = L.map(function(r){ return r.a; }).sort()[0] || '', b = L.map(function(r){ return r.b; }).sort().pop() || ''; return { a: a, b: b }; };
  return { p: p, all: all, firm: all.filter(function(r){ return !r.tent; }), key: key, span: span, delays: delaysOf(p), n: live2.length };
}
var DOC_CSS = '*{box-sizing:border-box}body{font-family:Inter,"Segoe UI",Helvetica,Arial,sans-serif;color:#2b2f33;font-size:9.6px;margin:0;background:#fff}' +
  '.pg{width:100%}header{display:grid;grid-template-columns:150px 1fr auto;align-items:center;gap:22px;padding-bottom:12px;border-bottom:1px solid #d9dcdf}header img{max-height:46px;max-width:150px}' +
  '.t1{font-size:8.5px;letter-spacing:2.2px;text-transform:uppercase;color:#8a9097;margin-bottom:3px}.t2{font-size:17px;font-weight:600;letter-spacing:-.2px}.t3{color:#6b7178;margin-top:2px}' +
  '.meta{text-align:right;color:#6b7178;line-height:1.55;font-size:9px}.meta b{color:#2b2f33;font-weight:600}' +
  '.facts{display:flex;flex-wrap:wrap;gap:12px 34px;padding:12px 0 14px}.facts div{font-size:8.5px;color:#8a9097;text-transform:uppercase;letter-spacing:1.2px}.facts b{display:block;color:#2b2f33;font-size:12.5px;font-weight:600;letter-spacing:0;text-transform:none;margin-top:2px}' +
  'table{width:100%;border-collapse:collapse;table-layout:fixed}th{font-weight:500;color:#8a9097;font-size:8px;text-transform:uppercase;letter-spacing:1.1px;text-align:left;padding:0 6px 5px;border-bottom:1px solid #2b2f33}' +
  'td{padding:3.6px 6px;border-bottom:1px solid #eef0f2;vertical-align:top;white-space:nowrap}tr{page-break-inside:avoid}td.n{text-align:right;color:#6b7178}td.act{white-space:normal}td.who{color:#4b5157;white-space:normal}' +
  '.sub{color:#9aa0a6;font-size:8.4px}.note{color:#9a7a1c;font-size:8.4px;margin-top:1px;padding-left:13px}.hol{color:#9b3b30;font-size:8.4px;margin-top:1px;padding-left:13px}.tn{color:#8a9097;font-size:8px;margin-left:4px}' +
  'tr.ph td{padding:9px 6px 3px;font-size:8.2px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;color:#a07c12;border-bottom:1px solid #e6e1d2}' +
  '.m{display:inline-block;width:13px;font-size:8px}.m.key{color:#b8901a}.m.insp{color:#9b3b30}' +
  '.mh{position:relative;height:11px;overflow:hidden}.mh span{position:absolute;top:0;font-size:8px;letter-spacing:1px;text-transform:uppercase;color:#8a9097;border-left:1px solid #c9cdd1;padding-left:4px;white-space:nowrap;overflow:hidden}' +
  'td.g{padding-top:6px}.tl{position:relative;height:7px}.tl i{position:absolute;top:-6px;bottom:-6px;border-left:1px solid #f1f2f4}' +
  '.b{position:absolute;top:1px;height:5px;background:#5f6870;border-radius:3px}.b.k{background:#d8c690;height:3px;top:2px}' +
  '.dia{position:absolute;top:-1px;width:8px;height:8px;transform:rotate(45deg);background:#b8901a;z-index:1}.dia.insp{background:#9b3b30;border-radius:50%;transform:none}' +
  '.legend{display:flex;flex-wrap:wrap;gap:16px;color:#8a9097;font-size:8.2px;margin-top:9px}.legend span{display:inline-flex;align-items:center;gap:5px}.lb{display:inline-block;width:16px;height:5px;background:#5f6870;border-radius:3px}' +
  '.upd{margin-top:10px;padding-top:8px;border-top:1px solid #d9dcdf;color:#4b5157;line-height:1.5}.upd b{font-weight:600;color:#2b2f33}.upd div{margin-top:2px}' +
  'footer{margin-top:8px;display:flex;justify-content:space-between;color:#a2a8ae;font-size:8px}';
function docHtml(p, kind, logo){
  var sup = kind === 'super', X = docData(p), L = (sup ? X.all : X.firm).slice().sort(function(a, b){ return (PHASES.indexOf(a.phase) - PHASES.indexOf(b.phase)) || (a.a < b.a ? -1 : a.a > b.a ? 1 : 0); }), co = coInfo(p), showWho = sup || !residential(p);
  var sp = X.span(L), today = isoOf(new Date());
  var startR = X.key(L, K_START)[0], subR = X.key(L, /substantial|\bcomplet/i).slice(-1)[0], closeR = X.key(L, /close.?out|final complet|walk.?through|turn.?over|occupancy/i).slice(-1)[0];
  var insp = L.filter(function(r){ return r.kind === 'insp'; }), D0 = X.delays;
  var S0 = sp.a ? dt(sp.a) : new Date(); S0.setDate(S0.getDate() - ((S0.getDay() + 6) % 7));   /* the Monday of the first week */
  var E0 = sp.b ? dt(sp.b) : plus(S0, 27), T = Math.max(7, Math.round((E0 - S0) / 864e5) + 1), pc = function(d){ return (dt(d) - S0) / 864e5 / T * 100; };
  var grid = ''; for (var x = new Date(S0.getTime()), wk = 0; x <= E0 && wk < 160; x.setDate(x.getDate() + 7), wk++) grid += '<i style="left:' + ((x - S0) / 864e5 / T * 100).toFixed(2) + '%"></i>';
  var months = '', mx = new Date(S0.getFullYear(), S0.getMonth(), 1, 12);
  while (mx <= E0) { var ms = mx < S0 ? S0 : mx, me = new Date(mx.getFullYear(), mx.getMonth() + 1, 0, 12); if (me > E0) me = E0; var l = pc(isoOf(ms)), w = pc(isoOf(me)) - l + 100 / T; months += '<span style="left:' + l.toFixed(2) + '%;width:' + w.toFixed(2) + '%">' + (w > 9 ? mx.toLocaleDateString('en-US', { month: 'long' }) : mx.toLocaleDateString('en-US', { month: 'short' })) + '</span>'; mx = new Date(mx.getFullYear(), mx.getMonth() + 1, 1, 12); }
  var bar = function(r){ var l = pc(r.a), w = pc(r.b) - l + 100 / T;
    if (r.kind) return '<div class="tl">' + grid + '<span class="dia ' + (r.kind === 'insp' ? 'insp' : '') + '" style="left:calc(' + (l + (r.a === r.b ? 50 / T : 0)).toFixed(2) + '% - 4px)"></span>' + (r.a !== r.b ? '<span class="b k" style="left:' + l.toFixed(2) + '%;width:' + w.toFixed(2) + '%"></span>' : '') + '</div>';
    return '<div class="tl">' + grid + '<span class="b" style="left:' + l.toFixed(2) + '%;width:' + w.toFixed(2) + '%"></span></div>'; };
  var rows = '', cur = '', cols = showWho ? 5 : 4;
  L.forEach(function(r){
    if (r.phase !== cur) { cur = r.phase; rows += '<tr class="ph"><td colspan="' + cols + '">' + esc(cur) + '</td><td></td></tr>'; }
    var mark = r.kind === 'key' ? '<span class="m key">◆</span>' : r.kind === 'insp' ? '<span class="m insp">●</span>' : '<span class="m"></span>';
    var who = sup ? esc(r.who) + (r.whoSub && r.who !== r.whoSub ? '<div class="sub">' + esc(r.whoSub) + '</div>' : '') : esc(r.who === 'GrayCo crew' ? co.short.replace(/ Services$/, '') : (r.whoSub && r.who !== 'GrayCo crew' ? r.whoSub : r.who));
    var notes = (sup && r.note ? '<div class="note">' + esc(r.note) + '</div>' : '') + (r.hol ? '<div class="hol">' + esc(sup ? HOL_NOTE(r.hol) : HOL_CUST) + '</div>' : '');
    rows += '<tr data-kind="' + r.kind + '"><td class="act">' + mark + esc(r.t) + (sup && r.tent ? '<span class="tn">(tentative)</span>' : '') + notes + '</td><td>' + fmtL(r.a) + '</td><td>' + (r.a === r.b ? '' : fmtL(r.b)) + '</td><td class="n">' + r.days + '</td>' + (showWho ? '<td class="who">' + who + '</td>' : '') + '<td class="g">' + bar(r) + '</td></tr>';
  });
  if (!L.length) rows = '<tr><td colspan="' + (cols + 1) + '" style="padding:14px 6px;color:#8a9097">Nothing is on this job\'s schedule yet.</td></tr>';
  var dur = sp.a ? workDays(sp.a, sp.b) : 0;
  var hn = []; insp.forEach(function(r){ if (r.hol) r.hol.split(' / ').forEach(function(h){ if (hn.indexOf(h) < 0) hn.push(h); }); });
  var hs = hn.length ? hn : (sp.a && insp.length ? holidaysIn(sp.a, sp.b) : []);
  var upd = '';
  if (sup) upd += '<div><b>Delays.</b> ' + (D0.n ? D0.list.map(function(d){ return esc(fmtL(d10(d.at) || today)) + ' — ' + esc(d.title) + ' moved ' + (d.days > 0 ? '+' : '') + d.days + (d.unit === 'cal' ? ' calendar' : ' work') + ' day' + (Math.abs(d.days) === 1 ? '' : 's') + (d.scope === 'after' ? ' (with everything after it)' : '') + (s(d.reason) ? '; ' + esc(d.reason) : '') + '. Logged by ' + esc(d.by) + '.'; }).join(' ') : 'None logged.') + '</div>';
  else upd += '<div><b>Schedule updates.</b> ' + (D0.n ? D0.n + ' schedule change' + (D0.n === 1 ? '' : 's') + ' so far (' + (D0.days >= 0 ? '+' : '') + D0.days + ' day' + (Math.abs(D0.days) === 1 ? '' : 's') + ' in all).' : 'No delays so far.') + (subR ? ' Substantial completion is currently ' + esc(fmtY(subR.a)) + '.' : '') + '</div>';
  if (hs.length) upd += '<div>' + (sup ? '<b>Holidays.</b> ' + esc(HOL_NOTE(hs.join(', '))) : '<b>Holidays.</b> Holiday period (' + esc(hs.join(', ')) + ') — inspection dates may shift.') + '</div>';
  var meta = sup ? '<b>Rev ' + (X.rev || 1) + '</b> · ' + esc(fmtY(today)) + (pmOf(p) ? '<br>PM: ' + esc(pmOf(p)) : '') + (s(p.superintendent || p.super || p.superName) ? '<br>Super: ' + esc(s(p.superintendent || p.super || p.superName)) : '')
    : 'Updated <b>' + esc(fmtY(today)) + '</b>' + (s(p.client || p.customer) ? '<br>Prepared for ' + esc(s(p.client || p.customer)) : '') + (pmOf(p) ? '<br>PM: ' + esc(pmOf(p)) : '');
  return '<div class="pg" data-sr-doc="' + kind + '"><header>' + (logo ? '<img data-gc-logo="1" alt="' + esc(co.short) + '" src="' + logo + '">' : '<b>' + esc(co.short) + '</b>') +
    '<div><div class="t1">' + (sup ? 'Superintendent’s schedule' : 'Project schedule') + '</div><div class="t2">' + esc(s(p.name)) + '</div><div class="t3">' + esc(s(p.address || p.jobAddress)) + '</div></div><div class="meta">' + meta + '</div></header>' +
    '<div class="facts"><div>Start<b>' + esc(fmtY(startR ? startR.a : sp.a)) + '</b></div><div>Substantial completion<b>' + esc(fmtY(subR ? subR.a : sp.b)) + '</b></div><div>Closeout<b>' + esc(closeR ? fmtY(closeR.b) : '—') + '</b></div><div>Duration<b>' + dur + ' work days</b></div><div>Inspections<b>' + insp.length + '</b></div>' + (sup ? '<div>Delays<b>' + (D0.n ? D0.n + ' · ' + (D0.days >= 0 ? '+' : '') + D0.days + ' days' : 'none') + '</b></div>' : '') + '</div>' +
    '<table><colgroup><col style="width:' + (showWho ? 24 : 30) + '%"><col style="width:6.5%"><col style="width:6.5%"><col style="width:5%">' + (showWho ? '<col style="width:' + (sup ? 17 : 15) + '%">' : '') + '<col></colgroup>' +
    '<thead><tr><th>Activity</th><th>Start</th><th>Finish</th><th style="text-align:right">Days</th>' + (showWho ? '<th>Crew / sub</th>' : '') + '<th><div class="mh">' + months + '</div></th></tr></thead><tbody>' + rows + '</tbody></table>' +
    '<div class="legend"><span><span class="m key">◆</span>Key date</span><span><span class="m insp">●</span>Inspection</span><span><span class="lb"></span>Work</span><span>Days = work days, Mon–Fri</span></div>' +
    '<div class="upd">' + upd + '</div>' +
    '<footer><span>' + (sup ? 'Internal — not for customers' : 'Dates can change with weather, inspections and deliveries. Your project manager keeps this current on your portal.') + '</span><span>' + esc(co.short) + '</span></footer></div>';
}
function docPage(p, kind, logo){ return '<!doctype html><html><head><meta charset="utf-8"><title>' + esc((kind === 'super' ? 'Super’s Schedule — ' : 'Project Schedule — ') + s(p.name)) + '</title><style>@page{size:Letter landscape;margin:.5in .5in .45in}' + DOC_CSS + '</style></head><body>' + docHtml(p, kind, logo) + '</body></html>'; }
var DOCS_MINE = null;   /* the list as this patch last wrote it (the page's copies follow a moment later) */
function docsOf(pid){ var all = DOCS_MINE || arr(W._gcProjectDocs || crm().projectDocs); return all.filter(function(d){ return String(d.pid || d.projectId) === String(pid) && d.deleted !== true && s(d.schedDoc); }); }
function loadH2P(){
  if (W.html2pdf) return Promise.resolve(true);
  return new Promise(function(res){ var x = D.createElement('script'); x.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js'; x.onload = function(){ res(!!W.html2pdf); }; x.onerror = function(){ res(false); }; D.head.appendChild(x); later(function(){ res(!!W.html2pdf); }, 20000); });
}
/* the CRM's PDF path (html2pdf, as the proposals / estimates use) — landscape Letter */
function pdfOf(p, kind, logo){
  return loadH2P().then(function(ok){
    if (!ok) return null;
    var holder = D.createElement('div'); holder.className = 'gc-srdoc-h'; holder.style.cssText = 'position:fixed;left:-99999px;top:0;width:960px;background:#fff';
    var inner = '<style>' + DOC_CSS.replace(/(^|\})\s*([^{}]+)\{/g, function(m, b, sel){ return b + sel.split(',').map(function(x){ x = x.trim(); return x === 'body' ? '.gc-srdoc-h' : '.gc-srdoc-h ' + x; }).join(',') + '{'; }) + '</style>' + docHtml(p, kind, logo);
    holder.innerHTML = inner; D.body.appendChild(holder);
    return W.html2pdf().set({ margin: [0.5, 0.5, 0.45, 0.5], image: { type: 'jpeg', quality: 0.95 }, html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' }, pagebreak: { mode: ['css', 'legacy'], avoid: ['tr'] }, jsPDF: { unit: 'in', format: 'letter', orientation: 'landscape' } })
      .from(holder).toPdf().get('pdf').then(function(pdf){ holder.remove(); return pdf.output('blob'); }, function(e){ holder.remove(); warn(e); return null; });
  });
}
function writeDocs(fn){
  var go = function(all){
    var next = fn(Array.isArray(all) ? all.slice() : arr(W._gcProjectDocs || crm().projectDocs).slice()); DOCS_MINE = next;
    try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {}
    try { if (W.idbSet) W.idbSet('projectDocs', next); } catch (e) {}
    try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ return fn(Array.isArray(prev) ? prev.slice() : next); }); } catch (e) {}
    try { if (W._crm) W._crm.projectDocs = next; } catch (e) {}
    try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {}
    later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
    return next;
  };
  return Promise.resolve(W.idbGet ? W.idbGet('projectDocs') : null).then(go, function(){ return go(null); });
}
/* make one version: kind 'super' (🔒 CRM only) | 'cust' (share: 'crm' | 'portal' | 'tell') */
function makeDoc(pid, kind, share, how){
  var p = proj(pid); if (!p || !canUse()) return Promise.resolve({ ok: false, error: 'Not allowed.' });
  var co = coInfo(p), at = nowIso(), by = myName();
  return Promise.resolve(W.idbGet ? W.idbGet('projectDocs') : null).then(null, function(){ return null; }).then(function(disk){
  if (Array.isArray(disk) && (!DOCS_MINE || disk.length >= DOCS_MINE.length)) DOCS_MINE = disk;
  var old = docsOf(pid).filter(function(d){ return d.schedDoc === kind; }), rev = old.length + 1;
  if (kind === 'cust') { var bw = ''; try { bw = W._gcDocShare ? W._gcDocShare.block({ name: 'Customer schedule' }) : ''; } catch (e) {} if (bw) share = 'crm'; }
  return logoUri(co.id).then(function(logo){
    var X = docData(p); X.rev = rev;
    var html = docPage(p, kind === 'super' ? 'super' : 'cust', logo);
    return pdfOf(p, kind === 'super' ? 'super' : 'cust', logo).then(function(blob){
      var base = (kind === 'super' ? 'Super\'s Schedule' : 'Customer Schedule') + ' - ' + s(p.name).replace(/[\\/:*?"<>|]/g, '-').slice(0, 70) + ' - Rev ' + rev;
      var isPdf = !!blob, name = base + (isPdf ? '.pdf' : '.html'), type = isPdf ? 'application/pdf' : 'text/html';
      if (!blob) blob = new Blob([html], { type: 'text/html' });
      if (typeof W._gcStoreFile !== 'function') return { ok: false, error: 'File storage is not ready — reload and try again.' };
      return Promise.resolve(W._gcStoreFile(new File([blob], name, { type: type }), { kind: 'doc', pid: String(pid), name: name })).then(function(meta){
        if (!meta || !meta.ref) return { ok: false, error: 'The file could not be saved — try again.' };
        var id = 'SRDOC_' + kind + '_' + Date.now().toString(36), sh = kind === 'super' ? 'crm' : (share === 'tell' || share === 'portal' ? share : 'crm');
        var rec = { id: id, pid: String(pid), projectId: String(pid), name: name, cat: 'Schedules', type: type, size: meta.size || blob.size, ref: meta.ref, hash: meta.hash || '', uploaded: at.slice(0, 10), uploadedAt: at, by: by,
          source: 'schedread-doc', schedDoc: kind, schedRev: rev, company: co.id, noNotice: true, confirmed: true, savedAt: at, updatedAt: at,
          portalShare: sh !== 'crm', docShare: sh, docShareAt: at, docShareBy: by, portalHand: true };
        if (sh !== 'crm') { rec.portalLive = true; rec.portalLiveAt = at; rec.portalLiveBy = by; }
        if (kind === 'super') { rec.internal = true; rec.hideFromCustomer = true; rec.portalOffWhy = 'Super’s schedule — internal (crew, subs, notes, delay reasons); never on the customer portal'; }
        var C = W.GCDocSuper, olds = {}; old.forEach(function(d){ if (d.docArchived !== true) olds[d.id] = 1; });
        return writeDocs(function(list){
          var out = list.map(function(d){ if (!d || !olds[d.id] || d.docArchived === true) return d; var a = C && C.archive ? C.archive(d, { at: at, by: by, to: id, toName: name }) : Object.assign({}, d, { docArchived: true, archivedAt: at, archivedBy: by, supersededBy: id, supersededByName: name }); a.portalShare = false; a.portalLive = false; return a; });
          return out.some(function(d){ return d && d.id === id; }) ? out : out.concat([rec]);
        }).then(function(){
          var url = ''; try { url = URL.createObjectURL(blob); } catch (e) {}
          var res = { ok: true, rec: rec, name: name, url: url, html: html, archived: Object.keys(olds).length, share: sh, pdf: isPdf };
          SHOWN[kind] = res;
          if (sh === 'tell' && W._gcDocShare && W._gcDocShare.notify) return W._gcDocShare.notify(String(pid), [rec], how || { email: true, text: false }, 'srdoc_' + id).then(function(r){ res.told = W._gcDocShare.sayResult(String(pid), r, 1); return res; });
          return res;
        });
      });
    });
  });
  }).catch(function(e){ warn(e); return { ok: false, error: s(e && e.message) || 'Something went wrong — try again.' }; });
}
function printDoc(kind){ var r = SHOWN[kind]; if (!r) return false; var w = W.open('', '_blank'); if (!w) return false; w.document.write(r.html.replace('</body>', '<script>setTimeout(function(){print()},400)<\/script></body>')); w.document.close(); return true; }

/* ═════ the panel ═════ */
function sbHost(){ var lb = [].slice.call(D.querySelectorAll('main label, #root label')).filter(function(l){ return /📥 Import Excel\/CSV/.test(l.textContent) && l.querySelector('input[type=file]'); })[0]; return lb ? lb.parentNode : null; }
function previewHtml(p){
  var dl = SB.dl; if (!dl) return '';
  var plan = delayPlan(p.id, dl.id, dl.n, dl.unit, dl.scope);
  return '<div class="sbp" data-sbd-preview>' + (plan.length ? '<b>What moves (' + plan.length + '):</b>' + plan.map(function(x){ return '<div data-sbd-mv="' + esc(x.id) + '">' + (x.kind === 'inspection' ? '● ' : x.kind ? '◆ ' : '') + esc(x.t) + ': ' + esc(md(x.a)) + (x.b ? '–' + esc(md(x.b)) : '') + ' → <b>' + esc(md(x.a2)) + (x.b2 ? '–' + esc(md(x.b2)) : '') + '</b>' + (x.kind === 'inspection' && holidayNear(x.a2) ? ' <span class="hol">· ' + esc(HOL_NOTE(holidayNear(x.a2))) + '</span>' : '') + '</div>'; }).join('') : '<span class="mut">Pick how many days.</span>') + '</div>';
}
function delayHtml(p){
  var dl = SB.dl; if (!dl) return '';
  var r = SB.rows.filter(function(x){ return x.id === dl.id; })[0] || { t: '' };
  return '<div class="sbd" data-sb-dl><b>⏱ Delay / move — ' + esc(r.t) + '</b><div class="sbf" style="margin-top:6px">' +
    '<input type="number" data-sbd="n" value="' + esc(dl.n) + '" step="1" style="width:70px" title="Days (minus = earlier)"> ' +
    '<button type="button" data-sbd-unit="work" class="' + (dl.unit !== 'cal' ? 'on' : '') + '">Work days (Mon–Fri)</button><button type="button" data-sbd-unit="cal" class="' + (dl.unit === 'cal' ? 'on' : '') + '">Calendar days</button> ' +
    '<button type="button" data-sbd-scope="one" class="' + (dl.scope !== 'after' ? 'on' : '') + '">Move just this</button><button type="button" data-sbd-scope="after" class="' + (dl.scope === 'after' ? 'on' : '') + '">Move this and everything after it</button></div>' +
    '<div class="sbf" style="margin-top:6px"><input data-sbd="why" value="' + esc(dl.why) + '" placeholder="Reason (kept on the job — e.g. parts back-ordered)" style="flex:1 1 300px"></div>' + previewHtml(p) +
    '<div class="sbf" style="margin-top:6px"><button type="button" class="go" data-sbd-save>Save the move</button><button type="button" data-sbd-cancel>Cancel</button><span class="mut">Only this job’s entries move. Nobody is told.</span></div></div>';
}
function docsHtml(p){
  var cd = SHOWN.cust, sd = SHOWN.super, firmN = docData(p).n, DS = W._gcDocShare, tw = '';
  try { tw = DS && DS.tellWhy ? DS.tellWhy(String(p.id)) : ''; } catch (e) {}
  var h = '<div class="sbdoc" data-sb-docs><b>📄 Schedule documents</b> <button type="button" data-sb-doc="super"' + (SB.busy ? ' disabled' : '') + '>📄 Super’s schedule</button> <button type="button" data-sb-doc="cust"' + (SB.busy ? ' disabled' : '') + '>📄 Customer schedule</button>' +
    (SB.busy ? ' <span class="mut" data-sb-busy>Making the ' + (SB.busy === 'super' ? 'super’s' : 'customer') + ' schedule…</span>' : '');
  if (SB.pick === 'cust' && !SB.busy) {
    h += '<div class="sbf" data-sb-custpick style="margin-top:6px"><span class="mut">Who sees it:</span> ' + (DS && DS.pickHtml ? DS.pickHtml('sr-cust', SB.share, '', tw) : '') + (SB.share === 'tell' && DS && DS.howHtml ? DS.howHtml(SB.how || DS.howDefault([String(p.id)]), [String(p.id)]) : '') +
      ' <button type="button" class="go" data-sb-docgo>Make the customer schedule</button>' + (firmN ? '' : ' <span class="mut">(nothing firm on the schedule yet — tentative dates are left off)</span>') + '</div>';
  }
  [['super', sd], ['cust', cd]].forEach(function(x){ var r = x[1]; if (!r || !r.ok || r.rec.pid !== String(p.id)) return;
    h += '<div class="ok" data-sb-docdone="' + x[0] + '">✓ ' + esc(r.name) + ' saved to Files &amp; Docs — ' + (r.share === 'crm' ? '🔒 CRM only' + (x[0] === 'super' ? ' (you can still show it on the sub portal there)' : '') : r.share === 'tell' ? '📣 on the portal' : '👁 on the customer portal') + (r.archived ? ' · the older version was archived' : '') +
      ' <button type="button" data-sb-print="' + x[0] + '">🖨 Print</button> ' + (r.url ? '<a href="' + esc(r.url) + '" download="' + esc(r.name) + '" data-sb-dlnk="' + x[0] + '">⬇ Download</a>' : '') + (r.told ? '<div class="mut">' + esc(r.told) + '</div>' : '') + '</div>'; });
  return h + '</div>';
}
function sbRender(){
  var el = SB.el, p = proj(SB.pid); if (!el || !p) return;
  var firm = jobFirm(p), subs = jobSubs(p), oth = otherAll()[SB.pid], dtx = delaysText(p);
  var h = '<div class="sbh"><b>📅 Schedule for ' + esc(s(p.name)) + '</b>' + (dtx ? ' <span class="dly" data-sb-delays>' + esc(dtx) + '</span>' : '') + '<span class="mut"> — entries go straight on the Schedule; nobody is texted or e-mailed.</span></div>';
  h += '<div class="sbm"><button type="button" data-sb-mode="one" class="' + (SB.mode === 'one' ? 'on' : '') + '">➕ One entry</button> <button type="button" data-sb-mode="bulk" class="' + (SB.mode === 'bulk' ? 'on' : '') + '"' + (firm ? '' : ' disabled title="Only for approved or active jobs"') + '>🗂 Job schedule</button>' +
    (firm ? '' : ' <span class="mut" data-sb-gate>Only for approved or active jobs</span>') + ' <button type="button" data-sb-close class="x">✕</button></div>';
  if (SB.mode === 'one') {
    h += '<div class="sbf" data-sb-one><input data-sb1="t" placeholder="What (e.g. Dumpster delivery)" style="flex:2 1 200px"><input type="date" data-sb1="a" title="Date"><span class="mut">to</span><input type="date" data-sb1="b" title="End (optional)"><select data-sb1="w">' + whoOptions(p, '') + '</select><button type="button" class="go" data-sb-save1>Add to schedule</button></div>';
  } else if (SB.mode === 'bulk' && firm) {
    withPhases(SB.rows);
    h += '<div class="mut" style="margin:6px 0">' + (SB.pre && oth ? 'The job’s entries + ' + SB.pre + ' other activit' + (SB.pre === 1 ? 'y' : 'ies') + ' from 📄 ' + fl(oth, oth.file) + ' (new rows) — ' : 'The whole job schedule — ') + 'change any cell, ✕ to remove (archived, never purged), ＋ Row to add, then save. ⏱ moves a row (and, if you want, everything after it).</div>' +
      '<div class="sbw"><table class="sbt" data-sb-bulk><tr><th>Activity</th><th>Start</th><th>End</th><th>Who</th><th>Phase</th><th></th></tr>' + SB.rows.map(function(r, i){
        var hol = isInsp(r.t) && holidayNear(r.a);
        return '<tr data-sb-row="' + i + '"' + (r.id ? ' data-sb-id="' + esc(r.id) + '"' : ' data-sb-new') + '><td><input data-sbr="t" value="' + esc(r.t) + '" placeholder="Activity">' + (r.tent ? '<div class="mut">📋 tentative</div>' : '') + (hol ? '<div class="hol" data-sb-hol>' + esc(HOL_NOTE(hol)) + '</div>' : '') + '</td><td><input type="date" data-sbr="a" value="' + esc(r.a) + '"></td><td><input type="date" data-sbr="b" value="' + esc(r.b) + '"></td><td><select data-sbr="w">' + whoOptions(p, r.w) + '</select></td>' +
          '<td><select data-sbr="ph"><option value="">' + esc(r.auto) + ' (auto)</option>' + PHASES.map(function(x){ return '<option' + (r.ph === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></td>' +
          '<td style="white-space:nowrap">' + (r.id ? '<button type="button" data-sb-delay="' + i + '" title="Delay / move">⏱</button> ' : '') + '<button type="button" class="x" data-sb-del="' + i + '" title="Remove the row">✕</button></td></tr>'; }).join('') +
      '</table></div>' + delayHtml(p) + '<div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap"><button type="button" data-sb-addrow>＋ Row</button>' + (oth && oth.items.length ? '<button type="button" data-sb-pre>↺ Reload (+ ' + oth.items.length + ' from the paper)</button>' : '') + '<button type="button" class="go" data-sb-saveall>Save the job schedule</button>' + (SB.removed.length ? '<span class="mut">' + SB.removed.length + ' to archive on save</span>' : '') + '</div>';
  }
  if (SB.msg) h += '<div class="ok" data-sb-msg>' + esc(SB.msg) + (SB.undo && SB.undo.pid === SB.pid ? ' <button type="button" data-sb-undo>↩ Undo</button>' : '') + '</div>';
  var sug = jobRows(p.id).filter(function(r){ return r.source === 'autokey' && r.suggested === true; });
  if (sug.length) h += '<div class="sbsug" data-sb-sugg>' + sug.map(function(r){ return '<div class="mut">💡 ' + esc(s(r.title)) + ' — ' + esc(md(r.date)) + ' · for ' + esc(s(r.assignee) || 'the PM') + ' · Suggested — not required <button type="button" data-sb-dismiss="' + esc(r.id) + '">✖ Dismiss</button></div>'; }).join('') + '</div>';
  h += docsHtml(p);
  h += '<div class="sbs" data-sb-subs><b>👷 Subs on this job</b> ' + (subs.length ? subs.map(function(x){ return '<span class="chip">' + esc(x.name) + (x.trade ? ' · ' + esc(x.trade) : '') + '</span>'; }).join(' ') : '<span class="mut">none yet</span>') +
    ' <select data-sb-subpick><option value="">＋ Add sub…</option>' + approvedSubs().filter(function(x){ return !subs.some(function(y){ return low(y.name) === low(x.name); }); }).map(function(x){ return '<option value="' + esc(x.id + '|' + x.name + '|' + x.trade) + '">' + esc(x.name) + (x.trade ? ' — ' + esc(x.trade) : '') + '</option>'; }).join('') + '</select></div>';
  el.innerHTML = h;
}
function sbReadRows(){ if (!SB.el) return; [].slice.call(SB.el.querySelectorAll('[data-sb-row]')).forEach(function(tr){ var i = +tr.getAttribute('data-sb-row'), r = SB.rows[i]; if (!r) return; var q = function(k){ var x = tr.querySelector('[data-sbr="' + k + '"]'); return x ? x.value : ''; }; r.t = s(q('t')); r.a = q('a'); r.b = q('b'); r.w = q('w'); r.ph = q('ph'); }); }
function sbReadDl(){ if (!SB.el || !SB.dl) return; var n = SB.el.querySelector('[data-sbd="n"]'), w = SB.el.querySelector('[data-sbd="why"]'); if (n) SB.dl.n = Math.max(-120, Math.min(365, Math.round(+n.value || 0))); if (w) SB.dl.why = w.value; }
/* save the whole table: edits to the job's entries, new rows, removed entries archived */
function sbSaveAll(p){
  sbReadRows();
  var by = myName(), at = nowIso(), upd = {}, adds = [], skip = 0, rm = {};
  SB.removed.forEach(function(id){ rm[id] = 1; });
  SB.rows.forEach(function(r){
    var ok = r.t && d10(r.a);
    if (!r.id) { if (ok) adds.push(entryOf(p, r.t, r.a, r.b, r.w, by, at, 'bulk', r.ph)); else if (r.t || r.a) skip++; return; }
    if (!ok) { skip++; return; }
    var o = r.orig || {}; if (r.t !== o.t || r.a !== o.a || r.b !== o.b || r.w !== o.w || r.ph !== o.ph) upd[r.id] = r;
  });
  var nU = Object.keys(upd).length, nR = Object.keys(rm).length;
  if (!adds.length && !nU && !nR) { SB.msg = skip ? 'Each row needs an activity and a start date.' : 'Nothing changed.'; return; }
  writeSched(function(list){
    return list.map(function(x){
      if (!x || !x.id || pidOf(x) !== String(p.id) || !live(x)) return x;
      if (rm[x.id]) { var why = 'Removed in the job schedule'; return Object.assign({}, x, { desc: arcDesc(x, why), archived: true, deleted: true, archivedAt: at, archivedBy: by, archiveWhy: why + ' · ' + at.slice(0, 10), updatedAt: at }); }
      var r = upd[x.id]; if (!r) return x;
      var y = Object.assign({}, x, { title: r.t.slice(0, 120), date: r.a + (r.a === d10(x.date) ? s(x.date).slice(10) : ''), endDateSch: r.b && r.b > r.a ? r.b : '', editedBy: by, editedAt: at, updatedAt: at });
      if (x.desc != null || x.source === 'schedread' || x.source === 'schedbuild') y.desc = y.title;
      if (r.ph !== (r.orig || {}).ph) { if (r.ph) y.schedPhase = r.ph; else delete y.schedPhase; }
      if (r.w !== (r.orig || {}).w) {
        var m = /^s:([^:]*):(.+)$/.exec(r.w), u = /^u:(.+)$/.exec(r.w), o = /^s:/.test((r.orig || {}).w || '') && !s(x.schedSubName);
        if (o) { y.vendor = ''; y.subId = ''; }   /* only clears — a sub is never assigned (and texted) from here */
        if (m) { y.schedSubId = m[1]; y.schedSubName = m[2]; if (s(x.assignee) && /^u:/.test((r.orig || {}).w || '')) y.assignee = ''; }
        else { delete y.schedSubId; delete y.schedSubName; y.assignee = u ? u[1] : ''; }
      }
      return y;
    }).concat(adds);
  });
  if (SB.pre) { var oa = otherAll(); if (oa[SB.pid]) { oa[SB.pid].used = true; otherSave(oa); } }
  SB.msg = '✓ Job schedule saved: ' + [adds.length ? adds.length + ' new row' + (adds.length === 1 ? '' : 's') : '', nU ? nU + ' changed' : '', nR ? nR + ' removed (archived)' : ''].filter(Boolean).join(', ') + (skip ? ' (' + skip + ' without an activity or start date left out)' : '') + '.';
  SB.undo = null; sbLoad(p);
}
function sbClick(e){
  var b = e.target.closest ? e.target.closest('button') : null; if (!b || !SB.el || !SB.el.contains(b)) return;
  var p = proj(SB.pid); if (!p || !canUse()) return;
  var by = myName(), at = nowIso();
  if (b.hasAttribute('data-sb-close')) { SB.el.style.display = 'none'; SB.mode = ''; return; }
  if (b.hasAttribute('data-sb-mode')) { var m = b.getAttribute('data-sb-mode'); if (m === 'bulk' && !jobFirm(p)) return; SB.mode = m; SB.msg = ''; if (m === 'bulk') sbLoad(p); sbRender(); return; }
  if (b.hasAttribute('data-sb-save1')) {
    var q = function(k){ return SB.el.querySelector('[data-sb1="' + k + '"]').value; }, t1 = s(q('t')), a1 = q('a'), b1 = q('b');
    if (!t1 || !/^\d{4}-\d{2}-\d{2}$/.test(a1)) { SB.msg = 'Add what it is and its date.'; sbRender(); return; }
    addEntries([entryOf(p, t1, a1, b1, q('w'), by, at, 'one')]); var hl = isInsp(t1) && holidayNear(a1);
    SB.msg = '✓ Added “' + t1 + '” on ' + md(a1) + '.' + (hl ? ' ' + HOL_NOTE(hl) : ''); SB.undo = null; sbRender(); return;
  }
  if (b.hasAttribute('data-sb-addrow')) { sbReadRows(); SB.rows.push({ id: '', t: '', a: '', b: '', w: '', ph: '' }); sbRender(); return; }
  if (b.hasAttribute('data-sb-del')) { sbReadRows(); var gone = SB.rows.splice(+b.getAttribute('data-sb-del'), 1)[0]; if (gone && gone.id) SB.removed.push(gone.id); if (SB.dl && gone && SB.dl.id === gone.id) SB.dl = null; sbRender(); return; }
  if (b.hasAttribute('data-sb-pre')) { var oa = otherAll(); if (oa[SB.pid]) { oa[SB.pid].used = false; otherSave(oa); } sbLoad(p); sbRender(); return; }
  if (b.hasAttribute('data-sb-saveall')) { if (!jobFirm(p)) return; sbSaveAll(p); sbRender(); return; }
  if (b.hasAttribute('data-sb-delay')) { sbReadRows(); var r = SB.rows[+b.getAttribute('data-sb-delay')]; if (r && r.id) SB.dl = { id: r.id, n: 1, unit: 'work', scope: 'one', why: '' }; sbRender(); return; }
  if (b.hasAttribute('data-sbd-unit')) { sbReadRows(); sbReadDl(); SB.dl.unit = b.getAttribute('data-sbd-unit'); sbRender(); return; }
  if (b.hasAttribute('data-sbd-scope')) { sbReadRows(); sbReadDl(); SB.dl.scope = b.getAttribute('data-sbd-scope'); sbRender(); return; }
  if (b.hasAttribute('data-sbd-cancel')) { sbReadRows(); SB.dl = null; sbRender(); return; }
  if (b.hasAttribute('data-sbd-save')) {
    sbReadDl(); var dl = SB.dl; if (!dl || !dl.n) { SB.msg = 'Pick how many days.'; sbRender(); return; }
    var rec = delaySave(p, dl); SB.dl = null;
    SB.msg = rec ? '✓ ' + rec.title + ' moved ' + (rec.days > 0 ? '+' : '') + rec.days + (rec.unit === 'cal' ? ' calendar' : ' work') + ' day' + (Math.abs(rec.days) === 1 ? '' : 's') + (rec.moved > 1 ? ' with ' + (rec.moved - 1) + ' entr' + (rec.moved === 2 ? 'y' : 'ies') + ' after it' : '') + ' — logged on the job. Nobody was told.' : 'Nothing to move.';
    sbLoad(p); sbRender(); paintBuilder(); return;
  }
  if (b.hasAttribute('data-sb-undo')) { var n = delayUndo(p); SB.msg = '↩ Undone — ' + n + ' entr' + (n === 1 ? 'y' : 'ies') + ' back where they were.'; if (SB.mode === 'bulk') sbLoad(p); sbRender(); paintBuilder(); return; }
  if (b.hasAttribute('data-gcsh-v') && b.closest('[data-sb-custpick]')) { SB.share = b.getAttribute('data-gcsh-v'); sbRender(); return; }
  if (b.hasAttribute('data-sb-doc')) {
    var k = b.getAttribute('data-sb-doc');
    if (k === 'cust') { SB.pick = SB.pick === 'cust' ? '' : 'cust'; if (!SB.share) SB.share = 'portal'; sbRender(); return; }
    return docGo(p, 'super');
  }
  if (b.hasAttribute('data-sb-docgo')) { var hw = null; try { var DS = W._gcDocShare; if (SB.share === 'tell' && DS) { hw = DS.readHow(SB.el, SB.how || DS.howDefault([String(p.id)])); SB.how = hw; } } catch (x) {} return docGo(p, 'cust', SB.share, hw); }
  if (b.hasAttribute('data-sb-dismiss')) { akDismiss(b.getAttribute('data-sb-dismiss')); SB.msg = '✓ Dismissed (archived — kept).'; if (SB.mode === 'bulk') sbLoad(p); sbRender(); return; }
  if (b.hasAttribute('data-sb-print')) { printDoc(b.getAttribute('data-sb-print')); return; }
}
function docGo(p, kind, share, how){
  sbReadRows(); SB.busy = kind; SB.pick = ''; sbRender();
  return makeDoc(String(p.id), kind, share, how).then(function(r){ SB.busy = ''; if (!r.ok) SB.msg = '📄 Not saved — ' + r.error; else SB.msg = ''; SHOWN.last = r; sbRender(); return r; });
}
function sbInput(e){ var t = e.target; if (!SB.el || !SB.dl || !t || !t.hasAttribute || !t.hasAttribute('data-sbd')) return; sbReadDl(); var pv = SB.el.querySelector('[data-sbd-preview]'), p = proj(SB.pid); if (pv && p) pv.outerHTML = previewHtml(p); }
function sbChange(e){
  var sel = e.target; if (!SB.el || !sel || !sel.hasAttribute || !sel.hasAttribute('data-sb-subpick') || !sel.value) return;
  var p = proj(SB.pid); if (!p || !canUse()) return;
  sbReadRows();
  var parts = sel.value.split('|'), ls0 = SB.subsLocal && SB.subsLocal[String(p.id)], list = arr(ls0 && ls0.length > arr(p.schedSubs).length ? ls0 : p.schedSubs).concat([{ id: parts[0], name: parts[1], trade: parts[2] || '', addedBy: myName(), addedAt: nowIso() }]);
  patchJobNow(p, { schedSubs: list }, 'sub added to the job schedule');
  SB.subsLocal = SB.subsLocal || {}; SB.subsLocal[String(p.id)] = list;
  SB.msg = '✓ ' + parts[1] + ' added to the subs on this job (not told — nothing is sent).'; sbRender();
}
function paintBuilder(){
  var op = W._gcOpenProject, pid = op && op.id ? String(op.id) : '', host = pid && canUse() ? sbHost() : null;
  var btn = D.getElementById('gc-sb-add'), chip = D.getElementById('gc-sb-delays');
  if (!host) { if (btn) btn.remove(); if (chip) chip.remove(); if (SB.el && SB.el.parentNode) SB.el.parentNode.removeChild(SB.el); return; }
  css();
  if (SB.pid !== pid) { SB.pid = pid; SB.mode = ''; SB.rows = []; SB.msg = ''; SB.dl = null; SB.undo = null; SB.pick = ''; SB.share = 'portal'; if (SB.el) { SB.el.remove(); SB.el = null; } }
  if (!btn || btn.parentNode !== host) {
    if (btn) btn.remove();
    btn = D.createElement('button'); btn.type = 'button'; btn.id = 'gc-sb-add'; btn.className = 'gc-sr-btn gc-sb-main'; btn.setAttribute('data-gc-keep', '1'); btn.textContent = '＋ Add to schedule';
    btn.onclick = function(){ if (!SB.el) return; SB.el.style.display = SB.el.style.display === 'none' ? '' : 'none'; if (SB.el.style.display !== 'none') { if (!SB.mode) SB.mode = 'one'; sbRender(); } };
    host.insertBefore(btn, host.firstChild);
  }
  var dtx = delaysText(proj(pid));
  if (dtx) { if (!chip) { chip = D.createElement('span'); chip.id = 'gc-sb-delays'; chip.className = 'gc-sb-dchip'; chip.setAttribute('data-gc-keep', '1'); } if (chip.textContent !== dtx) chip.textContent = dtx; if (chip.previousSibling !== btn) btn.parentNode.insertBefore(chip, btn.nextSibling); }
  else if (chip) chip.remove();
  if (!SB.el) { SB.el = D.createElement('div'); SB.el.id = 'gc-sb-panel'; SB.el.setAttribute('data-gc-keep', '1'); SB.el.style.display = 'none'; SB.el.addEventListener('click', sbClick); SB.el.addEventListener('change', sbChange); SB.el.addEventListener('input', sbInput); sbRender(); }
  if (SB.el.previousElementSibling !== host) host.parentNode.insertBefore(SB.el, host.nextSibling);
}
/* ═════ 13. ⚙ key dates from the job itself (patch SCHEDREAD4 — owner 12/11: "I do want things auto into the schedule like start
   dates when job is made active and others") ═════
   Extends what is already there instead of a second system — what others already add is left to them:
     · Start — / Finish — bookends from the job's start / end date (the app's bookend sync, active / approved / in progress jobs;
       its match is the "Start — " / "Finish — " title, so the rows here use the same titles and it adopts them when the job goes active);
     · dated inspections in the inspection checklist → SCH_INS_ rows (AUT3);  · supplier orders with a delivery → ORD-SCH- rows (AUTO7).
   Added here, for approved / active / won jobs, only when the date is in the CRM (never invented), Active Company, on the job, the PM:
     job start (the job's start date for a won / awarded job the bookend skips; else the signed contract's start), substantial
     completion (when it differs from the end date), permit issued / expires (+ an FYI 30 days before), inspections on a permit row,
     the pre-construction meeting, the job's own material / PO deliveries (not the ones orders@ already put on), awarded subs' start
     dates, the punch list / final walkthrough, and an 11-month warranty walk (FYI) for a job with a completion date.
   One id per job + kind (AK_…) → never twice; a changed date moves the entry; an edit by a person makes it theirs (autoOwner 'user' —
   never updated again); job lost / deleted → these (and the bookends) are archived, never purged. Each says "⚙ Auto from <source>".
   Nobody is texted or e-mailed: a sub is kept as schedSubName (the sub texts read vendor / subId). */
function akDate(v){ var t = s(v && typeof v === 'object' ? (v.date || v.at || v.when) : v); return d10(t); }
function months(d, n){ var x = dt(d), day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() + n); var last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); x.setDate(Math.min(day, last)); return isoOf(x); }
function slug(v){ return low(v).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x'; }
function substantialOf(p){ return akDate(p.substantialCompletion || p.substantialCompletionDate || p.substantialAt || (p.contractFrom && (p.contractFrom.substantial || p.contractFrom.completion))); }
function bookendActive(p){ return /^(active|approved|in progress|in-progress)$/i.test(s(p.status)); }
/* what the job says, as { key, title, date, end, from, kind, sub, fyi } */
function akWanted(p, L){
  var out = [], nm = s(p.name) || 'Job', add = function(o){ if (d10(o.date)) out.push(o); };
  var hasBook = function(k){ return L.some(function(r){ return r && pidOf(r) === String(p.id) && live(r) && (r._autoBookend === k || (k === 'start' ? /^Start —/ : /^Finish —/).test(s(r.title))) && r.source !== 'autokey'; }); };
  var sd = akDate(p.startDate), ed = akDate(p.endDate);
  if (sd) { if (!bookendActive(p) && !hasBook('start')) add({ key: 'start', title: 'Start — ' + nm, date: sd, from: 'the job’s start date', kind: 'start' }); }
  else if (p.startDateOffer && akDate(p.startDateOffer)) add({ key: 'start', title: 'Start — ' + nm, date: akDate(p.startDateOffer), from: 'the signed contract' + (s(p.startDateOffer.file) ? ' (' + s(p.startDateOffer.file) + ')' : ''), kind: 'start' });
  if (ed && !bookendActive(p) && !hasBook('finish')) add({ key: 'finish', title: 'Finish — ' + nm, date: ed, from: 'the job’s end date', kind: 'finish' });
  var sub = substantialOf(p); if (sub && sub !== ed) add({ key: 'substantial', title: 'Substantial completion — ' + nm, date: sub, from: 'the contract', kind: 'finish' });
  arr(p.permits).forEach(function(pm, i){
    if (pm.archived === true || pm.deleted === true) return;
    var k = s(pm.id) || String(i), what = (s(pm.type) || 'Permit') + (s(pm.number) ? ' #' + s(pm.number) : '');
    if (akDate(pm.issued)) add({ key: 'permit-issued-' + k, title: 'Permit issued — ' + what, date: akDate(pm.issued), from: 'the permit record' });
    var ex = akDate(pm.expires || pm.expiration || pm.expiresAt);
    if (ex) { add({ key: 'permit-exp-' + k, title: 'Permit expires — ' + what, date: ex, from: 'the permit record', fyi: true }); add({ key: 'permit-exp30-' + k, title: '⚠ Permit expires in 30 days — ' + what, date: isoOf(plus(dt(ex), -30)), from: 'the permit record (30 days before it expires)', fyi: true }); }
    arr(pm.inspections).forEach(function(ins, j){ var dd = akDate(ins); if (!dd || ins.done === true) return; add({ key: 'permit-insp-' + k + '-' + (s(ins.id) || slug(ins.label || ins.name || j)), title: s(ins.label || ins.name || ins.type || 'Inspection') + (/inspect/i.test(s(ins.label || ins.name || ins.type)) ? '' : ' inspection') + ' — ' + what, date: dd, from: 'the permit record', kind: 'inspection' }); });
  });
  var pc = akDate(p.preconDate || p.preConDate || p.preconMeeting || p.precon || p.preConstructionMeeting); if (pc) add({ key: 'precon', title: 'Pre-construction meeting — ' + nm, date: pc, from: 'the job record' });
  var onOrd = {}; L.forEach(function(r){ if (r && s(r.fromOrder)) onOrd[s(r.fromOrder)] = 1; var m = /^ORD-SCH-(.+)$/.exec(s(r && r.id)); if (m) { onOrd[m[1]] = 1; onOrd['ORD-' + m[1]] = 1; } });
  arr(p.matOrders).concat(arr(p.pos), arr(p.purchaseOrders)).forEach(function(o, i){
    var dd = akDate(o.deliveryDate || o.delivery || o.needBy || o.eta); if (!dd || o.cancelled === true || o.deleted === true || onOrd[s(o.id)] || onOrd[s(o.orderId)]) return;
    add({ key: 'delivery-' + (s(o.id) || i), title: '🚚 Delivery — ' + (s(o.supplier || o.vendor) || 'materials') + (s(o.poNumber || o.po || o.orderNo) ? ' #' + s(o.poNumber || o.po || o.orderNo) : ''), date: dd, from: 'the PO / materials order' });
  });
  arr(p.subs).forEach(function(x, i){
    if (!/award|progress|signed|active/i.test(s(x.status))) return; var dd = akDate(x.startDate || x.start || x.agreementStart || (x.agreement && x.agreement.start)); if (!dd) return;
    var nmS = s(x.name || x.company); add({ key: 'sub-' + (s(x.subId || x.id) || slug(nmS)), title: (s(x.trade) || 'Sub') + ' start — ' + nmS, date: dd, from: 'the sub award' + (x.agreement ? ' / sub agreement' : ''), sub: { id: s(x.subId || x.id), name: nmS } });
  });
  var w = p.walkthrough && typeof p.walkthrough === 'object' && !p.walkthrough.removed ? p.walkthrough : null;
  var wd = akDate(p.walkthroughDate || p.finalWalkthroughDate || (w && (w.date || w.scheduledFor || w.when)));
  if (wd) add({ key: 'walkthrough', title: 'Final walkthrough — ' + nm, date: wd, from: 'the job record', kind: 'finish' });
  var pd = akDate(p.punchDate || p.punchListDate || (p.punchList && !Array.isArray(p.punchList) && p.punchList.date)); if (pd) add({ key: 'punch', title: 'Punch list — ' + nm, date: pd, from: 'the job record' });
  var cd = sub || akDate(p.completionDate || p.completedAt); if (cd) add({ key: 'warranty-walk', title: '11-month warranty walk (suggested) — ' + nm, date: months(cd, 11), from: (sub ? 'substantial completion' : 'the completion date') + ' + 11 months', fyi: true, suggested: true });
  return out;
}
function akId(p, k){ return 'AK_' + hash(String(p.id)) + '_' + k.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60); }
function akSnap(r){ return { t: s(r.title), d: d10(r.date), e: d10(r.endDateSch) }; }
function akUser(r){ var sn = r.autoSnap; return r.autoOwner === 'user' || (!!sn && (s(r.title) !== sn.t || d10(r.date) !== sn.d || d10(r.endDateSch) !== sn.e)); }
function akNotes(o, d){ var h = (o.kind === 'inspection' || isInsp(o.title)) ? holidayNear(d) : ''; return (o.suggested ? 'Suggested — not required · ' : '') + '⚙ Auto from ' + o.from + (o.fyi ? ' · FYI' : '') + (h ? ' · ' + HOL_NOTE(h) : ''); }
var AK_BOOT = 0, AK_SEEN = { p: null, s: null }, LS_MADE = 'gc_autokey_made', MADE = (function(){ try { return JSON.parse(localStorage.getItem(LS_MADE) || '{}') || {}; } catch (e) { return {}; } })();
function madeSave(){ try { localStorage.setItem(LS_MADE, JSON.stringify(MADE)); } catch (e) {} }
/* ✖ Dismiss (the suggested warranty walk, any ⚙ entry): archived, kept */
function akDismiss(id){ var at = nowIso(), by = myName(), n = 0; writeSched(function(list){ return list.map(function(r){ if (!r || r.id !== id || !live(r) || r.source !== 'autokey') return r; n++; var why = 'Dismissed by ' + by; return Object.assign({}, r, { desc: arcDesc(r, why), archived: true, deleted: true, archivedAt: at, archivedBy: by, archiveWhy: why + ' · ' + at.slice(0, 10), autoOwner: 'user', updatedAt: at }); }); }); return n; }
function autoKeyTick(force){
  if (!canUse()) return 0;
  if (!arr(crm().projects).length) return 0;
  if (!AK_BOOT) AK_BOOT = Date.now();
  if (!force && Date.now() - AK_BOOT < 12000) return 0;   /* the lists load one after another: the schedule (and what others put on it) first */
  if (!force && AK_SEEN.p === crm().projects && AK_SEEN.s === crm().schedule) return 0;   /* nothing changed since the last look */
  AK_SEEN = { p: crm().projects, s: crm().schedule };
  var L = sched(), have = {}, add = [], upd = {}, arc = {}, at = nowIso(), by = myName();
  L.forEach(function(r){ if (r && r.id) have[r.id] = r; });
  projects().forEach(function(p){
    if (!p || !p.id) return;
    if (jobGone(p)) { L.forEach(function(r){ if (r && live(r) && pidOf(r) === String(p.id) && ((r.source === 'autokey' && !akUser(r)) || r._autoBookend)) arc[r.id] = 'Job ' + (p.deleted === true || p._deleted === true ? 'deleted' : p.archived === true ? 'archived' : low(p.status)); }); return; }
    if (!jobFirm(p)) return;
    akWanted(p, L).forEach(function(o){
      var id = akId(p, o.key), r = have[id];
      if (!r && MADE[id]) return;   /* made before and a person deleted it: never again */
      if (r) {
        if (!live(r) || akUser(r)) { if (live(r) && r.autoOwner !== 'user') upd[id] = { autoOwner: 'user', autoOwnedAt: at }; return; }
        if (d10(r.date) !== o.date || s(r.title) !== o.title) upd[id] = { title: o.title, desc: o.title, date: o.date, notes: akNotes(o, o.date), autoSnap: { t: o.title, d: o.date, e: d10(r.endDateSch) }, autoMovedAt: at, updatedAt: at };
        return;
      }
      var rec = { id: id, pid: String(p.id), title: o.title, desc: o.title, date: o.date, endDateSch: '', time: '', endTime: '', type: o.kind === 'inspection' ? 'inspection' : o.fyi ? 'reminder' : 'milestone',
        assignee: pmOf(p), vendor: '', address: s(p.address), scope: 'company', tentative: false, customerVisible: false, notify: false, source: 'autokey', autoKey: o.key, autoFrom: o.from, fyi: !!o.fyi, suggested: !!o.suggested,
        notes: akNotes(o, o.date), by: 'Automations', createdBy: 'Automations (' + by + ')', createdAt: at, updatedAt: at };
      if (o.sub) { rec.schedSubId = o.sub.id; rec.schedSubName = o.sub.name; }
      if (o.key === 'start' || o.key === 'finish') rec._autoBookend = o.key;   /* the bookend sync adopts it; AUTOSTAGE does not count it as work scheduled */
      rec.autoSnap = akSnap(rec); add.push(rec);
    });
  });
  add.forEach(function(r){ MADE[r.id] = 1; }); if (add.length) madeSave();
  var nU = Object.keys(upd).length, nA = Object.keys(arc).length; if (!add.length && !nU && !nA) return 0;
  writeSched(function(list){
    var ids = {}; list.forEach(function(r){ if (r && r.id) ids[r.id] = 1; });
    return list.map(function(r){
      if (!r || !r.id) return r;
      if (arc[r.id] && live(r)) return Object.assign({}, r, { desc: arcDesc(r, arc[r.id]), archived: true, deleted: true, archivedAt: at, archivedBy: by, archiveWhy: arc[r.id] + ' · ' + at.slice(0, 10), updatedAt: at });
      if (upd[r.id] && live(r)) return Object.assign({}, r, upd[r.id]);
      return r;
    }).concat(add.filter(function(r){ return !ids[r.id]; }));
  });
  return add.length + nU + nA;
}
function tick(){ if (D.hidden) return; try { paintButton(); } catch (e) { warn(e); } try { paintStrip(); } catch (e) { warn(e); } try { paintFrom(); } catch (e) { warn(e); } try { watchImport(); } catch (e) { warn(e); } try { paintBuilder(); } catch (e) { warn(e); } try { statusSweep(); } catch (e) { warn(e); } try { autoKeyTick(); } catch (e) { warn(e); } }
SI.call(W, tick, 1500);   /* the page only — no cloud call */

W._gcSchedRead = { keyKind: keyKind, splitKey: splitKey, sweep: statusSweep, builder: function(){ return { pid: SB.pid, mode: SB.mode, rows: SB.rows.length, removed: SB.removed.length, dl: SB.dl, undo: !!SB.undo }; }, holidayNear: holidayNear, holidays: holidays, addDays: addDays, delayPlan: delayPlan, delaysOf: delaysOf, makeDoc: makeDoc, docHtml: docHtml, docPage: docPage, docData: docData, residential: residential, coInfo: coInfo, logoUri: logoUri, phaseOf: phaseOfTitle, docs: function(){ return SHOWN; }, autoKey: autoKeyTick, akDismiss: akDismiss, akWanted: function(pid){ var p = proj(pid); return p ? akWanted(p, sched()) : []; }, akId: function(pid, k){ return akId({ id: pid }, k); }, readJob: readJob, readAndShow: readAndShow, parse: parse, parseRows: parseRows, current: srCurrent, family: family, label: label, isSchedName: isSchedName,
  confirm: confirmIds, dismiss: dismissIds, open: openCard, rows: rowsFor, notesOf: notesOf, docxLines: docxLines, state: function(){ return { runs: ST8.runs, last: ST8.last, lastImport: ST8.lastImport || null, errs: ST8.errs.slice(-10), tab: TAB }; } };
try { console.log('[GC] 📅 Schedule reader — job files → 📋 Tentative (patch SCHEDREAD) — _gcSchedRead.state()'); } catch (e) {}
})();
