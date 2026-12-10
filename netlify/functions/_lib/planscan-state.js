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
   the Division of Building Authority's monthly report to the Legislative Council (its design-review list is a scanned picture, no
   words) and the ASU System board's resolutions (scanned since 2026). ── */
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
const AR_COLLEGE_TOWN = [[/mid-?south|\bASUMS\b/i, 'West Memphis'], [/arkansas state university\s*-?\s*newport|\bASUN\b/i, 'Newport'], [/three rivers|college of the ouachitas/i, 'Malvern'],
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
module.exports = { AR_AHECB_PAGE, arDocs, arItems, arProjects, MS_PPRB_PAGE, msDocs, msItems, msProjects, AGENDA_PAGE, MINUTES_PAGE, STREAM_PAGE, sbcDocs, sbcItems, sbcProjects, streamProjects, placeFor, stepOf, ymd };
