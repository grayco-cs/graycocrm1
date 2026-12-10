/* ============================================================================
   GrayCo — PLANNING SCAN, the State of Tennessee's own building projects.   netlify/functions/_lib/planscan-state.js   (patch PLANSCAN2; Arkansas: ARPLAN)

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
/* ── Arkansas (patch ARPLAN): the Higher Education Coordinating Board (AHECB, adhe.edu). A state college's building money is
   approved here before it is designed or bid: each quarterly agenda book has an "Economic Feasibility of Bond / Loan / Debt Issue"
   item per college (the college, the amount, what the money builds), and the minutes say it was approved. Only a college whose town
   is in the place list (the 150-mile radius) is kept. Refunding-only and equipment-only items are skipped. Checked 12/10 and not used:
   the ASU System board's resolutions (scanned since 2026). The Division of Building Authority's monthly report (a scanned picture) is
   read by OCR since patch ARPLAN2, below. ── */
const AR_AHECB_PAGE = 'https://adhe.edu/about/arkansas-higher-education-coordinating-board';
/* the meetings table: date cell, then its Agenda / Minutes links (Proposal / Synopsis skipped) */
function arDocs(html, base){
  const out = [], seen = {}, rows = s(html).split(/<tr\b/i).slice(1);
  rows.forEach(row => {
    const cell = /<td\b[^>]*>([\s\S]*?)<\/td>/i.exec(row); if (!cell) return;
    const dm = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\s*$/.exec(cell[1].replace(/<[^>]+>|&nbsp;/g, ' ')); if (!dm) return;
    const date = (dm[3].length === 2 ? '20' + dm[3] : dm[3]) + '-' + ('0' + dm[1]).slice(-2) + '-' + ('0' + dm[2]).slice(-2);
    const re = /<a\b[^>]*href="([^"]+\.pdf)"[^>]*>([\s\S]*?)<\/a>/gi; let m;
    while ((m = re.exec(row))) {
      const label = s(m[2]).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), kind = /^minutes/i.test(label) ? 'minutes' : /^agenda/i.test(label) ? 'agenda' : '';
      if (!kind) continue;
      let url; try { url = new URL(m[1].replace(/&amp;/g, '&').replace(/ /g, '%20'), base).href; } catch (e) { continue; }
      if (seen[url]) continue; seen[url] = 1;
      out.push({ id: 'ahecb:' + url, body: 'Arkansas Higher Education Coordinating Board', date, kind, title: 'AHECB ' + (kind === 'minutes' ? 'minutes ' : 'agenda ') + date, url, fetch: url });
    }
  });
  return out;
}
/* where each public college is (the item names the college, not the town); the place list then decides if it is in the radius */
const AR_COLLEGE_TOWN = [[/mid-?\s?south|\bASUMS\b/i, 'West Memphis'], [/arkansas state university\s*-?\s*newport|\bASUN\b/i, 'Newport'], [/three rivers|college of the ouachitas/i, 'Malvern'],
  [/arkansas state university\s*-?\s*beebe|\bASUB\b/i, 'Beebe'], [/arkansas state university\s*-?\s*mountain home|\bASUMH\b/i, 'Mountain Home'], [/arkansas state university|\bASUJ?\b|\bA-State\b/i, 'Jonesboro'],
  [/east arkansas community college|\bEACC\b/i, 'Forrest City'], [/arkansas northeastern college|\bANC\b/i, 'Blytheville'], [/phillips community college|\bPCCUA\b/i, 'Helena-West Helena'],
  [/black river technical|\bBRTC\b/i, 'Pocahontas'], [/medical sciences|\bUAMS\b/i, 'Little Rock'], [/pulaski technical|\bUAPTC\b/i, 'North Little Rock'], [/little rock|\bUALR\b/i, 'Little Rock'],
  [/pine bluff|\bUAPB\b/i, 'Pine Bluff'], [/southeast arkansas college|\bSEARK\b/i, 'Pine Bluff'], [/fort smith|\bUAFS\b/i, 'Fort Smith'], [/monticello|\bUAM\b/i, 'Monticello'],
  [/community college at batesville|\bUACCB\b/i, 'Batesville'], [/morrilton|\bUACCM\b/i, 'Morrilton'], [/hope-texarkana|\bUAHT\b|\bUACCHT\b/i, 'Hope'], [/rich mountain|\bUACCRM\b/i, 'Mena'],
  [/cossatot|\bUACC\b/i, 'De Queen'], [/fayetteville|\bUAF\b/i, 'Fayetteville'], [/central arkansas|\bUCA\b/i, 'Conway'], [/arkansas tech|\bATU\b/i, 'Russellville'],
  [/henderson state|\bHSU\b/i, 'Arkadelphia'], [/southern arkansas university tech|\bSAUT\b/i, 'Camden'], [/southern arkansas university|\bSAUM?\b/i, 'Magnolia'],
  [/national park college|\bNPC\b/i, 'Hot Springs'], [/school for mathematics|\bASMSA\b/i, 'Hot Springs'], [/north arkansas college|\bNORTHARK\b/i, 'Harrison'], [/ozarka/i, 'Melbourne'],
  [/south arkansas college|\bSOUTHARK\b/i, 'El Dorado']];
