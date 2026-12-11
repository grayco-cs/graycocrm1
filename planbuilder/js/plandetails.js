// 📐 Details (patch AUTOTAKEOFF, owner add-on "find a place to show details in this model"): the detail callouts and
// section marks on a plan set — "8 / A5.1" (detail 8 on sheet A5.1), written on one line or stacked in a bubble — and
// the detail each one points to on its target sheet (its number bubble + title, and the region of the sheet it fills).
// Pure: reads the sheets planreader.js already made (texts in PDF points, y down). Nothing is guessed:
//   · a callout whose target sheet is not in the set, or whose detail number is not found on that sheet → "not found";
//   · a callout is PLACED in 3D only when it sits on a floor plan sheet that became a level (its sheet → feet matrix);
//     anything else is "not placed" (listed, image only).
const s = v => (v == null ? '' : String(v)).trim();
const ONE = /^(\d{1,2}[A-Z]?)\s*\/\s*([A-Z]{1,3}-?\d{1,3}(?:\.\d{1,2})?[A-Z]?)$/;
const NUM = /^\d{1,2}[A-Z]?$/;
const SHEETNO = /^[A-Z]{1,3}-?\d{1,3}(?:\.\d{1,2})?[A-Z]?$/;
const TITLE = /[A-Z]{3,}/;

/** Every callout on every sheet: { id, num, target, sheet, page, x, y, kind: 'detail'|'section'|'elevation'|'enlarged' } */
export function readCallouts(sheets) {
  const nums = new Set((sheets || []).map(x => s(x.number)).filter(Boolean)), out = [];
  (sheets || []).forEach(sh => {
    const T = sh.texts || [], seen = new Set();
    const add = (num, target, x, y, h) => {
      if (!nums.has(target) || target === s(sh.number) && false) return;
      const k = num + '/' + target + '@' + Math.round(x / 6) + ',' + Math.round(y / 6); if (seen.has(k)) return; seen.add(k);
      out.push({ id: 'cl_' + s(sh.number) + '_' + out.length, num, target, sheet: s(sh.number), page: sh.i, x, y, h: h || 8, kind: kindOf(sheets, target) });
    };
    T.forEach(t => { const m = s(t.text).match(ONE); if (m) add(m[1], m[2], t.cx != null ? t.cx : t.x, t.cy != null ? t.cy : t.y, t.h); });
    // stacked: a number with the sheet number right under it (a bubble ~ 0.3"–0.75")
    T.forEach(t => {
      const tx = s(t.text); if (!SHEETNO.test(tx) || !nums.has(tx)) return;
      const cx = t.cx != null ? t.cx : t.x, cy = t.cy != null ? t.cy : t.y;
      const up = T.find(u => u !== t && NUM.test(s(u.text)) && Math.abs((u.cx != null ? u.cx : u.x) - cx) < Math.max(10, (t.w || 20) * 0.7) && cy - (u.cy != null ? u.cy : u.y) > 2 && cy - (u.cy != null ? u.cy : u.y) < 36);
      if (up) add(s(up.text), tx, cx, (cy + (up.cy != null ? up.cy : up.y)) / 2, t.h);
    });
  });
  return out;
}
function kindOf(sheets, target) {
  const sh = (sheets || []).find(x => s(x.number) === target); const k = sh && sh.kind;
  return k === 'section' ? 'section' : k === 'elevation' ? 'elevation' : k === 'enlarged' ? 'enlarged' : 'detail';
}

/** The details on a sheet: a number (bigger than the notes around it) with a title to its right; region = the part of the
 * sheet above the title, out to the next title on that row and up to the title above it. { num, title, sheet, page, box:[x0,y0,x1,y1] } */
