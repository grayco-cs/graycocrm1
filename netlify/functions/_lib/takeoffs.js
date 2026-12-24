/* patch MEASURE (owner 11/20: "i do want them to be able to use a measuring tool for plans with scale" · "write notes in the plan takeoff
   measure tool and save measurements when measured SF and LF etc.")
   One takeoff document per person + job + plan file, every page inside it, kept in the bid site's sp_rows store (collection 'takeoffs').
     owner  — a bid-site sub's profile id · 'gc' for GrayCo staff (saved to the job, shared by staff) · 'crm.<subId>' for a sub who
              opened a CRM job's plan from portal.grayco-cs.com (a signed measure ticket, see mint/read below)
     job    — the bid job id · 'crm.<projectId>' for a CRM job
     file   — a short hash of the plan file's name (the same file → the same takeoff on any phone or computer)
   Shape: { v: 2, file: { name, type }, pages: { "<n>": { ppf, label } }, items: [ { id, page, type, pts: [[x, y]…], name, note,
            height, depth, text } ], updatedAt, by }
     ppf = page units (PDF points / image pixels) per real foot; type = line (LF) · rect / area (SF + perimeter LF) · count (EA) · note.
     height (ft) on a line → wall SF = LF × height · depth (in) on an area → CY = SF × depth ÷ 12 ÷ 27.
   Nothing here holds a price. The server never lists one sub's takeoffs to another sub; GrayCo staff see them read-only by role (patch SUBTKVIEW). */
'use strict';
const crypto = require('crypto');

/* patch PLANMEASURE: + wall / perimeter, area cut-outs (deducts), roof pitch, a color, a sheet's rotation / sheet number / where its scale
   came from; the math is the viewer's own planmeasure-core.js (one formula for the page, the CSV and these totals). */
const PM = require('../../../planmeasure-core.js');
const TYPES = ['line', 'wall', 'perimeter', 'rect', 'area', 'count', 'note', 'highlight', 'pen', 'marker', 'text', 'arrow', 'box', 'cloud'];   /* patch PLANMARK: + marks drawn on the sheet (no quantity) */   /* patch PLANTAKEOFF: + highlight (a marked box with a note) */
const MAX_ITEMS = 1500, MAX_PTS = 400;
function s(v){ return v == null ? '' : String(v); }
function n(v){ const x = Number(v); return isFinite(x) ? x : 0; }
function clip(v, k){ return s(v).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, k); }
function fileKey(name){ return crypto.createHash('sha1').update(s(name).trim().toLowerCase()).digest('hex').slice(0, 16); }
function rowId(owner, job, fkey){ return [owner, job, fkey].join(':'); }

