// Reading Xactimate estimates (best effort, from what is visible in the files — no Verisk SDK).
//
//  • .ESX: a ZIP archive. PlanBuilder lists what is inside, opens any plain XML (also XML inside an inner ZIP such as
//    XACTDOC.ZIPXML) and looks for line items (elements with a category / selector or description, a quantity and a
//    unit) and rooms (GROUP / ROOM elements with a name, and their size when it is written as plain numbers).
//    Many ESX files are encrypted or hold a binary database: that is detected and said plainly; then the way in is
//    pasting the lines or the estimate PDF.
//  • The estimate PDF: its text (pdf.js) read line by line — room headings, then numbered lines
//    "1. R&R Drywall - 1/2"  412.00 SF  2.36 …" (description, quantity, unit, unit price).
// Nothing here touches the screen; the import window is in waterui.js.

import { unzipSync, strFromU8 } from '../vendor/addons/libs/fflate.module.js';

// ---------- a very small XML reader (elements, attributes, text; enough for data files) ----------
export function parseXML(src) {
  const s = String(src || '').replace(/^﻿/, '');
  const root = { tag: '#root', attrs: {}, kids: [], text: '' };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/\s*([^\s>]+)\s*>|<\s*([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(s))) {
    const top = stack[stack.length - 1];
    if (m[1] != null) top.text += m[1];
    else if (m[2]) { for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === m[2]) { stack.length = i; break; } }
    else if (m[3]) {
      const el = { tag: m[3], attrs: {}, kids: [], text: '', parent: top };
      (m[4] || '').replace(/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g, (_, k, a, b) => { el.attrs[k] = unent(a != null ? a : b); return ''; });
      top.kids.push(el);
      if (!m[5]) stack.push(el);
    } else if (m[6]) top.text += unent(m[6]);
  }
  return root;
}
const unent = t => String(t).replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_, e) => ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[e.toLowerCase()] || (e[1] === 'x' || e[1] === 'X' ? String.fromCodePoint(parseInt(e.slice(2), 16)) : String.fromCodePoint(+e.slice(1)))));
export function walk(el, fn, depth = 0) { fn(el, depth); el.kids.forEach(k => walk(k, fn, depth + 1)); }
// attribute or child-element value, by any of the names (case-insensitive)
export function val(el, names) {
  const lc = Object.fromEntries(Object.entries(el.attrs).map(([k, v]) => [k.toLowerCase(), v]));
  for (const n of names) if (lc[n] != null && lc[n] !== '') return lc[n];
  for (const n of names) { const k = el.kids.find(c => c.tag.toLowerCase() === n && c.kids.length === 0); if (k && k.text.trim()) return k.text.trim(); }
  return null;
}

// ---------- ZIP: list the entries (names, flags) without trusting the content ----------
export function zipEntries(u8) {
  const out = [];
  let e = u8.length - 22;
  const b2 = i => u8[i] | (u8[i + 1] << 8), b4 = i => (u8[i] | (u8[i + 1] << 8) | (u8[i + 2] << 16) | (u8[i + 3] << 24)) >>> 0;
  for (; e >= 0 && b4(e) !== 0x06054b50; e--) if (u8.length - e > 65558) return null;
  if (e < 0) return null;
  let n = b2(e + 10), o = b4(e + 16);
  for (let i = 0; i < n && o + 46 <= u8.length; i++) {
    if (b4(o) !== 0x02014b50) break;
    const flags = b2(o + 8), method = b2(o + 10), csize = b4(o + 20), size = b4(o + 24), fl = b2(o + 28), xl = b2(o + 30), cl = b2(o + 32);
    const name = strFromU8(u8.subarray(o + 46, o + 46 + fl), !(flags & 0x800));
    out.push({ name, flags, method, csize, size, encrypted: !!(flags & 1) || method === 99 });
    o += 46 + fl + xl + cl;
  }
  return out;
}
const isZip = u8 => u8 && u8.length > 4 && u8[0] === 0x50 && u8[1] === 0x4b && (u8[2] === 3 || u8[2] === 5);
function textish(u8) {
  const n = Math.min(u8.length, 4096); let bad = 0;
  for (let i = 0; i < n; i++) { const c = u8[i]; if (c === 0 || (c < 9) || (c > 13 && c < 32)) bad++; }
  return n > 0 && bad / n < 0.02;
}
function decode(u8) {
  if (u8[0] === 0xff && u8[1] === 0xfe) return new TextDecoder('utf-16le').decode(u8.subarray(2));
  if (u8[0] === 0xfe && u8[1] === 0xff) return new TextDecoder('utf-16be').decode(u8.subarray(2));
  return new TextDecoder('utf-8').decode(u8);
}

