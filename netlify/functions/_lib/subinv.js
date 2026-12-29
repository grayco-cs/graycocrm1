/* ============================================================================
   GrayCo — A SUB'S INVOICE, READ AND PLACED BY ITSELF (patch SUBINV).   netlify/functions/_lib/subinv.js

   Owner (10/27): "when there's an invoice like this in office@ or invoices@: read the PDF, enter it into the job that its
   address matches, calculate the expense on the job's P&L, and create the invoice to pay — when it says we pay —
   automatically." Subs send Word (.docx / .doc), PDF, photos, Excel / CSV, Google Docs / Sheets (attached or as a link)
   or type the invoice in the e-mail itself.

   This file only READS and DECIDES; nothing is paid or sent. money-mail.js keeps the result on the e-mail's record in
   gc_kv "gc_mail_money" as rec.si, and the CRM page (index.html, patch SUBINV) books it with the CRM's own records:
     route 'book'  → a received sub invoice on the job (+ the PENDING job cost row) → ✅ Approvals (the job's PM, then
                     the office after 24 h) → on approval the check is drafted for the pay date;
     route 'match' → ✅ Approvals "🧾 Match this invoice" (the top 3 jobs + a picker) — the job or the sub is not certain;
     route 'dup'   → ✅ Approvals "Possible duplicate" — never booked twice;
     route 'link'  → ✅ Approvals "🔗 Open this invoice link" — a Google link the CRM could not open;
     route 'review'→ ✅ Approvals "Match this invoice" — it does not say GrayCo owes it (paid / a statement / not an invoice).
   Pay date: the CRM's sub pay rule (_lib/subpay.js, owner 12/28) — the 1st and the 15th: in by Wednesday and approved by Thursday 2 PM → that
   Friday, else the next one; the invoice's own due date when that is later. No pay-when-paid. Retainage per the subcontract.
   No packages: a .docx / .xlsx is a ZIP (read with zlib), a PDF's text layer is read with zlib, the rest goes to the AI
   reader (_lib/ai.js) when ANTHROPIC_API_KEY is set.
   ========================================================================== */
'use strict';
const zlib = require('zlib');
const crypto = require('crypto');
const PAYDATE = require('./paydate.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; const n = parseFloat(s(v).replace(/[$,\s]/g, '').replace(/^\((.*)\)$/, '-$1')); return isFinite(n) ? n : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function cents(v){ return Math.round(num(v) * 100); }

/* ── 1. text out of the file ───────────────────────────────────────────────── */
const MAX_UNZIP = 30 * 1024 * 1024;
/* a small ZIP reader (stored + deflate) → { name: Buffer } for the names `want` accepts */
function unzipEntries(buf, want){
  const out = {};
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return out;
  const n = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16), total = 0;
  for (let k = 0; k < Math.min(n, 3000); k++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) break;
    const flags = buf.readUInt16LE(p + 8), method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
    const nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8');
    p += 46 + nl + xl + cl;
    if (!want(name) || (flags & 1) || usize > MAX_UNZIP || total + usize > MAX_UNZIP) continue;
    if (off + 30 > buf.length || buf.readUInt32LE(off) !== 0x04034b50) continue;
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), raw = buf.slice(start, start + csize);
    let data = null;
    try { data = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, usize) }) : null; } catch (e) { data = null; }
    if (data) { out[name] = data; total += data.length; }
  }
  return out;
}
function xmlDecode(t){ return s(t).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, function(m, d){ return String.fromCharCode(+d); }).replace(/&#x([0-9a-f]+);/gi, function(m, h){ return String.fromCharCode(parseInt(h, 16)); }).replace(/&amp;/g, '&'); }
function wordXmlText(xml){
  return xmlDecode(String(xml)
    .replace(/<\/w:p>\s*<\/w:tc>/g, '</w:tc>').replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n').replace(/<w:cr\/>/g, '\n')
    .replace(/<\/w:tc>/g, '\t').replace(/<\/w:p>/g, '\n').replace(/<\/w:tr>/g, '\n')
    .replace(/<[^>]+>/g, ''))
    .split('\n').map(function(l){ return l.replace(/[  ]+/g, ' ').replace(/\t\s*/g, '\t').replace(/^\s+|\s+$/g, ''); }).filter(Boolean).join('\n');
}
function docxText(buf){
  const z = unzipEntries(buf, function(n){ return /^word\/(document|header\d*|footer\d*)\.xml$/.test(n); });
  const order = Object.keys(z).sort(function(a, b){ return (/header/.test(a) ? 0 : /document/.test(a) ? 1 : 2) - (/header/.test(b) ? 0 : /document/.test(b) ? 1 : 2); });
  return order.map(function(k){ return wordXmlText(z[k].toString('utf8')); }).filter(Boolean).join('\n');
}
function colIdx(ref){ const m = /^([A-Z]+)/.exec(s(ref)); if (!m) return 0; let n = 0; for (const c of m[1]) n = n * 26 + (c.charCodeAt(0) - 64); return n - 1; }
function xlsxText(buf){
  const z = unzipEntries(buf, function(n){ return n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n); });
  const shared = [];
  if (z['xl/sharedStrings.xml']) String(z['xl/sharedStrings.xml']).replace(/<si>([\s\S]*?)<\/si>/g, function(m, inner){ shared.push(xmlDecode((inner.match(/<t[^>]*>[\s\S]*?<\/t>/g) || []).map(function(t){ return t.replace(/<[^>]+>/g, ''); }).join(''))); return m; });
  const out = [];
  Object.keys(z).filter(function(k){ return /worksheets/.test(k); }).sort().forEach(function(k){
    String(z[k]).replace(/<row[^>]*>([\s\S]*?)<\/row>/g, function(m, row){
      const cells = [];
      row.replace(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, function(mm, attrs, inner){
        const ref = (/r="([A-Z]+\d+)"/.exec(attrs) || [])[1], t = (/t="(\w+)"/.exec(attrs) || [])[1];
        let v = (/<v>([\s\S]*?)<\/v>/.exec(inner || '') || [])[1];
        if (t === 's') v = shared[parseInt(v, 10)]; else if (t === 'inlineStr') v = ((inner || '').match(/<t[^>]*>[\s\S]*?<\/t>/g) || []).map(function(x){ return x.replace(/<[^>]+>/g, ''); }).join(''); else v = xmlDecode(v);
        if (s(v)) cells[colIdx(ref)] = s(v);
        return mm;
      });
      const line = cells.map(function(c){ return c || ''; }).join('\t').replace(/\t+$/, '');
      if (s(line)) out.push(line);
      return m;
    });
  });
  return out.join('\n');
}
/* an old binary Word file (.doc): the text runs (UTF-16 and 8-bit) */
function docText(buf){
  const u16 = buf.toString('utf16le').match(/[\x20-\x7e\t\r\n -ÿ]{6,}/g) || [];
  const a8 = buf.toString('latin1').match(/[\x20-\x7e\t\r\n]{6,}/g) || [];
  const pick = (u16.join('').length > a8.join('').length * 0.5 ? u16 : a8).map(function(x){ return x.replace(/\r/g, '\n'); });
  return pick.filter(function(x){ return /[a-z]{3}/i.test(x) && !/^[\x20-\x2f]+$/.test(x); }).join('\n').slice(0, 40000);
}
/* a PDF's text layer (no fonts decoded: plain Latin text only) — the AI reader is the real reader for PDFs */
function pdfUnesc(t){ return t.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, function(m, c){ if (/^[0-7]+$/.test(c)) return String.fromCharCode(parseInt(c, 8)); return { n: '\n', r: '\n', t: '\t', b: '', f: '', '(': '(', ')': ')', '\\': '\\' }[c]; }); }
function pdfText(buf){
  const src = buf.toString('latin1'), parts = [];
  const re = /stream\r?\n/g; let m;
  while ((m = re.exec(src))) {
    const start = m.index + m[0].length, end = src.indexOf('endstream', start); if (end < 0) break;
    const raw = buf.slice(start, end);
    const dict = src.slice(Math.max(0, m.index - 300), m.index);
    let data = null;
    if (/FlateDecode/.test(dict)) { try { data = zlib.inflateSync(raw); } catch (e) { try { data = zlib.inflateSync(raw.slice(0, raw.length - 1)); } catch (e2) { data = null; } } }
    else if (!/Filter/.test(dict)) data = raw;
    if (data) parts.push(data.toString('latin1'));
    re.lastIndex = end + 9;
  }
  const lines = [];
  parts.forEach(function(c){
    if (!/\b(Tj|TJ|')\b/.test(c) || !/BT/.test(c)) return;
    let cur = '';
    c.replace(/\[((?:\\.|[^\]])*)\]\s*TJ|\(((?:\\.|[^)\\])*)\)\s*(?:Tj|')|(T\*|Td|TD|Tm|ET)\b/g, function(all, tj, one, op){
      if (op) { if (s(cur)) lines.push(cur.replace(/\s+/g, ' ').trim()); cur = ''; return all; }
      if (tj != null) { tj.replace(/\(((?:\\.|[^)\\])*)\)|(-?\d+(?:\.\d+)?)/g, function(x, str, k){ if (str != null) cur += pdfUnesc(str); else if (num(k) < -200) cur += ' '; return x; }); }
      else cur += pdfUnesc(one);
      return all;
    });
    if (s(cur)) lines.push(cur.replace(/\s+/g, ' ').trim());
  });
  return lines.filter(function(l){ return /[A-Za-z0-9]/.test(l); }).join('\n').slice(0, 60000);
}
function csvText(buf){ return buf.toString('utf8').replace(/^﻿/, '').split(/\r?\n/).map(function(l){ return l.replace(/","/g, '\t').replace(/^"|"$/g, '').replace(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/g, '\t'); }).join('\n').slice(0, 60000); }

