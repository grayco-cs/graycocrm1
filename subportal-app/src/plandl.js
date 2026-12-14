/* patch PLANDL (owner 12/14: subs said the plan files they download from the bid site will not open on their computer / phone).
   The bid app's side of netlify/functions/_lib/plandl.js (same rules):
   · every download name ends in the file's real extension (fixName), every saved blob has a real MIME type (typeFor);
   · a file kept inline in an old record (a data: link, bare base64 text, a JSON-wrapped or double-encoded data: link) is DECODED to its
     bytes before it is saved (decodeStored) — never saved as the text;
   · a stored file gets a FRESH link from the server on every click (file-url — the server checks the person may open it, that the file
     is really there, and names it): a page left open on a phone no longer downloads the file store's "link expired" JSON under a .pdf name;
   · a file the server says is missing shows "File missing — ask GrayCo." instead of downloading an error page. */
export const MISSING = 'File missing — ask GrayCo.';
export const EXPIRED = 'This file link ran out — reload the page and tap it again.';
export const TYPES = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', tif: 'image/tiff', tiff: 'image/tiff',
  heic: 'image/heic', heif: 'image/heif', bmp: 'image/bmp', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12',
  csv: 'text/csv', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', txt: 'text/plain',
  rtf: 'application/rtf', dwg: 'application/acad', dxf: 'image/vnd.dxf', dwf: 'model/vnd.dwf', zip: 'application/zip', msg: 'application/vnd.ms-outlook',
  eml: 'message/rfc822', odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet', pages: 'application/vnd.apple.pages',
};
const BY_TYPE = {};
Object.keys(TYPES).forEach(k => { if (!BY_TYPE[TYPES[k]]) BY_TYPE[TYPES[k]] = k; });
BY_TYPE['image/jpeg'] = 'jpg'; BY_TYPE['image/tiff'] = 'tif'; BY_TYPE['application/x-zip-compressed'] = 'zip'; BY_TYPE['image/vnd.dwg'] = 'dwg'; BY_TYPE['application/dwg'] = 'dwg';

