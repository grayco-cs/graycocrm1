/* ============================================================================
   NEARPERMIT (n28): the state's and the city's public lists that name a building site near us before (or beside) the building permit.

   Bartlett, Tipton County and Fayette County post no building-permit list a program may read (12/28: their counters give a monthly list
   by e-mail; see the sign-up list). What the state itself publishes for those places is read here:
     tdec       Tennessee: construction stormwater permits (one acre and up) in Fayette, Tipton and Shelby
     tnfire     Tennessee State Fire Marshal: building plans sent in for review in the same three counties (a search form: a sent form
                is held in data-entry mode, said plainly)
     mdeq       Mississippi: the same construction permits in DeSoto County
     germantown the city's own grading and stormwater permits
   They are land and plan-review records, not building permits, and each line says so. Nothing printed = blank. robots.txt is asked
   first; a site that answers "no" is left alone and its line on the sources list says it. Once a day each.
   ========================================================================== */
'use strict';
const s = v => String(v == null ? '' : v).trim(), low = v => s(v).toLowerCase(), arr = v => Array.isArray(v) ? v : [];
const one = v => s(v).replace(/[\uFFFD\s]+/g, ' ').trim(), num = v => { const n = parseFloat(v); return isFinite(n) ? n : null; };
const strip = h => one(s(h).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;/g, '\'').replace(/&quot;/g, '"'));
const iso = v => { if (typeof v === 'number') return v > 1e11 ? new Date(v).toISOString().slice(0, 10) : ''; const t = s(v); let m = /^(\d{4})-(\d\d)-(\d\d)/.exec(t); if (m) return m[0]; m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t); return m ? m[3] + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0') : ''; };
const cap = v => one(v).toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
const NOT = /\b(ready[- ]?mix|asphalt plant|gravel|sand pit|borrow pit|mine|quarry|poultry|sewer (line|main)|water (line|main)|pipeline|gas main|transmission|substation|solar (farm|array)|road(way)?|highway|interstate|bridge|culvert|resurfacing|sr[- ]?\d+|us[- ]?\d+ (from|at)|drainage|channel|bank stabili|dredg)/i;
const COUNTIES = ['Fayette', 'Tipton', 'Shelby'];
const base = o => Object.assign({ src: 'near', type: '', subtype: '', desc: '', value: null, issued: '', filed: '', address: '', city: '', usState: 'TN', zip: '', contractor: '', pulledBy: '', status: '', owner: '', lat: null, lon: null, link: '', landApp: true }, o);

