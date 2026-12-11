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
function apply(pid, cur, R, fam, famDocs){
  var p = proj(pid) || {}, at = nowIso(), by = myName(), d = cur.d, file = docName(d) || 'job notes', docKey = s(d.id) || hash(file);
  var draft = isDraftName(file) || R.draft, seenN = {}, recs = R.items.map(function(it){
    var k = low(it.t); seenN[k] = (seenN[k] || 0) + 1;
    return { id: idOf(pid, docKey, it.t, seenN[k]), pid: String(pid), title: it.t, desc: it.t + ' — 📄 ' + file, date: it.s, endDateSch: it.e || '', time: '', endTime: '', assignee: pmOf(p), crew: it.who || '', trade: it.trade || '', vendor: '',
      type: it.key ? 'milestone' : 'work', keyDate: !!it.key, address: s(p.address), notes: '📄 From ' + file + (it.who ? ' · Who: ' + it.who : '') + (draft ? ' · draft / tentative paper' : ''),
      scope: 'tentative', tentative: true, tentShow: false, customerVisible: false, notify: false, source: 'schedread', fromFile: file, fromDocId: s(d.id), srFamily: fam, srKey: String(pid) + '|' + k, srDraft: !!draft,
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
    V.older.forEach(function(x){ res.files.push({ file: docName(x.d), label: label(docName(x.d)), state: 'older', why: x.why, by: x.by ? docName(x.by) : '' }); });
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
          var A = apply(pid, c, R, c.fam, famDocs);
          f.state = 'read'; f.n = R.items.length; f.draft = A.draft; f.ids = A.recs.map(function(r){ return r.id; });
          f.items = R.items; f.rep = A.rep;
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
    '#gc-sr-strip button{font:600 11px Inter,Arial,sans-serif;border:1px solid #f59e0b;background:#fff;color:#92400e;border-radius:6px;padding:3px 9px;cursor:pointer}';
  D.head.appendChild(st);
}
function rowsFor(pid){ return sched().filter(function(r){ return r && r.source === 'schedread' && pidOf(r) === String(pid); }); }
function stateOf(r){ return !live(r) ? 'a' : (r.scope === 'tentative' || r.tentative === true ? 't' : 'c'); }
function fileLine(f){
  if (f.state === 'older') return '<div class="fl" data-sr-file="older"><span class="mut">🗂 ' + esc(f.file) + ' — ' + esc(f.why) + (f.by ? ', ' + esc(f.by) + ' is read instead' : '') + ' (not read)</span></div>';
  if (f.state !== 'read') {
    return '<div class="fl" data-sr-file="' + esc(f.state) + '"><div class="hd">📄 ' + esc(f.label) + '</div><div class="mut">' + (f.why ? esc(f.why) : 'No dated schedule lines found in ' + esc(f.file) + ' — nothing added.') + '</div>' + unsureHtml(f.unsure) + '</div>';
  }
  var tail = [];
  if (f.added != null && f.added < f.n) tail.push((f.n - f.added) + ' on the Schedule already');
  if (f.moved) tail.push(f.moved + ' moved to the paper\'s new dates');
  if (f.replaced) tail.push(f.replaced + ' date' + (f.replaced === 1 ? '' : 's') + ' from ' + esc((f.replacedFiles || []).join(', ')) + ' taken off (archived)');
  if (f.gone) tail.push(f.gone + ' no longer on the paper (archived)');
  if (f.kept && f.kept.length) tail.push(f.kept.length + ' kept because someone changed them');
  return '<div class="fl" data-sr-file="read" data-sr-doc="' + esc(f.docId) + '"><div class="hd" data-sr-head>Found ' + f.n + ' date' + (f.n === 1 ? '' : 's') + ' in ' + esc(f.label) + ' → added to Tentative' + (f.draft ? ' <span class="st t">draft / tentative paper</span>' : '') + '</div>' +
    '<div class="mut">📄 From ' + esc(f.file) + (tail.length ? ' · ' + tail.join(' · ') : '') + '</div>' + unsureHtml(f.unsure) + '</div>';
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
  sched().forEach(function(r){ if (r && r.source === 'schedread' && live(r)) { var p = proj(pidOf(r)), k = low(r.title); (map[k] = map[k] || []).push({ job: low(p && p.name), f: s(r.fromFile) }); any = true; } });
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
      el.textContent = '📄 From ' + f; el.__f = f;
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
function srHidden(r){ return !!r && (r.archived === true || r.deleted === true) && (r.source === 'schedread' || (!!r.replacedBy && MACHINE.test(s(r.source)))); }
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
function tick(){ if (D.hidden) return; try { paintButton(); } catch (e) { warn(e); } try { paintStrip(); } catch (e) { warn(e); } try { paintFrom(); } catch (e) { warn(e); } try { watchImport(); } catch (e) { warn(e); } }
SI.call(W, tick, 1500);   /* the page only — no cloud call */

W._gcSchedRead = { readJob: readJob, readAndShow: readAndShow, parse: parse, parseRows: parseRows, current: srCurrent, family: family, label: label, isSchedName: isSchedName,
  confirm: confirmIds, dismiss: dismissIds, open: openCard, rows: rowsFor, notesOf: notesOf, docxLines: docxLines, state: function(){ return { runs: ST8.runs, last: ST8.last, lastImport: ST8.lastImport || null, errs: ST8.errs.slice(-10), tab: TAB }; } };
try { console.log('[GC] 📅 Schedule reader — job files → 📋 Tentative (patch SCHEDREAD) — _gcSchedRead.state()'); } catch (e) {}
})();
