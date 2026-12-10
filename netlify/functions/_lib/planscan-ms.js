/* ============================================================================
   GrayCo — PLANNING SCAN, Mississippi state work near Oxford.   netlify/functions/_lib/planscan-ms.js   (patch OXFORD)

   Owner (12/10): "scan the City of Oxford, MS and Mississippi state work near Oxford, for both bids and early planning-stage
   projects." The PPRB agenda (planscan-state.js, msItems / msProjects) already gives the designer-contract step of each Bureau of
   Building project; this file adds two earlier / in-between steps, both public text pages that robots allow (checked 12/10):

     IHL   https://www.mississippi.edu/about/board-meetings   the Board of Trustees of State Institutions of Higher Learning's monthly
           board book (PDF). Its Real Estate items are the University of Mississippi's capital projects long before they are bid:
           "Approved the initiation of IHL 207-530 … and the appointment of … as the design professional", design development /
           construction documents approved, "approved request to advertise for receipt of bids", budget / scope changes. The book
           also carries the last meeting's minutes ("UM – Approved the initiation …"), dated to that meeting. Only UM (Oxford and its
           Tupelo / Southaven / Booneville / Grenada sites) is kept; an item whose general contractor is already named, a change
           order or a contract award (construction has started) is skipped.
     BoB   https://current-projects.dfa.ms.gov/BoBProjectInformation/<code>   the Bureau of Building's current-projects list per
           institution: a GS number with a design professional and no contractor yet is "in design". Read for the state
           institutions near Oxford only (Ole Miss, Northwest MS CC, Itawamba CC, Northeast MS CC, Coahoma CC, Holmes CC's Grenada
           work). Each GS number is reported once, the first week it is seen in design (plan-scan.js keeps the numbers seen).

   Checked 12/10 and not used: the Mississippi Community College Board's minutes (latest posted June 2026; no building approvals —
   community college projects go through the Bureau of Building list above). MS state bids themselves are on the state's
   procurement search (ms.gov/dfa/contract_bid_search), which answers robots with a Cloudflare challenge — see bid-watch.js.

   Pure functions; the fetching is plan-scan.js's (msNearOxford). Nothing is invented: a field the source does not state stays
   empty. Contact names / phones / e-mails are never kept (the BoB list's surety column is never read).
   ========================================================================== */
'use strict';
const PS = require('./planscan.js');
const { s, low, arr, clip } = PS;

