// Reading moisture / drying logs exported from MICA (or any moisture-mapping program), best effort.
//
// PlanBuilder has no published description of MICA's export files, so it reads TABLES and matches their columns by name:
//   • CSV, and Excel .xlsx (every sheet; plain cells — read from the file's own XML, no add-on);
//   • the drying report PDF: its text (pdf.js) split into table rows where the columns are spaced apart.
// Three kinds of table are recognised by their headers:
//   readings     — Room · Point · Material · Goal / Dry standard · Date (+ Time) · Reading · Tech · Meter
//                  or "wide": Room · Point · Material · Goal · <one column per date>
//   atmospheric  — Date · Location (Outside / Unaffected / Affected / Dehu) · Temp · RH · GPP
//   equipment    — Room · Equipment / Type · Qty · Placed / Set · Removed · Asset #
// A table whose columns are not recognised is returned with guessed columns for the person to match by hand
// (the import window shows a column-matching step). Nothing is invented: what was not in the file stays empty.

import { unzipSync, strFromU8 } from '../vendor/addons/libs/fflate.module.js';
import { parseXML, walk } from './xactimport.js';
import { parseCSV } from './catalog.js';
import { gpp } from './water.js';

export const FIELDS = [
  ['', '— ignore —'], ['room', 'Room'], ['point', 'Point / location'], ['material', 'Material'], ['goal', 'Dry goal / standard'],
  ['date', 'Date'], ['time', 'Time'], ['reading', 'Reading'], ['by', 'Technician'], ['meter', 'Meter'], ['surface', 'Surface (floor / wall)'],
  ['where', 'Where (outside / affected …)'], ['temp', 'Temp °F'], ['rh', 'RH %'], ['gpp', 'GPP'],
  ['equipment', 'Equipment / type'], ['qty', 'Count'], ['set', 'Placed / set'], ['removed', 'Removed'], ['asset', 'Asset # / label'],
  ['dated', 'A reading on the date in the header'],
];
const NAMES = {
  room: ['room', 'area', 'room name', 'affected area', 'chamber', 'zone'],
  point: ['point', 'point #', 'point#', 'pt', 'location', 'reading point', 'mp', 'map point', 'point id', 'id', 'ref'],
  material: ['material', 'materials', 'substrate', 'building material', 'material type'],
  goal: ['goal', 'dry goal', 'dry standard', 'standard', 'drying goal', 'target', 'dry std', 'goal %', 'ref reading'],
  date: ['date', 'reading date', 'day', 'date read', 'datetime', 'date/time', 'timestamp'],
  time: ['time', 'reading time'],
  reading: ['reading', 'value', 'mc', 'mc %', 'moisture', 'moisture content', 'reading %', 'meter reading', '%mc', 'result'],
  by: ['tech', 'technician', 'by', 'read by', 'taken by', 'user', 'employee'],
  meter: ['meter', 'instrument', 'device', 'meter type', 'scale'],
  surface: ['surface', 'floor/wall', 'type of surface', 'plane'],
  where: ['location', 'where', 'reading location', 'source'],
  temp: ['temp', 'temperature', 'temp f', 'temp (f)', 'temp °f', 'dry bulb', '°f', 'f'],
  rh: ['rh', 'rh %', '%rh', 'relative humidity', 'humidity'],
  gpp: ['gpp', 'gr/lb', 'grains', 'grains per pound', 'specific humidity'],
  equipment: ['equipment', 'equipment type', 'type', 'unit', 'item', 'description', 'equip'],
  qty: ['qty', 'quantity', 'count', '#', 'units'],
  set: ['placed', 'set', 'date placed', 'start', 'started', 'installed', 'date set', 'in'],
  removed: ['removed', 'date removed', 'end', 'ended', 'pulled', 'out'],
  asset: ['asset', 'asset #', 'asset#', 'serial', 'tag', 'label', 'unit #'],
};
const norm = s => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ').replace(/[:*]+$/, '');
export function isDateLike(s) {
  const t = String(s || '').trim();
  return /^\d{4}-\d{1,2}-\d{1,2}([ T]\d{1,2}:\d{2}.*)?$/.test(t) || /^\d{1,2}\/\d{1,2}(\/\d{2,4})?([ ,]+\d{1,2}:\d{2}\s*(am|pm)?)?$/i.test(t) || /^(day\s*\d+)$/i.test(t);
}
// A date in the file → 'YYYY-MM-DD' (or with time 'YYYY-MM-DDTHH:MM'); year from `year` when the file leaves it out.
export function toStamp(s, year, timeStr) {
  let t = String(s == null ? '' : s).trim(); if (!t) return '';
  if (/^\d{5}(\.\d+)?$/.test(t)) { const d = new Date(Date.UTC(1899, 11, 30) + parseFloat(t) * 864e5); return d.toISOString().slice(0, parseFloat(t) % 1 ? 16 : 10); }   // Excel day number
  let y, mo, d, hh = null, mi = null;
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (m) { [y, mo, d] = [+m[1], +m[2], +m[3]]; if (m[4] != null) { hh = +m[4]; mi = +m[5]; } }
  else if ((m = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:[ ,]+(\d{1,2}):(\d{2})\s*(am|pm)?)?/i))) {
    mo = +m[1]; d = +m[2]; y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : (year || new Date().getFullYear());
    if (m[4] != null) { hh = +m[4]; mi = +m[5]; if (m[6]) { if (/pm/i.test(m[6]) && hh < 12) hh += 12; if (/am/i.test(m[6]) && hh === 12) hh = 0; } }
  } else return '';
  if (timeStr && hh == null) { const q = String(timeStr).match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i); if (q) { hh = +q[1]; mi = +q[2]; if (q[3] && /pm/i.test(q[3]) && hh < 12) hh += 12; if (q[3] && /am/i.test(q[3]) && hh === 12) hh = 0; } }
  const p = n => String(n).padStart(2, '0');
  return `${y}-${p(mo)}-${p(d)}` + (hh != null ? `T${p(hh)}:${p(mi)}` : '');
}
const numv = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[%,\s]/g, '')); return isFinite(n) ? n : null; };

