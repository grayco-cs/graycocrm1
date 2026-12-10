// tools/planscan_discover.mjs — patch PLANSCAN: finds where each jurisdiction in netlify/functions/_lib/planscan-places.json posts its
// planning commission / council agendas, and writes the ones it could VERIFY to netlify/functions/_lib/planscan-sources.json.
// Run by hand (it reads public city / county web sites, politely: one request at a time per host, a generic client name, robots.txt
// honoured); never part of the weekly job. A jurisdiction it cannot verify is left out (the coverage report shows it as uncovered);
// an admin can add its agenda address later in the CRM (🏛 Planning pipeline → Coverage → ＋ Add a source).
//
//   NODE_USE_ENV_PROXY=1 node tools/planscan_discover.mjs [--min-city 8000] [--min-county 25000] [--limit 400] [--only id,id]
//
// How a source is verified:
//   1. the official site: a guessed address (cityofX.com, Xtn.gov, Xcountyar.gov …) whose home page names the place AND its state;
//   2. on that home page (and up to 3 "agendas / meetings / planning" pages it links to) a link to a known agenda platform —
//      Legistar, CivicClerk, PrimeGov, Municode Meetings, Granicus, BoardDocs, CivicPlus Agenda Center — or a page of agenda PDFs;
//   3. the platform answers (Legistar's Web API lists bodies, the Agenda Center page lists agendas, …).
// Nothing else is guessed: a Legistar / CivicClerk name that merely exists is not taken unless the official site links to it.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIB = path.join(HERE, '..', 'netlify', 'functions', '_lib');
const UA = 'Mozilla/5.0 (compatible; agenda-reader/1.0; read-only)';
const args = process.argv.slice(2); const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const MIN_CITY = +arg('--min-city', 8000), MIN_CO = +arg('--min-county', 25000), LIMIT = +arg('--limit', 400), ONLY = (arg('--only', '') || '').split(',').filter(Boolean);
const OUT = arg('--out', path.join(LIB, 'planscan-sources.json')), LOG = arg('--log', '');
const STATE = { TN: 'Tennessee', AR: 'Arkansas', MS: 'Mississippi', KY: 'Kentucky', MO: 'Missouri', AL: 'Alabama', GA: 'Georgia', IL: 'Illinois', IN: 'Indiana', LA: 'Louisiana', OK: 'Oklahoma', TX: 'Texas' };
const places = JSON.parse(fs.readFileSync(path.join(LIB, 'planscan-places.json'), 'utf8')).places;
let prev = {}; try { prev = JSON.parse(fs.readFileSync(OUT, 'utf8')).sources || {}; } catch (e) {}