// ---------- Xactimate activity symbols and words ----------
const ACT_SYM = { '+': 'Replace', '-': 'Remove', '&': 'R&R', 'R': 'Detach & reset', 'M': 'Material only', 'I': 'Install only' };
export function actName(a) {
  if (a == null) return '';
  const t = String(a).trim();
  if (ACT_SYM[t]) return ACT_SYM[t];
  if (/^r\s*&\s*r$|remove\s*(and|&)\s*replace/i.test(t)) return 'R&R';
  if (/^d\s*&\s*r$|detach/i.test(t)) return 'Detach & reset';
  if (/^remove$/i.test(t)) return 'Remove';
  if (/^replace$/i.test(t)) return 'Replace';
  return t;
}
const num = v => { if (v == null) return null; const n = parseFloat(String(v).replace(/[$,\s]/g, '').replace(/^\((.*)\)$/, '-$1')); return isFinite(n) ? n : null; };

// Line items and rooms in an XML tree (any schema that names them in a readable way).
export function estimateFromXML(root) {
  const lines = [], rooms = [], seenRooms = new Map();
  const roomTag = /^(group|room|area|space|subroom|level)$/i;
  const itemTag = /^(item|lineitem|line_item|line|estimateitem|li)$/i;
  const roomName = el => val(el, ['desc', 'name', 'description', 'title', 'label', 'roomname']);
  const roomOf = el => { for (let p = el.parent; p; p = p.parent) if (roomTag.test(p.tag) && roomName(p) && !/^level$/i.test(p.tag)) return p; return null; };
  const levelOf = el => { for (let p = el.parent; p; p = p.parent) if (/^level$/i.test(p.tag) || (/^group$/i.test(p.tag) && /level/i.test(p.attrs.type || ''))) return roomName(p) || ''; return ''; };
  const addRoom = el => {
    if (seenRooms.has(el)) return seenRooms.get(el);
    const nm = roomName(el);
    const r = { name: nm, level: levelOf(el), type: el.attrs.type || '' };
    const L = num(val(el, ['length', 'len', 'l'])), W = num(val(el, ['width', 'wid', 'w'])), H = num(val(el, ['height', 'ht', 'h', 'ceilingheight']));
    if (L && W) { r.length = L; r.width = W; }
    if (H) r.height = H;
    const sf = num(val(el, ['floorarea', 'floor_sf', 'sf', 'area']));
    if (sf) r.floorSF = sf;
    // a polygon written as points
    const pts = [];
    walk(el, k => { if (/^(point|pt|vertex|corner)$/i.test(k.tag)) { const x = num(val(k, ['x'])), y = num(val(k, ['y'])); if (x != null && y != null) pts.push({ x, y }); } });
    if (pts.length >= 3) r.points = pts;
    seenRooms.set(el, r); rooms.push(r); return r;
  };
  walk(root, el => {
    if (roomTag.test(el.tag) && roomName(el) && !/^level$/i.test(el.tag) && !/level/i.test(el.attrs.type || '')) addRoom(el);
    const cat = val(el, ['cat', 'category']), sel = val(el, ['sel', 'selector']), code0 = val(el, ['code', 'catsel', 'itemcode']);
    const desc = val(el, ['desc', 'description', 'itemdesc']);
    const qty = num(val(el, ['qty', 'quantity', 'calc', 'amount'])), unit = val(el, ['unit', 'uom', 'units']);
    const looksItem = itemTag.test(el.tag) || ((cat || code0) && qty != null && unit);
    if (!looksItem || qty == null || !(desc || cat || code0)) return;
    if (roomTag.test(el.tag)) return;
    const code = code0 || [cat, sel].filter(Boolean).join(' ');
    const rm = roomOf(el); if (rm) addRoom(rm);
    const price = num(val(el, ['price', 'unitprice', 'replace', 'rcvunit', 'up']));
    lines.push({ room: rm ? roomName(rm) : '', code: String(code || '').toUpperCase().trim(), act: actName(val(el, ['act', 'activity', 'action'])), desc: desc || code, qty, unit: String(unit || 'EA').toUpperCase(), price });
  });
  return { lines, rooms: rooms.filter(r => r.name) };
}