// ---------- columns ----------
export function guessColumns(head) {
  const h = head.map(norm), map = h.map(() => '');
  const used = new Set();
  const order = ['reading', 'goal', 'material', 'point', 'room', 'date', 'time', 'by', 'meter', 'surface', 'temp', 'rh', 'gpp', 'equipment', 'qty', 'set', 'removed', 'asset', 'where'];
  const atm = h.some(c => NAMES.rh.includes(c)) && h.some(c => NAMES.temp.includes(c));
  const eqp = h.some(c => NAMES.set.includes(c)) || h.some(c => /^equipment/.test(c));
  order.forEach(k => {
    if (k === 'where' && !atm) return;
    if (k === 'point' && atm) return;
    if ((k === 'equipment' || k === 'qty' || k === 'set' || k === 'removed' || k === 'asset') && !eqp) return;
    const i = h.findIndex((c, j) => !used.has(j) && map[j] === '' && NAMES[k].includes(c));
    if (i >= 0) { map[i] = k; used.add(i); }
  });
  if (atm) { const i = h.findIndex((c, j) => map[j] === '' && NAMES.where.includes(c)); if (i >= 0) map[i] = 'where'; }
  h.forEach((c, j) => { if (map[j] === '' && isDateLike(head[j])) map[j] = 'dated'; });
  return map;
}
export function tableKind(map) {
  if (map.includes('rh') && map.includes('temp')) return 'atmos';
  if (map.includes('equipment') && (map.includes('set') || map.includes('qty'))) return 'equip';
  if (map.includes('reading') || map.includes('dated')) return 'readings';
  return 'unknown';
}
// A table is recognised when it is one of the three kinds and has enough of its columns.
export function recognised(map) {
  const k = tableKind(map);
  if (k === 'readings') return (map.includes('point') || map.includes('room')) && (map.includes('dated') || map.includes('date'));
  if (k === 'atmos') return map.includes('date') || map.includes('where');
  if (k === 'equip') return true;
  return false;
}