export function readDetailTitles(sh) {
  const T = (sh && sh.texts) || [], W = sh && sh.W || 0, H = sh && sh.H || 0, out = [];
  const med = (() => { const hs = T.map(t => t.h || 0).filter(Boolean).sort((a, b) => a - b); return hs[hs.length >> 1] || 6; })();
  T.forEach(t => {
    const tx = s(t.text); if (!NUM.test(tx) || (t.h || 0) < med * 1.15) return;
    const cx = t.x + (t.w || 0), cy = t.cy != null ? t.cy : t.y;
    const ttl = T.filter(u => u !== t && TITLE.test(s(u.text)) && !SHEETNO.test(s(u.text)) && u.x > cx - 2 && u.x - cx < 120 && Math.abs((u.cy != null ? u.cy : u.y) - cy) < Math.max(14, (t.h || 8) * 1.4))
      .sort((a, b) => (a.x - b.x));
    if (!ttl.length) return;
    const title = ttl.slice(0, 3).map(u => s(u.text)).join(' ').replace(/\s+/g, ' ').slice(0, 90);
    if (/^(SCALE|NOTE|SHEET|DATE|DRAWN|PROJECT|REV)/.test(title)) return;
    out.push({ num: tx, title, sheet: s(sh.number), page: sh.i, x: t.x, y: cy });
  });
  // regions
  out.forEach(d => {
    const right = out.filter(o => o !== d && Math.abs(o.y - d.y) < 40 && o.x > d.x + 20).sort((a, b) => a.x - b.x)[0];
    const above = out.filter(o => o !== d && o.y < d.y - 30 && o.x < (right ? right.x : W) && (o.x > d.x - 400)).sort((a, b) => b.y - a.y)[0];
    const x0 = Math.max(0, d.x - 14), x1 = right ? right.x - 14 : Math.min(W || d.x + 600, d.x + 900);
    const y1 = d.y + 24, y0 = above ? above.y + 24 : Math.max(0, d.y - Math.min(700, (H || 1000) * 0.6));
    d.box = [Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1)];
  });
  return out;
}

/** The set's details: { callouts:[…, detail, placed:{level, x, y}|null, why], details:[…, callouts:[ids]] }.
 *  set = planreader buildSet() (levels with .sheet + .m, sheets). P (optional) = the PlanBuilder project the levels became. */
export function detailsOf(set, P) {
  const sheets = (set && set.sheets) || [];
  const callouts = readCallouts(sheets);
  const details = []; sheets.forEach(sh => readDetailTitles(sh).forEach(d => details.push(d)));
  const levels = (set && set.levels) || [];
  callouts.forEach(c => {
    const d = details.find(x => x.sheet === c.target && x.num === c.num) || null;
    c.detail = d ? { num: d.num, title: d.title, sheet: d.sheet, page: d.page, box: d.box } : null;
    if (!d) c.why = 'detail ' + c.num + ' was not found on ' + c.target;
    // a sheet split into views (planviews.js): the level of the view the callout sits in
    const vs = sheets.find(x => s(x.number) === c.sheet && x.view && c.x >= x.view.x0 && c.x < x.view.x1 && c.y >= (x.view.y0 || 0) && c.y < (x.view.y1 == null ? 1e9 : x.view.y1));
    const li = vs ? levels.findIndex(L => s(L.sheet) === c.sheet && L.n === vs.levelN && Array.isArray(L.m)) : levels.findIndex(L => s(L.sheet) === c.sheet && Array.isArray(L.m) && L.m.length === 6);
    if (li < 0) { c.placed = null; c.why = (c.why ? c.why + ' · ' : '') + 'not placed — it is on ' + c.sheet + ', not on a floor plan that became a level'; return; }
    const m = levels[li].m, x = m[0] * c.x + m[2] * c.y + m[4], y = m[1] * c.x + m[3] * c.y + m[5];
    const lv = P && P.levels && P.levels[li];
    c.placed = { levelIndex: li, levelId: lv ? lv.id : null, level: lv ? lv.name : s(levels[li].name), x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
  });
  details.forEach(d => { d.callouts = callouts.filter(c => c.target === d.sheet && c.num === d.num).map(c => c.id); d.id = 'dt_' + d.sheet + '_' + d.num; });
  return { callouts, details };
}