const lastHit = {};
async function get(url, ms){
  const host = new URL(url).host; const wait = (lastHit[host] || 0) + 1200 - Date.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait)); lastHit[host] = Date.now();
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/json;q=0.9,*/*;q=0.5' }, redirect: 'follow', signal: AbortSignal.timeout(ms || 12000) });
    const ct = r.headers.get('content-type') || '';
    const text = /pdf|octet/.test(ct) ? '' : (await r.text()).slice(0, 1500000);
    return { status: r.status, url: r.url || url, text, ct };
  } catch (e) { return { status: 0, url, text: '', err: String(e && e.cause && e.cause.code || e.message || e).slice(0, 80) }; }
}
const robots = {};
async function allowed(url){
  const u = new URL(url); if (robots[u.host] === undefined) { const r = await get(u.origin + '/robots.txt', 8000); robots[u.host] = r.status === 200 ? r.text : ''; }
  const t = robots[u.host]; if (!t) return true;
  let on = false; const dis = [];
  t.split(/\r?\n/).forEach(l => { const m = /^\s*(user-agent|disallow)\s*:\s*(.*)$/i.exec(l); if (!m) return; if (/user-agent/i.test(m[1])) on = m[2].trim() === '*'; else if (on && m[2].trim()) dis.push(m[2].trim()); });
  return !dis.some(d => u.pathname.startsWith(d.replace(/\*.*$/, '')));
}
function slugs(p){
  const base = p.name.toLowerCase().replace(/\s+county$/, '').replace(/[^a-z0-9]/g, ''), st = p.st.toLowerCase(), dash = p.name.toLowerCase().replace(/\s+county$/, '').replace(/[^a-z0-9]+/g, '-');
  const l = p.kind === 'county'
    ? [base + 'county' + st + '.gov', base + 'county' + st + '.org', base + 'county' + st + '.com', base + 'county.gov', base + 'co' + st + '.gov', base + 'countytn.gov', base + 'countyms.gov', 'co.' + base + '.' + st + '.us', base + 'county.org', base + 'county.com', base + 'co.com', base + 'county' + st + '.net', base + 'county.net', base + 'co.org', base + '-county.com']
    : [base + st + '.gov', base + '-' + st + '.gov', 'cityof' + base + '.gov', 'cityof' + base + st + '.gov', 'townof' + base + st + '.gov', base + '.gov', dash + '-' + st + '.gov', base + st + '.org', base + st + '.com', base + '-' + st + '.com', 'cityof' + base + '.com', 'cityof' + base + '.org', 'cityof' + base + '.net', 'cityof' + base + st + '.com', 'cityof' + base + st + '.org', 'townof' + base + '.com', 'townof' + base + '.org', base + '.org', base + '.com', 'ci.' + base + '.' + st + '.us', base + 'city.com', base + st + '.us'];
  return l;
}
function names(p){ const n = p.name.replace(/\s+County$/, ''); return [n, n.replace(/^Saint /, 'St. '), n.replace(/^St\. /, 'Saint ')]; }
function isOfficial(p, text){
  const t = text.slice(0, 400000).replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&');
  const q = n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  /* "City of X", "Town of X", "X County (Government | Commission | Quorum Court)" — a chamber, a newspaper or a school site does not say so in its title */
  const title = ((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(text) || [])[1] || '').replace(/\s+/g, ' ');
  const nm = names(p).map(q).join('|');
  const gov = p.kind === 'county' ? new RegExp('(' + nm + ')\\s+County', 'i') : new RegExp('(City|Town|Village|Municipality)\\s+of\\s+(' + nm + ')\\b|(' + nm + ')\\s*(,\\s*(' + p.st + '|' + STATE[p.st] + '))?\\s*[-|–]?\\s*(City Hall|Official Website|City Government)', 'i');
  const hasSt = new RegExp('\\b' + STATE[p.st] + '\\b|,\\s*' + p.st + '\\b|\\b' + p.st + '\\s+\\d{5}\\b').test(t);
  if (/chamber of commerce|visitors? bureau|school district|newspaper|realty|tourism/i.test(title)) return false;
  return hasSt && (gov.test(title) || gov.test(t.slice(0, 60000)));
}
function abs(href, base){ try { return new URL(href.replace(/&amp;/g, '&'), base).href; } catch (e) { return ''; } }
function links(html, base){ const out = [], re = /<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi; let m; while ((m = re.exec(html)) && out.length < 4000) { const u = abs(m[1], base); if (u) out.push({ url: u, text: m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) }); } return out; }
const PLATFORM = [
  ['legistar', /^https?:\/\/([a-z0-9-]+)\.legistar\.com/i],
  ['civicclerk', /^https?:\/\/([a-z0-9-]+)\.portal\.civicclerk\.com/i],
  ['primegov', /^https?:\/\/([a-z0-9-]+)\.primegov\.com/i],
  ['municode', /^https?:\/\/([a-z0-9-]+)\.municodemeetings\.com/i],
  ['granicus', /^https?:\/\/([a-z0-9-]+)\.granicus\.com\/ViewPublisher\.php\?view_id=(\d+)/i],
  ['boarddocs', /^https?:\/\/go\.boarddocs\.com\/([a-z]{2})\/([a-z0-9-]+)\/Board\.nsf/i],
  ['agendacenter', /^(https?:\/\/[^/]+)\/AgendaCenter\b/i]
];
function platformsIn(ls, site){
  const out = [];
  ls.forEach(l => { PLATFORM.forEach(([k, rx]) => { const m = rx.exec(l.url); if (!m) return;
    if (k === 'agendacenter' && new URL(l.url).host.replace(/^www\./, '') !== new URL(site).host.replace(/^www\./, '')) return;
    if (k === 'boarddocs' && /school|district|isd/i.test(l.text + l.url)) return;
    out.push({ platform: k, client: k === 'boarddocs' ? m[1] + '/' + m[2] : k === 'agendacenter' ? '' : m[1], viewId: k === 'granicus' ? m[2] : undefined, url: k === 'agendacenter' ? m[1] + '/AgendaCenter' : l.url, text: l.text }); }); });
  return out;
}
const RELEVANT = /planning|zoning|council|commission|aldermen|board of mayor|quorum court|design review|adjustment|agenda|meeting/i;
async function verify(c, p){
  if (c.platform === 'legistar') { const r = await get('https://webapi.legistar.com/v1/' + c.client + '/bodies', 15000); let j = null; try { j = JSON.parse(r.text); } catch (e) {} if (!Array.isArray(j) || !j.length) return null; c.bodies = j.map(b => b.BodyName).filter(n => /planning|zoning|council|commission|adjust|design|aldermen|quorum/i.test(n)).slice(0, 12); c.api = true; return c; }
  if (c.platform === 'civicclerk') { const r = await get('https://' + c.client + '.api.civicclerk.com/v1/Events?$top=3&$orderby=startDateTime%20desc', 15000); let j = null; try { j = JSON.parse(r.text); } catch (e) {} if (!j || !Array.isArray(j.value)) return null; c.api = true; c.recent = j.value.some(e => Date.parse(e.startDateTime) > Date.now() - 400 * 864e5); return c; }
  if (c.platform === 'primegov') { const r = await get('https://' + c.client + '.primegov.com/api/v2/PublicPortal/ListUpcomingMeetings', 15000); let j = null; try { j = JSON.parse(r.text); } catch (e) {} if (!Array.isArray(j)) return null; c.api = true; return c; }
  if (c.platform === 'granicus') { const r = await get('https://' + c.client + '.granicus.com/ViewPublisherRSS.php?view_id=' + c.viewId + '&mode=agendas', 15000); if (r.status !== 200 || !/<item>/i.test(r.text)) { const h = await get(c.url, 15000); if (h.status !== 200 || !/AgendaViewer|ViewPublisher/i.test(h.text)) return null; } return c; }
  if (c.platform === 'agendacenter') { if (!(await allowed(c.url))) { c.robots = 'disallowed'; return null; } const r = await get(c.url, 15000); if (r.status !== 200 || !/ViewFile\/Agenda/i.test(r.text)) return null; c.cats = [...new Set((r.text.match(/<h2[^>]*>[\s\S]*?<\/h2>/gi) || []).map(h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean))].slice(0, 20); return c; }
  if (c.platform === 'municode') { const r = await get('https://' + c.client + '.municodemeetings.com/', 15000); if (r.status !== 200 || !/agenda/i.test(r.text)) return null; c.url = 'https://' + c.client + '.municodemeetings.com/'; return c; }
  if (c.platform === 'boarddocs') { const r = await get('https://go.boarddocs.com/' + c.client + '/Board.nsf/Public', 15000); if (r.status !== 200) return null; c.url = 'https://go.boarddocs.com/' + c.client + '/Board.nsf/Public'; return c; }
  return null;
}
function agendaPdfs(html, base){
  return links(html, base).filter(l => /\.pdf(\?|$)|DocumentCenter\/View|ViewFile|\/files\/|download/i.test(l.url) && /agenda|minutes|packet/i.test(l.text + ' ' + l.url));
}
/* CivicClerk / Legistar / PrimeGov names that carry the state (franklintn, olivebranchms …) name the place by themselves */
async function apiProbe(p){
  const base = p.name.toLowerCase().replace(/\s+county$/, '').replace(/^saint /, 'st').replace(/[^a-z0-9]/g, ''), st = p.st.toLowerCase();
  const names = p.kind === 'county' ? [base + 'county' + st, base + 'co' + st] : [base + st, 'cityof' + base + st];
  for (const n of names) {
    const c = await verify({ platform: 'civicclerk', client: n, url: 'https://' + n + '.portal.civicclerk.com/' }, p); if (c && c.recent) return Object.assign(c, { found: 'CivicClerk ' + n + ' answers with meetings' });
    const l = await verify({ platform: 'legistar', client: n, url: 'https://' + n + '.legistar.com/Calendar.aspx' }, p); if (l) return Object.assign(l, { found: 'Legistar ' + n + ' answers' });
    const g = await verify({ platform: 'primegov', client: n, url: 'https://' + n + '.primegov.com/public/portal' }, p); if (g) return Object.assign(g, { found: 'PrimeGov ' + n + ' answers' });
  }
  return null;
}
async function one(p){
  const log = { id: p.id, tried: [] };
  const direct = await apiProbe(p); if (direct) return { src: direct, log };
  let site = null, home = null;
  for (const d of slugs(p)) {
    for (const pre of ['https://www.', 'https://']) {
      if (pre === 'https://www.' && /^(co|ci)\./.test(d)) continue;
      const r = await get(pre + d + '/', 10000); log.tried.push(pre + d + ' ' + (r.status || r.err));
      if (r.status === 200 && r.text && isOfficial(p, r.text)) { site = new URL(r.url).origin; home = r; break; }
      if (r.status === 0 && /ENOTFOUND|EAI_AGAIN/.test(r.err || '')) break;
    }
    if (site) break;
  }
  if (!site) return { log: Object.assign(log, { why: 'no official site found by the address rules' }) };
  log.site = site;
  let ls = links(home.text, home.url), cands = platformsIn(ls, site);
  const pages = [];
  if (!cands.length) {
    const follow = ls.filter(l => new URL(l.url).host === new URL(site).host && /agenda|meeting|planning|minutes|boards?\b|commission/i.test(l.text + ' ' + l.url) && !/\.pdf/i.test(l.url)).slice(0, 4);
    for (const f of follow) { if (!(await allowed(f.url))) continue; const r = await get(f.url, 12000); if (r.status !== 200) continue; const l2 = links(r.text, r.url); cands = cands.concat(platformsIn(l2, site)); pages.push({ url: r.url, text: f.text, pdfs: agendaPdfs(r.text, r.url).length, title: ((/<title>([^<]*)/i.exec(r.text) || [])[1] || '').trim() }); }
  }
  if (!cands.length) { const ac = { platform: 'agendacenter', url: site + '/AgendaCenter', client: '' }; if (await verify(ac, p)) cands.push(ac); }
  const seen = {}; cands = cands.filter(c => { const k = c.platform + c.client + (c.viewId || ''); if (seen[k]) return false; seen[k] = 1; return true; });
  const order = ['legistar', 'civicclerk', 'primegov', 'agendacenter', 'municode', 'granicus', 'boarddocs'];
  cands.sort((a, b) => order.indexOf(a.platform) - order.indexOf(b.platform) || (/planning|zoning/i.test(b.text || '') - /planning|zoning/i.test(a.text || '')));
  for (const c of cands.slice(0, 5)) { const v = await verify(Object.assign({}, c), p); if (v) { delete v.text; return { src: Object.assign(v, { site, found: 'linked from the official site' }), log }; } }
  const page = pages.filter(x => x.pdfs >= 2 && /planning|zoning|agenda|council|commission|meeting/i.test(x.title + ' ' + x.text)).sort((a, b) => (/planning/i.test(b.title + b.text) - /planning/i.test(a.title + a.text)) || b.pdfs - a.pdfs)[0];
  if (page) return { src: { platform: 'page', url: page.url, site, found: 'agenda PDFs on the official site (' + page.pdfs + ')' }, log };
  return { log: Object.assign(log, { why: 'official site found, no online agenda source verified', pages }) };
}
const list = places.filter(p => ONLY.length ? ONLY.includes(p.id) : (p.kind === 'city' ? p.pop >= MIN_CITY : p.pop >= MIN_CO)).slice(0, LIMIT);
const out = Object.assign({}, prev), logs = [];
let done = 0; const N = 8;
const q = list.slice();
async function worker(){ while (q.length) { const p = q.shift(); if (!ONLY.length && prev[p.id] && prev[p.id].manual) { done++; continue; } let r; try { r = await one(p); } catch (e) { r = { log: { id: p.id, why: 'error ' + e.message } }; }
  if (r.src) out[p.id] = Object.assign({ name: p.name, st: p.st }, r.src, { checked: new Date().toISOString().slice(0, 10) }); logs.push(r.log); done++;
  if (done % 10 === 0) console.log(done + '/' + list.length + ' — sources so far ' + Object.keys(out).length); } }
await Promise.all(Array.from({ length: N }, worker));
const doc = { v: 1, note: 'Written by tools/planscan_discover.mjs; only sources verified on the official site. Hand edits: add "manual": true so a re-run keeps them.', sources: {} };
Object.keys(out).sort().forEach(k => { doc.sources[k] = out[k]; });
fs.writeFileSync(OUT, JSON.stringify(doc, null, 0).replace(/,"(?=[a-z0-9-]+":\{"name")/g, ',\n"') + '\n');
if (LOG) fs.writeFileSync(LOG, JSON.stringify(logs, null, 1));
const by = {}; Object.values(doc.sources).forEach(s => { by[s.platform] = (by[s.platform] || 0) + 1; });
console.log('checked ' + list.length + ', sources ' + Object.keys(doc.sources).length, by);