// ---------- tables from files ----------
// rows: string[][] → [{ name, head, rows, map, kind, ok }] (several tables in one sheet are split at their header rows)
export function tablesFromRows(rows, name) {
  const out = []; let cur = null;
  rows.forEach(r => {
    const cells = r.map(c => String(c == null ? '' : c).trim());
    if (!cells.some(Boolean)) { cur = null; return; }
    const map = guessColumns(cells), known = map.filter(x => x && x !== 'dated').length;
    const numbers = cells.filter((c, j) => c && map[j] !== 'dated' && isFinite(+c.replace(/[%,]/g, ''))).length;
    const headerish = known >= 2 && numbers === 0 && recognisedish(map);
    if (headerish) { cur = { name, head: cells, rows: [], map, kind: tableKind(map) }; cur.ok = recognised(map); out.push(cur); return; }
    if (cur) cur.rows.push(cells);
  });
  if (!out.length && rows.length > 1) { const head = rows[0].map(c => String(c || '').trim()); out.push({ name, head, rows: rows.slice(1).map(r => r.map(c => String(c == null ? '' : c).trim())), map: guessColumns(head), kind: 'unknown', ok: false }); }
  return out.filter(t => t.rows.length);
}
const recognisedish = map => map.some(x => ['reading', 'dated', 'rh', 'equipment', 'point', 'goal', 'material', 'set'].includes(x));

export function readCSV(text, name = 'CSV') { return tablesFromRows(parseCSV(String(text || '').replace(/^﻿/, '')), name); }