function clean(doc, file){
  doc = doc && typeof doc === 'object' ? doc : {};
  const pages = {};
  Object.keys(doc.pages || {}).slice(0, 500).forEach(function(k){
    const pg = Math.round(n(k)); const p = doc.pages[k] || {};
    if (!(pg >= 1)) return;
    const o = {};
    if (n(p.ppf) > 0 && n(p.ppf) < 1e6) { o.ppf = n(p.ppf); o.label = clip(p.label, 60); if (p.src) o.src = clip(p.src, 20); }
    if ([90, 180, 270].indexOf(n(p.rot)) >= 0) o.rot = n(p.rot);
    if (p.sheet) o.sheet = clip(p.sheet, 30);
    if (o.ppf && p.ok === true) o.ok = true;   /* patch PLANTAKEOFF: the person confirmed / set this sheet's scale */
    if (Object.keys(o).length) pages[pg] = o;
  });
  const items = (Array.isArray(doc.items) ? doc.items : []).slice(0, MAX_ITEMS).map(function(m){
    if (!m || TYPES.indexOf(m.type) < 0) return null;
    const pts = (Array.isArray(m.pts) ? m.pts : []).slice(0, MAX_PTS).map(function(p){ return [Math.round(n(p && p[0]) * 100) / 100, Math.round(n(p && p[1]) * 100) / 100]; });
    if (!pts.length) return null;
    const o = { id: clip(m.id, 40) || 'm' + crypto.randomBytes(4).toString('hex'), page: Math.max(1, Math.round(n(m.page)) || 1), type: m.type, pts: pts,
      name: clip(m.name, 80), note: clip(m.note, 1000) };
    if (n(m.height) > 0) o.height = Math.min(1000, n(m.height));
    if (n(m.depth) > 0) o.depth = Math.min(1000, n(m.depth));
    if (m.type === 'note' || m.type === 'highlight') o.text = clip(m.text, 1000);
    if (m.type === 'text') { o.text = s(m.text).replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').slice(0, 1000); if (!o.text.trim()) return null; }   /* patch PLANMARK: line breaks kept */
    if (PM.isDrawn(m)) { if (n(m.w) > 0) o.w = Math.min(500, Math.round(n(m.w) * 100) / 100 || 0.1); if (n(m.size) > 0) o.size = Math.min(2000, Math.round(n(m.size) * 10) / 10 || 1); if (/^(arrow|box|cloud)$/.test(m.type)) { if (pts.length < 2) return null; o.pts = pts.slice(0, 2); } }
    if (/^#[0-9a-f]{6}$/i.test(s(m.color))) o.color = s(m.color);
    if (n(m.ppf) > 0 && n(m.ppf) < 1e6) { o.ppf = n(m.ppf); o.scale = clip(m.scale, 60); }   /* patch PLANTAKEOFF: the scale it was measured with */
    if ((m.type === 'area' || m.type === 'rect') && m.pitch != null) o.pitch = clip(m.pitch, 20);
    if ((m.type === 'area' || m.type === 'rect') && Array.isArray(m.deducts)) o.deducts = m.deducts.slice(0, 50).map(function(d){ return (Array.isArray(d) ? d : []).slice(0, MAX_PTS).map(function(p){ return [Math.round(n(p && p[0]) * 100) / 100, Math.round(n(p && p[1]) * 100) / 100]; }); }).filter(function(d){ return d.length >= 3; });
    if (m.at) o.at = clip(m.at, 30);
    return o;
  }).filter(Boolean);
  return { v: 3, file: { name: clip(file && file.name, 200), type: clip(file && file.type, 60) }, pages: pages, items: items };
}

/* ── the math: planmeasure-core.js (the viewer's own; wall / perimeter / cut-outs / roof pitch included) ── */
function qty(m, ppf){ return PM.measure(m, ppf); }
function totals(docs){ return PM.totals(docs || []); }
function summaryText(rows){ return rows.map(function(r){ return '• ' + r.name + ': ' + r.qty.toLocaleString('en-US') + ' ' + r.unit + (r.notes.length ? ' — ' + r.notes.join('; ').slice(0, 200) : ''); }).join('\n'); }

/* ── a measure ticket: portal.grayco-cs.com → the bid site's measure tool for one CRM plan file (no bid-site sign-in needed).
   Signed with a key made from the server's own secret; it names the sub, the CRM job and the file, and lasts 12 hours. ── */
function key(){ return crypto.createHmac('sha256', 'measure-ticket|' + (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || 'dev')).update('v1').digest(); }
function b64(x){ return Buffer.from(x).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function mint(o, ms){
  /* patch PLANMARK: + a bid job's plan opened from 📋 Jobs to bid (b = the bid job, u = that sub's own bid account) → the same takeoff as on the bid site */
  const body = b64(JSON.stringify({ s: s(o.sub), p: s(o.pid), b: s(o.bidJob) || undefined, u: s(o.bidUser) || undefined, r: s(o.ref), n: clip(o.name, 200), t: clip(o.type, 60), j: clip(o.job, 160), e: Date.now() + (ms || 12 * 3600e3) }));
  return body + '.' + crypto.createHmac('sha256', key()).update(body).digest('hex').slice(0, 40);
}
function read(t){
  const m = /^([A-Za-z0-9_-]{10,3000})\.([0-9a-f]{40})$/.exec(s(t)); if (!m) return null;
  const want = crypto.createHmac('sha256', key()).update(m[1]).digest('hex').slice(0, 40);
  if (!crypto.timingSafeEqual(Buffer.from(want), Buffer.from(m[2]))) return null;
  let o; try { o = JSON.parse(Buffer.from(m[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch (e) { return null; }
  if (!o || !(o.e > Date.now()) || !o.s || !(o.p || o.b && o.u) || !o.r) return null;
  return o;
}
/* patch PLANTAKEOFF (owner 12/15: "keep their own takeoffs of their materials … make a material list / notes"): the sub's own material list
   for a job — rows they typed or sent from a measurement (item, quantity, unit, waste %, notes, where it came from) + free notes for the job.
   One per person + job (collection 'matlists', id <owner>:<job>). Their own numbers: nothing here is worked out, priced or shown to anyone else. */
const UNITS = ['LF', 'SF', 'SY', 'SQ', 'CY', 'EA', 'BOX', 'ROLL', 'GAL', 'BAG', 'SHEET', 'PC', 'LB', 'TON', 'HR', 'LS', 'OTHER'];
function cleanList(v){
  v = v && typeof v === 'object' ? v : {};
  const rows = (Array.isArray(v.rows) ? v.rows : []).slice(0, 500).map(function(r){
    if (!r || typeof r !== 'object') return null;
    const o = { id: clip(r.id, 40) || 'r' + crypto.randomBytes(4).toString('hex'), item: clip(r.item, 160), qty: Math.round(n(r.qty) * 1000) / 1000, unit: UNITS.indexOf(s(r.unit).toUpperCase()) > -1 ? s(r.unit).toUpperCase() : clip(r.unit, 12),
      waste: Math.max(0, Math.min(100, Math.round(n(r.waste) * 10) / 10)), notes: s(r.notes).replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').slice(0, 600) };
    if (r.src && typeof r.src === 'object') o.src = { file: clip(r.src.file, 200), page: Math.max(1, Math.round(n(r.src.page)) || 1), mid: clip(r.src.mid, 40), label: clip(r.src.label, 120) };
    return o.item || o.qty || o.notes ? o : null;
  }).filter(Boolean);
  return { v: 1, rows: rows, notes: s(v.notes).replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').slice(0, 8000) };   /* line breaks kept */
}
function listId(owner, job){ return [owner, job, 'list'].join(':'); }
module.exports = { clean, qty, totals, summaryText, fileKey, rowId, mint, read, TYPES, cleanList, listId, UNITS };