const TYPE_BY_EXT = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', doc: 'application/msword',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel', csv: 'text/csv', txt: 'text/plain',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', tif: 'image/tiff', tiff: 'image/tiff' };
/* what kind of paper a file is: pdf | docx | doc | xlsx | xls | csv | txt | image | '' (not one we read) */
function kindOf(name, type){
  const ext = low(s(name).split('.').pop()), t = low(type);
  if (t === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (/wordprocessingml/.test(t) || ext === 'docx') return 'docx';
  if (t === 'application/msword' || ext === 'doc') return 'doc';
  if (/spreadsheetml/.test(t) || ext === 'xlsx') return 'xlsx';
  if (t === 'application/vnd.ms-excel' || ext === 'xls') return 'xls';
  if (t === 'text/csv' || ext === 'csv') return 'csv';
  if (/^image\//.test(t) || /^(jpe?g|png|gif|webp|heic|tiff?)$/.test(ext)) return 'image';
  if ((t === 'text/plain' || ext === 'txt') && !/^(signature|smime)/i.test(s(name))) return 'txt';
  return '';
}
function typeFor(name, type){ const t = low(type).split(';')[0]; if (t && !/octet-stream/.test(t)) return t; return TYPE_BY_EXT[low(s(name).split('.').pop())] || 'application/octet-stream'; }
function textOf(buf, kind){
  try {
    if (kind === 'docx') return docxText(buf);
    if (kind === 'xlsx') return xlsxText(buf);
    if (kind === 'doc' || kind === 'xls') return docText(buf);
    if (kind === 'pdf') return pdfText(buf);
    if (kind === 'csv') return csvText(buf);
    if (kind === 'txt') return buf.toString('utf8').slice(0, 60000);
  } catch (e) {}
  return '';
}

/* ── 2. the fields, from the text (no AI) ──────────────────────────────────── */
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
function iso(y, m, d){ y = +y; m = +m; d = +d; if (y < 100) y += 2000; if (!y || !m || !d || m > 12 || d > 31) return ''; return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }
function dateIn(t){
  t = s(t); let m;
  if ((m = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(t))) return iso(m[1], m[2], m[3]);
  if ((m = /\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/.exec(t))) return iso(m[3], m[1], m[2]);
  if ((m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i.exec(t))) return iso(m[3], MONTHS[low(m[1]).slice(0, 3)], m[2]);
  return '';
}
function labelled(lines, re, pick){
  for (let i = 0; i < lines.length; i++) {
    const m = re.exec(lines[i]); if (!m) continue;
    const after = lines[i].slice(m.index + m[0].length);
    const v = pick(after) || pick(lines[i + 1] || '');
    if (v) return v;
  }
  return '';
}
function moneyIn(t){ const m = /\(?-?\$?\s*(\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d+\.\d{2}|\d+)\)?/.exec(s(t)); return m ? num(m[1]) : 0; }
const SUFFIX = { cove: 'cv', cv: 'cv', drive: 'dr', dr: 'dr', street: 'st', st: 'st', road: 'rd', rd: 'rd', lane: 'ln', ln: 'ln', avenue: 'ave', ave: 'ave', av: 'ave',
  boulevard: 'blvd', blvd: 'blvd', court: 'ct', ct: 'ct', circle: 'cir', cir: 'cir', place: 'pl', pl: 'pl', parkway: 'pkwy', pkwy: 'pkwy', highway: 'hwy', hwy: 'hwy',
  trail: 'trl', trl: 'trl', terrace: 'ter', ter: 'ter', way: 'way', loop: 'loop', pass: 'pass', run: 'run', square: 'sq', sq: 'sq', point: 'pt', pt: 'pt', cove_: 'cv' };
const DIRS = { north: 'n', south: 's', east: 'e', west: 'w', n: 'n', s: 's', e: 'e', w: 'w', ne: 'ne', nw: 'nw', se: 'se', sw: 'sw' };
const STREET_RE = /\b(\d{2,6})\s+((?:[NSEW]\.?\s+)?[A-Za-z0-9][A-Za-z0-9'.-]*(?:\s+[A-Za-z0-9'.-]+){0,3}?)\s+(cove|cv|drive|dr|street|st|road|rd|lane|ln|avenue|ave|av|boulevard|blvd|court|ct|circle|cir|place|pl|parkway|pkwy|highway|hwy|trail|trl|terrace|ter|way|loop|pass|run|square|sq|point|pt)\b\.?/i;
/* "8382 Laurett Cove" → { num: '8382', name: 'laurett', suffix: 'cv', key: '8382 laurett cv' } */
function addrParts(a){
  const t = low(a).replace(/[#,]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const m = STREET_RE.exec(t);
  let n = '', words = [], suf = '';
  if (m) { n = m[1]; words = m[2].replace(/\./g, '').split(' '); suf = SUFFIX[low(m[3])] || low(m[3]); }
  else { const m2 = /^(\d{2,6})\s+(.+)$/.exec(t); if (!m2) return null; n = m2[1]; words = m2[2].replace(/\./g, '').split(' ').slice(0, 3); const last = words[words.length - 1]; if (SUFFIX[last]) { suf = SUFFIX[last]; words.pop(); } }
  words = words.map(function(w){ return DIRS[w] || w; }).filter(function(w){ return w && !DIRS[w]; });
  const name = words.join(' ');
  if (!name) return null;
  return { num: n, name: name, suffix: suf, key: (n + ' ' + name + ' ' + suf).trim() };
}
function findAddress(text, subject){
  const pool = [s(subject)].concat(s(text).split('\n'));
  for (const l of pool) { const m = STREET_RE.exec(l); if (m && !/\b(p\.?\s?o\.?\s+box)\b/i.test(l)) return s(m[0]).replace(/\.$/, ''); }
  return '';
}
/* the invoice's own fields from its words; vendor and address may come from the e-mail too */
function parseText(text, ctx){
  ctx = ctx || {};
  const t = s(text), lines = t.split('\n').map(function(l){ return s(l); }).filter(Boolean);
  const invoiceNumber = labelled(lines, /\binv(?:oice)?\.?\s*(?:#|no\.?|num(?:ber)?)\s*:?/i, function(x){ const m = /^\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9\-\/]{0,24})/.exec(x); return m && !/^(date|total|due|amount)$/i.test(m[1]) ? m[1] : ''; })
    || ((/\binvoice\s*#\s*([A-Za-z0-9-]{1,24})/i.exec(t + ' ' + s(ctx.subject)) || [])[1] || '');
  const invoiceDate = labelled(lines, /\b(invoice\s+date|date\s+of\s+invoice|inv\.?\s*date|^date)\b\s*:?/i, dateIn) || dateIn(t.slice(0, 600));
  const dueDate = labelled(lines, /\b(due\s+date|payment\s+due|due\s+by|due\s+on)\b\s*:?/i, dateIn);
  const terms = ((/\b(net\s*\d{1,3}|due\s+(?:up)?on\s+receipt|upon\s+receipt|cod)\b/i.exec(t) || [])[1] || '');
  const po = labelled(lines, /\b(p\.?\s?o\.?\s*(?:#|no\.?|number)?|purchase\s+order)\s*:?/i, function(x){ const m = /^\s*[:#]?\s*([A-Za-z]?-?\d{3,8}[A-Za-z0-9-]*)/.exec(x); return m ? m[1].toUpperCase() : ''; });
  let total = 0, how = '';
  [/\b(balance\s+due|amount\s+due|total\s+due|please\s+pay|invoice\s+total|grand\s+total)\b/i, /\btotal\b(?!\s*(?:paid|tax))/i].some(function(re){
    lines.forEach(function(l, i){ const m = re.exec(l); if (!m) return; if (/sub\s*-?\s*total/i.test(l) && re.source.indexOf('balance') < 0) return; const v = moneyIn(l.slice(m.index + m[0].length)) || moneyIn(lines[i + 1] || ''); if (v > total) { total = v; how = low(m[1] || m[0]); } });
    return total > 0;
  });
  const subtotal = labelled(lines, /\bsub\s*-?\s*total\b\s*:?/i, moneyIn) || 0;
  const tax = labelled(lines, /\b(sales\s+)?tax\b\s*:?/i, function(x){ return /\d/.test(x) ? moneyIn(x) : 0; }) || 0;
  const retainage = labelled(lines, /\b(retainage|retention)\b[^$\d]*/i, moneyIn) || 0;
  const items = [];
  lines.forEach(function(l){
    if (/\b(total|subtotal|tax|balance|amount due|invoice|date|phone|fax|email|p\.?o\.?\s*#)\b/i.test(l)) return;
    const m = /^(.{3,140}?)[\t ]+\$?\s*(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})\s*$/.exec(l);
    if (m && /[a-z]{3}/i.test(m[1])) items.push({ desc: m[1].replace(/\t+/g, ' ').replace(/\s+\$?\s*\d[\d,]*(\.\d+)?\s*$/, '').trim().slice(0, 160), amount: num(m[2]) });
  });
  const address = findAddress(t, ctx.subject);
  const paid = /\b(paid\s+in\s+full|payment\s+received|thank\s+you\s+for\s+your\s+payment|receipt)\b/i.test(t) && !/\b(balance\s+due|amount\s+due)\b[^\n]*[1-9]/i.test(t);
  const weOwe = !paid && total > 0;
  const looksInvoice = /\b(invoice|bill|amount\s+due|balance\s+due|pay\s+application|statement)\b/i.test(t + ' ' + s(ctx.subject));
  return { vendor: s(ctx.vendor), invoiceNumber: s(invoiceNumber), invoiceDate: invoiceDate, dueDate: dueDate, terms: s(terms), po: s(po), jobAddress: address, customer: '',
    lines: items.slice(0, 40), subtotal: r2(subtotal), tax: r2(tax), total: r2(total), retainage: r2(retainage), weOwe: weOwe, isInvoice: looksInvoice && total > 0, how: how ? 'read from "' + how + '"' : '', by: 'text' };
}

/* ── 3. the AI reader (PDF, photo, or the text of anything else) ───────────── */
const AI_TOOL = { name: 'sub_invoice', description: 'The fields of one invoice a subcontractor or supplier sent to GrayCo Construction Services (a general contractor).',
  input_schema: { type: 'object', properties: {
    isInvoice: { type: 'boolean', description: 'true when this is an invoice / bill / pay application asking for payment' },
    weOwe: { type: 'boolean', description: 'true when it asks GrayCo to pay a balance (billed to GrayCo). false for a receipt already paid, a statement with nothing due, a quote, or GrayCo\'s own invoice to its customer' },
    vendor: { type: 'string', description: 'the company that sent the invoice (the payee)' }, vendorEmail: { type: 'string' }, vendorPhone: { type: 'string' },
    invoiceNumber: { type: 'string' }, invoiceDate: { type: 'string', description: 'YYYY-MM-DD' }, dueDate: { type: 'string', description: 'YYYY-MM-DD, empty when none' },
    terms: { type: 'string', description: 'payment terms as written, e.g. Net 30, Due on receipt' },
    jobAddress: { type: 'string', description: 'the job site / property address the work was done at (not the vendor\'s or GrayCo\'s office address)' },
    po: { type: 'string', description: 'GrayCo PO / job number if shown' }, customer: { type: 'string', description: 'the homeowner / owner / job name if shown' },
    lines: { type: 'array', items: { type: 'object', properties: { desc: { type: 'string' }, qty: { type: 'number' }, amount: { type: 'number' } } } },
    subtotal: { type: 'number' }, tax: { type: 'number' }, retainage: { type: 'number', description: 'retainage withheld on this invoice, if shown' },
    total: { type: 'number', description: 'the amount due now' } }, required: ['isInvoice', 'weOwe', 'total'] } };
async function aiRead(ai, file, text, ctx){
  if (!ai || !ai.ready || !ai.ready()) return null;
  const content = [];
  const k = file && file.kind;
  if (file && file.buf && k === 'pdf' && file.buf.length <= 20 * 1024 * 1024) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: file.buf.toString('base64') } });
  else if (file && file.buf && k === 'image' && /^image\/(jpeg|png|gif|webp)$/.test(file.type) && file.buf.length <= 5 * 1024 * 1024) content.push({ type: 'image', source: { type: 'base64', media_type: file.type, data: file.buf.toString('base64') } });
  else if (s(text)) content.push({ type: 'text', text: 'The invoice (text taken from ' + (file ? s(file.name) || k : 'the e-mail') + '):\n\n' + s(text).slice(0, 30000) });
  else return null;
  content.push({ type: 'text', text: 'E-mail from ' + s(ctx.fromName) + ' <' + s(ctx.from) + '>, subject "' + s(ctx.subject) + '". Read the invoice and answer with the sub_invoice tool. Dates as YYYY-MM-DD. Amounts as plain numbers.' });
  const r = await ai.ask({ content: content, tool: AI_TOOL, maxTokens: 2500, timeoutMs: 60000 });
  if (!r || !r.ok || !r.out || typeof r.out !== 'object') return null;
  const o = r.out;
  return { vendor: s(o.vendor), vendorEmail: low(o.vendorEmail), invoiceNumber: s(o.invoiceNumber), invoiceDate: dateIn(o.invoiceDate) || '', dueDate: dateIn(o.dueDate) || '', terms: s(o.terms),
    jobAddress: s(o.jobAddress), po: s(o.po).toUpperCase(), customer: s(o.customer), lines: arr(o.lines).slice(0, 60).map(function(l){ return { desc: s(l.desc).slice(0, 200), qty: num(l.qty) || undefined, amount: r2(l.amount) }; }),
    subtotal: r2(o.subtotal), tax: r2(o.tax), retainage: r2(o.retainage), total: r2(o.total), weOwe: o.weOwe !== false, isInvoice: o.isInvoice !== false, by: 'ai' };
}

/* ── 4. a forwarded e-mail: the sub is the forwarded From:, not the GrayCo person ── */
function staffAddr(e){ return /@([a-z0-9-]+\.)*grayco-cs\.com$/i.test(s(e)); }
function forwarded(mail){
  const from = low(mail.from && mail.from.email), t = s(mail.text);
  if (!staffAddr(from)) return null;
  const fwd = /^\s*(fwd?|fw)\s*:/i.test(s(mail.subject)) || /(-{3,}\s*Forwarded message|Begin forwarded message|-{3,}\s*Original Message)/i.test(t);
  if (!fwd) return null;
  const at = t.search(/(-{3,}\s*Forwarded message|Begin forwarded message|-{3,}\s*Original Message|^From:)/im);
  const head = at >= 0 ? t.slice(at, at + 1500) : t.slice(0, 1500);
  let m = /From:\s*\*?\s*"?([^"<\n*]*?)"?\s*\*?\s*<([^>\s]+@[^>\s]+)>/i.exec(head), name = '', email = '';
  if (m) { name = s(m[1]); email = low(m[2]); } else if ((m = /From:\s*\*?\s*([^\s<>]+@[^\s<>]+)/i.exec(head))) email = low(m[1]).replace(/[*,;]+$/, '');
  const subj = (/Subject:\s*(.+)/i.exec(head) || [])[1] || s(mail.subject).replace(/^\s*((fwd?|fw)\s*:\s*)+/i, '');
  if (!email || staffAddr(email)) return { by: from, byName: s(mail.from && mail.from.name), email: '', name: name, subject: s(subj) };
  return { by: from, byName: s(mail.from && mail.from.name), email: email, name: name, subject: s(subj) };
}

/* ── 5. Google Docs / Sheets / Drive links in the e-mail ───────────────────── */
function googleLinks(text){
  const out = [], seen = {};
  const re = /https?:\/\/(?:docs|drive)\.google\.com\/(?:(document|spreadsheets|presentation)\/d\/|file\/d\/|open\?id=|uc\?(?:export=download&)?id=)([A-Za-z0-9_-]{20,})[^\s<>"')\]]*/g; let m;
  while ((m = re.exec(s(text)))) { if (seen[m[2]]) continue; seen[m[2]] = 1; out.push({ url: m[0], kind: m[1] || 'file', id: m[2] }); }
  return out.slice(0, 5);
}
/* the link as text (public export first, then the CRM's Google Drive reader as office@ / the forwarder) */
async function fetchGoogle(link, deps){
  const f = deps.fetch || globalThis.fetch;
  const pub = link.kind === 'document' ? 'https://docs.google.com/document/d/' + link.id + '/export?format=txt'
    : link.kind === 'spreadsheets' ? 'https://docs.google.com/spreadsheets/d/' + link.id + '/export?format=csv'
    : link.kind === 'presentation' ? 'https://docs.google.com/presentation/d/' + link.id + '/export/txt'
    : 'https://drive.google.com/uc?export=download&id=' + link.id;
  try {
    const r = await f(pub, { redirect: 'follow' });
    const ct = low(r && r.headers && r.headers.get ? r.headers.get('content-type') : '');
    if (r && r.ok && !/text\/html/.test(ct)) {
      const buf = Buffer.from(await r.arrayBuffer());
      const kind = link.kind === 'document' || link.kind === 'presentation' ? 'txt' : link.kind === 'spreadsheets' ? 'csv' : kindOf('', ct) || 'pdf';
      return { ok: true, via: 'public link', kind: kind, buf: buf, type: kind === 'txt' ? 'text/plain' : kind === 'csv' ? 'text/csv' : ct.split(';')[0] };
    }
  } catch (e) {}
  if (deps.driveExport) { try { const d = await deps.driveExport(link); if (d && d.ok) return d; } catch (e) {} }
  return { ok: false };
}

/* ── 6. who sent it: the sub on the CRM's list ─────────────────────────────── */
const FREE_MAIL = /@(gmail|yahoo|hotmail|outlook|live|aol|icloud|me|msn|comcast|att|bellsouth|sbcglobal|protonmail)\./i;
/* patch PAYOVER: "Q&amp;A" (HTML-escaped by a mail / QuickBooks copy) reads as "Q&A"; "Q & A" = "Q&A" = "Q and A" */
function unEnt(v){ return s(v).replace(/&(amp|#38|#x26);/gi, '&').replace(/&(nbsp|#160);/gi, ' ').replace(/&(quot|#34);/gi, '"').replace(/&(#39|#x27|apos);/gi, "'"); }
function normName(v){ return low(unEnt(v)).replace(/&/g, ' and ').replace(/\b(llc|inc|co|corp|company|ltd|l\.l\.c|the)\b\.?/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
/* patch PAYOVER: every e-mail a sub record keeps — the same fields as /sub-match.js (repEmail, officeEmail, accountingEmail, altEmails[],
   contacts[].email, team[].email …); a field may hold "a@x.com; b@y.com" */
function strList(v){ return (Array.isArray(v) ? v : [v]).map(function(e){ return e && typeof e === 'object' ? e.email : e; }).filter(function(e){ return typeof e === 'string'; }); }
function emailsOf(x){
  const raw = [x.email, x.contactEmail, x.billingEmail, x.apEmail, x.email2, x.altEmail, x.repEmail, x.officeEmail, x.accountingEmail, x.invoiceEmail, x.e]
    .concat(strList(x.emails), strList(x.altEmails), strList(x.contacts), strList(x.team), strList(x.people), x.contact && typeof x.contact === 'object' ? [x.contact.email] : [], x.portal && typeof x.portal === 'object' ? [x.portal.email] : []);
  const out = [];
  raw.forEach(function(e){ s(e).split(/[;,\s]+/).forEach(function(one){ const v = low(one).replace(/^mailto:/, '').replace(/^<|>$/g, ''); if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(v) && out.indexOf(v) < 0) out.push(v); }); });
  return out;
}
function lev(a, b){ if (a === b) return 0; if (Math.abs(a.length - b.length) > 2) return 9; const d = []; for (let i = 0; i <= a.length; i++) { d[i] = [i]; } for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
function matchSub(subs, who){
  /* patch PAYOVER: the sender's address AND the e-mail printed on the invoice both count (a forwarded bill, a reply-to) */
  const mails = [who.email].concat(strList(who.emails)).map(low).filter(function(e, i, a){ return /@/.test(e) && a.indexOf(e) === i; });
  const email = mails[0] || '', dom = email.split('@')[1] || '', vendor = normName(who.vendor), fromName = normName(who.name), fileHay = normName(who.hay);
  let best = null;
  arr(subs).forEach(function(x){
    if (x.deleted || x.archived === true) return;
    const nm = normName(x.company || x.companyName || x.name), pn = normName(x.name), cn = normName(x.contact || x.contactName);
    let sc = 0, why = '';
    const ems = emailsOf(x);
    const hitMail = mails.filter(function(m){ return ems.indexOf(m) >= 0; })[0];
    const hitDom = mails.filter(function(m){ const d = m.split('@')[1]; return d && !FREE_MAIL.test(m) && !/grayco-cs\.com$/.test(d) && ems.some(function(e){ return e.split('@')[1] === d; }); })[0];
    if (hitMail) { sc = 100; why = 'their e-mail ' + hitMail; }
    else if (hitDom) { sc = 92; why = 'their e-mail domain ' + hitDom.split('@')[1]; }
    [[nm, 'company'], [pn, 'name']].forEach(function(p){
      const n = p[0]; if (!n || n.length < 4) return;
      if (vendor && (vendor === n || (n.length >= 8 && (vendor.indexOf(n) >= 0 || n.indexOf(vendor) >= 0 && vendor.length >= 8)))) { if (sc < 90) { sc = 90; why = 'the ' + p[1] + ' on the invoice'; } }
      else if (vendor && n.length >= 6 && lev(vendor, n) <= 2) { if (sc < 82) { sc = 82; why = 'the ' + p[1] + ' on the invoice (close spelling)'; } }
      else if (fileHay && n.length >= 8 && fileHay.indexOf(n) >= 0) { if (sc < 80) { sc = 80; why = 'the ' + p[1] + ' in the file name / subject'; } }
    });
    if (cn && fromName && cn === fromName && sc < 70) { sc = 70; why = 'the contact\'s name'; }
    if (sc && (!best || sc > best.conf)) best = { id: s(x.id), name: s(x.company || x.companyName || x.name), conf: sc, why: why, retainagePct: num(x.retainagePct || x.retainage) };
  });
  return best;
}

/* ── 7. which job: the job-site address first, then the PO, then the customer / job name ── */
function closed(p){ return /^(lost|dead|cancel+ed|void|archived|declined)$/i.test(s(p.status)) || p.deleted === true; }
function jobAddr(p){ return s(p.address || p.jobAddress || p.siteAddress || p.street || (p.location && p.location.address)); }
/* patch INVJOB (owner 11/23: "it read the wrong job — the address on the bill is another job's"): the bill's own street address against a job's —
   'same' (house # + street name), 'other' (the job has a street on file and it is not this one), 'none' (the job has no street on file:
   a city only, e.g. "Demoville TN"), '' (the bill names no street). A full street address beats a city-only / weak-PO / "the sub's
   only open job" guess, and an address that contradicts the job takes the job's confidence down so a person picks (🧾 Match this invoice). */
function addrVs(billAddr, p){
  const a = addrParts(billAddr); if (!a || !a.num) return '';
  const pa = addrParts(jobAddr(p)); if (!pa || !pa.num) return 'none';
  const nameOk = a.name === pa.name || (a.name.length >= 5 && lev(a.name, pa.name) <= 1);
  return a.num === pa.num && nameOk ? 'same' : 'other';
}
/* patch BILLMATCH (owner 11/24: "bills or invoices need po or address or customer name to match"): which of PO / street address /
   customer name ties this bill to this job (_lib/billmatch.js) — a job with none of them is a suggestion only, never placed by itself */
function BM(){ return require('./billmatch.js'); }
function billBasis(p, f, addrSure){
  let by = [];
  try { by = BM().basis({ text: s(f.hay), jobAddress: s(f.jobAddress), customer: s(f.customer), po: s(f.po) }, p).by.slice(); } catch (e) { by = []; }
  if (addrSure && by.indexOf('address') < 0) by.push('address');
  return by;
}
function scoreJob(p, f){
  let sc = 0; const why = [];
  const a = addrParts(f.jobAddress), pa = addrParts(jobAddr(p)), vs = addrVs(f.jobAddress, p);   /* patch INVJOB */
  if (a && pa) {
    const sameNum = a.num && a.num === pa.num;
    const nameEq = a.name === pa.name, nameNear = !nameEq && a.name.length >= 5 && lev(a.name, pa.name) <= 1;
    const sufOk = !a.suffix || !pa.suffix || a.suffix === pa.suffix;
    if (sameNum && nameEq && sufOk) { sc = 96; why.push('address ' + a.num + ' ' + pa.name); }
    else if (sameNum && nameNear && sufOk) { sc = 88; why.push('address ' + a.num + ' ' + pa.name + ' (close spelling)'); }
    else if (sameNum && (nameEq || nameNear)) { sc = 80; why.push('house number and street name'); }
    else if (nameEq && sufOk && a.name.length >= 5) { sc = 35; why.push('street name only'); }
  } else if (!a && pa && pa.name.length >= 5 && (' ' + normName(f.hay) + ' ').indexOf(' ' + pa.name + ' ') >= 0) { sc = 30; why.push('street name "' + pa.name + '" in the text'); }
  /* patch SHIPTO: the ZIP, when both have one — the same house number and street in another town is not this job */
  if (f.zip && sc >= 80) { const pz = (/\b(\d{5})(?:-\d{4})?\s*$/.exec(jobAddr(p)) || /\b[A-Z]{2}\s+(\d{5})\b/i.exec(jobAddr(p)) || [])[1]; if (pz && pz !== s(f.zip)) { sc -= 30; why.push('but another ZIP (' + f.zip + ' vs ' + pz + ')'); } else if (pz) { sc += 2; why.push('ZIP ' + pz); } }
  const po = s(p.autoPO || p.po).toUpperCase();
  if (po && po.length >= 3) {
    if (f.po && s(f.po).toUpperCase() === po) { sc = Math.max(sc, 95) + (sc >= 80 ? 4 : 0); why.push('PO ' + po); }
    else if (f.hay && new RegExp('\\b' + po.replace(/[^A-Z0-9]/g, '') + '\\b').test(f.hay.toUpperCase()) && /^[A-Z]-?\d{3,}$/.test(po)) {
      /* patch INVJOB: a bare "X901" somewhere in the text is a WEAK PO — the bill's own street address beats it; on a job with another street it is not this job */
      const weak = vs === 'other' ? 55 : vs === 'none' ? 70 : 85;
      sc = Math.max(sc, weak); why.push('PO ' + po + ' in the text' + (vs === 'other' ? ' — but the bill\'s address is not this job\'s' : vs === 'none' ? ' — the bill\'s street address is not on this job' : ''));
    }
  }
  const cust = normName(p.client || p.customer || p.clientName), jn = normName(p.name), hay = normName(f.hay + ' ' + f.customer);
  if (cust && cust.length >= 6 && hay.indexOf(cust) >= 0) { sc = sc ? sc + 3 : 40; why.push('customer ' + s(p.client || p.customer)); }
  if (jn && jn.length >= 8 && hay.indexOf(jn) >= 0) { sc = sc ? sc + 3 : 50; why.push('job name'); }
  if (vs === 'other' && !(f.po && s(f.po).toUpperCase() === po)) { sc = Math.min(sc, 55); why.push('the bill\'s address (' + a.num + ' ' + a.name + ') is not this job\'s (' + pa.num + ' ' + pa.name + ')'); }   /* patch INVJOB: contradicting evidence */
  if (closed(p)) sc -= 30;
  const basis = billBasis(p, f, !!(a && pa && a.num && a.num === pa.num && (a.name === pa.name || (a.name.length >= 5 && lev(a.name, pa.name) <= 1)) && vs === 'same'));   /* patch BILLMATCH */
  return { pid: s(p.id), name: s(p.name), address: jobAddr(p), po: s(p.autoPO || p.po), pm: s(p.pm || p.projectManager), conf: Math.max(0, Math.min(100, sc)), why: why.join(' · '), basis: basis };
}
function matchJob(projects, f, deleted){
  const dead = {}; (Array.isArray(deleted) ? deleted : []).forEach(function(x){ dead[s(x && typeof x === 'object' ? x.id : x)] = 1; });
  const all = arr(projects).filter(function(p){ return p.id != null && !dead[s(p.id)] && p.deleted !== true; }).map(function(p){ return scoreJob(p, f); }).filter(function(x){ return x.conf > 0; });
  all.sort(function(a, b){ return b.conf - a.conf; });
  const top = all.slice(0, 3), best = top[0] || null, second = top[1] || null;
  /* patch BILLMATCH: certain only when the bill names THIS job's PO, street address or customer (the job name alone, a weak guess: a person picks)
     patch MATCHOK (owner 12/8: "no guessing to match"): certain only by the job's PO / number — a street address or the customer's name is a
     likely job the office approves (🧾 Match this invoice / ✅ Match & approve) */
  const certain = !!(best && best.conf >= 85 && (!second || best.conf - second.conf >= 15) && best.basis && best.basis.indexOf('po') >= 0);
  if (best && best.conf >= 85 && !certain && !(best.basis && best.basis.length)) best.why = (best.why ? best.why + ' — ' : '') + 'but no PO, street address or customer name of this job on the bill';
  else if (best && best.conf >= 85 && !certain && best.basis && best.basis.length) best.why = (best.why ? best.why + ' — ' : '') + 'a likely job, not certain (no PO / job number on the bill): the office approves it';
  return { best: best, top: top, certain: certain };
}

/* patch MONEY (owner 10/30: "make sure invoices to clients and from subs go directly into invoices"): the PO wins. One job
   whose CRM PO is on the invoice — its PO field, or "PO A101" / "PO# A101" in the file, the subject or the e-mail — is the
   job, even when an address in the text looks like another job. Two jobs with the same PO: not certain. */
const PO_TOKEN = /\bP\.?\s?O\.?\s*(?:#|no\.?|num(?:ber)?)?\s*[:#-]?\s*([A-Z]-?\d{3,6})\b/gi;
function poKey(v){ return s(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function poTokens(text){ const out = []; const t = s(text); let m; PO_TOKEN.lastIndex = 0; while ((m = PO_TOKEN.exec(t))) { const k = poKey(m[1]); if (out.indexOf(k) < 0) out.push(k); } return out.slice(0, 12); }
function poJob(projects, f, deleted){
  const want = {}; if (s(f.po) && /^[A-Z]-?\d{3,6}$/i.test(s(f.po))) want[poKey(f.po)] = 1;
  poTokens(f.hay).forEach(function(k){ want[k] = 1; });
  if (!Object.keys(want).length) return null;
  const dead = {}; (Array.isArray(deleted) ? deleted : []).forEach(function(x){ dead[s(x && typeof x === 'object' ? x.id : x)] = 1; });
  const hits = arr(projects).filter(function(p){ const k = poKey(p.autoPO || p.po); return p.id != null && !dead[s(p.id)] && p.deleted !== true && k.length >= 3 && want[k]; });
  return hits.length === 1 ? hits[0] : null;
}
/* the jobs a sub is working now: on the job's sub list, or invoiced on it in the last 180 days (open jobs only) */
function openJob(p){ return !closed(p) && !/^(completed?|closed|bidding|estimating|lost|dead|cancel+ed|archived|declined)$/i.test(s(p.status)); }
function subOpenJobs(data, sub, now){
  if (!sub || !(s(sub.id) || s(sub.name))) return [];
  const why = {}, since = (now || Date.now()) - 180 * 864e5;
  arr(data.projects).forEach(function(p){ if (p.id == null || !openJob(p)) return; if (arr(p.subs).some(function(x){ return !/^removed/i.test(s(x.status)) && !s(x.removedAt) && ((s(x.subId) && s(x.subId) === s(sub.id)) || sameSub(x.name || x.company, sub.name)); })) why[s(p.id)] = 'on the job\'s sub list'; });   /* patch SUBJOBS */
  arr(data.invs).concat(arr(data.invoices)).forEach(function(iv){
    if (low(iv.type) !== 'sub' || !s(iv.pid) || /void|rejected|cancel|deleted/.test(low(iv.status))) return;
    if (!((s(sub.id) && s(iv.subId) === s(sub.id)) || sameSub(iv.sub, sub.name))) return;
    const t = Date.parse(s(iv.recvDate || iv.date).slice(0, 10)); if (isFinite(t) && t < since) return;
    if (!why[s(iv.pid)]) why[s(iv.pid)] = 'their invoices on it';
  });
  return arr(data.projects).filter(function(p){ return why[s(p.id)] && openJob(p); }).map(function(p){ return { pid: s(p.id), name: s(p.name), address: jobAddr(p), po: s(p.autoPO || p.po), pm: s(p.pm || p.projectManager), conf: 86, why: 'the sub\'s only open job (' + why[s(p.id)] + ')' }; });
}
/* a supplier (materials, rentals: an Expense on the job) or a sub (a Sub invoice to approve and pay) */
const SUPPLIER_RE = /\b(hajoca|graybar|rexel|consolidated\s+electrical|city\s+electric\s+supply|lansing\s+building|gulf\s*eagle|watsco|home\s*depot|lowe'?s|84\s*lumber|abc\s+supply|beacon|srs\s+distribution|ferguson|sherwin|floor\s*(?:&|and)\s*decor|sunbelt|united\s+rentals|fastenal|white\s*cap|l\s*&\s*w\s+supply|johnstone|winsupply|grainger|menards|builders\s+firstsource|mccoy'?s|carrier\s+enterprise|graybar|hd\s+supply|rexel|daltile|ace\s+hardware|ppg|benjamin\s+moore|lumber|supply|supplies|rentals?|materials|wholesale|distribut\w*|hardware)\b/i;   /* patch OWNERANS: + Hajoca, Graybar, Rexel, CED, City Electric, Lansing, Gulfeagle, Watsco */
/* patch ACCTMATCH (owner 12/4: Home Depot receipts): a store (Home Depot, Lowe's …) sells materials — always a supplier, never a sub bill,
   even when someone put the store on the sub list */
const STORE_RE = /\b(the\s+)?(home\s*depot|lowe'?s(\s+home\s+improvement)?|menards|ace\s+hardware|harbor\s+freight|tractor\s+supply|floor\s*(?:&|and)\s*decor|sherwin[\s-]*williams|84\s*lumber|walmart|costco|sam'?s\s+club|true\s+value|do\s+it\s+best)\b/i;
/* patch OWNERANS (owner 12/15: "National supply houses are suppliers"): a national supply house is a supplier, never a sub — even when it
   was put on the sub list (Ferguson, ABC Supply, Beacon, SRS, 84 Lumber, Builders FirstSource, Hajoca, Winsupply, Johnstone, Graybar, CED,
   Grainger, Fastenal, Home Depot Pro, Lowe's Pro, Sherwin-Williams …). GrayCo's own "Ferguson Rd" office address is not Ferguson. */
const NATIONAL_RE = /\b(ferguson(?!\s+r(?:oa)?d\b)|abc\s*supply|beacon\s+(?:roofing|building)|becn|srs\s+distribution|builders\s*first\s*source|hajoca|winsupply|win\s+supply|johnstone\s+supply|graybar|consolidated\s+electrical(?:\s+distributors)?|ced\s+(?:electrical|supply)|grainger|fastenal|rexel|city\s+electric\s+supply|carrier\s+enterprise|hd\s+supply|white\s*cap|lansing\s+building|l\s*&\s*w\s+supply|gulf\s*eagle|mccoy'?s(?:\s+building)?|daltile|watsco|r\.?\s?e\.?\s+michel)\b/i;
function payeeKind(rec, vendor){
  if (STORE_RE.test(s(vendor)) || STORE_RE.test(s(rec && rec.name))) return 'supplier';
  if (NATIONAL_RE.test(s(vendor)) || NATIONAL_RE.test(s(rec && rec.name)) || NATIONAL_RE.test(s(rec && rec.company))) return 'supplier';   /* patch OWNERANS */
  if (rec && (rec._supplier || rec.isSub === false || /supplier|vendor|material/i.test(s(rec.type || rec.kind || rec.vendorType)))) return 'supplier';   /* patch SUPPLIERPAY's rule (patch BULKDROP) */
  if (rec && rec.isSub === true) return 'sub';
  return SUPPLIER_RE.test(s(vendor)) ? 'supplier' : 'sub';
}
/* the CRM's supplier directory (ccw_suppliers: n name, e e-mail, p phone, t type) on the same list as the subs */
function supplierRows(list){ return arr(list).filter(function(x){ return s(x.n || x.name); }).map(function(x){ return { id: s(x.id), name: s(x.n || x.name), email: s(x.e || x.email), phone: s(x.p || x.phone), isSub: false, _supplier: true }; }); }
/* a receipt / supplier bill already on the expense list: same amount within 3 days and the same vendor, or the same invoice # */
function findExpDup(o){
  /* patch SAMEBUY: the one same-purchase check first (the same e-mail, the same receipt file, the same receipt / order / invoice # from the vendor) */
  try { const hit = require('./samebuy.js').find({ id: 'new', vendor: o.vendor, amt: o.total, date: o.date, invNum: o.invoiceNumber, files: (o.files || []).map(function(f){ return { sha: f && (f.hash || f.sha), ref: f && f.ref }; }), mailId: o.mailId }, o.expenses);
    if (hit.sure) return { expId: hit.sure.id, why: 'the same purchase is already in Expenses (' + hit.sure.why + ')', same: true }; } catch (e) {}
  const amt = cents(o.total), k = invKey(o.invoiceNumber);
  for (const e of arr(o.expenses)) {
    if (e.deleted || /rejected|void/.test(low(e.status))) continue;
    const ek = invKey(e.invNum || e.ref || e.invoiceNumber);
    if (k && ek && k === ek && sameSub(e.vendor || e.payee, o.vendor)) return { expId: s(e.id), why: 'the same vendor and invoice # ' + s(o.invoiceNumber) + ' is already in Expenses' };
    if (amt && cents(e.amt != null ? e.amt : e.amount) === amt && sameSub(e.vendor || e.payee, o.vendor)) {
      const x = Date.parse(s(e.date).slice(0, 10)), y = Date.parse(s(o.date).slice(0, 10));
      if (isFinite(x) && isFinite(y) && Math.abs(x - y) <= 3 * 864e5) return { expId: s(e.id), why: 'the same vendor and amount ($' + r2(o.total).toFixed(2) + ') is already in Expenses (' + s(e.date).slice(0, 10) + ')' };
    }
  }
  return null;
}
/* GrayCo's OWN invoice to a customer, e-mailed by QuickBooks (a copy to office@ / invoices@) — never a bill to pay */
function ownInvoice(mail){
  const from = low(mail.from && mail.from.email), name = s(mail.from && mail.from.name), subj = s(mail.subject);
  const qb = /@([a-z0-9-]+\.)*intuit\.com$/.test(from) || /quickbooks/i.test(from);
  return qb && /\b(invoice|estimate|statement|payment\s+reminder)\b/i.test(subj) && /gray\s*co/i.test(name + ' ' + subj.replace(/^.*?\bfrom\b/i, ''));
}

/* ── 8. the pay date (the CRM's sub pay rule; Central time) ────────────────── */
function centralYmd(when){
  const d = when ? new Date(when) : new Date(); if (isNaN(d)) return centralYmd();
  const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d).forEach(function(x){ p[x.type] = x.value; });
  return p.year + '-' + p.month + '-' + p.day;
}
function addDays(ymd, n){ const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
/* the one rule: _lib/subpay.js (the 1st and the 15th). cal = its calendar, made from the saved payroll settings (calOf(data)); without it no date is given */
const SP = require('./subpay.js');
function calOf(data){ data = data || {}; return data.payrollSettings === undefined ? null : SP.cal(data.payrollSettings || {}, data.gc_checkrun_settings); }
function payRule(recvYmd, cal, o){
  const r = SP.where(cal, Object.assign({ recv: recvYmd }, o || {}));
  return { cutoff: r.cutoff, approveBy: r.approveBy, payDate: r.payDate, made: r.inTime, rule: r.rule };
}
/* the later of the rule and the invoice's own terms (net N from its date, or its due date) */
function payDateFor(recvYmd, f, cal){
  const r = payRule(recvYmd, cal);
  f = f || {};
  /* patch PAYOVER: a pay date an admin / the office set by hand on this one invoice beats the rule and the terms */
  const ov = dateIn(f.payDateOverride);
  if (ov) return { payDate: ov, ruleDate: r.payDate, rule: 'set by hand' + (s(f.payOverBy) ? ' by ' + s(f.payOverBy) : '') + (s(f.payOverWhy) ? ' — ' + s(f.payOverWhy) : ''), byTerms: false, byHand: true, cutoff: r.cutoff };
  let own = dateIn(f.dueDate);
  const net = /net\s*(\d{1,3})/i.exec(s(f.terms));
  if (!own && net && dateIn(f.invoiceDate)) own = addDays(dateIn(f.invoiceDate), parseInt(net[1], 10));
  if (own && r.payDate && own > r.payDate) return { payDate: own, ruleDate: r.payDate, rule: 'the invoice\'s own terms (' + (f.dueDate ? 'due ' + own : s(f.terms)) + ') — later than the pay rule (' + r.payDate + ')', byTerms: true, cutoff: r.cutoff };
  return { payDate: r.payDate, ruleDate: r.payDate, rule: r.rule, byTerms: false, cutoff: r.cutoff };
}

/* patch PAYOVER: the date a stored sub invoice is paid — the hand-set override first, then its pay date, then the rule */
function payDateOf(inv, cal){ inv = inv || {}; return dateIn(inv.payDateOverride) || PAYDATE.adjust(dateIn(inv.payDate) || '') || payDateFor(s(inv.recvDate || inv.date).slice(0, 10) || centralYmd(), inv, cal).payDate; }
/* the day a sub can expect his money (sub portal, bid site): the hand-set day first, then his own later terms (the date already on the bill), else the rule with
   the day the bill came in and the day it was approved. A payday that has gone by without a payment → the next payday */
function expectDate(inv, cal, today, approved, now){   /* now: the moment, for the 2 PM of the last day (left out = the server's clock when today is today) */
  inv = inv || {}; today = today || centralYmd(); const ov = dateIn(inv.payDateOverride); if (ov) return ov;
  const terms = low(inv.payTerms); if (terms === 'manual') return ''; const kept = PAYDATE.adjust(dateIn(inv.payDate) || '');
  if (!cal || /^(net\d+|ondemand|thisfriday)$/.test(terms)) return kept;
  const day = function(v){ return !v ? '' : /T\d\d:/.test(s(v)) || typeof v === 'number' ? v : dateIn(v) || ''; }, t = now != null ? now : centralYmd() === today ? Date.now() : null;
  const r = SP.where(cal, Object.assign({ recv: SP.moment(day(inv.recvDate || inv.date || inv.createdAt), inv.recvAt, inv.receivedAt, inv.createdAt), isApproved: approved === true, approved: day(inv.approvedAt || inv.approvedDate) }, t != null ? { now: t } : { today: today }));   /* patch PAYREL: the times, not only the days */
  if (r.payDate && r.payDate < today) return (SP.paydays(cal, today, 0, 0)[0] || r).payDate;
  return r.payDate || kept;
}

/* ── 9. duplicates: same sub + invoice #, or the same amount on the same job / address within 30 days ── */
function invKey(v){ return low(v).replace(/^(inv(oice)?|#|no\.?)\s*/i, '').replace(/[^a-z0-9]/g, '').replace(/^0+/, ''); }
function sameSub(a, b){ const x = normName(a), y = normName(b); return !!(x && y && (x === y || (x.length >= 6 && y.length >= 6 && (x.indexOf(y) >= 0 || y.indexOf(x) >= 0)))); }
function within30(a, b){ const x = Date.parse(s(a).slice(0, 10)), y = Date.parse(s(b).slice(0, 10)); return isFinite(x) && isFinite(y) && Math.abs(x - y) <= 30 * 864e5; }
function findDup(o){
  const k = invKey(o.invoiceNumber), amt = cents(o.total), addr = addrParts(o.address);
  for (const iv of arr(o.invoices)) {
    if (low(iv.type) !== 'sub' && low(iv.type) !== 'supplier') continue;
    if (/void|rejected|cancel|deleted/.test(low(iv.status)) || iv.deleted) continue;
    const subHit = (o.subId && s(iv.subId) === o.subId) || sameSub(iv.sub || iv.vendor, o.subName);
    const ik = invKey(iv.invNum || iv.invNo || iv.number);
    if (k && ik && k === ik && subHit) return { invId: s(iv.id), why: 'the same sub and invoice # ' + s(o.invoiceNumber) + ' is already in ▥ Invoices' };
    if (amt && cents(iv.amt || iv.amount) === amt && within30(iv.recvDate || iv.date, o.recvDate)) {
      const ia = addrParts(iv.address); const samePlace = (o.pid && s(iv.pid) === o.pid) || (addr && ia && addr.key === ia.key);
      if (samePlace) return { invId: s(iv.id), why: 'the same amount ($' + r2(o.total).toFixed(2) + ') on the same job within 30 days' };
    }
  }
  for (const m of arr(o.mailList)) {
    if (!m.si || s(m.id) === s(o.selfId) || m.kind !== 'sub_invoice' || m.si.route === 'dup') continue;
    const r = m.si.read || {}, mk = invKey(r.invoiceNumber);
    const subHit = (o.subId && m.si.sub && s(m.si.sub.id) === o.subId) || sameSub((m.si.sub && m.si.sub.name) || r.vendor, o.subName) || (o.fromEmail && low(m.si.fromEmail) === low(o.fromEmail));
    if (k && mk && k === mk && subHit) return { mailId: s(m.id), why: 'the same sub and invoice # ' + s(o.invoiceNumber) + ' came in ' + s(m.at).slice(0, 10) };
    if (amt && cents(r.total) === amt && within30(m.si.recvDate || m.at, o.recvDate) && ((o.pid && m.si.job && s(m.si.job.pid) === o.pid) || (addr && addrParts(r.jobAddress) && addrParts(r.jobAddress).key === addr.key)))
      return { mailId: s(m.id), why: 'the same amount on the same job came in ' + s(m.at).slice(0, 10) };
  }
  return null;
}

/* ── 10. the retainage the subcontract sets (the job's signed sub agreement, else the sub's record) ── */
function retainageFor(p, sub){
  let pct = 0;
  arr(p && p.subAgreements).forEach(function(a){ if (a.deleted || !/signed|active|executed/i.test(s(a.status))) return; const who = s(a.subId) === s(sub && sub.id) || sameSub(a.sub || a.subName || a.company, sub && sub.name); if (who) pct = num(a.retainagePct != null ? a.retainagePct : a.retainage) || pct; });
  if (!pct && sub) pct = num(sub.retainagePct);
  return Math.max(0, Math.min(50, pct));
}

/* ── patch PAYOVER: GrayCo is never the vendor; supplier vs sub; GrayCo POs on material orders; best-guess jobs ── */
function ourNames(data){
  const out = ['gray co', 'grayco', 'grayco construction services', 'grayco mitigation', 'grayco environmental'];
  const v = data && data.gc_companies; const l = Array.isArray(v) ? v : arr(v && (v.list || v.companies));
  arr(l).forEach(function(c){ [c.legal, c.name, c.dba].forEach(function(n){ const k = normName(n); if (k.length >= 5 && out.indexOf(k) < 0) out.push(k); }); });
  return out;
}
function isOurs(v, data){
  const t = s(v); if (!t) return false;
  if (/@/.test(t)) return staffAddr(t);
  if (/\bgray\s*co\b/i.test(t)) return true;
  const k = normName(t); return ourNames(data).some(function(n){ return n === k; });
}
const MAT_WORDS = /\b(shingles?|bundles?|squares?|sq\b|underlayment|felt|synthetic|drip\s*edge|nails?|coil\s*nails|sheathing|osb|plywood|ridge\s*cap|starter(\s*strip)?|ice\s*(?:&|and)\s*water|flashing|vents?|pipe\s*boots?|caulk|sealant|decking|lumber|gutters?|downspouts?|siding|soffit|fascia|insulation|drywall\s*sheets?|boxes|rolls?|pallets?|each|ea\b|pcs?)\b/gi;
const LABOR_WORDS = /\b(labor|install(ed|ation)?|tear[\s-]*off|remove|removal|haul[\s-]*off|repair(ed)?|replace(d)?|crew|man[\s-]*hours?|draw|pay\s*app|retainage|per\s+the\s+(sub)?contract)\b/i;
function supplierSignals(o){
  const text = s(o.text).slice(0, 30000), lines = arr(o.read.lines).map(function(l){ return s(l.desc); }).join(' \n ');
  const rec = o.sub && num(o.sub.conf) >= 80 ? arr(o.payees).find(function(x){ return s(x.id) === s(o.sub.id); }) : null;
  const knownSub = !!(rec && rec.isSub === true);
  /* the sender / the vendor on the vendors / suppliers list */
  let listed = '';
  try { const FA = require('./fa-core.js'); FA.SUPPLIERS.forEach(function(x){ if (!listed && (x[0].test(s(o.who.email)) || x[0].test(s(o.read.vendor)) || x[0].test(s(o.read.vendorEmail)))) listed = x[1]; }); } catch (e) {}
  if (!listed) {
    const mails = [o.who.email, o.read.vendorEmail].map(low).filter(function(e){ return /@/.test(e) && !FREE_MAIL.test(e) && !staffAddr(e); });
    const sup = arr(o.payees).filter(function(x){ return x._supplier || x.isSub === false || /supplier|vendor|material/i.test(s(x.type || x.kind || x.vendorType)); })
      .find(function(x){ const em = emailsOf(x); return mails.some(function(m){ return em.indexOf(m) >= 0 || em.some(function(e){ return e.split('@')[1] === m.split('@')[1]; }); }); });
    if (sup) listed = s(sup.name || sup.company);
  }
  if (listed && !knownSub) return { supplier: true, why: listed + ' is on the vendors / suppliers list' };
  const hay = lines + ' \n ' + text;
  const mat = {}; (hay.match(MAT_WORDS) || []).forEach(function(w){ mat[low(w).replace(/\s+/g, ' ')] = 1; });
  const nMat = Object.keys(mat).length;
  const cols = /\b(sku|item\s*(#|no\.?|number)|qty|quantity|u\/?m|uom|unit\s*price|price\s*each|ext(ended)?\s*(price|amount))\b/i.test(hay);
  const soldShip = /\b(sold\s*to|ship\s*to|deliver(y|ed)?\s*(to|address|date)?|bill\s*to)\b/i.test(hay) && /\b(sold\s*to|ship\s*to|deliver)/i.test(hay);
  const labor = LABOR_WORDS.test(hay);
  if (knownSub) return { supplier: false };
  if (nMat >= 2 && (!labor || cols || soldShip)) return { supplier: true, why: 'materials on it (' + Object.keys(mat).slice(0, 4).join(', ') + ')' };
  if (soldShip && (nMat >= 1 || cols) && !labor) return { supplier: true, why: 'a Sold To / Ship To materials bill' };
  return { supplier: false };
}
/* the vendor when the paper names GrayCo: Remit To / From / Pay To → the sender's domain on the vendors / suppliers list → a known supplier
   (the sender, the paper) → the letterhead → a listed vendor named on it. None → '' (the card says "vendor unknown — pick") */
function vendorFind(o){
  const text = s(o.text), data = o.data, okName = function(n){ n = s(n).replace(/\s+/g, ' ').replace(/[,:;\-–]+$/, '').trim(); return n.length >= 3 && n.length <= 80 && /[a-z]{2}/i.test(n) && !isOurs(n, data) && !/^\d/.test(n) && !/\b(invoice|date|page|total|phone|fax|tel|e-?mail|www\.|https?:|p\.?o\.? box|suite|bill\s*to|ship\s*to|sold\s*to)\b/i.test(n) ? n : ''; };
  let m, rx = /\b(?:(remit\s*(?:payment\s*)?to|pay\s*to|make\s+checks?\s+payable\s+to)\s*[:#]?|(from|vendor)\s*:)[ \t]*([^\n]*)\n?[ \t]*([^\n]*)/gi;
  while ((m = rx.exec(text))) { const n = okName(m[3]) || okName(m[4]); if (n) return { vendor: n, by: s(m[1] || m[2]).toLowerCase() }; }
  const mails = [o.who.email, o.read.vendorEmail].map(low).filter(function(e){ return /@/.test(e) && !FREE_MAIL.test(e) && !staffAddr(e); });
  const byDom = arr(o.payees).find(function(x){ const em = emailsOf(x); return mails.some(function(mm){ return em.some(function(e){ return e.split('@')[1] === mm.split('@')[1]; }); }); });
  if (byDom && !isOurs(byDom.name || byDom.company, data)) return { vendor: s(byDom.company || byDom.name), by: 'the sender\'s domain on the vendors list' };
  try { const FA = require('./fa-core.js'); let k = ''; FA.SUPPLIERS.forEach(function(x){ if (!k && (x[0].test(mails.join(' ')) || x[0].test(text.slice(0, 4000)))) k = x[1]; }); if (k) return { vendor: k, by: 'a known supplier' }; } catch (e) {}
  const top = text.split(/\n/).map(function(l){ return l.trim(); }).filter(Boolean).slice(0, 6);
  for (const l of top) { const n = okName(l); if (n && (SUPPLIER_RE.test(n) || /\b(llc|inc|co|corp|company|ltd|supply|lumber|distribution)\b\.?/i.test(n))) return { vendor: n, by: 'the letterhead' }; }
  const hayN = ' ' + normName(text.slice(0, 20000)) + ' ';
  const named = arr(o.payees).find(function(x){ const n = normName(x.company || x.name); return n.length >= 6 && !isOurs(x.company || x.name, data) && hayN.indexOf(' ' + n + ' ') >= 0; });
  if (named) return { vendor: s(named.company || named.name), by: 'a listed vendor named on it' };
  return { vendor: '', by: '' };
}
function poKey(v){ return low(v).replace(/^(po|p\.o\.)\s*#?\s*/i, '').replace(/[^a-z0-9]/g, ''); }
function orderJob(data, po){
  const k = poKey(po); if (!k || k.length < 3) return null;
  const pids = {};
  arr(data && data.gc_orders).forEach(function(o){
    if (!s(o.pid) || /void|cancel|deleted/i.test(s(o.status))) return;
    const keys = [o.poRef, o.po, o.orderNo, o.gcPo].map(poKey).filter(Boolean);
    if (keys.indexOf(k) >= 0 || new RegExp('\\bP\\.?O\\.?\\s*#?\\s*' + k.replace(/[^a-z0-9]/g, '') + '\\b', 'i').test(s(o.subject))) pids[s(o.pid)] = s(o.orderNo || o.id);
  });
  const ids = Object.keys(pids); if (ids.length !== 1) return null;
  const p = arr(data.projects).find(function(x){ return s(x.id) === ids[0] && openJob(x); }); if (!p) return null;
  return { pid: s(p.id), name: s(p.name), address: jobAddr(p), po: s(p.autoPO || p.po), pm: s(p.pm || p.projectManager), conf: 95, why: 'GrayCo PO ' + s(po) + ' — the material order' + (pids[ids[0]] ? ' ' + pids[ids[0]] : '') + ' for this job', basis: ['order'] };
}
const GUESS_SKIP = /^(road|street|drive|lane|avenue|highway|suite|north|south|east|west|county|memphis|tennessee|arkansas|mississippi|cordova|germantown)$/;
function guessJobs(data, address, text){
  let full = s(address);
  /* the reader kept only the street: the line it came from has the city ("551 Floyd Brown Rd, Brinkley, AR 72021") */
  if (full.indexOf(',') < 0 && text) { const ln = s(text).split(/\n/).filter(function(l){ return l.indexOf(full) >= 0 && l.indexOf(',') > l.indexOf(full); })[0]; if (ln) full = ln.slice(ln.indexOf(full)); }
  const parts = full.split(',').map(function(x){ return s(x); });
  const city = parts.length >= 2 ? normName(parts[parts.length - (/\b[A-Z]{2}\b/.test(parts[parts.length - 1]) && parts.length >= 3 ? 2 : 1)]).replace(/\b[a-z]{2}\s+\d{5}.*$/, '').trim() : '';
  let cityX = city;
  /* no commas ("214 Lakeview rd Somerville tn 38068"): the words between the street suffix and the state + ZIP */
  if (!cityX) { const m = /\b(?:rd|road|st|street|dr|drive|ln|lane|ave|avenue|hwy|highway|blvd|ct|cove|cv|pkwy|way|pl)\.?\s+([a-z][a-z ]{2,30}?)\s+[a-z]{2}\.?\s*\d{5}\b/i.exec(full); if (m) cityX = normName(m[1]); }
  const street = normName(parts[0]).split(' ').filter(function(w){ return w.length >= 4 && !/^\d/.test(w) && !SUFFIX[w] && !GUESS_SKIP.test(w) && w !== cityX; });
  const words = (cityX && cityX.length >= 4 && !GUESS_SKIP.test(cityX) ? [cityX] : []).concat(street);
  if (!words.length) return [];
  const out = [];
  /* patch PAYOVER 2: completed jobs too (marked "(completed)"; a sub bills after the job is done); the city in the job NAME scores
     highest ("Somerville ceilings"), then in its address / city, then a street word; active first on a tie. A tie shows both. */
  arr(data && data.projects).forEach(function(p){
    if (p.id == null || closed(p) || /^(lost|dead|cancel+ed|declined|rejected|void|merged)$/i.test(s(p.status))) return;
    const nm = ' ' + normName(p.name) + ' ', loc = ' ' + normName([p.city, p.jobCity, p.address, p.siteAddress, p.client].join(' ')) + ' ';
    let w = '', sc = 0;
    if (cityX && cityX.length >= 4 && !GUESS_SKIP.test(cityX)) { if (nm.indexOf(' ' + cityX + ' ') >= 0) { w = cityX; sc = 45; } else if (loc.indexOf(' ' + cityX + ' ') >= 0) { w = cityX; sc = 42; } }
    if (!w) { w = street.filter(function(x){ return (nm + loc).indexOf(' ' + x + ' ') >= 0; })[0] || ''; sc = 40; }
    if (!w) return;
    const noAddr = !s(p.address) && !s(p.siteAddress) && !s(p.street), done = !openJob(p) && /^(completed?|closed|paid|warranty)$/i.test(s(p.status));
    out.push({ pid: s(p.id), name: s(p.name) + (done ? ' (completed)' : ''), address: jobAddr(p), po: s(p.autoPO || p.po), pm: s(p.pm || p.projectManager), conf: sc, guess: true, noAddr: noAddr, completed: done,
      why: 'Best guess: ' + s(p.name) + (done ? ' (completed)' : '') + (noAddr ? ' (job has no address on file)' : '') + ' — "' + w + '" on the invoice' });
  });
  out.sort(function(a, b){ return b.conf - a.conf || (a.completed ? 1 : 0) - (b.completed ? 1 : 0); });
  return out.slice(0, 3);
}

/* ── 11. the whole read for one e-mail ─────────────────────────────────────── */
/* mail: { from:{email,name}, subject, text, date }; files: [{ name, type, buf, ref, hash }];
   deps: { data: { projects, subs, vendors, invs, invoices, gc_deleted_projects }, mailList, ai, fetch, driveExport, now } */
async function analyze(mail, files, deps){
  deps = deps || {};
  const data = deps.data || {}, now = deps.now || Date.now();
  const fw = forwarded(mail);
  const who = { email: fw && fw.email ? fw.email : low(mail.from && mail.from.email), name: fw ? fw.name : s(mail.from && mail.from.name) };
  const subject = fw ? fw.subject : s(mail.subject);
  const ctx = { from: who.email, fromName: who.name, subject: subject };
  const papers = [];
  arr(files).forEach(function(f){ const k = kindOf(f.name, f.type); if (k) papers.push(Object.assign({}, f, { kind: k })); });
  const links = googleLinks(s(mail.text) + '\n' + s(mail.html));
  const linkInfo = [];
  if (!papers.length && links.length) {
    for (const l of links) {
      const g = await fetchGoogle(l, deps);
      linkInfo.push({ url: l.url, kind: l.kind, ok: !!g.ok, via: g.via || '' });
      if (g.ok) { papers.push({ name: 'Google ' + (l.kind === 'file' ? 'Drive file' : l.kind) + ' ' + l.id.slice(0, 8), type: g.type, buf: g.buf, kind: g.kind, link: l.url, fetched: true }); break; }
    }
  }
  /* the best paper: an invoice-looking file first (by name), then PDF / Word / sheet / photo */
  const rank = { pdf: 5, docx: 5, doc: 4, xlsx: 4, xls: 3, csv: 3, image: 2, txt: 1 };
  papers.sort(function(a, b){ return ((/inv|bill|statement|pay\s*app/i.test(b.name) ? 10 : 0) + rank[b.kind]) - ((/inv|bill|statement|pay\s*app/i.test(a.name) ? 10 : 0) + rank[a.kind]); });
  let used = papers[0] || null, text = used && used.buf ? textOf(used.buf, used.kind) : '';   /* patch BULKDROP: a dropped file comes already read (deps.read), without its bytes */
  let src = used ? used.kind : '';
  const bodyText = s(mail.text).replace(/\n>.*$/gm, '');
  if (!used && /\b(invoice|amount\s+due|balance\s+due|total)\b/i.test(bodyText) && /\$?\s*\d[\d,]*\.\d{2}/.test(bodyText)) { text = bodyText; src = 'email body'; }
  const fileHay = papers.map(function(p){ return p.name; }).join(' ') + ' ' + subject;
  let f = null;
  if (deps.read && typeof deps.read === 'object') f = Object.assign({ by: 'crm' }, deps.read);   /* patch BULKDROP: read in the CRM (the 💳 receipt reader's AI) */
  else if (text || used) { try { f = await aiRead(deps.ai, used, text, ctx); } catch (e) { f = null; } }
  const rx = parseText(text, { subject: subject, vendor: who.name });
  if (!f) f = rx;
  else { ['invoiceNumber', 'invoiceDate', 'dueDate', 'terms', 'po', 'jobAddress'].forEach(function(k){ if (!s(f[k]) && s(rx[k])) f[k] = rx[k]; }); if (!(f.total > 0) && rx.total > 0) f.total = rx.total; }
  if (!s(f.jobAddress)) f.jobAddress = findAddress('', subject) || findAddress(fileHay, '');
  const recvDate = centralYmd(mail.date || now);
  const read = { vendor: s(f.vendor) || who.name, vendorEmail: s(f.vendorEmail), invoiceNumber: s(f.invoiceNumber), invoiceDate: s(f.invoiceDate), dueDate: s(f.dueDate), terms: s(f.terms),
    jobAddress: s(f.jobAddress), po: s(f.po), customer: s(f.customer), lines: arr(f.lines), subtotal: r2(f.subtotal), tax: r2(f.tax), retainage: r2(f.retainage), total: r2(f.total),
    weOwe: f.weOwe !== false, isInvoice: f.isInvoice !== false, by: f.by, how: s(f.how) };
  /* the sub */
  const payees = arr(data.subs).concat(arr(data.vendors), supplierRows(data.ccw_suppliers));
  /* patch PAYOVER: GrayCo (any GrayCo company, an @grayco-cs.com address) is the Bill To / Sold To / Ship To party, never the vendor —
     unless a GrayCo person sent GrayCo's own paper (patch PMINV's client invoice, below) */
  const paperFromStaff = staffAddr(mail.from && mail.from.email) && (!fw || staffAddr(fw.email));
  if (!paperFromStaff && isOurs(read.vendor, data)) {
    const vf = vendorFind({ text: text, who: who, read: read, payees: payees, data: data });
    read.vendorRead = read.vendor; read.vendor = vf.vendor; read.vendorBy = vf.by;
    if (!vf.vendor) { read.vendorUnknown = true; read.vendorWhy = 'GrayCo is the Bill To / Ship To on it — the vendor could not be found'; }
  }
  if (!paperFromStaff && isOurs(read.vendorEmail, data)) read.vendorEmail = '';
  const sub = matchSub(payees, { email: who.email || read.vendorEmail, emails: [read.vendorEmail], name: who.name, vendor: read.vendor, hay: fileHay });
  /* the job: the CRM PO on the invoice first (patch MONEY), then the address / customer / job name, then the sub's open jobs */
  const hay = text.slice(0, 20000) + ' ' + fileHay + ' ' + bodyText.slice(0, 4000);
  /* patch SHIPTO (owner 11/13: "match invoices from companies for job address like on ABC"): every address on the paper with the label
     it sits under (ship to / job site / deliver to / job name …; never GrayCo's own, the bill-to / remit-to last) is tried against the
     jobs, this vendor's usual spot first (_lib/shipto.js) */
  const SH = require('./shipto.js');
  const bj = SH.bestJob({ read: read, text: s(text) + '\n' + s(deps.shipText), projects: data.projects, deleted: data.gc_deleted_projects, po: read.po, customer: read.customer,
    hay: text.slice(0, 20000) + ' ' + s(deps.shipText).slice(0, 20000) + ' ' + fileHay, mailList: deps.mailList, data: data, sub: sub, fromEmail: who.email });
  const jm = bj.jm;
  read.addrs = bj.cands.filter(function(c){ return c.kind !== 'ours'; }).slice(0, 6).map(function(c){ return { label: c.label, address: c.address, zip: c.zip, kind: c.kind }; });
  if (!s(read.customer) && bj.jobName) read.customer = bj.jobName.slice(0, 120);
  let shipTo = null;
  if (bj.pick && bj.pick.kind !== 'read' && jm.best && jm.best.conf >= 50) {
    shipTo = { label: bj.pick.label || 'address', address: bj.pick.address, zip: bj.pick.zip, tpl: !!(bj.tpl && bj.tpl.label === bj.pick.label) };
    read.jobAddress = bj.pick.address + (bj.pick.zip ? ' ' + bj.pick.zip : '');
    jm.best = Object.assign({}, jm.best, { why: 'matched by the ' + (bj.pick.label ? bj.pick.label + ' ' : '') + 'address ' + bj.pick.address + (shipTo.tpl ? ' (where ' + s(read.vendor || (sub && sub.name)) + ' prints the job)' : '') + (jm.best.why ? ' · ' + jm.best.why : '') });
    jm.top = [jm.best].concat(arr(jm.top).filter(function(x){ return x.pid !== jm.best.pid; })).slice(0, 3);
  }
  let job = jm.best, how = job ? 'match' : '';
  const pj = poJob(data.projects, { po: read.po, hay: hay }, data.gc_deleted_projects);
  /* patch INVJOB: an explicit PO ("PO #: X901", the PO field) still wins (patch MONEY) — only a bare "X901" in the text is weak (scoreJob) */
  if (pj) {
    const sc = scoreJob(pj, { jobAddress: read.jobAddress, po: s(pj.autoPO || pj.po), customer: read.customer, hay: hay });
    job = Object.assign(sc, { conf: Math.max(97, sc.conf), why: 'PO ' + s(pj.autoPO || pj.po) + ' on the invoice' + (sc.why && !/^PO /.test(sc.why) ? ' · ' + sc.why : '') });
    jm.top = [job].concat(arr(jm.top).filter(function(x){ return x.pid !== job.pid; })).slice(0, 3); jm.certain = true; how = 'po';
  }
  /* patch PMINV (owner 12/4: "PMs send invoices they made on their phone to invoices@ — match the correct job for him"): a GrayCo
     person (an @grayco-cs.com sender, not forwarding someone else's bill) sending an invoice GrayCo issued (GrayCo is the vendor
     on the paper) is a CLIENT invoice, never a bill to pay. Its job: the customer / job name on the paper, close spellings too
     ("Annadale" = "Annandale"), the sender's own jobs first. */
  const staffSent = /@grayco-cs\.com$/.test(low(mail.from && mail.from.email)) && (!fw || /@grayco-cs\.com$/.test(low(fw.email)));
  const ourPaper = /gray\s*co\b/i.test(s(read.vendor)) && !(sub && sub.conf >= 80 && !/gray\s*co/i.test(s(sub.name)));
  const pmClient = deps.kind !== 'receipt' && staffSent && ourPaper;
  if (pmClient && !jm.certain) {
    const pj2 = pmJob(data, read, who, hay);
    if (pj2) { job = pj2; jm.top = [job].concat(arr(jm.top).filter(function(x){ return x.pid !== job.pid; })).slice(0, 3); jm.certain = true; how = 'pm'; }
  }
  let payKind = pmClient ? 'client' : deps.kind === 'receipt' ? 'supplier' : deps.kind === 'client_invoice' ? 'client' : payeeKind(sub ? payees.find(function(x){ return s(x.id) === sub.id; }) : null, read.vendor || who.name);
  /* patch BULKDROP: the reader said "a supplier's bill" — a supplier unless the payee is a sub on the CRM's list (isSub true) */
  if (deps.payee === 'supplier' && payKind === 'sub' && !(sub && sub.conf >= 80 && (payees.find(function(x){ return s(x.id) === sub.id; }) || {}).isSub === true)) payKind = 'supplier';
  /* patch PAYOVER: a materials bill (shingles, bundles, underlayment …, SKU / qty / unit price, Sold To / Ship To) or a sender on the
     vendors / suppliers list is a SUPPLIER invoice (materials cost, the materials approval) — a sub on the sub list billing labor stays a sub */
  if (payKind === 'sub' && !pmClient && deps.kind !== 'client_invoice') {
    const sig = supplierSignals({ text: text, read: read, who: who, payees: payees, sub: sub });
    if (sig.supplier) { payKind = 'supplier'; read.supplierWhy = sig.why; }
  }
  if (!jm.certain && payKind === 'sub' && sub && sub.conf >= 80) {
    const open = subOpenJobs(data, sub, now);
    /* patch INVJOB: the bill names a street address that is not on the sub's open job (another street, or a city only) → a suggestion, never placed by itself */
    const oVs = open.length === 1 ? addrVs(read.jobAddress, open[0]) : '';
    /* patch BILLMATCH: "the sub's only open job" alone is not enough — the bill must name its PO, street address or customer */
    const oBasis = open.length === 1 ? billBasis(arr(data.projects).find(function(p){ return s(p.id) === open[0].pid; }) || {}, { jobAddress: read.jobAddress, po: read.po, customer: read.customer, hay: hay }) : [];
    if (open.length === 1 && (oVs === 'other' || oVs === 'none')) { const o = Object.assign({}, open[0], { conf: 60, why: open[0].why + ' — but the bill\'s address ' + s(read.jobAddress) + ' is ' + (oVs === 'other' ? 'another street' : 'not on this job') }); if (!job || job.conf < 60) job = o; jm.top = (job === o ? [o] : [job, o]).concat(arr(jm.top).filter(function(x){ return x.pid !== o.pid && (!job || x.pid !== job.pid); })).slice(0, 3); }
    else if (open.length === 1 && oBasis.indexOf('po') < 0 && (!job || job.conf < 85 || job.pid === open[0].pid)) { const o = Object.assign({}, open[0], { conf: 60, why: open[0].why + (oBasis.length ? ' — a likely job (' + oBasis.join(' + ') + ' on the bill, no PO): the office approves it' : ' — but no PO, street address or customer name of this job on the bill'), basis: oBasis }); if (!job || job.conf < 60) job = o; else if (job.pid === o.pid) job = Object.assign({}, job, { why: s(job.why) + ' · the sub\'s only open job' });   /* MATCHOK: keep the stronger (address) reason */ jm.top = [job].concat(arr(jm.top).filter(function(x){ return x.pid !== job.pid; })).slice(0, 3); }   /* patch BILLMATCH: a suggestion → 🧾 Match this invoice */
    else if (open.length === 1 && (!job || job.conf < 85 || job.pid === open[0].pid)) { job = Object.assign({}, open[0], { basis: oBasis }); jm.top = [job].concat(arr(jm.top).filter(function(x){ return x.pid !== job.pid; })).slice(0, 3); jm.certain = true; how = 'sub'; }
    else if (open.length > 1) jm.top = arr(jm.top).concat(open.filter(function(o){ return !arr(jm.top).some(function(x){ return x.pid === o.pid; }); }).map(function(o){ return Object.assign({}, o, { conf: 60, why: 'one of the sub\'s open jobs' }); })).slice(0, 5);
  }
  /* patch MATCHOK: a rule the office approved ("remember this": this vendor + these words → this job) files it by itself */
  if (!jm.certain) {
    try {
      const MO = require('./matchok.js'), rules = data.gc_match_rules ? MO.ruleList(data.gc_match_rules) : null;
      const rr = rules && rules.length ? MO.ruleFor({ vendor: (sub && sub.conf >= 80 && sub.name) || read.vendor || who.name, text: hay + ' ' + s(read.jobAddress) + ' ' + s(read.po) }, rules) : null;
      const rp = rr ? arr(data.projects).find(function(p){ return s(p.id) === s(rr.pid) && MO.liveJob(p); }) : null;
      if (rp) { job = { pid: s(rp.id), name: s(rp.name), address: jobAddr(rp), po: s(rp.autoPO || rp.po), pm: s(rp.pm || rp.projectManager), conf: 99, why: 'the office\'s remembered rule: ' + MO.ruleText(rr), basis: ['rule'] }; jm.top = [job].concat(arr(jm.top).filter(function(x){ return x.pid !== job.pid; })).slice(0, 3); jm.certain = true; how = 'approved'; }
    } catch (e) {}
  }
  /* patch JOBMATCH (owner 12/9: "These matches jobs wrong from invoices this can't happen it should be matching from address pos and dates on
     invoices"): the one matcher (_lib/jobmatch.js) has the last word. A job the invoice's own PO / job street address contradicts is never
     booked by itself (a remembered rule, a customer name, the sub's only open job included); the ONE job with the invoice's PO or exact
     street address (house # + street, Rd = Road …, the ZIP agreeing) — or, with neither on it, the ONE job active on its date that has
     this sub on it — is booked by itself. Not certain → 🧾 Match this invoice with what was found and the candidates. The street is the
     address the reader / ship-to found (read.jobAddress), never the vendor's letterhead in the text. */
  try {
    const JMX = require('./jobmatch.js');
    const jmOpt = { deleted: data.gc_deleted_projects, ours: s(process.env.GC_OWN_ADDRESSES).split(';').filter(Boolean) };
    const jdoc = { text: hay, address: s(read.jobAddress), addrOnly: true, po: s(read.po), date: s(read.invoiceDate) || recvDate,
      subId: sub && sub.conf >= 80 ? s(sub.id) : '', subName: (sub && sub.conf >= 80 && sub.name) || s(read.vendor), vendor: s(read.vendor) || who.name };
    const jmx = JMX.match(jdoc, data.projects, jmOpt);
    const jobOf = function(pid, why){ const p = arr(data.projects).find(function(x){ return s(x.id) === s(pid); }); const sc = scoreJob(p, { jobAddress: read.jobAddress, po: read.po, customer: read.customer, hay: hay }); return Object.assign(sc, { conf: Math.max(96, sc.conf), why: why, basis: [jmx.by] }); };
    read.jobMatch = { by: jmx.certain ? jmx.by : '', why: jmx.why, label: jmx.label, found: jmx.found, noJobAt: jmx.noJobAt };
    if (jm.certain && job && s(job.pid)) {
      const c = JMX.check(jdoc, job.pid, data.projects, jmOpt);
      if (c.state === 'conflict') {
        const was = Object.assign({}, job, { conf: Math.min(num(job.conf), 60), why: s(job.why) + ' — but ' + c.why });
        jm.certain = false; how = 'match'; job = was;
        if (jmx.certain && jmx.pid !== s(was.pid)) { job = jobOf(jmx.pid, jmx.why); jm.certain = true; how = jmx.by; }
        jm.top = [job].concat(job === was ? [] : [was], arr(jm.top).filter(function(x){ return x.pid !== job.pid && x.pid !== was.pid; })).slice(0, 3);
      }
    } else if (!jm.certain && jmx.certain && !jm.twoJobs) {
      job = job && s(job.pid) === jmx.pid ? Object.assign({}, job, { conf: Math.max(96, num(job.conf)), why: s(job.why).replace(/ — (a likely job|but no PO)[^·]*$/, '') || jmx.why, basis: [jmx.by] }) : jobOf(jmx.pid, jmx.why); jm.certain = true; how = jmx.by;
      jm.top = [job].concat(arr(jm.top).filter(function(x){ return x.pid !== job.pid; })).slice(0, 3);
    }
    if (!jm.certain) arr(jmx.cands).filter(function(c){ return c.score >= 90 || /another house number/.test(c.why); }).forEach(function(c){ if (!arr(jm.top).some(function(x){ return x.pid === c.pid; })) jm.top = arr(jm.top).concat([{ pid: c.pid, name: c.name, address: c.address, po: c.po, conf: Math.min(80, c.score), why: c.why }]).slice(0, 5); });
  } catch (e) {}
  /* patch PAYOVER: a GrayCo PO that is not a job's PO — the CRM's material orders (orders@ / gc_orders) carry it and their job */
  if (!jm.certain && s(read.po)) {
    const oj = orderJob(data, read.po);
    if (oj) { job = oj; jm.top = [job].concat(arr(jm.top).filter(function(x){ return x.pid !== job.pid; })).slice(0, 3); jm.certain = true; how = 'order'; }
  }
  /* patch PAYOVER: nothing matched by address → jobs whose name / city carries the invoice's city or street word (a job with no address on
     file, owner 12/11: "Brinkley - CDI") — a suggestion in 🧾 Match only, never booked by itself */
  if (!jm.certain && (!job || num(job.conf) < 50) && s(read.jobAddress)) {
    const gs = guessJobs(data, read.jobAddress, s(text) + '\n' + bodyText + '\n' + subject).filter(function(g){ return !arr(jm.top).some(function(x){ return x.pid === g.pid; }); });
    if (gs.length) jm.top = arr(jm.top).concat(gs).slice(0, 5);
  }
  const pay = payDateFor(recvDate, read, calOf(data));
  const proj = job ? arr(data.projects).find(function(p){ return s(p.id) === job.pid; }) : null;
  /* patch ACCTJOB: an account job (a running list of small jobs) — the work order the invoice / bill names ("WO-3", the unit, its title); none named → it stays on the account */
  if (proj && job && AJ().isAcct(proj)) { const wo = AJ().woFor(proj, [hay, s(read.customer), s(read.jobAddress), s(read.memo), s(read.description), arr(read.lines).map(function(l){ return s(l && (l.desc || l.description)); }).join(' '), s(subject)].join(' ')); job = Object.assign({}, job, { wo: wo || null, acct: true }); }
  const subRec = sub ? payees.find(function(x){ return s(x.id) === sub.id; }) : null;
  const retPct = proj ? retainageFor(proj, subRec || (sub ? { id: sub.id, name: sub.name, retainagePct: sub.retainagePct } : null)) : 0;
  const retainage = read.retainage > 0 ? read.retainage : (retPct ? r2(read.total * retPct / 100) : 0);
  const expDup = read.total > 0 && payKind === 'supplier' ? findExpDup({ invoiceNumber: read.invoiceNumber, total: read.total, vendor: (sub && sub.name) || read.vendor || who.name, date: read.invoiceDate || recvDate, expenses: data.expenses, files: papers, mailId: s(deps.selfId) }) : null;   /* patch SAMEBUY: + the files, the e-mail */
  const dup = expDup || (read.total > 0 && payKind !== 'client' ? findDup({ invoiceNumber: read.invoiceNumber, total: read.total, address: read.jobAddress, pid: job && (jm.certain || (Array.isArray(job.basis) && job.basis.indexOf('address') >= 0)) ? job.pid : ''   /* MATCHOK: the likely job by its address still flags a duplicate (a check, not a filing) */ , subId: sub && sub.conf >= 80 ? sub.id : '', subName: (sub && sub.name) || read.vendor,
    fromEmail: who.email, recvDate: recvDate, invoices: arr(data.invs).concat(arr(data.invoices)), mailList: deps.mailList, selfId: deps.selfId }) : null)
    || (read.total > 0 && payKind === 'client' ? clientDup(read, arr(data.invs).concat(arr(data.invoices))) : null);
  let route = 'book', why = '';
  if (!used && !text) { route = links.length ? 'link' : 'review'; why = links.length ? 'the invoice is a Google link the CRM could not open' : 'no invoice file or invoice text was found'; }
  else if (dup) { route = 'dup'; why = dup.why; }
  else if (!(read.total > 0)) { route = 'match'; why = 'the amount could not be read'; }
  else if (payKind === 'sub' && (!read.isInvoice || !read.weOwe)) { route = 'review'; why = 'it does not say GrayCo owes it (paid, a statement or not an invoice)'; }
  else if (!jm.certain && jm.twoJobs) { route = 'match'; why = 'the invoice names two job addresses (' + arr(jm.top).map(function(x){ return s(x.name); }).join(' / ') + ') — pick the job once; the CRM learns where this vendor prints it'; }   /* patch SHIPTO */
  else if (!jm.certain) { route = 'match'; why = job ? 'the job is not certain (best ' + job.conf + '%: ' + job.why + ')' : 'no job matched' + (read.po ? ' (PO "' + read.po + '" is not a CRM job)' : '') + (read.jobAddress ? ' "' + read.jobAddress + '"' : ''); }
  else if (payKind === 'sub' && (!sub || sub.conf < 80)) { route = 'match'; why = 'the sub is not on the CRM\'s sub list' + (read.vendor ? ' ("' + read.vendor + '")' : ''); }
  /* patch SUBSCOPE (owner 12/9: "Sometimes subs send invoices and I didn't mark them on the job yet for their portal … If that's the case
     that's a real invoice — mark them on the job and put in portal and receive the invoice, match by address or PO"): a sub's invoice whose
     job is EXACT — the job's PO (the PO rule above) or ONE job with the very same street address (house number + street, never GrayCo's
     own address, the ZIP agreeing) — while that sub is NOT on the job: it is booked on that job as usual (pending approval) and the CRM
     puts the sub on the job (assignSub: 'po' | 'address'; scope "Their trades", else "Entire job"). Not exact → as before (🧾 Match). */
  let assignSub = '';
  try {
    if (payKind === 'sub' && sub && sub.conf >= 80 && read.total > 0 && read.isInvoice && read.weOwe && !dup && (route === 'book' || route === 'match')) {
      const ex = exactJob(data, read, how, job, jm);
      const xp = ex ? arr(data.projects).find(function(p){ return s(p.id) === ex.pid; }) : null;
      const onIt = xp ? arr(xp.subs).some(function(x){ return !/^removed|reject|declin/i.test(s(x.status)) && !s(x.removedAt) && x.deleted !== true && ((s(x.subId) && s(x.subId) === s(sub.id)) || (!s(x.subId) && sameSub(x.name || x.company, sub.name))); })
        || arr(xp.subAgreements).some(function(x){ return !/void|cancel|reject|declin/i.test(s(x && x.status)) && ((s(x.subId) && s(x.subId) === s(sub.id)) || (!s(x.subId) && sameSub(x.sub || x.name, sub.name))); }) : true;   /* a subcontract on the job = on it */
      if (xp && !onIt) {
        if (route === 'match' && ex.by === 'address' && !jm.twoJobs) {
          const sc = scoreJob(xp, { jobAddress: read.jobAddress, po: read.po, customer: read.customer, hay: '' });
          job = Object.assign(sc, { conf: Math.max(96, sc.conf), why: 'the job address ' + jobAddr(xp) + ' (exact) — ' + s(sub.name) + ' was not on the job yet: added from this invoice' });
          jm.top = [job].concat(arr(jm.top).filter(function(x){ return x.pid !== job.pid; })).slice(0, 3); jm.certain = true; how = 'address'; route = 'book'; why = '';
        }
        if (route === 'book' && job && s(job.pid) === ex.pid) {
          assignSub = ex.by;
          /* JOBMATCH books an exact address itself: still say the sub was added from this invoice */
          if (!/added from this invoice/.test(s(job.why))) job = Object.assign({}, job, { why: s(job.why) + ' — ' + s(sub.name) + ' was not on the job yet: added from this invoice' });
        }
      }
    }
  } catch (e) { assignSub = ''; }
  return { v: 1, assignSub: assignSub, route: route, why: why, src: src, payee: payKind, kind: pmClient ? 'client_invoice' : deps.kind || 'sub_invoice', pmSent: pmClient ? who.email : '', jobBy: jm.certain ? how || 'match' : '', file: used ? { name: s(used.name), kind: used.kind, ref: s(used.ref), link: s(used.link) } : null,
    read: read, sub: sub ? { id: sub.id, name: sub.name, conf: sub.conf, why: sub.why } : { id: '', name: read.vendor || who.name, conf: 0, why: 'not on the sub list' },
    job: job, top: jm.top, certain: !!jm.certain, dup: dup, recvDate: recvDate, payDate: pay.payDate, ruleDate: pay.ruleDate, payRule: pay.rule, byTerms: pay.byTerms,
    retainagePct: retPct, retainage: retainage, net: r2(read.total - retainage), fromEmail: who.email, fromName: who.name, subject: subject,
    shipTo: shipTo, tpl: bj.tpl || null,   /* patch SHIPTO */
    forwardedBy: fw ? fw.by : '', links: linkInfo.length ? linkInfo : links.map(function(l){ return { url: l.url, kind: l.kind, ok: false }; }), at: new Date(now).toISOString() };
}

/* patch PMINV: the job a GrayCo person's own invoice is for — words of 5+ letters from the paper's customer / job address
   (close spellings: one letter off, two for long words) against each open job's name / customer, the sender's jobs first.
   One clear job → it; a tie → none (a person picks). */
/* patch SUBSCOPE: the EXACT job of a sub's invoice — the PO rule (how 'po', certain), or the one open job with the same street address
   (house number + street name + suffix, the ZIP agreeing when both have one); GrayCo's own address never counts */
function ownKeys(){ try { return require('./shipto.js').ours(); } catch (e) { return {}; } }
function zipIn(t){ const m = /\b(\d{5})(?:-\d{4})?\s*$/.exec(s(t)) || /\b[A-Z]{2}\s+(\d{5})\b/i.exec(s(t)); return m ? m[1] : ''; }
function sameStreet(a, b){ return !!(a && b && a.num && a.num === b.num && a.name === b.name && (!a.suffix || !b.suffix || a.suffix === b.suffix)); }
function exactJob(data, read, how, job, jm){
  if (how === 'po' && jm && jm.certain && job && s(job.pid)) return { by: 'po', pid: s(job.pid) };
  const a = addrParts(read && read.jobAddress); if (!a || !a.num) return null;
  if (ownKeys()[a.key]) return null;
  const z = zipIn(read.jobAddress), dead = {};
  arr(data && data.gc_deleted_projects).forEach(function(x){ dead[s(x && typeof x === 'object' ? x.id : x)] = 1; });
  const hits = arr(data && data.projects).filter(function(p){
    if (p.id == null || dead[s(p.id)] || p.deleted === true || !openJob(p)) return false;
    const pa = addrParts(jobAddr(p)); if (!sameStreet(a, pa)) return false;
    const pz = zipIn(jobAddr(p)); return !(z && pz && z !== pz);
  });
  return hits.length === 1 ? { by: 'address', pid: s(hits[0].id) } : null;
}
function AJ(){ return require('./acctjob.js'); }   /* patch ACCTJOB */
function pmJob(data, read, who, hay){
  const words = function(t){ return normName(t).split(' ').filter(function(w){ return w.length >= 5 && !/^(apartments?|building|gardens?|street|avenue|suite|memphis|invoice|construction|services|grayco)$/.test(w); }); };
  const want = words(s(read.customer) + ' ' + s(read.jobAddress));
  if (!want.length) return null;
  const near = function(a, b){ return a === b || (Math.min(a.length, b.length) >= 5 && lev(a, b) <= (Math.min(a.length, b.length) >= 8 ? 2 : 1)); };
  const nm = low(who && who.name), last = nm.split(/\s+/).filter(Boolean).pop() || '', local = low(who && who.email).split('@')[0];
  const mine = function(p){ const pm = low(p.pm || p.projectManager); return !!pm && ((nm && pm === nm) || (last.length >= 3 && pm.indexOf(last) >= 0) || (local.length >= 4 && pm.replace(/[^a-z]/g, '').indexOf(local.slice(1)) >= 0)); };
  const rows = arr(data.projects).filter(function(p){ return p && p.id != null && !closed(p) && !/^(complete|completed|closed|paid)$/i.test(s(p.status)); }).map(function(p){
    const have = words(s(p.name) + ' ' + s(p.client || p.customer || p.clientName));
    const hits = want.filter(function(w){ return have.some(function(h){ return near(w, h); }); }).length;
    return { p: p, hits: hits, mine: mine(p) };
  }).filter(function(r){ return r.hits > 0; });
  if (!rows.length) return null;
  rows.sort(function(a, b){ return (b.hits - a.hits) || ((b.mine ? 1 : 0) - (a.mine ? 1 : 0)); });
  let best = rows[0];
  const tied = rows.filter(function(r){ return r.hits === best.hits && r.mine === best.mine; });
  /* patch ACCTJOB: the same customer's account job (a running list of small jobs) and a job split from it — the account, unless the
     paper names the split job's own words (then it has more hits) */
  const tiedAcct = tied.filter(function(r){ return r.p.acctJob === true; });
  if (tied.length > 1 && tiedAcct.length === 1) best = tiedAcct[0];
  const tie = tied.length > 1 && best !== tiedAcct[0];
  if (tie) return null;
  if (!best.mine && rows.some(function(r){ return r.mine; })) return null;
  const p = best.p;
  return { pid: s(p.id), name: s(p.name), address: jobAddr(p), po: s(p.autoPO || p.po), pm: s(p.pm || p.projectManager), conf: best.mine ? 92 : 86,
    why: 'the job name on the invoice (' + s(read.customer || read.jobAddress).slice(0, 60) + ')' + (best.mine ? ' · sent by its PM' : ''), basis: ['customer'] };
}
/* a QuickBooks copy of an invoice the CRM already has (same invoice #) — nothing to add */
function clientDup(read, invoices){
  const k = invKey(read.invoiceNumber); if (!k) return null;
  const hit = arr(invoices).find(function(iv){ return !/^(sub|supplier)$/i.test(s(iv.type)) && invKey(iv.invNum || iv.invNo || iv.number || iv.qbDocNumber) === k; });
  return hit ? { invId: s(hit.id), why: 'invoice # ' + s(read.invoiceNumber) + ' is already in ▥ Invoices', same: true } : null;
}
function fileHash(buf){ return crypto.createHash('sha256').update(buf).digest('hex'); }
module.exports = { STORE_RE, NATIONAL_RE, openJob, addrVs, analyze, parseText, docxText, xlsxText, docText, pdfText, csvText, textOf, kindOf, typeFor, unzipEntries, addrParts, findAddress, matchJob, matchSub, scoreJob,
  payRule, payDateFor, calOf, expectDate, centralYmd, findDup, invKey, forwarded, googleLinks, fetchGoogle, retainageFor, aiRead, AI_TOOL, fileHash,
  poJob, poTokens, subOpenJobs, payeeKind, payDateOf, emailsOf, isOurs, vendorFind, supplierSignals, orderJob, guessJobs, unEnt,   /* patch PAYOVER */ supplierRows, findExpDup, ownInvoice, clientDup, sameSub, normName, pmJob, exactJob, dateIn };   /* patch ALLRECEIPTS: + dateIn */   /* patch SUBSCOPE: + exactJob */   /* patch INVMAIL: + sameSub, normName */