const IHL_PAGE = 'https://www.mississippi.edu/about/board-meetings';
const BOB_BASE = 'https://current-projects.dfa.ms.gov/BoBProjectInformation/';
/* the state institutions near Oxford: BoB code → the institution and its town (the place list decides the radius) */
const BOB_NEAR = [
  { code: '107', inst: 'University of Mississippi', town: 'Oxford' },
  { code: '213', inst: 'Northwest Mississippi Community College', town: 'Senatobia' },
  { code: '207', inst: 'Itawamba Community College', town: 'Fulton' },
  { code: '212', inst: 'Northeast Mississippi Community College', town: 'Booneville' },
  { code: '201', inst: 'Coahoma Community College', town: 'Clarksdale' },
  { code: '206', inst: 'Holmes Community College', town: '' }   /* Goodman / Ridgeland / Grenada: only work that names Grenada is kept */
];
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function ymd(t){
  const m = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2}),?\s+(20\d{2})\b/i.exec(s(t));
  return m ? m[3] + '-' + ('0' + MON[low(m[1]).slice(0, 3)]).slice(-2) + '-' + ('0' + m[2]).slice(-2) : '';
}
function decode(t){ return s(t).replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#0?39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>'); }
function noContact(t){ return s(t).replace(/\S+@\S+/g, ' ').replace(/\(?\b\d{3}\)?[ .-]\d{3}-\d{4}\b/g, ' ').replace(/\s+/g, ' ').trim(); }
function money(n){ const v = +String(n).replace(/,/g, ''); return isFinite(v) && v > 0 ? '$' + Math.round(v).toLocaleString('en-US') : ''; }

/* ── places ── */
const MS_INST = [[/university of mississippi medical center|\bUMMC\b/i, ''], [/university of mississippi|\bole miss\b/i, 'Oxford'], [/northwest mississippi community|\bNWCC\b|\bNWMCC\b/i, 'Senatobia'],
  [/itawamba community/i, 'Fulton'], [/northeast mississippi community|\bNEMCC\b/i, 'Booneville'], [/coahoma community/i, 'Clarksdale'], [/mississippi state university/i, 'Starkville'],
  [/mississippi valley state/i, 'Itta Bena'], [/delta state/i, 'Cleveland'], [/mississippi university for women/i, 'Columbus']];
function msCity(name){ const n = low(name); return n ? PS.places().places.find(p => p.st === 'MS' && p.kind === 'city' && low(p.name) === n) || null : null; }
/* a PPRB "Location:" line (+ its agency) → the place-list place, or null. "University, Mississippi" is Ole Miss's own post office. */
function msPlace(loc, agency){
  const L = s(loc), P = PS.places().places.filter(p => p.st === 'MS');
  const city = (/^\s*([A-Z][A-Za-z .'-]+?),\s*(?:Mississippi|MS)\b/.exec(L) || [])[1] || '';
  if (city && /^university$/i.test(city.trim())) return msCity('Oxford');
  const byCity = city && P.find(x => x.kind === 'city' && low(x.name) === low(city)); if (byCity) return byCity;
  const co = (/([A-Z][A-Za-z .'-]+?) County,?\s*(?:Mississippi|MS)\b/.exec(L) || [])[1];
  const byCo = co && P.find(x => x.kind === 'county' && low(x.name) === low(co.trim()) + ' county'); if (byCo) return byCo;
  if (!city && !co) { const a = MS_INST.find(x => x[0].test(s(agency))); if (a && a[1]) return msCity(a[1]); }
  return null;
}
/* a project title that names another place-list town (a college's branch campus) wins over the institution's own town */
const BRANCH = ['Tupelo', 'Southaven', 'Booneville', 'Grenada', 'Oxford', 'Senatobia', 'Batesville', 'Corinth', 'Ripley', 'New Albany', 'Clarksdale', 'Hernando', 'Olive Branch'];
function townIn(title){ const t = s(title); const b = BRANCH.find(x => new RegExp('\\b' + x + '\\b', 'i').test(t)); return b || ''; }
function rec(p, x){
  return Object.assign({ address: '', parcel: '', type: 'institutional', size: {}, place: p.id, placeName: p.name, county: '', st: 'MS', metro: p.metro, mi: p.mi, lat: p.lat, lon: p.lon }, x);
}

/* ── IHL: the board meetings table → the board book PDFs (the minutes column is skipped: each book carries the last minutes) ── */
function ihlDocs(html, base){
  const out = [], seen = {};
  s(html).split(/<tr\b/i).slice(1).forEach(row => {
    const cells = row.split(/<td\b/i).slice(1); if (cells.length < 3) return;
    const date = ymd(decode(cells[0].replace(/<[^>]+>/g, ' '))); if (!date) return;
    const a = /<a\b[^>]*href="([^"]+\.pdf)"/i.exec(cells[2]); if (!a) return;
    let url; try { url = new URL(decode(a[1]).replace(/ /g, '%20'), base).href; } catch (e) { return; }
    if (seen[url]) return; seen[url] = 1;
    out.push({ id: 'ihl:' + url, body: 'Mississippi IHL Board of Trustees', date, kind: 'agenda', title: 'IHL board book ' + date, url, fetch: url });
  });
  return out;
}
/* one board book's words → the University of Mississippi's capital project items (agenda part + the earlier minutes in it) */
const PAGE_HEAD = /Page \d+ of \d+\s*\n(?:\s*\n)*(?:BOARD OF TRUSTEES OF STATE INSTITUTIONS OF HIGHER LEARNING\s*\n[A-Z &]*AGENDA\s*\n(?:[A-Z ,&/]+\n)?(?:[A-Z]+ \d{1,2}, 20\d\d\s*\n)?|MINUTES OF THE BOARD OF TRUSTEES OF\s*\nSTATE INSTITUTIONS OF HIGHER LEARNING\s*\n[A-Za-z]+ \d{1,2}, 20\d\d\s*\n(?:\s*\d{1,3}\s*\n)?)?/g;
function ihlItems(text, doc){
  const T = s(text).replace(/\r/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
  const marks = [], mr = /MINUTES OF THE BOARD OF TRUSTEES OF\s+STATE INSTITUTIONS OF HIGHER LEARNING\s+([A-Z][a-z]+ \d{1,2}, 20\d\d)|BOARD OF TRUSTEES OF STATE INSTITUTIONS OF HIGHER LEARNING\s*\n\s*[A-Z &]*AGENDA\b/g; let m;
  while ((m = mr.exec(T))) marks.push({ at: m.index, minutes: !!m[1], date: m[1] ? ymd(m[1]) : '' });
  const heads = [], hr = /(?:^|\n)\s*(\d{1,3})\.\s*([A-Z]{2,6})\s*[–-]\s*/g;
  while ((m = hr.exec(T))) heads.push({ at: m.index, inst: m[2], body: m.index + m[0].length });
  const out = [];
  heads.forEach((h, i) => {
    if (h.inst !== 'UM') return;
    let c = T.slice(h.body, i + 1 < heads.length ? heads[i + 1].at : h.body + 6000);
    c = c.split(/\nU N I V E R S I T Y|\n[A-Z][A-Z &]{3,}\n(?=\d{1,3}\.\s*[A-Z]{2,6}\s*[–-])/)[0];
    if (/\.{6,}/.test(c.split('\n').slice(0, 3).join(' '))) return;   /* the table of contents */
    const nm = /\b(IHL|GS)\s*(\d{3})\s*-\s*(\d{3}(?:\.\d+[A-Z]?)?)/.exec(c.slice(0, 240)); if (!nm) return;
    const mk = marks.filter(x => x.at < h.at).pop() || {}, minutes = !!mk.minutes;
    c = c.replace(PAGE_HEAD, '\n');
    const flat = c.replace(/\s+/g, ' ').trim(), after = c.slice(nm.index + nm[0].length);
    let title = '';
    if (minutes || /^\s*,/.test(after)) title = (/^\s*,?\s*([\s\S]+?)(?:,\s*(?:and|from|to|in|for|as)\b|\s+as part of\b|\.\s|\(|$)/.exec(after.replace(/\s+/g, ' ')) || [])[1] || '';
    else { const lines = after.replace(/^\s*[–-]?\s*/, '').split('\n'); title = lines[0]; for (let k = 1; k < lines.length && k < 3; k++) { const l = lines[k].trim(); if (l && l === l.toUpperCase() && /[A-Z]{3}/.test(l) && !/:/.test(l)) title += ' ' + l; else break; } }
    title = title.replace(/\s+(?:Approval Request|Project Request|Approval Status|Current Project Phase|Board staff|Design Professional)\b[\s\S]*$/, '').replace(/\s+/g, ' ').replace(/[,.\s–-]+$/, '').trim();
    const field = rx => { const x = rx.exec(c); return x ? x[1].replace(/\s+/g, ' ').trim() : ''; };
    const reqs = []; const rr = /(?:Project Request|Approval Request(?:\s*#?\s*\d)?):\s*([\s\S]*?)(?=\n(?:Approval Status|Current Project Phase|Board staff|Design Professional|Purpose|Project Scope|Approval Request)|$)/g; let q;
    while ((q = rr.exec(c))) reqs.push(q[1].replace(/\s+/g, ' ').trim());
    const staff = []; const sr = /Board staff approved([^\n]*(?:\n(?![A-Z][A-Za-z &/#]+:)[^\n]*){0,2})/g; while ((q = sr.exec(c))) staff.push(q[1].replace(/Approval Status[\s\S]*$/, '').replace(/\s+/g, ' ').trim());
    const action = minutes ? (/^\s*(Approved[\s\S]*?\.)(?:\s|$)/.exec(flat) || [])[1] || clip(flat, 300) : reqs.concat(staff).join(' ');
    const gc = field(/General Contractor:\s*([^\n]+)/);
    const designer = field(/Design Professional:\s*([^\n]+)/) || (/appointment of ([A-Z][^,]{2,80}?(?:,?\s*(?:P\.?A\.?|PLLC|LLC|Inc\.?|P\.?C\.?))?)\.?,?\s+as the design professional/i.exec(flat) || [])[1] || '';
    const budget = (/Total Project Budget:?\s*\$\s*([\d,]+(?:\.\d\d)?)/i.exec(flat) || [])[1] || '';
    const mil = /(?:proposed|total)?\s*project budget (?:is|of|to)\s*\$\s*([\d.]+)\s*million/i.exec(flat);
    const scope = field(/Project Scope:\s*([\s\S]*?)(?=\n(?:Project Initiation Date|Proposed Project Budget|Proposed Funding|Staff Recommendation|Current Project Phase)\b|$)/) || (minutes ? flat.replace(/^\s*Approved[\s\S]*?\.\s*/, '') : '');
    const status = minutes || /Approval Status\s*&\s*Date:\s*Approved/i.test(c) ? 'approved' : 'on agenda';
    const when = minutes ? mk.date : (ymd((/Approval Status\s*&\s*Date:\s*Approved,?\s*([A-Za-z]+\.?\s+\d{1,2},?\s+20\d\d)/i.exec(flat) || [])[1]) || '');
    out.push({ kind: nm[1].toUpperCase(), no: nm[2] + '-' + nm[3], title, action: clip(noContact(action), 400), gc, designer: clip(designer.replace(/\s+/g, ' '), 80), phase: field(/Current Project Phase:\s*([^\n]+)/),
      budget: budget ? +budget.replace(/,/g, '') : mil ? Math.round(+mil[1] * 1e6) : 0, scope: clip(noContact(scope), 600), status, minutes, date: when || (minutes ? '' : s(doc && doc.date)) });
  });
  return out;
}
function ihlStep(a){
  const x = low(a);
  if (/advertis|receipt of bids/.test(x)) return 'Approved to advertise for bids (IHL)';
  if (/initiat/.test(x)) return /design professional/.test(x) ? 'Project initiated – designer appointed (IHL)' : 'Project initiated (IHL)';
  if (/construction documents|design development|schematic|exterior design|design documents|design professional/.test(x)) return 'Design approval (IHL)';
  if (/budget|funding|scope|contingency/.test(x)) return 'Budget / scope revision (IHL)';
  return 'IHL Board action';
}
const BUILT = /change order|award(?:ed)? (?:of )?(?:the )?(?:construction )?contracts?|substantial completion|final (?:acceptance|payment)|\blease\b|easement|acquisition|\bsale of\b|demolition only/i;
const SMALL = { OF: 'of', AND: 'and', THE: 'the', FOR: 'for', TO: 'to', IN: 'in', AT: 'at', ON: 'on' };
function ihlProjects(items, doc){
  const out = [], seen = {};
  arr(items).forEach(it => {
    if (s(it.gc) && !/^(TBD|to be determined|N\/A|none)\b/i.test(it.gc)) return;   /* a contractor is named: construction has started */
    if (BUILT.test(it.action) && !/initiat|advertis|design/i.test(it.action)) return;
    if (!s(it.title) || /\bJackson\b|medical center/i.test(it.title)) return;
    const p = msCity(townIn(it.title) || 'Oxford'); if (!p || !PS.nearestMetro(p.lat, p.lon)) return;
    const step = ihlStep(it.action), date = s(it.date) || s(doc.date);
    const k = it.no + '|' + step + '|' + date; if (seen[k]) return; seen[k] = 1;
    const no = it.kind === 'GS' && /^\d{3}-\d{3}$/.test(it.no) ? 'GS# ' + it.no : it.kind + ' ' + it.no;
    out.push(rec(p, { name: clip(it.title === it.title.toUpperCase() ? it.title.replace(/\b([A-Z])([A-Z']+)\b/g, (w, a, b, off) => SMALL[w] && off > 0 ? SMALL[w] : w.length <= 2 || !/[AEIOU]/.test(w) ? w : a + low(b)) : it.title, 120), caseNos: [no], owner: 'University of Mississippi', architect: clip(it.designer, 80),
      size: PS.sizeOf(it.scope), budget: it.budget || 0,
      desc: clip('University of Mississippi capital project (' + no + '). ' + (it.phase ? 'Phase: ' + it.phase + '. ' : '') + (it.budget ? 'Total project budget ' + money(it.budget) + '. ' : '') + (it.action ? 'Board: ' + it.action + ' ' : '') + it.scope, 900),
      step: { step, status: it.status }, body: doc.body, date, kind: it.minutes ? 'minutes' : 'agenda', url: doc.url, docTitle: doc.title, src: 'ihl' }));
  });
  return out;
}

/* ── BoB current projects: one institution's table → its GS numbers in design (a professional, no contractor on any row) ── */
function bobRows(html){
  const H = s(html), t0 = H.search(/<table\b[^>]*id="BoBProjectList"/i); if (t0 < 0) return [];
  const rows = [], seen = {}, rr = /<tr>\s*<td>([\s\S]*?)<\/td>\s*<td>([\s\S]*?)<\/td>\s*<td>([\s\S]*?)<\/td>\s*<td>([\s\S]*?)<\/td>\s*<td>([\s\S]*?)<\/td>/gi; let m;
  rr.lastIndex = t0;
  while ((m = rr.exec(H))) {
    const cell = i => decode(m[i].split(/<br\s*\/?>/i)[0].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    const name = cell(1), gm = /^(\d{3})\s*-\s*(\d{3})\s*[-–]?\s*(.*)$/.exec(name); if (!gm) continue;
    const r = { gs: gm[1] + '-' + gm[2], title: gm[3].trim(), contractorNo: cell(2), contractor: cell(3), profNo: cell(4), prof: noContact(cell(5)) };
    const k = [r.gs, r.contractorNo, r.profNo].join('|'); if (seen[k]) continue; seen[k] = 1; rows.push(r);
  }
  return rows;
}
function bobDesign(html, near){
  const by = {}; bobRows(html).forEach(r => { (by[r.gs] = by[r.gs] || []).push(r); });
  const out = [];
  Object.keys(by).forEach(gs => {
    const rs = by[gs], title = (rs.find(r => r.title) || {}).title || '';
    if (rs.some(r => r.contractorNo || r.contractor)) return;   /* a contractor is awarded: past design */
    const pro = rs.find(r => /^PP\d/i.test(r.profNo) && r.prof); if (!pro) return;   /* no designer yet, or a job-order (JOC) task */
    if (/\bJOC\b|job order/i.test(title)) return;
    out.push({ gs, title, professional: pro.prof.replace(/\s*\([^)]*\)\s*$/, '').trim(), inst: near.inst, town: townIn(title) || near.town });
  });
  return out;
}
function bobProjects(items, doc){
  const out = [];
  arr(items).forEach(it => {
    if (!it.town) return;   /* Holmes CC work that does not name Grenada */
    const p = msCity(it.town); if (!p || !PS.nearestMetro(p.lat, p.lon)) return;
    out.push(rec(p, { name: clip(it.title, 120), caseNos: ['GS# ' + it.gs], owner: clip(it.inst, 80), architect: clip(it.professional, 80), budget: 0,
      desc: clip('Mississippi state project (GS# ' + it.gs + ') — ' + it.inst + '. On the Bureau of Building\'s current-projects list with a design professional and no contractor yet (in design).', 900),
      step: { step: 'In design (Bureau of Building)', status: 'in design' }, body: 'MS Bureau of Building current projects', date: s(doc.date), kind: 'agenda', url: doc.url, docTitle: doc.title, src: 'bob' }));
  });
  return out;
}
module.exports = { IHL_PAGE, BOB_BASE, BOB_NEAR, ihlDocs, ihlItems, ihlProjects, ihlStep, bobRows, bobDesign, bobProjects, msPlace, townIn };
