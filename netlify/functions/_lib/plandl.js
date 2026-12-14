/* patch PLANDL (owner 12/14: "When people are downloading our plan files they say when they download they can't open the files themselves").
   Subs / bidders downloading plans, specs and addenda from the bid site (bids.grayco-cs.com, the CRM's 🔨 Sub Portal tab) got a file their
   computer / phone could not open. The causes found:
     1. the saved file had no extension — a plan copied from the CRM (📢 Put on bid portal, the Lead Inbox, plan pickup) keeps the CRM
        document's display name ("Architectural Drawings", "Sheet A-101") and the bid site saved it under that name; the real extension
        was only in the CRM file reference ("sb:crm-files/<sha256>.pdf"). The ⬇ All plans ZIP named its entries the same way.
     2. a wrong Content-Type — the CRM document's `type` is often not a MIME type ("pdf", "Plans", "") and was handed to the file store
        as the Content-Type ("pdf" / application/octet-stream), and a copied DWG was listed as application/pdf.
     3. an expired link — the bid site signs every file link for 1 hour when the job opens; a phone that comes back to the page later
        downloaded the file store's JSON error ("exp claim timestamp check failed") under the plan's name.
     4. a file that is not in the file store any more downloaded an error page instead of saying so.
   This file holds the shared rules (server: subportal.js file-url / plans-zip, _lib/bid-portal.js copyFile; the bid app has the same
   rules in subportal-app/src/plandl.js):
     typeFor(name)            → the MIME type of a file name's extension ('' when unknown)
     fixType(type, name, ref) → a real MIME type: the given one when it is a valid type that fits, else the extension's, else octet-stream
     fixName(name, ref, type) → a safe download name that ALWAYS ends in the file's real extension (from the name, the stored ref, the type)
     extOf(name)              → 'pdf' / 'dwg' / … ('' when none) */
'use strict';
const TYPES = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', tif: 'image/tiff', tiff: 'image/tiff',
  heic: 'image/heic', heif: 'image/heif', bmp: 'image/bmp', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12',
  csv: 'text/csv', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', txt: 'text/plain',
  rtf: 'application/rtf', dwg: 'application/acad', dxf: 'image/vnd.dxf', dwf: 'model/vnd.dwf', zip: 'application/zip', msg: 'application/vnd.ms-outlook',
  eml: 'message/rfc822', odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet', pages: 'application/vnd.apple.pages',
  rvt: 'application/octet-stream', skp: 'application/vnd.sketchup.skp'
};
const BY_TYPE = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/tiff': 'tif',
  'image/heic': 'heic', 'image/heif': 'heif', 'application/msword': 'doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx', 'text/csv': 'csv', 'text/plain': 'txt',
  'application/zip': 'zip', 'application/x-zip-compressed': 'zip', 'application/acad': 'dwg', 'image/vnd.dwg': 'dwg', 'application/dwg': 'dwg', 'image/vnd.dxf': 'dxf',
  'application/rtf': 'rtf', 'application/vnd.ms-powerpoint': 'ppt', 'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx' };
/* a few words people use in a `type` field that are not MIME types */
const WORDS = { pdf: 'pdf', image: '', photo: 'jpg', picture: 'jpg', drawing: '', dwg: 'dwg', autocad: 'dwg', zip: 'zip', word: 'docx', excel: 'xlsx' };
function s(v){ return v == null ? '' : String(v).trim(); }
function extOf(n){ const m = /\.([A-Za-z0-9]{1,6})$/.exec(s(n).split(/[?#]/)[0]); return m ? m[1].toLowerCase() : ''; }
function knownExt(e){ return !!e && Object.prototype.hasOwnProperty.call(TYPES, e); }
function typeFor(n){ const e = extOf(n); return knownExt(e) ? TYPES[e] : ''; }
function validMime(t){ return /^[a-z]+\/[a-z0-9][a-z0-9.+_-]*$/i.test(s(t).split(';')[0].trim()); }
function extFromType(t){ const v = s(t).split(';')[0].trim().toLowerCase(); if (BY_TYPE[v]) return BY_TYPE[v]; if (WORDS[v]) return WORDS[v]; return knownExt(v) ? v : ''; }
/* the stored file's own extension — a file store ref keeps it even when the display name lost it */
function refExt(ref){ const e = extOf(s(ref).replace(/^sb:/, '')); return knownExt(e) ? e : ''; }
function fixType(type, name, ref){
  const t = s(type).split(';')[0].trim().toLowerCase(), byName = typeFor(name) || (refExt(ref) ? TYPES[refExt(ref)] : '');
  if (validMime(t) && t !== 'application/octet-stream' && t !== 'binary/octet-stream') {
    /* a valid type that contradicts the extension (a DWG listed as application/pdf) — the extension wins */
    if (byName && extFromType(t) && extFromType(t) !== extOf(name || ref) && extFromType(t) !== refExt(ref)) return byName;
    return t;
  }
  return byName || (TYPES[extFromType(t)] || '') || 'application/octet-stream';
}
function fixName(name, ref, type){
  let n = s(name).replace(/[\u0000-\u001f\u007f"\\/:*?<>|]+/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '');
  if (!n) n = 'GrayCo plan';
  const have = extOf(n);
  if (knownExt(have)) return n.slice(-150);
  const e = refExt(ref) || extFromType(type);
  return (e ? n.slice(0, 140) + '.' + e : n.slice(0, 150)) || 'file';
}
/* the first bytes of a file → its real extension ('' when not known) — for a stored file whose name, ref and type all lost it */
function sniffExt(b){
  if (!b || b.length < 4) return '';
  const a = function(i){ return b[i]; }, str = function(i, n){ return String.fromCharCode.apply(null, Array.prototype.slice.call(b, i, i + n)); };
  if (str(0, 4) === '%PDF') return 'pdf';
  if (a(0) === 0x50 && a(1) === 0x4B && (a(2) === 3 || a(2) === 5) && (a(3) === 4 || a(3) === 6)) return 'zip';
  if (/^AC10[0-9]{2}$/.test(str(0, 6))) return 'dwg';
  if (a(0) === 0x89 && str(1, 3) === 'PNG') return 'png';
  if (a(0) === 0xFF && a(1) === 0xD8 && a(2) === 0xFF) return 'jpg';
  if (str(0, 4) === 'GIF8') return 'gif';
  if ((a(0) === 0x49 && a(1) === 0x49 && a(2) === 0x2A) || (a(0) === 0x4D && a(1) === 0x4D && a(3) === 0x2A)) return 'tif';
  if (a(0) === 0xD0 && a(1) === 0xCF && a(2) === 0x11 && a(3) === 0xE0) return 'doc';
  return '';
}
/* does this look like an error page / JSON message instead of the file? (an expired / bad signed link answers JSON) */
function looksLikeError(b, type){
  const t = s(type).toLowerCase(); if (/json|html/.test(t)) return true;
  if (!b || !b.length) return true;
  const head = String.fromCharCode.apply(null, Array.prototype.slice.call(b, 0, 64)).trim().toLowerCase();
  return /^(\{\s*"(statuscode|error|message)"|<!doctype html|<html)/.test(head);
}
module.exports = { TYPES, extOf, typeFor, fixType, fixName, refExt, validMime, extFromType, sniffExt, looksLikeError, MISSING: 'File missing — ask GrayCo.' };