const str = v => (v == null ? '' : String(v).trim());
export function extOf(n) { const m = /\.([A-Za-z0-9]{1,6})$/.exec(str(n).split(/[?#]/)[0]); return m ? m[1].toLowerCase() : ''; }
export function typeFor(n) { return TYPES[extOf(n)] || ''; }
function extFromType(t) { const v = str(t).split(';')[0].trim().toLowerCase(); return BY_TYPE[v] || (TYPES[v] ? v : ''); }
/** A safe file name that ends in its real extension (from the name, else the type, else the bytes). */
export function fixName(name, type, sniffed) {
  let n = str(name).replace(/[\u0000-\u001f\u007f"\\/:*?<>|]+/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '') || 'GrayCo plan';
  if (TYPES[extOf(n)]) return n.slice(-150);
  const e = extFromType(type) || sniffed || '';
  return e ? n.slice(0, 140) + '.' + e : n.slice(0, 150);
}
export function sniffExt(b) {
  if (!b || b.length < 4) return '';
  const t = (i, n) => String.fromCharCode.apply(null, Array.prototype.slice.call(b, i, i + n));
  if (t(0, 4) === '%PDF') return 'pdf';
  if (b[0] === 0x50 && b[1] === 0x4B && (b[2] === 3 || b[2] === 5)) return 'zip';
  if (/^AC10\d\d$/.test(t(0, 6))) return 'dwg';
  if (b[0] === 0x89 && t(1, 3) === 'PNG') return 'png';
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'jpg';
  if (t(0, 4) === 'GIF8') return 'gif';
  return '';
}

function b64Bytes(b64) {
  const clean = String(b64).replace(/[\s\r\n]+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!clean || /[^A-Za-z0-9+/=]/.test(clean)) return null;
  let bin; try { bin = atob(clean); } catch (e) { return null; }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const asText = b => { try { return new TextDecoder('utf-8', { fatal: false }).decode(b); } catch (e) { return ''; } };
/**
 * The bytes of a file kept inline in a record → a Blob with the right type (null when it holds no file). Takes a data: link,
 * bare base64 text, a JSON-wrapped one ({"data":"data:…"}), and a data: link whose bytes are themselves a data: link (double-encoded).
 */
export function decodeStored(v, name, depth = 0) {
  let s0 = str(v);
  if (!s0 || depth > 2) return null;
  if (s0[0] === '{') { try { const j = JSON.parse(s0); const inner = j && (j.dataUrl || j.data || j.base64 || j.content || (j.file && (j.file.dataUrl || j.file.data))); return inner ? decodeStored(inner, name || j.name, depth + 1) : null; } catch (e) { return null; } }
  let type = '', bytes = null;
  const m = /^data:([^;,]*)((?:;[^;,]*)*),(.*)$/s.exec(s0);
  if (m) {
    type = m[1] || '';
    if (/;base64/i.test(m[2])) bytes = b64Bytes(m[3]);
    else { try { bytes = new TextEncoder().encode(decodeURIComponent(m[3])); } catch (e) { bytes = new TextEncoder().encode(m[3]); } }
  } else if (s0.length >= 16 && !/^(https?|blob):/i.test(s0)) bytes = b64Bytes(s0);
  if (!bytes || !bytes.length) return null;
  /* double-encoded: the decoded bytes are themselves text of a data: link / base64 of a known file */
  const head = asText(bytes.slice(0, 64)).trim();
  if (/^data:[^,]*,/.test(head) || (head[0] === '{' && /"(data|dataUrl|base64)"/.test(head))) { const again = decodeStored(asText(bytes), name, depth + 1); if (again) return again; }
  if (!sniffExt(bytes) && /^[A-Za-z0-9+/=\s]{16,}$/.test(head)) { const b2 = b64Bytes(asText(bytes)); if (b2 && sniffExt(b2)) bytes = b2; }
  const sn = sniffExt(bytes), real = typeFor(name) || TYPES[sn] || (type && type !== 'application/octet-stream' ? type : '') || 'application/octet-stream';
  const blob = new Blob([bytes], { type: real });
  blob._sniff = sn;
  return blob;
}

/** Save a Blob under its name (iOS Safari keeps the name and type of a typed blob link with a download name). */
export function saveBlob(blob, name) {
  const nm = fixName(name, blob.type, blob._sniff);
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u; a.download = nm; a.rel = 'noopener';
  document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); try { URL.revokeObjectURL(u); } catch (e) { /* gone */ } }, 60000);
  return nm;
}

/** The bid-site file store ref inside a signed link (…/object/sign/subportal-files/<path>?token=…), '' when it is not one. */
export function fileRefOf(url) {
  const m = /\/storage\/v1\/object\/(?:sign|public|authenticated)\/subportal-files\/([^?#]+)/.exec(str(url));
  if (!m) return '';
  try { return m[1].split('/').map(decodeURIComponent).join('/'); } catch (e) { return m[1]; }
}
/** Has this signed link run out (or will in the next `slack` seconds)? false when it is not a signed link. */
export function signedExpired(url, slack = 60) {
  const m = /[?&]token=([^&#]+)/.exec(str(url));
  if (!m) return false;
  try {
    const p = JSON.parse(atob(decodeURIComponent(m[1]).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return !!p.exp && p.exp * 1000 < Date.now() + slack * 1000;
  } catch (e) { return false; }
}

let curJob = '';
/** The job the person has open (its files get a fresh link through file-url). */
export function setFileJob(id) { curJob = str(id); }
export function fileJob() { return curJob; }

/* patch PLANDLHOT: ⬇ All plans (ZIP) for a big plan set — the server hands back fresh signed links (it cannot zip 60–150 MB inside a function);
   the page fetches each file straight from the file store and builds a stored (uncompressed) ZIP as a Blob. A file that does not come back is
   listed in "MISSING FILES - ask GrayCo.txt", never put in as an error page. */
let CRC_T = null;
function crc32(buf, c0) {
  if (!CRC_T) { CRC_T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC_T[n] = c >>> 0; } }
  let r = (c0 === undefined ? 0 : c0) ^ 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) r = CRC_T[(r ^ buf[i]) & 0xFF] ^ (r >>> 8);
  return (r ^ 0xFFFFFFFF) >>> 0;
}
export async function zipInBrowser(list, onStep) {
  const parts = [], central = [], seen = {}, missing = [], enc = new TextEncoder();
  let off = 0, n = 0;
  const add = (nm, data) => {
    const name = enc.encode(nm), c = crc32(data);
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(12, 0x21, true);
    lh.setUint32(14, c, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x21, true);
    ch.setUint32(16, c, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    parts.push(lh.buffer, name, data); central.push(ch.buffer, name); off += 30 + name.length + data.length; n++;
  };
  for (const f of (list || [])) {
    let nm = String(f.name || 'plan').replace(/[\\/:*?"<>|]+/g, '_'); const k = (f.folder || '') + '/' + nm.toLowerCase();
    if (seen[k]) { const m = /^(.*?)(\.[^.]*)?$/.exec(nm); nm = m[1] + ' (' + (++seen[k]) + ')' + (m[2] || ''); } else seen[k] = 1;
    let data = null;
    try { if (f.url) { const r = await fetch(f.url); if (r.ok) data = new Uint8Array(await r.arrayBuffer()); } } catch (e) { data = null; }
    if (!data || !data.length || (data.length < 400 && looksErr(data))) { missing.push(f.name); continue; }
    add((f.folder ? String(f.folder).replace(/[\\/:*?"<>|]+/g, '_') + '/' : '') + nm, data);
    if (onStep) onStep(n, list.length);
  }
  if (!n) return null;
  if (missing.length) add('MISSING FILES - ask GrayCo.txt', enc.encode('These plan files are listed on the job but did not download. Ask GrayCo to post them again:\r\n\r\n' + missing.map(x => ' - ' + x).join('\r\n') + '\r\n'));
  let cdLen = 0; central.forEach(x => { cdLen += x.byteLength; });
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, n, true); e.setUint16(10, n, true); e.setUint32(12, cdLen, true); e.setUint32(16, off, true);
  return new Blob(parts.concat(central, [e.buffer]), { type: 'application/zip' });
}
function looksErr(b) { const h = String.fromCharCode.apply(null, Array.prototype.slice.call(b, 0, 64)).trim().toLowerCase(); return /^(\{\s*"(statuscode|error|message)"|<!doctype html|<html)/.test(h); }