// .ESX (or any ZIP of XML). Returns { ok, encrypted, entries, read: [file names read], rooms, lines, notes: [plain words] }
export function readESX(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const res = { ok: false, encrypted: false, entries: [], read: [], rooms: [], lines: [], notes: [] };
  if (!isZip(u8)) {
    if (textish(u8) && /<\s*[A-Za-z]/.test(decode(u8.subarray(0, 2000)))) return fromXmlFiles(res, [['(file)', decode(u8)]]);
    res.notes.push('This file is not a ZIP archive, so it is not an ESX PlanBuilder can open (it may be encrypted or damaged).');
    return res;
  }
  const xmls = [];
  const open = (buf, prefix, depth) => {
    const ents = zipEntries(buf) || [];
    ents.forEach(e => res.entries.push({ name: prefix + e.name, size: e.size, encrypted: e.encrypted }));
    if (ents.some(e => e.encrypted)) res.encrypted = true;
    let files = {};
    try { files = unzipSync(buf, { filter: f => !ents.find(e => e.name === f.name && e.encrypted) }); } catch (err) { res.notes.push(`Could not unpack ${prefix || 'the archive'}: ${err.message || err}.`); return; }
    Object.entries(files).forEach(([name, data]) => {
      if (!data || !data.length) return;
      if (isZip(data) && depth < 3) { open(data, prefix + name + ' › ', depth + 1); return; }
      if (textish(data)) { const t = decode(data); if (/<\s*[A-Za-z]/.test(t.slice(0, 4000))) xmls.push([prefix + name, t]); }
      else if (/\.(xml|zipxml)$/i.test(name)) res.notes.push(`${prefix + name} is not readable text (encrypted or compressed in a way PlanBuilder cannot open).`);
    });
  };
  open(u8, '', 0);
  return fromXmlFiles(res, xmls);
}
function fromXmlFiles(res, xmls) {
  xmls.forEach(([name, text]) => {
    let tree; try { tree = parseXML(text); } catch (e) { res.notes.push(`${name}: not readable XML.`); return; }
    const got = estimateFromXML(tree);
    res.read.push(name);
    got.rooms.forEach(r => { if (!res.rooms.some(x => x.name === r.name && x.level === r.level)) res.rooms.push(r); });
    res.lines.push(...got.lines);
  });
  res.ok = res.lines.length > 0 || res.rooms.length > 0;
  if (res.encrypted) res.notes.unshift('Part of this ESX is encrypted (Xactimate protects its estimate data). PlanBuilder cannot read the encrypted part.');
  if (!res.ok) res.notes.push(xmls.length ? 'XML was found but no rooms or line items PlanBuilder recognises.' : 'No readable XML was found inside.');
  if (!res.ok) res.notes.push('Instead: paste the lines (✍ Enter Xactimate estimate) or upload the estimate PDF.');
  return res;
}

