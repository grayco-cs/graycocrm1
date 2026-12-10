/* ============================================================================
   GrayCo — PLANNING SCAN, the State of Tennessee's own building projects.   netlify/functions/_lib/planscan-state.js   (patch PLANSCAN2)

   Owner (12/10): "Can we scan the state building commission for public bids". State projects (universities, colleges, TWRA, parks,
   military, general services …) go through the State Building Commission (SBC) and its Executive Subcommittee (ESC) long before
   they are bid: "approval of a project … to select a designer", "designer selection (X)", "revision in project budget", then the
   STREAM construction bid list. Each step lands on ONE record in Leads → 🏛 Planning pipeline, joined by the SBC project number
   (220/017-01-2024 …), whatever town the agenda or the bid ad names.

     https://www.tn.gov/osa/quick-links/meeting-agenda.html    SBC / ESC agendas (PDF)
     https://www.tn.gov/osa/quick-links/meeting-minutes.html   SBC / ESC minutes (PDF)
     STREAM construction bid list (the same page bid-watch reads daily; read here only to add the "out for bid" step)

   Only places inside the 150-mile radius are kept (the place list decides). Pure functions; the fetching is plan-scan.js's.
   Nothing is invented: a field the PDF does not state stays empty. Contact names / phones / e-mails are never kept.
   ========================================================================== */
'use strict';
const PS = require('./planscan.js');
const { s, low, arr, clip } = PS;

const AGENDA_PAGE = 'https://www.tn.gov/osa/quick-links/meeting-agenda.html';
const MINUTES_PAGE = 'https://www.tn.gov/osa/quick-links/meeting-minutes.html';
const STREAM_PAGE = 'https://www.tn.gov/generalservices/stream/stream/contractors/construction-bid-list.html';
const SBC_RX = /\b(\d{3}\/\d{3}-\d{2}-\d{4})\b/;
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function ymd(t){
  const x = s(t); let m = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2}),?\s+(20\d{2})\b/i.exec(x);
  if (m) return m[3] + '-' + ('0' + MON[low(m[1]).slice(0, 3)]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
  m = /\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/.exec(x); if (m) return m[3] + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
  m = /\b(20\d{2})-(\d{2})-(\d{2})/.exec(x); return m ? m[0] : '';
}
/* the agenda / minutes page → the SBC and ESC PDFs (other commissions on the page are skipped) */
function sbcDocs(html, base, kind){
  const out = [], seen = {}, re = /<a\b[^>]*href="([^"]*\/statearchitect\/agenda-minutes\/[^"]+\.pdf)"[^>]*>([\s\S]*?)<\/a>/gi; let m;
  while ((m = re.exec(s(html)))) {
    let url; try { url = new URL(m[1].replace(/&amp;/g, '&'), base).href; } catch (e) { continue; }
    const file = decodeURIComponent(url.split('/').pop()), text = s(m[2]).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const body = /ESC/.test(file) ? 'Executive Subcommittee' : /SBC/.test(file) ? 'State Building Commission' : '';
    const date = ymd(text); if (!body || !date || seen[url]) continue; seen[url] = 1;
    out.push({ id: 'sbc:' + url, body, date, kind, title: body + ' ' + date + (kind === 'minutes' ? ' (minutes)' : ''), url, fetch: url });
  }
  return out;
}
/* where the state's own agencies are (a consent-agenda line names the agency, not the town) */
const AGENCY_TOWN = [[/university of memphis/i, 'Memphis'], [/health science/i, 'Memphis'], [/southwest tennessee community/i, 'Memphis'], [/martin\b/i, 'Martin'], [/austin peay/i, 'Clarksville'],
  [/middle tennessee state/i, 'Murfreesboro'], [/tennessee state university/i, 'Nashville'], [/tennessee tech/i, 'Cookeville'], [/jackson state/i, 'Jackson'], [/dyersburg state/i, 'Dyersburg'],
  [/volunteer state/i, 'Gallatin'], [/motlow/i, 'Tullahoma'], [/columbia state/i, 'Columbia'], [/nashville state/i, 'Nashville'], [/west tennessee research/i, 'Jackson'],
  [/chattanooga state|university of tennessee.{0,6}chattanooga/i, 'Chattanooga'], [/cleveland state/i, 'Cleveland']];