function fromTdec(a){
  a = a && a.attributes ? a.attributes : (a || {}); const no = one(a.PERMIT_NUMBER), who = one(a.PERMITTEE_NAME), at = one(a.SITE_LOCATION), act = one(a.PERMITTING_ACTION), co = cap(a.COUNTY);
  if (!no || /withdraw|terminat|denied|expired/i.test(act + ' ' + one(a.STATUS)) || NOT.test([who, one(a.SITE_NAME), at].join(' '))) return null;
  const city = cap(a.SITE_CITY), name = one(a.SITE_NAME);
  return base({ part: 'tdec', id: 'tdec-' + no, number: no, area: co + ' Co.', areaLong: co + ' County, TN (state construction stormwater permit)', type: 'Land permit before building (TN stormwater, 1 acre and up)', subtype: act, desc: [name, at].filter(Boolean).join(' — '),
    issued: iso(a.EFFECTIVE_DATE), address: /^\d+\s/.test(at) ? at.slice(0, 120) : '', city, owner: who, status: act, lat: num(a.LATITUDE), lon: num(a.LONGITUDE), link: /^https:\/\//.test(s(a.URL)) ? s(a.URL).slice(0, 400) : '' });
}
/* one sentence per action, under the county's heading */
function fromMdeq(html, url){
  const out = [], by = {}; const at = s(html).search(/countytitle'?"?>\s*Desoto/i); if (at < 0) return out; let part = s(html).slice(at); const nx = part.slice(40).search(/class=['"]countytitle/i); if (nx > 0) part = part.slice(0, nx + 40);
  part.replace(/<a[^>]*href="?([^">\s]+)"?[^>]*>([\s\S]*?)<\/a>\s*,\s*([^,<]+),\s*MS\s+(was granted|applied for)\s+([^<]*?)\s+on\s+(\d{2}\/\d{2}\/\d{4})/gi, (m, h, n, city, did, what, d) => {
    if (!/constr?uction/i.test(what) || !/\bnew\b/i.test(what)) return m; const name = strip(n), ai = (/ai=(\d+)/.exec(h) || [])[1] || low(name).slice(0, 40); if (NOT.test(name)) return m;
    const granted = /granted/i.test(did), p = base({ part: 'mdeq', id: 'mdeq-' + ai, number: 'AI ' + ai, area: 'DeSoto Co.', areaLong: 'DeSoto County, MS (state construction stormwater permit)', type: 'Land permit before building (MS construction general permit)', subtype: granted ? 'granted' : 'applied for', desc: name, city: cap(city), usState: 'MS',
      owner: name.indexOf(', ') > 0 ? name.split(/, (?!Inc|LLC|LP|L\.)/)[0] : '', status: granted ? 'granted' : 'applied for', issued: granted ? iso(d) : '', filed: granted ? '' : iso(d), link: new URL(h, url).href });
    const ex = by[p.id]; if (!ex) { by[p.id] = p; out.push(p); } else { if (granted) { ex.issued = p.issued; ex.status = ex.subtype = 'granted'; } else ex.filed = p.filed; } return m; });
  return out;
}
function fromGermantown(a){
  a = a && a.attributes ? a.attributes : (a || {}); const no = one(a.Permit_Number), t = one(a.Permit_Type); if (!no || !/grading|stormwater/i.test(t)) return null;
  return base({ part: 'germantown', id: 'gtn-' + no, number: no, area: 'Germantown', areaLong: 'Germantown, TN (city grading permits)', type: 'Land permit before building (city)', subtype: t, desc: one(a.Proposed_Work) === t + ' Permit' ? '' : one(a.Proposed_Work), issued: iso(a.Approval_Date), filed: iso(a.Application_Date), address: one(a.Permit_Address).slice(0, 120), city: 'Germantown', contractor: one(a.Contractor_Name), status: one(a.Status) });
}
/* the Fire Marshal's answer: a table with its own headings; without a project-name heading nothing is guessed */
function fromFire(html, county, url){
  const rows = (s(html).match(/<tr\b[\s\S]*?<\/tr>/gi) || []).map(r => (r.match(/<t[hd]\b[\s\S]*?<\/t[hd]>/gi) || []).map(c => ({ t: strip(c), h: (/href="([^"]+)"/.exec(c) || [])[1] || '' })));
  const hi = rows.findIndex(r => r.some(c => /project\s*name|^project$/i.test(c.t)) && r.length > 2); if (hi < 0) return null;
  const H = rows[hi].map(c => low(c.t)), col = re => H.findIndex(h => re.test(h)), I = { no: col(/number|project\s*#|\bid\b/), n: col(/project\s*name|^project$/), ad: col(/address|street|location/), c: col(/city/), d: col(/date|received|submitted/), st: col(/status|phase/), ds: col(/descr|type|occupancy/) };
  return rows.slice(hi + 1).map(r => { const g = i => i >= 0 && r[i] ? r[i].t : '', n = g(I.n), no = g(I.no); if (!n || r.length < 3 || NOT.test(n)) return null; const h = (r.find(c => c.h) || {}).h;
    return base({ part: 'tnfire', id: 'tnfire-' + (no || low(n + '-' + g(I.c)).replace(/[^a-z0-9]+/g, '-').slice(0, 60)), number: no, area: county + ' Co.', areaLong: county + ' County, TN (State Fire Marshal plan review)', type: 'Building plans sent to the State Fire Marshal', subtype: g(I.ds), desc: n, filed: iso(g(I.d)), address: g(I.ad).slice(0, 120), city: cap(g(I.c)), status: g(I.st), link: h ? new URL(h.replace(/;jsessionid=[^?#]*/, ''), url).href : url }); }).filter(Boolean);
}
const PARTS = [
  { id: 'tdec', name: 'TN stormwater permits — Fayette, Tipton, Shelby', host: 'https://tdeconline.tn.gov', url: 'https://tdeconline.tn.gov/arcgis/rest/services/DWR_Public/MapServer/1/query' },
  { id: 'tnfire', name: 'TN State Fire Marshal plan review — Fayette, Tipton, Shelby', host: 'https://tnsfmo.app.tn.gov', url: 'https://tnsfmo.app.tn.gov/tnsfmo/public-search.html' },
  { id: 'mdeq', name: 'MS construction permits — DeSoto County', host: 'https://opcgis.deq.state.ms.us', url: 'https://opcgis.deq.state.ms.us/ensearchonline/epd-activity-search.aspx' },
  { id: 'germantown', name: 'Germantown grading permits', host: 'https://services5.arcgis.com', url: 'https://services5.arcgis.com/LnfZzt7NtPrHmp5p/arcgis/rest/services/The_New_Permit_Layer/FeatureServer/0/query' }
];
/* robots.txt of a site: true = leave the page alone */
function robotsNo(txt, path){ let on = false, mine = false, no = ''; s(txt).split(/\r?\n/).forEach(l => { const m = /^\s*(user-agent|allow|disallow)\s*:\s*([^#]*)/i.exec(l); if (!m) return; const k = low(m[1]), v = s(m[2]); if (k === 'user-agent') { if (!mine) on = v === '*'; mine = true; if (v === '*') on = true; return; } mine = false; if (!on || !v) return; const p = v.replace(/\*.*$/, ''); if (path.indexOf(p) === 0) { if (k === 'disallow' && p.length > no.length) no = p; if (k === 'allow' && p.length >= no.length) no = ''; } }); return !!no; }
const Q = o => '?' + new URLSearchParams(Object.assign({ outFields: '*', returnGeometry: 'false', f: 'json' }, o)).toString();
/* one part → { rows } or throws in plain words */
async function readPart(p, io, o){
  const path = new URL(p.url).pathname, rb = await io.text(p.host + '/robots.txt', {}, 6000, 60000);
  if (rb.status === 401 || rb.status === 403) { if (!/arcgis\.com$/.test(new URL(p.host).host)) throw new Error('its site refuses programs (' + rb.status + ')'); }   /* arcgis.com's public data service has no robots file: it answers 403 / 404 for one */
  else if (rb.ok && robotsNo(rb.text, path)) throw new Error('its robots.txt asks programs not to read it');
  if (p.id === 'germantown') { const r = await io.json(p.url + Q({ where: '1=1' }), {}, 9000); if (!r.ok || !r.json || !Array.isArray(r.json.features)) throw new Error('answered ' + r.status); return r.json.features.map(fromGermantown); }
  if (p.id === 'mdeq') { const r = await io.text(p.url, {}, 12000, 900000); if (!r.ok || !/countytitle/i.test(r.text)) throw new Error(r.ok ? 'its page looks different now' : 'answered ' + r.status); return fromMdeq(r.text, p.url); }
  if (p.id === 'tdec') { const w = COUNTIES.map(c => "'" + c + "'").join(','); const r = await io.json(p.url + Q({ where: 'COUNTY IN (' + w + ") AND PERMIT_TYPE='CGP'", orderByFields: 'EFFECTIVE_DATE DESC', resultRecordCount: '500' }), {}, 10000); if (!r.ok || !r.json || !Array.isArray(r.json.features)) throw new Error('answered ' + r.status); return r.json.features.map(fromTdec); }
  /* tnfire */ let out = [];
  if (io.paused && await io.paused()) { const e = new Error('waits: it is a search form, and data-entry mode holds every sent form'); e.wait = true; throw e; }
  const g = await io.text(p.url, {}, 7000, 200000); if (!g.ok) throw new Error('answered ' + g.status);
  const act = (/<form[^>]*action="([^"]+)"/i.exec(g.text) || [])[1] || p.url;
  for (const c of COUNTIES) { const val = (new RegExp('<option[^>]*value="([^"]*)"[^>]*>\\s*' + c + '\\s*<', 'i').exec(g.text) || [])[1]; if (!val) throw new Error('its form looks different now');
    const r = await io.text(new URL(act, p.url).href, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': io.UA }, body: new URLSearchParams({ fromDate: o.since, toDate: o.today, projectNumber: '', projectName: '', constructionCity: '', constructionCounty: val }).toString() }, 6000, 900000);
    if (!r.ok) throw new Error('answered ' + r.status); if (/"paused"\s*:\s*true/.test(r.text)) { const e = new Error('waits: data-entry mode holds every sent form'); e.wait = true; throw e; }
    const l = fromFire(r.text, c, p.url); if (l) out = out.concat(l); else if (!/no (results|records|projects)|0 (results|records)/i.test(strip(r.text))) throw new Error('its answer looks different than expected'); }
  return out;
}
module.exports = { PARTS, COUNTIES, fromTdec, fromMdeq, fromGermantown, fromFire, robotsNo, readPart };
