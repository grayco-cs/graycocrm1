/* ============================================================================
   NEARPLAN (n28): planned projects near Memphis that are not agendas: the public map layers and lists of the cities, the Downtown
   Memphis Commission, EDGE, the airport and the Tennessee Board of Regents.   (weekly, inside plan-scan-background)

   Each entry: one address, and one small function that turns a line into a planned project — only what the line says (nothing printed
   = blank). A line whose step changed since last week adds a step; the same line again changes nothing (planscan.js merge).
   The first look at a source is quiet: its projects go into the list, not into the weekly notice.
   Pure parts are exported for the tests (made-up lines, no network).
   ========================================================================== */
'use strict';
const PS = require('./planscan.js');
const { s, low, arr, obj, clip } = PS;
const one = v => s(v).replace(/[\uFFFD\s]+/g, ' ').trim();
const layer = (u, where) => u + '/query?where=' + encodeURIComponent(where || '1=1') + '&outFields=*&returnGeometry=false&f=json';
const GT = 'https://services5.arcgis.com/LnfZzt7NtPrHmp5p/arcgis/rest/services/', MEM = 'https://services2.arcgis.com/saWmpKJIUAjyyNVc/arcgis/rest/services/';
const money = v => { const n = +s(v).replace(/[^0-9.]/g, ''); return n > 0 ? Math.round(n) : 0; };
const isoOf = v => { if (typeof v === 'number' && v > 1e11) return new Date(v).toISOString().slice(0, 10); let m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s(v)); if (m) return m[0]; m = /^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/.exec(s(v)); return m ? m[3] + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0') : ''; };
/* street, sewer, signal and gas work with no building in it */
const ROADS = /\b(traffic signals?|road(way)? widening|roundabout|culverts?|water ?line|gas (line|upgrade)|lift station|sewer (line|main)|ditch|meter infrastructure|greenway|street lights?|resurfacing|utility relocation|text amendment|privatization|cell tower|conservation area|entr(y|ance) gates?)\b/i;
const HOMES = /\b(single[- ]family|subdivision|lots?)\b/i;
const typeOf = t => PS.typeOf ? PS.typeOf(t) : '';