// ---------- the estimate PDF (its text, one string per printed line) ----------
const UNIT = '(SF|LF|SY|SQ|EA|HR|CY|GAL|DA|DAY|WK|MO|LS|FT|PR|BX|TN|RL|SH|CF|MH)';
const LINE_RE = new RegExp(`^\\s*(\\d{1,4})\\.\\s+(.+?)\\s+(-?[\\d,]+\\.\\d{1,2})\\s*${UNIT}\\b\\s*([\\d,]+\\.\\d{2})?`, 'i');
const SKIP_RE = /^(description|quantity|unit price|tax|o&p|rcv|acv|deprec|totals?\b|total:|line item totals|grand total|summary|page \d|continued|notes?:|date:|insured|claim|policy|estimate|type of loss|price list|estimator|recap|coverage|net claim|less |subtotal|square feet|sf walls|sf ceiling|lf floor|lf ceil|missing wall|subroom|opens into)/i;
function looksRoomHeading(s, next) {
  const t = s.trim();
  if (!t || t.length > 48 || /\d+\.\d{2}/.test(t) || SKIP_RE.test(t) || /^[\d(]/.test(t)) return false;
  if (/(LxWxH|Height:)/i.test(t)) return true;
  if (next && /(LxWxH|Height:|SF Walls|SF Ceiling|SF Floor)/i.test(next)) return true;
  return false;
}
// → { rooms: [{ name, length, width, height }], lines: [{ room, act, desc, qty, unit, price, code }] }
export function parseEstimatePdfText(lines) {
  const L = (Array.isArray(lines) ? lines : String(lines || '').split(/\r?\n/)).map(s => String(s).replace(/ /g, ' '));
  const rooms = [], out = [];
  let room = '';
  for (let i = 0; i < L.length; i++) {
    const s = L[i];
    const m = s.match(LINE_RE);
    if (m) {
      let desc = m[2].trim(), act = '';
      const a = desc.match(/^(R&R|Remove|Replace|Detach & Reset|D&R|Tear out)\b\s*/i);
      if (a) { act = actName(a[1]); if (/tear out/i.test(a[1])) act = 'Remove'; desc = a[1].toLowerCase() === 'tear out' ? desc : desc.slice(a[0].length); }
      let code = '';
      const c = desc.match(/^([A-Z]{3})\s+([A-Z0-9+\-\/>]{1,8})\s+(.*)$/);
      if (c) { code = c[1] + ' ' + c[2]; desc = c[3]; }
      out.push({ room, code, act, desc: desc.replace(/\s{2,}/g, ' '), qty: num(m[3]), unit: m[4].toUpperCase(), price: m[5] ? num(m[5]) : null });
      continue;
    }
    if (looksRoomHeading(s, L[i + 1])) {
      const nm = s.trim().split(/\s{2,}|\s+(?=LxWxH|Height:)/i)[0].trim();
      if (!nm || /^(LxWxH|Height)/i.test(nm)) continue;
      room = nm;
      const r = rooms.find(x => x.name === nm) || (rooms.push({ name: nm }), rooms[rooms.length - 1]);
      const near = [s, L[i + 1] || '', L[i + 2] || ''].join(' ');
      const d = near.match(/LxWxH\s+([\d'’" ″”\-/]+?)\s*x\s*([\d'’" ″”\-/]+?)\s*x\s*([\d'’" ″”\-/]+)/i);
      if (d) { r.length = ftin(d[1]); r.width = ftin(d[2]); r.height = ftin(d[3]); }
      const hh = near.match(/Height:\s*([\d'’" ″”\-/]+)/i); if (hh && !r.height) r.height = ftin(hh[1]);
    }
  }
  return { rooms, lines: out };
}
function ftin(t) {
  const m = String(t).trim().match(/^(\d+(?:\.\d+)?)\s*['’]?\s*(?:(\d+(?:\.\d+)?)\s*["″”])?/);
  return m ? +m[1] + (m[2] ? +m[2] / 12 : 0) : null;
}

// pdf.js text items → printed lines (items on one baseline joined; a wide gap becomes two spaces so columns stay apart)
export function itemsToLines(items) {
  const rows = [];
  items.filter(it => it.str && it.str.trim()).forEach(it => {
    const x = it.transform[4], y = it.transform[5], w = it.width || it.str.length * 4;
    let r = rows.find(q => Math.abs(q.y - y) < 2.5);
    if (!r) { r = { y, parts: [] }; rows.push(r); }
    r.parts.push({ x, w, s: it.str });
  });
  rows.sort((a, b) => b.y - a.y);
  return rows.map(r => {
    r.parts.sort((a, b) => a.x - b.x);
    let s = '', end = null;
    r.parts.forEach(p => { if (end != null) { const gap = p.x - end; s += gap > 5 ? '  ' : gap > 0.8 ? ' ' : ''; } s += p.s; end = p.x + p.w; });
    return s.replace(/\s+$/, '');
  });
}