function placeFor(loc, agency){
  const P = PS.places().places.filter(p => p.st === 'TN');
  const L = s(loc);
  let m = /,\s*([A-Z][A-Za-z .'-]+?),\s*([A-Z][A-Za-z .'-]+?) County,\s*Tennessee/.exec(L) || /^([A-Z][A-Za-z .'-]+?),\s*([A-Z][A-Za-z .'-]+?) County,\s*Tennessee/.exec(L);
  let city = m ? m[1].trim() : '', county = m ? m[2].trim() : '';
  if (!m) { const c = /([A-Z][A-Za-z .'-]+?) County,\s*Tennessee/.exec(L); if (c) county = c[1].trim(); }
  if (!city && !county) { const t = /(?:^|,\s*)([A-Z][A-Za-z .'-]+?),\s*Tennessee\s*$/.exec(L.replace(/^.*Location:\s*/, '')); if (t) city = t[1].trim(); }
  if (!city && !county) { const a = AGENCY_TOWN.find(x => x[0].test(s(agency))); if (a) city = a[1]; }
  const byCity = city && P.find(p => p.kind === 'city' && low(p.name) === low(city));
  const byCo = county && P.find(p => p.kind === 'county' && low(p.name) === low(county) + ' county');
  return { place: byCity || byCo || null, city, county: county ? county + ' County' : '' };
}
/* a request → the step it is */
function stepOf(action, prev){
  const a = low(action);
  if (/approval of a project|gift-in-place project/.test(a) && /designer/.test(a)) return 'Project approved – designer to be selected';
  if (/approval of a project|gift-in-place project/.test(a)) return 'Project approved';
  if (/designer selection|select(ion of)? (a |the )?designer/.test(a)) return 'Designer selection';
  if (/award(ing)? a contract|best evaluated proposer/.test(a)) return 'Contract award';
  if (/cm\/gc|construction manager|alternative delivery|design[- ]build/.test(a)) return 'CM/GC or design-build delivery';
  if (/revision in (project )?(budget|scope|funding)/.test(a)) return 'Budget / scope revision';
  return 'State Building Commission action';
}
const NOT_BUILD = /\b(lease|leasing|acquisition|acquire|disposal|dispose|easement|land (gift|exchange)|grant agreement|relocation grant|demolition only|study|master plan(t)?\b(?! update)|appraisal|surplus|right[- ]of[- ]way)\b/i;
/* one SBC / ESC PDF's words → its projects (agenda: on agenda; minutes: approved). The consent list's one-line items and the
   full write-ups are joined by project number; the write-up wins. */
function sbcItems(text){
  const T = s(text).replace(/\r/g, '').replace(/State Building Commission – [^\n]*Page \d+ of \d+\n?/g, '').replace(/Executive Subcommittee – [^\n]*Page \d+ of \d+\n?/g, '');
  const cuts = [], re = /\n(?=\d{1,3}\.\s+Agency:)|\n(?=[^\n]{3,160},\s*Tennessee\s*\n\s*\n?\s*Requested Action:)|\n(?=[^\n]{0,120}Location:[^\n]*Tennessee\s*\n)/g; let m;
  while ((m = re.exec(T))) cuts.push(m.index + 1);
  cuts.unshift(0); cuts.push(T.length);
  const by = {};
  for (let i = 0; i + 1 < cuts.length; i++) {
    const c = T.slice(cuts[i], cuts[i + 1]), no = (/SBC\s+(?:Project\s+)?(?:No\.?|Number)\s*:?\s*(\d{3}\/\d{3}-\d{2}-\d{4})/i.exec(c) || [])[1];
    if (!no) continue;
    const field = (rx) => { const x = rx.exec(c); return x ? x[1].replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim() : ''; };
    const it = { sbcNo: no, title: field(/Project Title:\s*([^\n]+)/), action: field(/Requested Action:\s*([\s\S]*?)(?=\n\s*\n|\nProject Title:|\nSBC |\n\d{1,3}\.\s+Agency:|$)/),
      desc: field(/Project Description:\s*([\s\S]*?)(?=\n\s*\n|\nSBC |$)/), budget: field(/Total Project Budget:\s*\$?\s*([\d,]+(?:\.\d\d)?)/), agency: field(/Agency:\s*([^\n]+)/),
      loc: /^\s*\d{1,3}\.\s+Agency:/.test(c) ? '' : clip(c.trim().split('\n')[0], 200), detail: /Project Description:|Total Project Budget:/.test(c) };
    const prev = []; const pr = /(\d{2}\/\d{2}\/\d{4})\s+(SBC|ESC)\s+([^\n]+)/g; let q; while ((q = pr.exec(c))) prev.push({ date: ymd(q[1]), body: q[2] === 'SBC' ? 'State Building Commission' : 'Executive Subcommittee', what: q[3].trim() });
    it.prev = prev;
    const ds = /designer selection \(([^)]+)\)/i.exec(c) || /\bDesigner:\s*([^\n]+)/.exec(c); it.designer = ds ? clip(ds[1].split(/\s+\d{2}\/\d{2}\/\d{4}\s/)[0].replace(/\s+/g, ' ').trim(), 80) : '';
    if (!it.agency) { const ag = /^([^\n,]+(?:University|College|Department|Commission|Authority|Agency|Services|Board)[^\n,]*)/i.exec(it.loc.replace(/^User Agency, Location:\s*/, '')); if (ag) it.agency = ag[1].trim(); }
    const old = by[no];
    if (!old || (it.detail && !old.detail)) by[no] = Object.assign({}, old || {}, it, { loc: it.loc || (old && old.loc) || '', agency: it.agency || (old && old.agency) || '' });
  }
  return Object.keys(by).map(k => by[k]);
}
function money(n){ const v = +String(n).replace(/,/g, ''); return isFinite(v) && v > 0 ? '$' + Math.round(v).toLocaleString('en-US') : ''; }
/* SBC items → found records for PS.merge (only inside the radius; leases, land and grants skipped) */
function sbcProjects(items, doc){
  const out = [];
  arr(items).forEach(it => {
    if (!it.title || NOT_BUILD.test(it.title + ' ' + it.action) && !/construct|renovat|replace|build|addition|upgrade|repair|roof|hvac/i.test(it.title + ' ' + it.desc)) return;
    const pl = placeFor(it.loc, it.agency || it.title); if (!pl.place) return;
    const p = pl.place, street = /^\s*(\d+[^,]+),/.exec(it.loc);
    const desc = ['State project (SBC ' + it.sbcNo + ')' + (it.agency ? ' — ' + it.agency : '') + '.', it.budget ? 'Total project budget ' + money(it.budget) + '.' : '', it.desc, it.action ? 'Requested: ' + it.action + '.' : '',
      it.prev.length ? 'Earlier: ' + it.prev.map(x => x.date + ' ' + (x.body === 'Executive Subcommittee' ? 'ESC' : 'SBC') + ' ' + x.what).join('; ') + '.' : ''].filter(Boolean).join(' ');
    out.push({ name: clip(it.title, 120), address: street ? clip(street[1].trim(), 140) : '', parcel: '', caseNos: [it.sbcNo], owner: clip(it.agency, 80), architect: it.designer, type: 'institutional', size: {},
      budget: it.budget ? +String(it.budget).replace(/,/g, '') : 0, desc: clip(desc, 900), step: { step: stepOf(it.action), status: doc.kind === 'minutes' ? 'approved' : 'on agenda' },
      place: p.id, placeName: p.name, county: pl.county, st: 'TN', metro: p.metro, mi: p.mi, lat: p.lat, lon: p.lon, body: doc.body, date: doc.date, kind: doc.kind, url: doc.url, docTitle: doc.title, src: 'sbc' });
  });
  return out;
}
/* the STREAM bid list (bid-watch's parser) → the "out for bid" step of the same SBC project */
function streamProjects(bids){
  const out = [];
  arr(bids).forEach(b => {
    const no = (SBC_RX.exec(s(b.number) + ' ' + s(b.context)) || [])[1]; if (!no) return;
    const ctx = s(b.context).replace(/Contact:[\s\S]*?(?=Description:|Pre-Bid:|Bid Opening:|$)/i, ' ').replace(/\S+@\S+/g, ' ').replace(/\(?\d{3}\)?[ .-]\d{3}-\d{4}/g, ' ');
    const loc = (/([A-Z][A-Za-z .'-]+,\s*[A-Z][A-Za-z .'-]+ County,\s*Tennessee)/.exec(ctx) || [])[1] || '';
    const pl = placeFor(loc, ''); if (!pl.place) return;
    const p = pl.place, due = s(b.due).slice(0, 10), designer = (/Designer:\s*([^:]+?)\s+(?=Description:|Pre-Bid:|Bid Opening:|$)/.exec(ctx) || [])[1] || '';
    const pre = (/Pre-Bid:\s*([\s\S]{0,200}?)(?=Bid Opening:|$)/i.exec(ctx) || [])[1] || '';
    out.push({ name: clip((/Project:\s*(.+?)\s+Region|Project:\s*([^\n]+?)\s{2}/.exec(ctx) || [])[1] || b.title, 120), address: '', parcel: '', caseNos: [no], architect: clip(designer.trim(), 80), type: 'institutional', size: {},
      desc: clip('On the State STREAM construction bid list. ' + ((/Description:\s*([\s\S]*?)(?=Pre-Bid:|Bid Opening:|$)/i.exec(ctx) || [])[1] || '').trim() + (pre ? ' Pre-bid: ' + pre.trim() : ''), 900),
      step: { step: 'Out for bid', status: due ? 'bids due' : 'advertised' }, nextHearing: due, place: p.id, placeName: p.name, county: pl.county, st: 'TN', metro: p.metro, mi: p.mi, lat: p.lat, lon: p.lon,
      body: 'State STREAM bid list', date: due, kind: 'agenda', url: s(b.url) || STREAM_PAGE, docTitle: 'STREAM construction bid list', src: 'stream' });
  });
  return out;
}

/* ── Mississippi: the Public Procurement Review Board's monthly agenda (DFA). Its Bureau of Building section lists each state
   project's designer contract: GS number, title, town, budget, the professional, the scope. One record per GS number. ── */
const MS_PPRB_PAGE = 'https://www.dfa.ms.gov/agendas';
function msDocs(html, base){
  const out = [], seen = {}, re = /<a\b[^>]*href="([^"]*PPRB[^"]*Agendas[^"]*\.pdf)"[^>]*>([\s\S]*?)<\/a>/gi; let m;
  while ((m = re.exec(s(html)))) {
    let url; try { url = new URL(m[1].replace(/&amp;/g, '&'), base.replace(/[^/]*$/, '')).href; } catch (e) { continue; }
    if (seen[url]) continue; seen[url] = 1;
    const file = decodeURIComponent(url.split('/').pop()), text = s(m[2]).replace(/<[^>]+>/g, ' ').trim();
    let date = ymd(file); if (!date) { const mm = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})/i.exec(text + ' ' + file); if (mm) date = mm[2] + '-' + ('0' + MON[low(mm[1]).slice(0, 3)]).slice(-2) + '-01'; }
    if (date) out.push({ id: 'pprb:' + url, body: 'Mississippi Public Procurement Review Board', date, kind: 'agenda', title: 'PPRB agenda ' + date, url, fetch: url });
  }
  return out;
}
function msItems(text){
  const T = s(text).replace(/\r/g, ''), i0 = T.search(/Bureau of Building, Grounds/i); if (i0 < 0) return [];
  const part = T.slice(i0), cuts = []; const re = /\n(?=\d{1,2}\.\s+Using Agency:)/g; let m; while ((m = re.exec(part))) cuts.push(m.index + 1); cuts.push(part.length);
  const out = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const c = part.slice(cuts[i], cuts[i + 1]); const f = rx => { const x = rx.exec(c); return x ? x[1].replace(/\s+/g, ' ').trim() : ''; };
    const gs = f(/Project Number[^:]*:\s*GS#?\s*([\d]{3}-\s*[\d]{3})/i).replace(/\s+/g, ''); if (!gs) continue;
    out.push({ gs, agency: f(/Using Agency:\s*([^\n]+)/), title: f(/\bTitle:\s*([^\n]+)/), loc: f(/Location:\s*([^\n]+)/), budget: f(/\bBudget:\s*\$\s*([\d,]+(?:\.\d\d)?)/),
      professional: f(/Professional(?: Selected)?:\s*([^\n]+)/), scope: f(/Scope:\s*([\s\S]*?)(?=\nNote:|\nStaff Recommendation:|\n\s*\n|$)/), rec: f(/Staff Recommendation:\s*([\s\S]*?)(?=\n\s*\n|$)/) });
  }
  return out;
}
function msProjects(items, doc){
  const P = PS.places().places.filter(p => p.st === 'MS');
  const out = [];
  arr(items).forEach(it => {
    const city = (/^([A-Z][A-Za-z .'-]+?),\s*Mississippi/.exec(it.loc) || [])[1] || '';
    const p = city && P.find(x => x.kind === 'city' && low(x.name) === low(city)); if (!p) return;
    const size = PS.sizeOf(it.scope);
    out.push({ name: clip(it.title, 120), address: '', parcel: '', caseNos: ['GS# ' + it.gs], owner: clip(it.agency, 80), architect: clip(it.professional, 80), type: 'institutional', size,
      budget: it.budget ? +it.budget.replace(/,/g, '') : 0,
      desc: clip('Mississippi state project (GS# ' + it.gs + ')' + (it.agency ? ' — ' + it.agency : '') + '.' + (it.budget ? ' Budget ' + money(it.budget) + '.' : '') + ' ' + it.scope, 900),
      step: { step: 'Designer contract (PPRB)', status: 'on agenda' }, place: p.id, placeName: p.name, county: '', st: 'MS', metro: p.metro, mi: p.mi, lat: p.lat, lon: p.lon,
      body: doc.body, date: doc.date, kind: 'agenda', url: doc.url, docTitle: doc.title, src: 'pprb' });
  });
  return out;
}
module.exports = { MS_PPRB_PAGE, msDocs, msItems, msProjects, AGENDA_PAGE, MINUTES_PAGE, STREAM_PAGE, sbcDocs, sbcItems, sbcProjects, streamProjects, placeFor, stepOf, ymd };