// Excel .xlsx: shared strings + each sheet's cells (values as shown in the cell; dates stay Excel day numbers → toStamp)
export function readXLSX(bytes) {
  const files = unzipSync(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  const txt = n => files[n] ? strFromU8(files[n]) : '';
  const shared = [];
  if (files['xl/sharedStrings.xml']) walk(parseXML(txt('xl/sharedStrings.xml')), el => { if (el.tag === 'si') { let s = ''; walk(el, k => { if (k.tag === 't') s += k.text; }); shared.push(s); } });
  const names = {};
  if (files['xl/workbook.xml']) { const rels = {}; if (files['xl/_rels/workbook.xml.rels']) walk(parseXML(txt('xl/_rels/workbook.xml.rels')), el => { if (el.tag === 'Relationship') rels[el.attrs.Id] = el.attrs.Target; }); walk(parseXML(txt('xl/workbook.xml')), el => { if (el.tag === 'sheet') { const t = rels[el.attrs['r:id']]; if (t) names['xl/' + t.replace(/^\/?xl\//, '')] = el.attrs.name; } }); }
  const sheets = Object.keys(files).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)));
  const out = [];
  sheets.forEach(sn => {
    const rows = [];
    walk(parseXML(txt(sn)), el => {
      if (el.tag !== 'c') return;
      const ref = el.attrs.r || '', m = ref.match(/^([A-Z]+)(\d+)$/); if (!m) return;
      const col = m[1].split('').reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1, row = +m[2] - 1;
      const v = el.kids.find(k => k.tag === 'v'), is = el.kids.find(k => k.tag === 'is');
      let s = v ? v.text : '';
      if (el.attrs.t === 's') s = shared[+s] ?? '';
      else if (el.attrs.t === 'inlineStr' && is) { s = ''; walk(is, k => { if (k.tag === 't') s += k.text; }); }
      (rows[row] = rows[row] || [])[col] = s;
    });
    out.push(...tablesFromRows(rows.map(r => Array.from(r || [], c => c ?? '')), names[sn] || sn.replace(/^.*\//, '')));
  });
  return out;
}

// The drying report PDF: lines of text → tables (columns where the text is spaced 2+ apart), plus the rooms named.
export function readReportText(lines) {
  const L = (Array.isArray(lines) ? lines : String(lines || '').split(/\r?\n/));
  const rows = [];
  let section = '';
  L.forEach(s => {
    const t = String(s).replace(/ /g, ' ').trimEnd();
    if (/^\s*(moisture|atmospheric|psychrometric|equipment|drying equipment)\b.*$/i.test(t.trim()) && !/\s{2,}/.test(t.trim())) { section = t.trim(); rows.push([]); return; }
    // a cell of several dates / numbers with single spaces (columns printed close together) is split up
    rows.push(t.trim() ? t.trim().split(/\s{2,}|\t/).flatMap(c => /^([\d.,\/%-]+)( [\d.,\/%-]+)+$/.test(c) ? c.split(' ') : [c]) : []);
  });
  return tablesFromRows(rows, 'PDF report');
}

// ---------- tables → drying data ----------
// → { points: [{ room, name, material, goal, meter, surface, readings: [{t, v, by}] }], atmos: [{ t, where, temp, rh, gpp }],
//     equip: [{ room, kind, label, set, removed, count }], skipped: n }
export function tablesToDrying(tables, year) {
  const D = { points: [], atmos: [], equip: [], skipped: 0 };
  tables.forEach(T => {
    const map = T.map, kind = tableKind(map);
    const get = (r, k) => { const i = map.indexOf(k); return i >= 0 ? r[i] : ''; };
    if (kind === 'readings') {
      const dated = map.map((k, i) => k === 'dated' ? i : -1).filter(i => i >= 0);
      let lastRoom = '';
      T.rows.forEach(r => {
        const room = get(r, 'room') || lastRoom; lastRoom = room;
        const name = get(r, 'point') || (get(r, 'material') ? get(r, 'material') : '');
        if (!name && !room) { D.skipped++; return; }
        const key = (room + '|' + name).toLowerCase();
        let p = D.points.find(x => x.key === key);
        if (!p) { p = { key, room, name: name || 'Point', material: get(r, 'material'), goal: numv(get(r, 'goal')), meter: get(r, 'meter'), surface: surfaceOf(get(r, 'surface'), get(r, 'material'), name), readings: [] }; D.points.push(p); }
        if (dated.length) dated.forEach(i => { const v = numv(r[i]); const t = toStamp(T.head[i], year); if (v != null && t) p.readings.push({ t: t.length === 10 ? t + 'T12:00' : t, v, by: get(r, 'by') || '' }); });
        else { const v = numv(get(r, 'reading')), t = toStamp(get(r, 'date'), year, get(r, 'time')); if (v != null && t) p.readings.push({ t: t.length === 10 ? t + 'T12:00' : t, v, by: get(r, 'by') || '' }); else D.skipped++; }
      });
    } else if (kind === 'atmos') {
      T.rows.forEach(r => {
        const t = toStamp(get(r, 'date'), year, get(r, 'time')), temp = numv(get(r, 'temp')), rh = numv(get(r, 'rh'));
        if (!t || temp == null || rh == null) { D.skipped++; return; }
        const g = numv(get(r, 'gpp'));
        D.atmos.push({ t: t.length === 10 ? t + 'T12:00' : t, where: whereOf(get(r, 'where') || get(r, 'room')), room: get(r, 'room'), temp, rh, gpp: g != null ? g : gpp(temp, rh) });
      });
    } else if (kind === 'equip') {
      let lastRoom = '';
      T.rows.forEach(r => {
        const room = get(r, 'room') || lastRoom; lastRoom = room;
        const k = equipOf(get(r, 'equipment')); if (!k) { D.skipped++; return; }
        const set = toStamp(get(r, 'set'), year), rem = toStamp(get(r, 'removed'), year);
        D.equip.push({ room, kind: k, label: get(r, 'asset') || '', set: set && set.length === 10 ? set + 'T12:00' : set, removed: rem && rem.length === 10 ? rem + 'T12:00' : rem, count: Math.max(1, Math.round(numv(get(r, 'qty')) || 1)) });
      });
    } else D.skipped += T.rows.length;
  });
  D.points.forEach(p => { delete p.key; p.readings.sort((a, b) => a.t.localeCompare(b.t)); });
  return D;
}
export function surfaceOf(s, material, name) {
  const t = norm(s + ' ' + name);
  if (/wall|wl\b|vertical/.test(t)) return 'wall';
  if (/floor|subfloor|fl\b|horizontal|slab/.test(t)) return 'floor';
  return /drywall|plaster|baseboard|wall/i.test(material || '') ? 'wall' : 'floor';
}
export function whereOf(s) {
  const t = norm(s);
  if (/outside|exterior|outdoor/.test(t)) return 'outside';
  if (/unaffect|hvac|reference|control/.test(t)) return 'unaffected';
  if (/dehu|exhaust|lgr|output/.test(t)) return 'dehu';
  return 'affected';
}
export function equipOf(s) {
  const t = norm(s);
  if (!t) return '';
  if (/inject|wall cavity|drying mat/.test(t)) return 'inject';
  if (/scrub|hepa|negative air|nafan|afd/.test(t)) return 'scrub';
  if (/lgr|low grain/.test(t)) return 'lgr';
  if (/dehu|dh\b|desiccant|conventional/.test(t)) return 'conv';
  if (/air mover|airmover|fan|blower|turbo|axial|centrifugal|am\b/.test(t)) return 'am';
  return '';
}