const AR_BUILD = /\b(construct\w*|renovat\w*|build\w*|replac\w*|addition|expan\w*|roof\w*|hvac|chiller|residence hall|housing|improvements? (to|of) (the )?[A-Z])/i;
/* one agenda book / minutes → its feasibility items. An agenda book also carries the last meeting's minutes ("moved to approve"):
   those are left to that meeting's own minutes, so a step is never dated to the wrong meeting. */
function arItems(text, doc){
  const T = s(text).replace(/\r/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"'), out = [];
  const heads = [], re = /Economic Feasibility of (?:an? )?(Bond|Loan|Debt) Issues?\b/gi; let m;
  while ((m = re.exec(T))) heads.push({ at: m.index, kind: m[1].toLowerCase(), end: m.index + m[0].length });
  heads.forEach((h, i) => {
    let c = T.slice(h.end, i + 1 < heads.length ? heads[i + 1].at : h.end + 6000);
    const nx = /\nAgenda Item No\.?\s*\d+\s*\n/.exec(c); if (nx) c = c.slice(0, nx.index);
    c = c.replace(/\nAgenda Item No\.?\s*\d+[^\n]*\d{4}\s*\n(?:\s*\n)*(?:\d+-\d+\s*\n)?/g, '\n');   /* page headers */
    const flat = c.replace(/\s+/g, ' ').replace(/\s*-\s*(?=[A-Z])/g, '-').trim();
    const approved = /moved to approve Agenda Item No\.?\s*\d+[^.]*\.[^.]{0,120}\bapproved\b/i.test(flat);
    if (doc && doc.kind === 'agenda' && approved) return;   /* the earlier meeting's minutes inside an agenda book */
    const im = /(?:^|\. |_ )(?:The )?([A-Z][A-Za-z.,&' -]{4,90}?)\s*\(\s*([A-Z][A-Z .-]{1,9}?)\s*\)\s*requests approval/.exec(flat);
    const inst = im ? im[1].replace(/^.*\bThe\s+(?=[A-Z])/, '').replace(/^.*_\s*/, '').trim() : '', abbr = im ? im[2].replace(/\s+/g, '') : '';
    const amt = (/not to exceed \$\s*([\d.,]+\s*(?:million|M)?)/i.exec(flat) || [])[1] || '';
    const sq = /additional square footage of approximately ([\d,]+)\s*(?:gross\s+)?square feet/i.exec(flat);
    /* what the money builds: each "will be used for / to …" that is not just "for auxiliary / E&G purposes" (an initial's "B." does not end it) */
    const ur = /(?:proceeds|funds)[^.]{0,60}?will be used (?:to primarily fund:?|primarily for|for|to)\s+([^]+?)(?:(?<![\s.(][A-Z])\.(?=\s+[A-Z(])|\.$)/gi; let u, n0 = out.length;
    while ((u = ur.exec(flat))) {
      const use = u[1].trim(); if (/^(?:the )?(?:auxiliary|educational|e&g|both)\b[^;]{0,80}\bpurposes?\b/i.test(use)) continue;
      if (/\brefund/i.test(use) && !AR_BUILD.test(use.replace(/refund\w*/gi, ''))) continue;   /* refunding only, no new money */
      const first = use.split(/;\s*(?:and\s*)?\(b\)/i)[0].replace(/^\(a\)\s*/i, '').trim();
      if (!AR_BUILD.test(first)) continue;   /* buying equipment / assets, not building */
      const quoted = /\(the "([^"]{4,80})"\)/.exec(first);
      let name = quoted ? (quoted[1].replace(/\bproject\b/i, '').trim().length < 12 && (abbr || inst) ? (abbr || inst) + ' ' : '') + quoted[1] : first.replace(/\s*\(the "[^"]*"\)/, '').replace(/\s+at\s+(?:[A-Z]{2,6}(?:\s?[A-Z])?|the [A-Z][^,;]{0,40}campus)\s*$/, '').replace(/^the\s+/i, '');
      name = clip(name.charAt(0).toUpperCase() + name.slice(1), 120);
      if (out.slice(n0).some(x => x.name === name)) continue;
      out.push({ kind: h.kind, inst, abbr, amount: amt.trim(), use: clip(use, 600), name, sqft: sq && out.length === n0 ? +sq[1].replace(/,/g, '') : 0, approved });
    }
  });
  return out;
}
function arProjects(items, doc){
  const P = PS.places().places.filter(p => p.st === 'AR' && p.kind === 'city'), out = [], seen = {};
  arr(items).forEach(it => {
    it = Object.assign({}, it, { use: s(it.use).replace(/\S+@\S+/g, ' ').replace(/\(?\d{3}\)?[ .-]\d{3}-\d{4}/g, ' ').replace(/\s+/g, ' ').trim() });   /* never a contact's e-mail / phone */
    const a = AR_COLLEGE_TOWN.find(x => x[0].test(it.inst + ' (' + it.abbr + ')')); if (!a) return;
    const p = P.find(x => low(x.name) === low(a[1])); if (!p || !PS.nearestMetro(p.lat, p.lon)) return;
    const k = low(it.name) + '|' + p.id; if (seen[k]) return; seen[k] = 1;
    const what = it.kind === 'loan' ? 'loan' : it.kind === 'debt' ? 'debt issue' : 'bond issue';
    out.push({ name: it.name, address: '', parcel: '', caseNos: [], owner: clip(it.inst, 80), architect: '', type: 'institutional', size: it.sqft ? { sqft: it.sqft } : {}, budget: 0,
      desc: clip('Arkansas state college project — ' + (it.inst || 'a state college') + '. The Higher Education Coordinating Board ' + (doc.kind === 'minutes' && it.approved ? 'approved' : 'was asked to approve') + ' the economic feasibility of a '
        + what + (it.amount ? ' not to exceed $' + it.amount : '') + ' for: ' + it.use + '.', 900),
      step: { step: 'Financing approved (AHECB)', status: doc.kind === 'minutes' ? (it.approved ? 'approved' : 'discussed') : 'on agenda' },
      place: p.id, placeName: p.name, county: '', st: 'AR', metro: p.metro, mi: p.mi, lat: p.lat, lon: p.lon, body: doc.body, date: doc.date, kind: doc.kind, url: doc.url, docTitle: doc.title, src: 'ahecb' });
  });
  return out;
}

/* ── Arkansas, the other state agencies (patch ARPLAN2): prisons, parks, Human Services, the Military Department, Health … ──
   1. The Division of Building Authority's monthly report to the Arkansas Legislative Council: its "III. Design Review – State
      Reviews" table lists each state project under DBA design review before it is bid (project number, agency, type, title,
      location, status, estimated construction cost, building area, design firm). The PDF is a scanned picture: _lib/dbaocr.js
      reads that one table by OCR, once per PDF (the words are kept in the scan cache). Listed on the ALC's meeting page (every
      month's report, with the meeting date) and on sas.arkansas.gov's Forms & Resources page (the newest one).
   2. The ALC Review Subcommittee's monthly report (a text PDF on the same ALC meeting page): "Methods of Finance" (a state
      college's or agency's money for one named project) and "Construction-Related Contracts" (the architect / engineer a state
      agency hired, and for what). The ALC-PEER report adds the odd building appropriation ("… – Facilities – $…").
   A town is taken only from what the line itself says: the college (AR_COLLEGE_TOWN), a state park (AR_PARK_TOWN), "<Town>, AR",
   "<Town>, Arkansas", "in <Town>", "<Name> County"; never the contractor's own address. Only places in the list are kept.
   Words read by OCR can be misspelt: the agency names are matched to the state's own names, a figure that is not clearly read
   is left empty, and each record says it was read from a scanned page. ── */
const AR_ALC_PAGE = 'https://arkleg.state.ar.us/Committees/MeetingsPast?code=000';
const AR_DBA_PAGE = 'https://sas.arkansas.gov/building-authority/forms-resources/';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/* "DBA Monthly Report.ALC.FY27 Nov" → 2026-11 (the state's fiscal year starts in July) */
function fyMonth(name){
  const m = /FY\s*'?(\d{2})\W{0,3}(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*/i.exec(s(name)); if (!m) return '';
  const mo = MONTHS.indexOf(low(m[2]).slice(0, 3)) + 1, y = 2000 + (+m[1]) - (mo >= 7 ? 1 : 0);
  return y + '-' + ('0' + mo).slice(-2);
}
function monthEnd(ym){ if (!/^\d{4}-\d{2}$/.test(ym)) return ''; const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)); return d.toISOString().slice(0, 10); }
function ent(t){ return s(t).replace(/&#x2B;/gi, '+').replace(/&#x27;/gi, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"'); }
/* the ALC's past-meetings page → each meeting's Review Subcommittee report, PEER report and DBA monthly report */
function alcDocs(html, base){
  const out = [], seen = {}, rows = s(html).split(/class="measureTitle[^"]*timeRow"/i).slice(1);
  rows.forEach(row => {
    const dm = /^[^<]*?>\s*(\d{1,2})\/(\d{1,2})\/(20\d{2})/.exec(row); if (!dm) return;
    const date = dm[3] + '-' + ('0' + dm[1]).slice(-2) + '-' + ('0' + dm[2]).slice(-2);
    const re = /href="([^"]*FTPDocument\?path=[^"]+)"/gi; let m;
    while ((m = re.exec(row))) {
      let url; try { url = new URL(ent(m[1]), base).href; } catch (e) { continue; }
      const file = decodeURIComponent(ent(m[1]).replace(/^.*path=/, '').replace(/\+/g, ' ')).split('/').pop();
      const kind = /DBA\b.*Monthly|Monthly.*\bDBA\b/i.test(file) ? 'dba' : /Review\b.*(Subcommittee|ALC)\b.*Report|Review Subcommittee Report/i.test(file) && !/Admin.Rules/i.test(file) ? 'alcrev' : /ALC-PEER\s+Report/i.test(file) ? 'peer' : '';
      if (!kind || seen[url]) continue; seen[url] = 1;
      const month = kind === 'dba' ? fyMonth(file) : '';
      out.push({ id: kind + ':' + url, kind: kind === 'dba' ? 'agenda' : 'minutes', src: kind, month, date: kind === 'dba' ? (monthEnd(month) || date) : date, meeting: date,
        body: kind === 'dba' ? 'Arkansas Division of Building Authority' : kind === 'peer' ? 'Arkansas Legislative Council – PEER Subcommittee' : 'Arkansas Legislative Council – Review Subcommittee',
        title: kind === 'dba' ? 'DBA monthly report to the Legislative Council' + (month ? ' (' + month + ')' : '') : (kind === 'peer' ? 'ALC-PEER report ' : 'ALC Review Subcommittee report ') + date, url, fetch: url });
    }
  });
  return out;
}
/* sas.arkansas.gov Forms & Resources → the newest DBA monthly report */
function dbaDocs(html, base){
  const out = [], re = /<a\b[^>]*href="([^"]+\.pdf)"[^>]*>([\s\S]*?)<\/a>/gi; let m;
  while ((m = re.exec(s(html)))) {
    const label = s(m[2]).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!/DBA-?Monthly|Monthly-?ALC/i.test(m[1]) && !/^Monthly Report$/i.test(label)) continue;
    let url; try { url = new URL(ent(m[1]), base).href; } catch (e) { continue; }
    if (out.some(d => d.url === url)) continue;
    const month = fyMonth(decodeURIComponent(url.split('/').pop()).replace(/-/g, ' '));
    out.push({ id: 'dba:' + url, kind: 'agenda', src: 'dba', month, date: monthEnd(month), body: 'Arkansas Division of Building Authority', title: 'DBA monthly report to the Legislative Council' + (month ? ' (' + month + ')' : ''), url, fetch: url });
  }
  return out;
}
/* state parks → their town (the line names the park, not the town) */
const AR_SITE_TOWN = [[/camp\s+(?:joseph\s*)?(?:j\.?\s*t\.?\s*|t\.?\s*)?r[oe]b[il]nson/i, 'North Little Rock'], [/fort\s+chaffee|\bCMTC\b/i, 'Fort Smith'], [/\bRMTC\b/, 'North Little Rock']];   /* the National Guard's two training centres */
const AR_PARK_TOWN = [[/queen wilhelmina/i, 'Mena'], [/petit jean/i, 'Morrilton'], [/mount magazine/i, 'Paris'], [/devil'?s den/i, 'West Fork'], [/lake ouachita/i, 'Mountain Pine'],
  [/degray/i, 'Arkadelphia'], [/pinnacle mountain/i, 'Little Rock'], [/village creek/i, 'Wynne'], [/crowley'?s ridge/i, 'Paragould'], [/lake chicot/i, 'Lake Village'],
  [/mississippi river state park/i, 'Marianna'], [/lake frierson/i, 'Jonesboro'], [/lake poinsett/i, 'Harrisburg'], [/parkin archeological/i, 'Parkin'], [/hampson/i, 'Wilson'],
  [/toltec mounds|plantation agriculture/i, 'Scott'], [/woolly hollow/i, 'Greenbrier'], [/cane creek/i, 'Star City'], [/lake catherine/i, 'Hot Springs'], [/lake dardanelle/i, 'Russellville'],
  [/mount nebo/i, 'Dardanelle'], [/bull shoals/i, 'Bull Shoals'], [/lake fort smith/i, 'Mountainburg'], [/withrow springs/i, 'Huntsville'], [/prairie grove battlefield/i, 'Prairie Grove'],
  [/davidsonville/i, 'Pocahontas'], [/jacksonport/i, 'Jacksonport'], [/lower white river museum/i, 'Des Arc'], [/arkansas post museum/i, 'Gillett'], [/logoly/i, 'McNeil'],
  [/white oak lake/i, 'Bluff City'], [/crater of diamonds/i, 'Murfreesboro'], [/daisy state park/i, 'Daisy'], [/millwood/i, 'Ashdown'], [/historic washington|old washington/i, 'Washington'],
  [/cossatot river/i, 'Wickes'], [/mammoth spring/i, 'Mammoth Spring'], [/ozark folk center/i, 'Mountain View'], [/herman davis/i, 'Manila'], [/louisiana purchase/i, 'Brinkley'],
  [/powhatan|lake charles/i, 'Powhatan'], [/south arkansas arboretum/i, 'El Dorado'], [/museum of natural resources/i, 'Smackover'], [/conway cemetery/i, 'Bradley'], [/jenkins'? ferry/i, 'Leola']];
function arCities(){ return PS.places().places.filter(p => p.st === 'AR' && p.kind === 'city' && PS.nearestMetro(p.lat, p.lon)); }
function lev(a, b){ if (Math.abs(a.length - b.length) > 2) return 9; const d = []; for (let i = 0; i <= a.length; i++) { d[i] = [i]; } for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
/* a college's long name with pdftext's stray spaces ("Arkan sas Tech") taken out; its short forms (ASUN, ANC …) are not used here */
function squeeze(rx){ const alts = rx.source.split('|').filter(a => /\s|\\s/.test(a) && !/\\b[A-Z]/.test(a)); return alts.length ? new RegExp(alts.map(a => a.replace(/\\s[*+?]|\s/g, '').replace(/-\?/g, '-?')).join('|'), rx.flags) : null; }
/* where a line says the project is → { place, how } (null when it does not say) */
function arPlace(text, o){
  o = o || {}; const T = s(text).replace(/\s+/g, ' '), C = arCities(), byName = n => C.find(p => low(p.name) === low(n));
  const sq = T.replace(/\s+/g, '');
  if (!o.noCollege) { const a = AR_COLLEGE_TOWN.find(x => x[0].test(T)) || AR_COLLEGE_TOWN.find(x => { const q = squeeze(x[0]); return q && q.test(sq); }); if (a) { const p = byName(a[1]); return p ? { place: p, how: 'college' } : null; } }
  const site = AR_SITE_TOWN.find(x => x[0].test(T)); if (site && !o.noSite) { const p = byName(site[1]); if (p) return { place: p, how: 'site' }; }
  const pks = AR_PARK_TOWN.filter(x => x[0].test(T)).map(x => x[1]).filter((t, i, a) => a.indexOf(t) === i);
  if (pks.length > 1) return null;   /* several parks in one contract: no one place */
  if (pks.length) { const p = byName(pks[0]); return p ? { place: p, how: 'park' } : null; }
  const names = C.map(p => p.name).sort((a, b) => b.length - a.length);
  const esc = n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let hit = null;
  for (const n of names) {
    const e = esc(n);
    if (new RegExp('(?:^|[^A-Za-z])' + e + '\\s*,?\\s*(?:AR|Ark\\.?|Arkansas)\\b(?!\\s*[A-Za-z]{3})', o.loose ? 'i' : '').test(T) || new RegExp('\\b(?:in|at|near|City of)\\s+' + e + '\\b(?!\\s+(?:County|State Park))').test(T)) { hit = { place: byName(n), how: 'town' }; break; }
  }
  if (hit) return hit;
  const co = /\b([A-Za-z.]+)(?:\s+([A-Za-z.]+))?\s+County\b/i.exec(T);
  if (co) { const cn = [co[1] + (co[2] ? ' ' + co[2] : ''), co[2] || ''].filter(Boolean); const p = PS.places().places.find(x => x.st === 'AR' && x.kind === 'county' && cn.some(c => low(x.name) === low(c) + ' county') && PS.nearestMetro(x.lat, x.lon)); if (p) return { place: p, how: 'county' }; }
  if (o.loose) {   /* a location column (the DBA table): a town's name anywhere in it, allowing one OCR slip in a long name */
    const words = T.split(/[^A-Za-z.'-]+/).filter(Boolean); let best = null;   /* the first town the column names */
    for (const n of names) { if (n.length < 4) continue; const k = n.split(/\s+/).length;
      for (let i = 0; i + k <= words.length && (!best || i < best.i); i++) { const w = words.slice(i, i + k).join(' '); if (low(w) === low(n) || (n.length >= 7 && lev(low(w), low(n)) <= (n.length >= 10 ? 2 : 1) && /^\s*,?\s*(?:AR\b|Ark|7\d{4})/.test(words.slice(i + k).join(' ') ? T.slice(T.indexOf(words[i + k - 1]) + words[i + k - 1].length) : ''))) { best = { i, n }; break; } } }
    if (best) return { place: byName(best.n), how: 'town' };
  }
  return null;
}
/* agency names as the state writes them (an OCR slip such as "Carrection" is put right word by word, never a new word made up) */
const AR_AGENCY_WORDS = ('Department Division Office Commission Authority Military Correction Corrections Community Human Services Parks Heritage Tourism Game Fish Health Public Safety State Police '
  + 'Education Building Agriculture Commerce Energy Environment Finance Administration Veterans Affairs Shared Administrative Labor Licensing Transformation Crime Laboratory Library '
  + 'School Deaf Blind Visually Impaired Hospital University College Arkansas Emergency Management Quality Workforce Development Career Technical Forestry Natural Resources Insurance '
  + 'Aeronautics Transportation Highway Youth Children Family Aging Adult Behavioral Developmental Disabilities Medical Sciences Technology Information Systems Courts Supreme Secretary '
  + 'Treasurer Auditor Attorney General Legislative Council National Guard Tech Institute Center Facilities').split(' ');
function fixWords(t){
  return s(t).replace(/[A-Za-z]{4,}/g, w => { if (AR_AGENCY_WORDS.some(v => v.toLowerCase() === w.toLowerCase())) return w;
    const d = AR_AGENCY_WORDS.map(v => [v, lev(v.toLowerCase(), w.toLowerCase())]).filter(x => x[1] <= (w.length >= 9 ? 2 : 1)).sort((a, b) => a[1] - b[1]);
    return d.length && (d.length === 1 || d[1][1] > d[0][1]) ? (w[0] === w[0].toUpperCase() ? d[0][0] : d[0][0].toLowerCase()) : w; });
}
function ocrClean(t){ return s(t).replace(/[‘’`'"|~{}\[\]<>_=*]+/g, ' ').replace(/\s*\n\s*-\s*\n\s*/g, ' ').replace(/\s+/g, ' ').replace(/(^|\s)[:;!.,-](?=\s|$)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.,:;!-]+|[\s.,:;!]+$/g, '').trim(); }
/* a design firm, never a person: the column sometimes names the architect or engineer ("Tony …, Petit & Pettit Consulting
   Engineers", "WDD Architects - Wallie …", "Michael …, PE"); only the parts that read as a firm are kept, or nothing */
const FIRM_RX = /\b(architect\w*|engineer\w*|engin\w*|assoc\w*|inc\b|llc|pllc|p\.?a\.?$|plc|ltd|group|partners|design\w*|consult\w*|studio|internation\w*|company|co\.?$|corp\w*|structures|services|planners|construction|builders|division|department)\b/i;
function firmOnly(t){ return s(t).replace(/\s*-\s*\n\s*/g, ' - ').replace(/\s*\n\s*/g, ' ').split(/\s*[,;](?!\s*(?:inc|llc|pllc|pa|plc|ltd)\b)\s*|\s+-\s+/i).map(x => ocrClean(x)).filter(x => FIRM_RX.test(x) && !/^(?:p\.?e\.?|r\.?a\.?|aia)$/i.test(x)).join(', '); }
function ocrMoney(t){
  const x = s(t).replace(/\s+/g, ''); if (!/^[$S]/.test(x)) return 0;   /* a figure without its "$" may be a misread digit: not used */
  const d = x.slice(1).replace(/[^\d.,]/g, ''), m = /^(\d{1,3}(?:[.,]\d{3})*)(?:[.,]\d{1,2})?$/.exec(d); if (!m) return 0;
  const v = +m[1].replace(/[.,]/g, ''); return isFinite(v) && v >= 1000 ? v : 0;
}
/* the OCR'd State Reviews table → one item per project number */
const DBA_COLS = [['no', /project\s*n|number/i], ['agency', /agency/i], ['ptype', /project\s*type/i], ['title', /title/i], ['loc', /location/i], ['rtype', /review\s*type/i],
  ['received', /received/i], ['completed', /completed/i], ['status', /status/i], ['cost', /c[ao]st(?!\s*per)|c[ao]nstr|est\./i], ['area', /area|sq\s*f/i], ['persf', /per\s*sq|cost\s*per/i],
  ['firm', /firm|design/i], ['flood', /flood/i], ['permit', /permit\s*approved|date\s*permit/i]];
function dbaItems(ocr){
  const o = ocr || {}, H = arr(o.header).map(s), idx = {};
  if (H.length) DBA_COLS.slice().sort((a, b) => (b[0] === 'persf') - (a[0] === 'persf')).forEach(([k, rx]) => { const i = H.findIndex((h, j) => rx.test(h) && !Object.values(idx).includes(j)); if (i >= 0) idx[k] = i; });
  if (Object.keys(idx).length < 6) DBA_COLS.forEach(([k], i) => { idx[k] = i; });   /* the report's own column order */
  else if (H.length === DBA_COLS.length) DBA_COLS.forEach(([k], i) => { if (idx[k] == null && !Object.values(idx).includes(i)) idx[k] = i; });   /* a heading the OCR misread ("Canstr. Cast") keeps its place */
  const out = [], seen = {};
  arr(o.pages).forEach(pg => arr(pg.rows).forEach(row => {
    const c = k => (idx[k] != null ? s(row[idx[k]]) : '');
    const no = (/\b(\d{7})(?:[A-Z]{0,3})\b/.exec(c('no').replace(/(\d)[Oo]/g, '$10').replace(/(\d)[Il]/g, '$11')) || [])[1] || '', title = ocrClean(c('title'));
    const key = no || low(title); if (!title || seen[key]) return; seen[key] = 1;
    const area = +(c('area').replace(/[^\d]/g, '')) || 0;
    out.push({ no, agency: fixWords(ocrClean(c('agency')).replace(/^\S{2,4}\s*-?\s*(?=[A-Za-z])/, '').replace(/\s+-\s+/g, ' ')), code: no.slice(0, 3), ptype: ocrClean(c('ptype')), title,
      loc: ocrClean(c('loc')), status: ocrClean(c('status')), rtype: ocrClean(c('rtype')), cost: ocrMoney(c('cost')), sqft: area >= 100 ? area : 0, firm: firmOnly(c('firm')).replace(/[.:-]+$/, '') });
  }));
  return out;
}
function dbaProjects(items, doc){
  const out = [];
  arr(items).forEach(it => {
    if (!it.title) return;
    const pl = arPlace(it.loc, { loose: true, noCollege: true }) || arPlace(it.title + ' ' + it.agency); if (!pl) return;
    const p = pl.place, street = /^\s*(\d+\s+[A-Za-z][^,]{2,60}?)(?:,|\s+(?=[A-Z][a-z]+\s*,?\s*AR\b))/.exec(it.loc);
    const desc = ['Arkansas state project under design review by the Division of Building Authority (' + (it.no ? 'DBA project ' + it.no : 'DBA') + (it.agency ? ', ' + it.agency : '') + ').',
      it.rtype && !/^NA$/i.test(it.rtype) ? 'Review: ' + it.rtype + '.' : '',
      it.ptype ? 'Delivery: ' + it.ptype + '.' : '', it.cost ? 'Estimated construction cost ' + money(it.cost) + '.' : '', it.sqft ? 'Building area ' + it.sqft.toLocaleString('en-US') + ' sq ft.' : '',
      it.loc ? 'Location: ' + it.loc + '.' : '', it.status ? 'Status: ' + it.status + '.' : '', 'Read by OCR from the scanned monthly report — check names and figures against the report.'].filter(Boolean).join(' ');
    out.push({ name: clip(it.title, 120), address: street && pl.how === 'town' ? clip(street[1].trim(), 140) : '', parcel: '', caseNos: it.no ? ['DBA ' + it.no] : [], owner: clip(it.agency, 80), architect: clip(it.firm, 80),
      type: 'institutional', size: it.sqft ? { sqft: it.sqft } : {}, budget: it.cost || 0, desc: clip(desc, 900),
      step: { step: 'Design review (DBA)', status: /approval to bid/i.test(it.rtype) && /closed/i.test(it.status) ? 'approved to bid' : /open|review|waiting/i.test(it.status) ? 'under review' : /closed/i.test(it.status) ? 'review closed' : 'listed' },
      place: p.id, placeName: p.name, county: p.kind === 'county' ? p.name : '', st: 'AR', metro: p.metro, mi: p.mi, lat: p.lat, lon: p.lon,
      body: doc.body, date: doc.date, kind: doc.kind, url: doc.url, docTitle: doc.title, src: 'dba' });
  });
  return out;
}
/* the Review Subcommittee / PEER report's words → its building items */
const ALC_BUILD = /\b(roof\w*|renovat\w*|construct\w*|replac\w*|hvac|chiller|boiler|addition|expan\w*|build-?out|building|facilit(y|ies)|hall|center|dormitor\w*|residence|housing|barracks|armory|readiness|lodge|cabins?|campground|restrooms?|bathhouse|visitor|museum|clinic|hospital|laborator\w*|improvements?|repairs?|upgrade\w*|elevator\w*|sprinkler|fire alarm|parking (lot|deck|garage)|conversion)\b/i;
const ALC_NOT = /\b(vehicles?|software|licen[cs]e|grants? program|meals|travel|salar\w*|pay plan|lease of|study only|equipment only|realignment|data infrastructure)\b/i;
function alcItems(text, doc){
  const T = s(text).replace(/\r/g, '').replace(/[‘’]/g, "'").replace(/[–—]/g, ' - '), out = [];
  /* lettered sections: "A. The Subcommittee Reviewed Various Methods of Finance", "D. Cash Fund Appropriation Requests" … */
  const heads = [], hr = /(?:^|\n)\s*([A-H])\.\s+([^\n]{6,160})/g; let m;
  while ((m = hr.exec(T))) heads.push({ at: m.index, end: hr.lastIndex, title: m[2] });
  heads.forEach((h, i) => {
    const sec = /methods? of finance/i.test(h.title) ? 'mof' : /appropriation|cash fund/i.test(h.title) && doc && doc.src === 'peer' ? 'approp' : ''; if (!sec) return;
    const body = T.slice(h.end, i + 1 < heads.length ? heads[i + 1].at : Math.min(T.length, h.end + 8000)).replace(/\n(?=[a-z$-])/g, ' ').replace(/\s+/g, ' ');
    const ir = /(?:^|\s|(?<=\.\d\d))(\d{1,2})\.\s+(.+?)\s*-\s*\$\s*([\d,]+(?:\.\d\d)?)(?=\s*(?:\d{1,2}\.\s|$|[A-Z]\.\s))/g; let q;
    while ((q = ir.exec(body))) {
      const line = q[2].replace(/\s+/g, ' ').trim(), parts = line.split(/\s+-\s+/);
      if (!ALC_BUILD.test(line) || ALC_NOT.test(line)) continue;
      out.push({ sec, line, amount: +q[3].replace(/,/g, '') || 0, inst: parts[0], title: parts.length > 2 && parts[1].split(/\s+/).length <= 3 ? parts.slice(2).join(' - ') : parts.length > 1 ? parts.slice(1).join(' - ') : line, campus: parts.length > 2 && parts[1].split(/\s+/).length <= 3 ? parts[1] : '' });
    }
  });
  /* Construction-Related Contracts: the design professional each agency hired, and for what (the newest objective) */
  const c0 = T.search(/\nConstruction-Related Contracts\s*\n/i);
  if (c0 >= 0) {
    const c1 = T.slice(c0 + 10).search(/\n(?:Intergovernmental|Out-of-State|In-State) Contracts\s*\n/i), part = T.slice(c0, c1 >= 0 ? c0 + 10 + c1 : T.length);
    part.split(/Org\/Amt:\s*Objective:/).slice(1).forEach(b => {
      const agency = ((/Org\. Term:\s*\n([\s\S]*?)\n\s*\$/.exec(b) || /Agency:\s*([^\n]+?)\s+Contractor:/.exec(b) || [])[1] || '').replace(/\s+/g, ' ').trim();
      const contractor = ((/\n([^\n]+?)Contractor:/.exec(b) || /Contractor:\s*([^\n]+)/.exec(b) || [])[1] || '').replace(/Location:.*$/, '').trim();
      const service = ((/Service Type:\s*([^\n]+)/.exec(b) || [])[1] || '').trim();
      const after = b.slice(Math.max(0, b.search(/Service Type:[^\n]*\n/)));
      const obj = after.replace(/^Service Type:[^\n]*\n/, '').replace(/ALC Review Subcommittee Report\s*\n[^\n]*\n\s*Page \d+ of \d+/g, ' ').replace(/\b(History|Original):/g, ' ')
        .replace(/Amd\.\s*\d+\s+[\d,]+\.\d\d\s+[\d,]+\.\d\d/g, '\n§').replace(/(?:^|\n)\s*[\d,]+\.\d\d\s+(?=[A-Za-z])/g, '\n§').replace(/\b\d{2}\/\d{2}\/\d{4}\b/g, ' ');
      const objs = obj.split('§').map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x.length > 12);
      const main = objs.find(x => ALC_BUILD.test(x) && !/^(to )?(extend|increase|create new oa)/i.test(x)) || objs[0] || '';
      if (!agency || !main) return;
      if (/on[- ]call|various projects|indefinite delivery|throughout the (agency|department|state)|as[- ]needed|requiring an architect/i.test(main) || !ALC_BUILD.test(main)) return;
      if (/\bA10[1-3]\b|complete construction of|construction manager|general contractor/i.test(main) && !/design services|architect(ural)? services/i.test(main)) return;   /* a builder's contract, not a designer's */
      if (/\bTGS\b|technical & general/i.test(service) && !/design|architect/i.test(main)) return;
      out.push({ sec: 'contract', agency, contractor, service, objective: clip(main, 500), all: objs.join(' ') });
    });
  }
  return out;
}
/* "To provide professional architectural services for the production of biddable plans … for the CREST Center as directed by …" → "CREST Center" */
function alcTitle(t){
  let x = s(t).replace(/\s+/g, ' ').replace(/^(?:amend\s*\d+\s+)?(?:increase (?:services|reimbursable expense)\s*\$[\d,.]+\s*(?:for\s+)?(?:projects\s+at\s+)?)/i, '').trim();
  const head = x.slice(0, 260), re = /\b(?:services|specifications|plans|inspections?|design|documents)\b[^.]{0,40}?\b(?:for|of|at)\s+(?:the\s+)?(?:selected\s+)?/gi; let m, cut = -1;
  while ((m = re.exec(head))) cut = m.index + m[0].length;
  if (cut > 0) x = x.slice(cut);
  x = x.replace(/^(?:the\s+)?(?:production|coordination|development) of biddable plans and specifications for\s+(?:the\s+)?(?:selected\s+)?/i, '');
  x = x.split(/\.(?:\s|$)|;/)[0].replace(/\s+(?:as directed by|located in|to include|including)\b.*$/i, '').replace(/\s+due to\b.*$/i, '').trim();
  return clip(x.replace(/^\w/, c => c.toUpperCase()), 120);
}
function alcProjects(items, doc){
  const out = [], seen = {};
  arr(items).forEach(it => {
    let pl, name, owner, desc, step, architect = '', budget = 0;
    if (it.sec === 'contract') {
      if (/^(university|arkansas state university|arkansas tech|southern arkansas|henderson|university of central)/i.test(it.agency) && !AR_COLLEGE_TOWN.some(x => x[0].test(it.agency + ' ' + it.objective))) return;
      pl = arPlace(it.objective, { noCollege: !/universit|college/i.test(it.agency) }) || (/universit|college/i.test(it.agency) ? arPlace(it.agency + ' ' + it.objective) : null) || arPlace(it.all, { noCollege: true });
      name = alcTitle(it.objective); owner = clip(it.agency, 80); architect = clip(firmOnly(it.contractor).replace(/\s+(INC|LLC|PLLC|PA|P\.A\.|CO|CORP)\.?$/i, ''), 80);
      desc = 'Arkansas state project — ' + it.agency + ' hired a design professional (' + (it.service || 'professional services') + ', reviewed by the Legislative Council\'s Review Subcommittee): ' + it.objective;
      step = { step: 'Designer hired (ALC review)', status: 'reviewed' };
    } else {
      const inst = it.inst + (it.campus ? ' - ' + it.campus : '');
      pl = arPlace(inst + ' ' + it.title); name = clip(it.title.replace(/^(UACCM|UAMS|ASU|ATU|UAHT)\s+/, '$1 '), 120); owner = clip(inst, 80); budget = it.amount;
      desc = 'Arkansas state project — ' + inst + ': ' + it.title + (it.amount ? ' (' + money(it.amount) + ')' : '') + '. '
        + (it.sec === 'mof' ? 'Its method of finance was reviewed by the Legislative Council\'s Review Subcommittee.' : 'Its appropriation request went to the Legislative Council\'s PEER Subcommittee.');
      step = it.sec === 'mof' ? { step: 'Funding reviewed (ALC)', status: 'reviewed' } : { step: 'Appropriation request (ALC-PEER)', status: 'on agenda' };
    }
    if (!pl || !name) return;
    const p = pl.place, k = low(name) + '|' + p.id; if (seen[k]) return; seen[k] = 1;
    out.push({ name, address: '', parcel: '', caseNos: [], owner, architect, type: 'institutional', size: PS.sizeOf(desc), budget, desc: clip(desc.replace(/\S+@\S+/g, ' ').replace(/\(?\d{3}\)?[ .-]\d{3}-\d{4}/g, ' '), 900), step,
      place: p.id, placeName: p.name, county: p.kind === 'county' ? p.name : '', st: 'AR', metro: p.metro, mi: p.mi, lat: p.lat, lon: p.lon,
      body: doc.body, date: doc.date, kind: doc.kind, url: doc.url, docTitle: doc.title, src: doc.src || 'alcrev' });
  });
  return out;
}
module.exports = { AR_ALC_PAGE, AR_DBA_PAGE, alcDocs, dbaDocs, fyMonth, arPlace, dbaItems, dbaProjects, alcItems, alcProjects, AR_AHECB_PAGE, arDocs, arItems, arProjects, MS_PPRB_PAGE, msDocs, msItems, msProjects, AGENDA_PAGE, MINUTES_PAGE, STREAM_PAGE, sbcDocs, sbcItems, sbcProjects, streamProjects, placeFor, stepOf, ymd };
