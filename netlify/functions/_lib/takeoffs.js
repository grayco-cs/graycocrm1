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
   Nothing here holds a price. A takeoff is private to its owner; the server never lists one owner's takeoffs to another. */
'use strict';
const crypto = require('crypto');

/* patch PLANMEASURE: + wall / perimeter, area cut-outs (deducts), roof pitch, a color, a sheet's rotation / sheet number / where its scale
   came from; the math is the viewer's own planmeasure-core.js (one formula for the page, the CSV and these totals). */
const PM = require('../../../planmeasure-core.js');
const TYPES = ['line', 'wall', 'perimeter', 'rect', 'area', 'count', 'note'];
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
    if (m.type === 'note') o.text = clip(m.text, 1000);
    if (/^#[0-9a-f]{6}$/i.test(s(m.color))) o.color = s(m.color);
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
  const body = b64(JSON.stringify({ s: s(o.sub), p: s(o.pid), r: s(o.ref), n: clip(o.name, 160), t: clip(o.type, 60), j: clip(o.job, 160), e: Date.now() + (ms || 12 * 3600e3) }));
  return body + '.' + crypto.createHmac('sha256', key()).update(body).digest('hex').slice(0, 40);
}
function read(t){
  const m = /^([A-Za-z0-9_-]{10,3000})\.([0-9a-f]{40})$/.exec(s(t)); if (!m) return null;
  const want = crypto.createHmac('sha256', key()).update(m[1]).digest('hex').slice(0, 40);
  if (!crypto.timingSafeEqual(Buffer.from(want), Buffer.from(m[2]))) return null;
  let o; try { o = JSON.parse(Buffer.from(m[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch (e) { return null; }
  if (!o || !(o.e > Date.now()) || !o.s || !o.p || !o.r) return null;
  return o;
}
module.exports = { clean, qty, totals, summaryText, fileKey, rowId, mint, read, TYPES };