const NEAR = [
  { id: 'ob-map', place: 'ms-olive-branch', name: 'Olive Branch — development activity map', url: 'https://gis.obms.us/arcgis/rest/services/DBO_Development_Activity/FeatureServer/2',
    see: 'https://www.obms.us/', map: a => { const st = { appreview: ['Site plan', 'under review'], appapproved: ['Site plan', 'approved'], constructionnot: ['Approved, not started', 'approved'] }[low(a.APPLICATIONSTATUS)], n = one(a.PROJECTNAME), d = one(a.DESCRIPTION);
      if (!st || !n || ROADS.test(n)) return null; const plat = /plat/i.test(s(a.APPLICATIONTYPE));
      return { name: n, desc: d, address: /^\d/.test(one(a.LOCATION)) ? one(a.LOCATION) : '', parcel: (/parcel (?:number|no\.?)?\s*([\d ]{8,})/i.exec(one(a.LOCATION)) || [])[1] || '', applicant: one(a.APPLICANT), caseNos: [one(a.FILENUMBER)], step: { step: plat ? 'Subdivision' : st[0], status: st[1] }, date: isoOf(a.DATE) }; } },
  { id: 'bartlett-map', place: 'tn-bartlett', name: 'Bartlett — project sites map', url: 'https://services3.arcgis.com/KPTY2xv3Emy6Fy85/arcgis/rest/services/PROJECT_SITES/FeatureServer/0', newOnly: true, key: a => one(a.NAME),
    map: a => one(a.NAME) ? { name: one(a.NAME).replace(/\b([A-Z])([A-Z]+)\b/g, (m, x, y) => x + y.toLowerCase()), parcel: one(a.PARCEL_ID), desc: 'New on the city\'s map of project sites. The map gives no date and no step.', step: { step: 'On the city project map', status: 'posted' }, date: '', url: /^https:/.test(s(a.LINK)) ? s(a.LINK) : '' } : null },
  { id: 'germantown-map', place: 'tn-germantown', name: 'Germantown — development map', url: GT + 'Development_Map_Updated/FeatureServer/0',
    map: a => { const st = { AP: 'Application', CDR: 'Construction documents review', AC: 'Approved for construction' }[s(a.Phase).trim()], n = one(a.name), d = one(a.Description || a.Description_); if (!st || !n || ROADS.test(n)) return null;
      return { name: n, desc: d, address: one(a.Address).replace(/, Germantown.*$/i, ''), developer: one(a.Developer), step: { step: st, status: st === 'Approved for construction' ? 'approved' : 'under review' }, date: '' }; } },
  { id: 'germantown-cip', place: 'tn-germantown', name: 'Germantown — city building plan (CIP)', url: GT + 'CIP_2027_1/FeatureServer/0',
    map: a => { const n = one(a.Project_Name), d = one(a.Short_Description); if (!n || ROADS.test(n) || !/build|renovat|station|center|park|natatorium|facility|roof|restroom|plant/i.test(n + ' ' + d)) return null; return { name: n, desc: d, owner: 'City of Germantown', type: 'institutional', step: { step: 'City building plan: ' + (one(a.Project_Phase) || 'listed'), status: 'in budget' }, date: '' }; } },
  { id: 'downtown-memphis', place: 'tn-memphis', name: 'Downtown Memphis Commission — planned projects', url: MEM + 'Economic_Development_DMC_Projects/FeatureServer/0', where: "Status='Planned'",
    map: a => { const n = one(a.ProjectName); if (!n) return null; const d = [one(a.ProjectDesc), one(a.ProjectType)].filter(Boolean).join(' · '), z = {}; if (+a.SFDeveloped > 0) z.sqft = +a.SFDeveloped; const un = (+a.ApartmentUnits || 0) + (+a.CondoUnits || 0); if (un > 0 && un < 5000) z.units = un;
      return { name: n, desc: d, address: one(a.Address), developer: one(a.Developer || a.DeveloperName), architect: one(a.Architect), budget: money(a.ProjectCost), size: z, step: { step: 'Planned (Downtown Memphis Commission)', status: 'planned' }, date: isoOf(a.Approval_Date) }; } },
  { id: 'edge-pilots', place: 'tn-memphis', name: 'EDGE — tax agreements (PILOT) for new plants and buildings', url: MEM + 'Economic_Development_EDGE_PILOTs/FeatureServer/0',
    map: (a, o) => { const n = one(a.CompanyName), k = s(a.ProjectNumber), d = /^20\d{6}$/.test(k) ? k.slice(0, 4) + '-' + k.slice(4, 6) + '-01' : '', real = money(a.RealPropertyInvestment); if (!n || !d || d < o.yearAgo || !/approved/i.test(s(a.PilotStatus)) || !real) return null;
      return { name: n + (one(a.ProjectType) ? ' (' + one(a.ProjectType).toLowerCase() + ')' : ''), desc: clip([one(a.ProjectDescription), 'Approved tax agreement; money for the building itself is in the value.'].filter(Boolean).join(' '), 500), address: one(a.Main_Address), developer: n, budget: real, type: /manufact|logist|distribut|warehouse/i.test(s(a.ProjectType)) ? 'industrial' : 'commercial', caseNos: ['EDGE ' + k], step: { step: 'Tax agreement (EDGE)', status: 'approved' }, date: isoOf(a.Approved_Date) || d }; } },
  { id: 'airport-future', place: 'tn-memphis', name: 'Memphis airport — future projects', url: 'https://flymemphis.com/future-projects-opportunities/', html: true, rows: t => { const out = [], seen = {}; t.replace(/<a\b[^>]*href="(https:\/\/flymemphis\.com\/future-projects-opportunities\/([a-z0-9-]+)\/)"[^>]*>([\s\S]*?)<\/a>/gi, (m, u, k, x) => { const n = one(x.replace(/<[^>]+>/g, '').replace(/&#8211;|&ndash;/g, '-').replace(/&amp;/g, '&')); if (n && !seen[k]) { seen[k] = 1; out.push({ n, u }); } return m; }); return out; },
    map: a => /consult|services$/i.test(a.n) || /taxiway|runway|apron/i.test(a.n) ? null : { name: 'Airport: ' + a.n, desc: 'On the airport\'s list of future projects.', owner: 'Memphis-Shelby County Airport Authority', type: 'institutional', step: { step: 'Future project', status: 'planned' }, date: '', url: a.u } },
  { id: 'tbr-design', place: 'tn-memphis', name: 'TN Board of Regents — projects in design', url: 'https://www.tbr.edu/facilities/projects-in-design', html: true, campus: true,
    rows: t => { const out = []; t.replace(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi, (m, r) => { const f = k => one((new RegExp('views-field-' + k + '"[^>]*>([\\s\\S]*?)<\\/td>', 'i').exec(r) || [])[1] || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim(); const o = { no: f('title'), who: f('field-designer'), at: f('field-location'), bld: f('field-building-name'), n: f('field-project-name'), st: f('field-status'), bid: f('field-bid-date'), val: f('field-project-value') }; if (/\d{3}-\d\d-\d{4}/.test(o.no)) out.push(o); return m; }); return out; },
    map: a => { const c = CAMPUS.find(x => x[0].test(a.at + ' ' + a.bld)); if (!c || /bidding|construction$|complete|furniture/i.test(a.st + ' ' + a.bld + ' ' + a.n)) return null; return { place: c[1], name: a.at + ': ' + [a.bld, a.n].filter((x, i, l) => x && l.indexOf(x) === i).join(' '), owner: 'Tennessee Board of Regents — ' + a.at, architect: a.who, budget: money(a.val), type: 'institutional', caseNos: ['SBC ' + a.no], desc: 'State college project in design' + (isoOf(a.bid) ? '; planned bid date on the list: ' + isoOf(a.bid) : '') + '.', step: { step: 'In design (' + a.st + ')', status: 'in design' }, date: '' }; } }
];
const CAMPUS = [[/southwest|memphis/i, 'tn-memphis'], [/covington/i, 'tn-covington'], [/whiteville|bolivar/i, 'tn-bolivar'], [/ripley/i, 'tn-ripley'], [/jackson state|jackson/i, 'tn-jackson'], [/dyersburg|newbern|northwest/i, 'tn-dyersburg'], [/crump/i, 'tn-savannah'], [/mckenzie/i, 'tn-mckenzie'], [/paris/i, 'tn-paris'], [/somerville/i, 'tn-somerville']];

function project(src, p, x, today){
  const text = [x.name, x.desc].join('. '), t = x.type || typeOf(text) || (HOMES.test(text) ? 'subdivision' : '');
  const size = Object.assign({}, PS.sizeOf ? PS.sizeOf(text) : {}, obj(x.size));
  return { name: clip(x.name, 120), address: clip(x.address, 120), parcel: clip(x.parcel, 40), caseNos: arr(x.caseNos).filter(Boolean), type: t, size, desc: clip(x.desc, 600), applicant: clip(x.applicant, 80), owner: clip(x.owner, 80), developer: clip(x.developer, 80), architect: clip(x.architect, 80), budget: +x.budget || 0,
    step: x.step, place: p.id, placeName: p.name, county: '', st: p.st, metro: p.metro, mi: p.mi, lat: p.lat, lon: p.lon, body: src.name, date: s(x.date) && x.date <= today ? x.date : '', kind: 'agenda', docTitle: src.name, url: s(x.url) || src.see || src.url, src: 'near' };
}
/* one source's lines → projects (pure). seen: the lines a newOnly list had last time */
function read(src, lines, places, o){
  const seen = obj(o.seen), now = {}, out = [];
  arr(lines).forEach(a => {
    if (src.key) { const k = low(src.key(a)); if (!k) return; now[k] = seen[k] || o.today; if (o.first || seen[k]) return; }
    let x = null; try { x = src.map(a, o); } catch (e) { x = null; } if (!x) return;
    const p = places[x.place || src.place] || places[src.place]; if (!p) return;
    out.push(project(src, p, x, o.today));
  });
  /* two phases at one address are two projects: the address alone does not join them */
  const n = {}; out.forEach(p => { const k = PS.normAddr(p.address || ''); if (k) n[k] = (n[k] || 0) + 1; }); out.forEach(p => { if (p.address && n[PS.normAddr(p.address)] > 1) p.sharedAddr = true; });
  return { projects: out, seen: now };
}
async function scan(ctx, cache, cacheNew, found, o){
  const out = { docs: 0, read: 0, projects: 0, error: '', sources: [], left: 0 }, today = new Date(o.t0).toISOString().slice(0, 10), yearAgo = new Date(o.t0 - 365 * 864e5).toISOString().slice(0, 10), places = {};
  PS.places().places.forEach(p => { const m = PS.nearestMetro(p.lat, p.lon); places[p.id] = Object.assign({}, p, m ? { metro: m.metro || m.id || m, mi: m.mi } : {}); });
  arr(o.places).forEach(p => { places[p.id] = p; });
  for (const src of NEAR) {
    if (o.now() > o.deadline - 20000) { out.left++; continue; }
    const KEY = 'near:' + src.id, prev = obj(cache[KEY]), first = !prev.at;
    const r = await ctx.get(src.html ? src.url : layer(src.url, src.where), src.html ? {} : { json: true });
    const lines = r.status === 200 ? (src.html ? src.rows(s(r.text)) : r.json && Array.isArray(r.json.features) ? r.json.features.map(f => obj(f.attributes)) : null) : null;
    if (!lines) { out.sources.push({ url: src.url, ok: false }); out.error = out.error || src.name + ' answered ' + (r.robots ? 'robots.txt asks robots not to read it' : r.status || r.why || 'nothing'); continue; }
    out.sources.push({ url: src.url, ok: true, lines: lines.length }); out.read++; out.docs++;
    const g = read(src, lines, places, { first, seen: prev.lines, today, yearAgo });
    g.projects.forEach(p => { if (first) p.calm = true; found.push(p); }); out.projects += g.projects.length;
    cacheNew[KEY] = { h: 'near', at: prev.at || new Date(o.t0).toISOString(), seen: new Date(o.t0).toISOString(), n: lines.length, lines: src.key ? g.seen : undefined };
  }
  return out;
}
module.exports = { NEAR, CAMPUS, read, scan, layer };
