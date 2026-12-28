/* ============================================================================
   BIDSITES (n28): more public buyers for the morning bid look (bid-watch.js).

   - ROWS: one reader for every page that is a list of lines (a table, cards, links with a date): each site only says where its
     list starts and ends, what one line is, and which cell is which. Nothing printed on the page = blank.
   - ADD: new pages read here (public page, no sign-in, robots.txt is asked first by bid-watch as for every other page).
   - SIGN: sites that need an account or an e-mail list (never read here): the plain "needs a sign-up" line in the Bid boards list.
   - FIX: pages whose address or layout changed.
   `rev`: the first look at a new (or newly laid out) page comes in quietly: no text, e-mail, push or To-Do.
   ========================================================================== */
'use strict';
const REV = 'n28';
const s = v => (v == null ? '' : String(v)), one = v => s(v).replace(/\s+/g, ' ').trim();

/* West Tennessee: the counties a statewide list is kept for */
const WEST = /\b(Shelby|Tipton|Fayette|Lauderdale|Haywood|Hardeman|Madison|Dyer|Crockett|McNairy|Gibson|Chester|Lake|Obion|Weakley|Henry|Henderson|Hardin|Carroll|Decatur|Benton)\b/i;
/* a state list names the park or the town, not the county: near ones get their town, far ones (East Tennessee) stay out */
const PARKS = [[/fuller/i, 'Memphis'], [/meeman/i, 'Millington'], [/herb parsons/i, 'Collierville'], [/glenn springs/i, 'Drummonds'], [/fort pillow/i, 'Henning'], [/reelfoot/i, 'Tiptonville'], [/chickasaw/i, 'Henderson'], [/big hill pond/i, 'Pocahontas'], [/pickwick/i, 'Counce'], [/natchez trace/i, 'Wildersville'], [/pinson/i, 'Pinson'], [/big cypress/i, 'Greenfield'], [/paris landing/i, 'Buchanan'], [/wolf river|ghost river/i, 'Memphis'], [/middle fork/i, 'Jackson']];
const FAR = /\b(Roan|Knox(?:ville)?|Chattanooga|Johnson City|Kingsport|Bristol|Greeneville|Sevier|Gatlinburg|Morristown|Cumberland Gap|Norris Dam|Big Ridge|Warriors.? Path|Panther Creek|Sycamore Shoals|Rocky Fork|Harrison Bay|Hiwassee|Ocoee|Frozen Head|Cleveland|Oak Ridge|Maryville|Erwin|Mountain City|Elizabethton|Rogersville|Hamblen|Hawkins|Sullivan County|Washington County|Carter County|Unicoi|Blount|Loudon|Anderson County|Campbell County|Claiborne|Hamilton County|Bradley County|McMinn|Monroe County|Polk County|Rhea|Meigs|Roane)\b/i;
function parkCity(t){ const p = PARKS.find(x => x[0].test(t)); return p ? p[1] : ''; }

/* ── the lines reader ─────────────────────────────────────────────────────────
   opt: from / to (where the list starts / ends), row (one line; default a table row), maxAgeDays (a line with only its posting date is
   over after that many days), map(c, H) → { title, number, due, city, state, url, status, gc, owner, preBid, note } or null (not a bid).
   c: { cells, raw, text, hrefs, links:[{href,text}] }                                                                              */
const TR = /<tr\b[^>]*>[\s\S]*?(?=<\/tr>|<tr\b)/gi;
function parseRows(html, base, opt, H){
  opt = opt || {}; let t = s(html).replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
  if (opt.from) { const m = opt.from.exec(t); if (!m) return []; t = t.slice(m.index); }
  if (opt.to) { const m = opt.to.exec(t.slice(1)); if (m) t = t.slice(0, m.index + 1); }
  const re = new RegExp((opt.row || TR).source, 'gi'), out = [], seen = {}; let m;
  while ((m = re.exec(t)) && out.length < 400) {
    if (!m[0]) { re.lastIndex++; continue; }
    const raw = m[0], txt = x => one(H.htmlToText(x));
    const cells = (raw.match(/<t[dh]\b[^>]*>[\s\S]*?(?=<\/t[dh]>|<t[dh]\b|$)/gi) || []).map(txt), links = [];
    raw.replace(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi, (x, a, b, tx) => { const h = s(a || b); if (h && !/^(mailto|tel|javascript):|^\s*mailto/i.test(h)) links.push({ href: H.absUrl(h, base), text: txt(tx) }); return x; });
    const c = { cells, raw, text: txt(raw), links, hrefs: links.map(l => l.href) };
    let rs = null; try { rs = opt.map(c, H); } catch (e) { rs = null; }
    for (const r of [].concat(rs || [])) {   /* one line can hold several bids (the City of Memphis notice) */
    if (!r || !one(r.title)) continue;
    const title = one(r.title).replace(/\.pdf$/i, '').slice(0, 180), number = one(r.number);
    const id = r.id ? s(r.id) : number ? number.toLowerCase().replace(/[^a-z0-9]+/g, '') : H.sha256(title.toLowerCase()).slice(0, 16);
    if (seen[id]) continue; seen[id] = 1;
    let status = r.status || (/\b(closed|cancel+ed|awarded|rescinded)\b/i.test(title) ? 'closed' : '');
    if (!status && !r.due && r.posted && opt.maxAgeDays) { const d = Date.parse(H.isoDay(r.posted) + 'T12:00:00'); if (isFinite(d) && d < Date.now() - opt.maxAgeDays * 86400000) status = 'closed'; }
    out.push({ id, title, number, due: r.due || '', url: r.url || c.hrefs[0] || H.absUrl('#' + encodeURIComponent(number || title.slice(0, 50)), base), context: one((r.posted ? 'Posted ' + one(r.posted) + '. ' : '') + (r.context != null ? r.context : c.text)).slice(0, 600),
      status, city: r.city || '', state: r.state || '', gc: r.gc || '', owner: r.owner || '', preBid: r.preBid || '', dueSlip: r.note || '' });
    }
  }
  return out;
}

/* ── the newspaper's bid notices (The Daily News): the first words are always "LEGAL NOTICE TO BIDDERS", so the job's name is taken
   from the sentence that says what is bid */
const cut = (t, re) => { const m = re.exec(t); return m ? one(m[1]).replace(/[\s,;:.]+$/, '') : ''; };
function noticeParts(text){
  let t = one(text).replace(/^View\s*/, '').replace(/\s*\.\.\. more$/i, '').replace(/\s*(?:(?:Jan|Feb|Mar|Apr|May|June?|July?|Aug|Sept?|Oct|Nov|Dec)[a-z]*\.?[\d,\s]*(?:20\d\d)?,?\s*)+B[dD]\d+\s*$/, '').replace(/\?\s+(?=[A-Z])/g, '; ').replace(/•/g, ';');
  const title = cut(t, /(?:requesting|inviting|seeking) Bids for the construction of the following Projects?:\s*(.{6,140}?)(?=\s+(?:Bids|Sealed Bids|The Project)\b|\.\s|$)/i)
    || cut(t, /CONSTRUCTION OF:\s*(.{6,120}?)(?=\s\d{2,5}\s+[A-Z]|\s(?:Plans|Specifications|Bid)\b|(?<!\b(?:Inc|Co|St|Dr|Ave))\.\s|$)/i)
    || cut(t, /MEMPHIS, TENNESSEE (?:CONTRACT NAME:?\s+)?(?:MLGW\s+)?([A-Z][A-Z0-9 &,'’/.-]{8,120}?)(?=\s+CONTRACT NO|\s+NOTICE TO)/)
    || cut(t, /\b(?:RFP|IFB|RFQ|RFB)\s*#?\s*\w*\d\w*\s+(.{6,140}?)(?=\s*;?\s*(?:(?:RFP|IFB|RFQ|Bid)\s+)?Due Date)/i)
    || cut(t, /Bid (?:number|no\.?)\s*[A-Z]*-?\d+\s*[,–—-]\s*(.{6,140}?)(?=\s\(|\.\s|$)/i)
    || cut(t, /(?:furnishing|installation of|seeking bids for|bids for)?\s*the following(?: projects?)?\s*:\s*;?\s*(?:(?:the )?installation of the following(?: projects?)?\s*:\s*;?\s*)?(.{4,170}?)(?=\s+(?:RFP TIMELINE|The deadline|All vendors|The selection|Specification)|\.\s|$)/i)
    || cut(t, /\b1\.\s+(.{8,140}?)(?=,?\s+(?:some of which|and\s+2\.)|\.\s)/)
    || cut(t, /\bfor (?:the )?((?:construction|furnishing|installation|renovation|repair|replacement|demolition|removal|roof|painting|abatement|improvements?)\b.{4,140}?)(?=\.\s|\swill be\b|,?\s+(?:RFQ|RFP|IFB|in accordance|located at)\b|$)/i)
    || one(t.replace(/^(?:[A-Z&’'()/.,-]+\s+){1,12}(?=[A-Z][a-z])/, '')).slice(0, 130);
  t = t.replace(/^(?:(?:PUBLIC|LEGAL|BID)\s+)?NOTICE(?:\s+TO\s+(?:BIDDERS?(?:\s*\(S\))?|BIDDER\(S\)|PROPOSERS|CONTRACTORS))?\s+/, '');
  const owner = /^MEMPHIS LIGHT, GAS AND WATER/.test(t) ? 'Memphis Light, Gas and Water (MLGW)' : cut(t, /for furnishing ([A-Z][^:]{4,70}?) with the following/) || cut(t, /received by (?:the )?([A-Z][^,;:]{3,80}?)(?=\s+(?:via|at|in the|until|online|for)\b|\s\(|,)/) || cut(t, /\b(?:The )?([A-Z][A-Za-z.&'’ -]{5,80}?)\s+(?:will accept|has issued|is seeking|is accepting|is requesting)/);
  const num = cut(t, /\b((?:RFP|IFB|RFQ|RFB)\s*#?\s*\d[\w-]*)/i) || cut(t, /Bid (?:number|no\.?)\s*([A-Z]*\d{4,})/i) || cut(t, /SEALED BID[\s-]*([A-Z]*\d{5,})/i) || cut(t, /CONTRACT NO[.:]*\s*([A-Z]?\d{3,})/);
  return { text: t, title, owner: /^(?:a |an |office)/i.test(owner) ? '' : owner, number: num.replace(/#/, ' ').replace(/\s+/g, ' ') };
}
/* the City of Memphis puts all its bids of the week in ONE notice: "DUE JANUARY 6, 2027 (1) RFQ/ITB #395777 FENCING … Project Note: … (2) …": one line each */
function cityLot(text, H){
  const t = one(text), out = []; if (!/City of Memphis Purchasing Agent/i.test(t) || !/\(\d{1,2}\)\s*(?:RFQ|RFP|IFB|ITB|RFB)/.test(t)) return out;
  const end = '(?=\\s+(?:DIVISION:|Project Notes?\\b|\\(\\d{1,2}\\)\\s*(?:RFQ|RFP|IFB|ITB|RFB)|DUE [A-Z]+ \\d|REQUESTS? FOR (?:PROPOSALS|QUAL)|CONSTRUCTION PROJECTS|GOODS AND|For additional|By Order|This RF|A Mandatory)|$)';
  const re = new RegExp('\\bDUE ([A-Z]+ \\d{1,2},? 20\\d\\d)|\\(\\d{1,2}\\)\\s*(RFQ|RFP|IFB|ITB|RFB)(?:/ITB)?\\s*#?\\s*(\\d{4,})\\s+(.{4,170}?)' + end, 'g'); let m, due = '', last = null;
  while ((m = re.exec(t))) {
    if (last) { last.context = one(last.title + '. ' + t.slice(last.at, m.index)); delete last.at; last = null; }
    if (m[1]) { due = H.isoDay(m[1]); continue; }
    last = { id: 'mem' + m[3], number: m[2] + ' ' + m[3], title: one(m[4]).replace(/[\s.]+$/, ''), due: due ? due + 'T12:00' : '', owner: 'City of Memphis', at: re.lastIndex, url: '' }; out.push(last);
  }
  if (last) { last.context = one(last.title + '. ' + t.slice(last.at)); delete last.at; }
  return out;
}
const PRESS_DAY = d => { const x = new Date(d + 'T12:00:00Z'), w = x.getUTCDay(); if (w === 6) x.setUTCDate(x.getUTCDate() - 1); if (w === 0) x.setUTCDate(x.getUTCDate() - 2); return x.toISOString().slice(0, 10); };
const press = d => 'https://www.memphisdailynews.com/notices/' + d.slice(0, 4) + '/' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+d.slice(5, 7) - 1] + '/' + d.slice(8, 10) + '/';
const pressBack = (d, n) => { const x = new Date(PRESS_DAY(d) + 'T12:00:00Z'), out = []; while (out.length < n) { x.setUTCDate(x.getUTCDate() - 1); if (x.getUTCDay() % 6) out.push(x.toISOString().slice(0, 10)); } return out; };
/* every morning: today's paper, the one before it (today's may not be up yet) and last Friday's (the big legal-notice day). The FIRST look goes back 16 papers:
   a bid due in January was printed once or twice early in December */
const pressAlso = (d, first) => { const b = pressBack(d, 16), fri = b.find(x => new Date(x + 'T12:00:00Z').getUTCDay() === 5); return (first ? b : [b[0]].concat(fri !== b[0] ? [fri] : [])).map(press); };

/* the second date of "posted <br> due", with the slips a person types there ("01/042027") */
function slipDate(t){ const m = /(\d{1,2})\/(\d{1,2})\/?(20\d\d)/.exec(s(t)); return m ? m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3] : ''; }
const docOf = c => c.hrefs.find(h => /\.(pdf|docx?)(\?|$)/i.test(h)) || c.hrefs[0] || '';
const hub = { row: /<a\b[^>]*href='\/DisplayJob\.aspx\?id=\d+'[^>]*>[\s\S]*?<\/a>/, map: (c, H) => { const m = /^(.*?)\s*Bid Date:\s*([\d/]+)/i.exec(c.text); return m ? { title: m[1].replace(/^NOTE:?\s+BID DATE CHANGE\s*[-:]?\s*/i, ''), due: H.isoDay(m[2]), url: c.hrefs[0], id: (/id=(\d+)/.exec(c.raw) || [])[1], context: c.text } : null; } };
const utBids = { from: /<h2[^>]*>\s*Invitations to Bid/i, to: /<h2[^>]*>\s*(?:Bid Results|Recent|Request)/i, row: /<li>\s*<a\b[\s\S]*?(?=<li>\s*<a\b|<\/ul>\s*<\/li>|$)/, maxAgeDays: 50,
  map: c => { const p = /Post Date:\s*([A-Z][a-z]+ \d{1,2}, \d{4})/.exec(c.text); return c.links[0] && p ? { title: c.links[0].text, posted: p[1], url: c.links[0].href, note: 'The page gives no bid date: it is in the invitation (PDF).' } : null; } };
const dated = (need) => ({ maxAgeDays: 60, map: c => { const m = /(\d{1,2}\/\d{1,2}\/20\d\d|(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, 20\d\d)/.exec(c.text), l = c.links.find(x => x.text.length > 5); if (!m || !l) return null; const title = l.text.replace(m[0], '').replace(/^\s*[-–]\s*/, ''); if (!need.test(title + ' ' + l.href)) return null; return { title, posted: m[1], url: l.href, status: /closed/i.test(l.href + title) ? 'closed' : '', note: 'The list gives no bid date: open the notice.' }; } });
const ASK = /\b(bids?|rfp|rfq|rfb|proposals?|sealed|solicitation|advertis\w+|contractors?|construction|renovat\w*|roof\w*|repair|project)\b|rfp|bid/i;

const ADD = [
  { id: 'daily-news', name: 'The Daily News (Memphis) — bid notices in the legal notices', label: 'Legal notice (The Daily News)', owner: '', city: 'Memphis', state: 'TN', kind: 'rows', slowMs: 28000,
    url: 'https://www.memphisdailynews.com/notices/', urlFor: d => press(PRESS_DAY(d)), also: pressAlso, alsoPauseMs: 3000, emptyRe: /PUBLIC NOTICES|Notices/i,
    rows: { from: /<a id="bid"/i, to: /<a id="(?!bid")/i, map: (c, H) => { const k = /\bB[dD](\d{4,})\b/.exec(c.text); if (!k) return null; const lot = cityLot(c.cells[2] || c.text, H); if (lot.length) return lot; const p = noticeParts(c.cells[2] || c.text);
      if (/Light, Gas and Water/i.test(p.text) && /for furnishing/i.test(p.text) && !/\b(labor|install|construct|repair|renovat|roof|paint|demoli|maintenance|services?)\w*/i.test(p.text.replace(/specialist.*$/i, ''))) return null;   /* goods for the utility: MLGW's own list by e-mail */
      return { id: k[1], title: p.title, number: p.number, owner: p.owner, due: H.firstDue(p.text), context: p.text, url: '' }; } } },
  { id: 'tn-gobid', name: 'State of Tennessee — GO-BID: bids of towns and counties with state grant money (West TN)', label: 'GO-BID (state grants)', owner: '', city: '', state: 'TN', kind: 'rows',
    url: 'https://www.tn.gov/content/tn/generalservices/procurement/central-procurement-office--cpo-/go-bid/current-procurement-opportunities/grants.html',
    rows: { map: c => { const [co, posted, title] = c.cells; if (c.cells.length < 4 || !/\d\/\d/.test(s(posted))) return null; return { title: title, posted, city: '', url: c.hrefs[0], context: co + ' County, TN', status: WEST.test(co) ? '' : 'far', note: co + ' County. The list gives no bid date: it is in the ad for bids.' }; }, maxAgeDays: 45 } },
  { id: 'hubcity-room', name: 'Hub City Blueprint (Jackson TN) — public plan room', label: 'Hub City plan room', owner: '', city: '', state: 'TN', kind: 'rows', url: 'https://planroom.hubcityblueprint.com/', rows: hub },
  { id: 'tlm-bids', name: 'TLM Associates (architects, Jackson TN) — projects out for bid', label: 'TLM Associates (architect)', owner: '', city: '', state: 'TN', kind: 'rows', url: 'https://tlmae.com/bids/', companyIs: 'designer',
    rows: { row: /<h4[^>]*fusion-title-heading[\s\S]*?(?=<h4[^>]*fusion-title-heading|<\/main>|$)/, map: (c, H) => { const t = /<h4[^>]*>([\s\S]*?)<\/h4>/i.exec(c.raw), d = /Bids Due:\s*([A-Z][a-z]+ \d{1,2},\s*20\d\d(?:,? at [\d:]+ [ap]\.?m)?)/i.exec(c.text), n = /Job No\.\s*([\w-]+)/.exec(c.text); return t && d ? { title: H.htmlToText(t[1]), due: H.firstDue('Bids due: ' + d[1]), number: n ? n[1] : '', gc: 'TLM Associates', url: c.hrefs.find(h => /DisplayJob/.test(h)) || '', preBid: H.isoDay((/Prebid[^.]*?((?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, 20\d\d)/i.exec(c.text) || [])[1] || '') } : null; } } },
  { id: 'midsouth-room', name: 'Mid-South Planroom — public jobs', label: 'Mid-South plan room', owner: '', city: '', state: '', kind: 'rka', companyIs: 'designer', radius: true, noAi: true, pages: 2, url: 'https://www.midsouthplanroom.com/projects/public?status=bidding' },
  { id: 'mills-room', name: 'Mills & Mills Architects (North Mississippi) — public plan room', label: 'Mills & Mills plan room', owner: '', city: '', state: 'MS', kind: 'rka', companyIs: 'designer', radius: true, noAi: true, pages: 2, url: 'https://www.millsandmillsplans.com/projects/public?status=bidding' },
  { id: 'tbr-bids', name: 'Tennessee Board of Regents — construction bids (community and technical colleges)', label: 'TN Board of Regents', owner: 'Tennessee Board of Regents', city: '', state: 'TN', kind: 'rows', url: 'https://www.tbr.edu/facilities/construction-bid', emptyRe: /Solicitor|no (?:current )?bids/i,
    rows: { map: (c, H) => { if (c.cells.length < 4) return null; const p = c.raw.split(/<td\b/i)[2] || '', L = H.htmlToText(p.slice(p.indexOf('>') + 1)).split(/\n+/).map(one).filter(Boolean), w = /\bin ([A-Z][A-Za-z. ]+?),? TN\b/.exec(c.cells[1]), n = /\b(\d{3}[\d/]*-\d\d-\d{4}[A-Z]*)\b/.exec(c.cells[1]); if (!n) return null;
      const i = L.findIndex(x => x.indexOf(n[1]) >= 0), school = L[i + 1] || '', name = L[i + 2] || c.cells[2]; return { title: name.replace(/\s*\|\s*/g, ': '), number: 'SBC ' + n[1], due: H.firstDue('Bids due ' + c.cells[0]), city: w ? w[1] : '', owner: school, gc: c.cells[3].split(/\s*Contact:/)[0], context: school + '. ' + c.cells[2], status: w && FAR.test(w[1]) ? 'far' : '' }; } }, companyIs: 'designer' },
  { id: 'uthsc-bids', name: 'University of Tennessee — UTHSC Memphis construction bids', label: 'UT Health Science Center', owner: 'University of Tennessee Health Science Center', city: 'Memphis', state: 'TN', kind: 'rows', url: 'https://tennessee.edu/about/divisions/finance-admin/capital-projects/construction-opportunities/uthsc-bids/', emptyRe: /Invitations to Bid|Bid Results/i, rows: utBids },
  { id: 'utm-bids', name: 'University of Tennessee — UT Martin construction bids', label: 'UT Martin', owner: 'University of Tennessee at Martin', city: 'Martin', state: 'TN', kind: 'rows', url: 'https://tennessee.edu/about/divisions/finance-admin/capital-projects/construction-opportunities/utm-bids/', emptyRe: /Invitations to Bid|Bid Results/i, rows: utBids },
  { id: 'fayette-rfps', name: 'Fayette County TN — RFP and bid opportunities', label: 'Fayette County TN', owner: 'Fayette County TN', city: 'Somerville', state: 'TN', kind: 'rows', url: 'https://fayettetn.us/county-information/rfp-opportunities/', emptyRe: /RFP Opportunities|bid opportunities/i,
    rows: { from: /<table[^>]*pe-table/i, to: /<\/table>/i, map: (c, H) => { const [title, when] = c.cells; if (!title || /^title/i.test(title)) return null; const pre = /pre-?bid/i.test(when), d = H.isoDay((/[A-Z][a-z]+ \d{1,2}, 20\d\d|\d{1,2}\/\d{1,2}\/\d{4}/.exec(when) || [])[0] || '');
      const y = /^\s*(20\d\d)\s*$/.exec(when), town = /^(Williston|Oakland|Piperton|Rossville|Moscow|LaGrange|La Grange|Gallaway|Braden)\b/.exec(title); return { title: title, due: pre ? '' : H.firstDue('Bids due ' + when), preBid: pre ? d : '', status: y && +y[1] < new Date().getFullYear() ? 'closed' : '', url: c.hrefs[0], owner: town ? 'City of ' + town[1] : '', number: (/Project No\.\s*([\w-]+)/i.exec(title) || [])[1] || '', note: pre ? 'The page gives only the pre-bid meeting (' + when.replace(/^pre-?bid meeting:\s*/i, '') + '), no bid date.' : '' }; } } },
  { id: 'tipton-schools', name: 'Tipton County Schools — requests for proposals', label: 'Tipton County Schools', owner: 'Tipton County Schools', city: 'Covington', state: 'TN', kind: 'rows', url: 'https://www.tipton-county.com/apps/pages/index.jsp?uREC_ID=1147968&type=d&pREC_ID=1409115',
    rows: { from: /20\d\d-20\d\d Request for Proposals/i, to: /<strong>\s*20\d\d-20\d\d Request for Proposals/i, row: /<li class="file-holder">[\s\S]*?(?=<li class="file-holder">|<\/ul>)/, map: c => { const l = c.links[0]; return l && l.text ? { title: l.text, url: l.href, status: /^closed/i.test(l.text) ? 'closed' : '', note: 'The page gives no bid date: it is in the document.' } : null; } } },
  { id: 'madison-county-tn', name: 'Madison County TN — bid postings', label: 'Madison County TN', owner: 'Madison County TN', city: 'Jackson', state: 'TN', kind: 'civic', url: 'https://www.madisoncountytn.gov/Bids.aspx' },
  { id: 'dyer-county', name: 'Dyer County TN — request for proposal', label: 'Dyer County TN', owner: 'Dyer County TN', city: 'Dyersburg', state: 'TN', kind: 'rows', url: 'https://www.dyercounty.com/request-for-proposal', emptyRe: /request for proposal/i,
    rows: { row: /<a\b[^>]*href="[^"]+\.(?:pdf|docx?)[^"]*"[^>]*>[\s\S]*?<\/a>/, map: c => { let f = ''; try { f = decodeURIComponent(c.hrefs[0].split('/').pop()); } catch (e) {} const y = new Date().getFullYear(), now = /request for proposal/i.test(c.text) || new RegExp('20' + String(y).slice(2) + '|' + (y + 1)).test(f); return { title: 'Dyer County: ' + (/^(bid request|link to .*)$/i.test(c.text) ? '' : c.text + ', ') + one(f.replace(/\.(pdf|docx?).*$/i, '').replace(/[-_+]+/g, ' ')), url: c.hrefs[0], status: now ? '' : 'closed', note: 'The page gives no date: check in the document that it is still open.' }; } } },   /* its link text never says what is asked: the document's own name does */
  { id: 'bolivar', name: 'City of Bolivar TN — bid advertisements', label: 'City of Bolivar', owner: 'City of Bolivar', city: 'Bolivar', state: 'TN', kind: 'links', docs: false, url: 'https://www.cityofbolivar.com/bid-advertisements', emptyRe: /No Current Advertisements/i },
  { id: 'port-memphis', name: 'Port of Memphis — RFPs', label: 'Port of Memphis', owner: 'International Port of Memphis', city: 'Memphis', state: 'TN', kind: 'links', url: 'https://portofmemphis.com/rfps/', emptyRe: /no active RFPs/i },
  { id: 'nwtn-edc', name: 'Northwest TN Economic Development Council (Head Start buildings) — bid opportunities', label: 'NW TN Economic Development', owner: 'Northwest TN Economic Development Council', city: '', state: 'TN', kind: 'rows', url: 'https://nwcommunityaction.org/about-us/bid-opportunities',
    rows: { row: /Invitation to Bid[\s\S]*?(?=Invitation to Bid<|Questions concerning this bid)/, map: (c, H) => { const a = /for the (.{5,90}?) located at/i.exec(c.text), w = /,\s*([A-Z][a-z]+(?: [A-Z][a-z]+)?),? TN\b/.exec(c.text), d = /accepted until (?:[A-Z][a-z]+, )?([A-Z][a-z]+ \d{1,2}, 20\d\d)/.exec(c.text); return a ? { title: a[1] + ': construction / renovation', city: w ? w[1] : '', due: d ? H.isoDay(d[1]) : '', id: H.sha256(a[1] + (d ? d[1] : '')).slice(0, 12) } : null; } } },
  { id: 'savannah-tn', name: 'City of Savannah TN — bid advertisements', label: 'City of Savannah', owner: 'City of Savannah', city: 'Savannah', state: 'TN', kind: 'rows', url: 'https://cityofsavannah.org/bid-advertisement/', rows: Object.assign({ row: /<article\b[\s\S]*?<\/article>/ }, dated(ASK)) },
  { id: 'union-city', name: 'Union City TN — bid notices', label: 'Union City', owner: 'Union City', city: 'Union City', state: 'TN', kind: 'links', url: 'https://www.unioncitytn.gov/bids/', emptyRe: /Currently No Open Bids/i },
  { id: 'phillips-cc', name: 'Phillips Community College (Helena AR) — invitations to bid', label: 'Phillips Community College', owner: 'Phillips Community College (UA)', city: 'Helena', state: 'AR', kind: 'rows', url: 'https://www.pccua.edu/invitation-to-bid/', emptyRe: /Invitation to Bid/i,
    rows: { from: /Open Projects/i, to: /Contact Info/i, row: /<a\b[^>]*href="[^"]+\.pdf"[^>]*>[\s\S]*?<\/a>/, map: c => /architect|engineer/i.test(c.text) ? null : { title: c.text, url: c.hrefs[0], note: 'The page gives no bid date: it is in the document.' } } },
  { id: 'coahoma-cc', name: 'Coahoma Community College (Clarksdale MS) — open bids', label: 'Coahoma Community College', owner: 'Coahoma Community College', city: 'Clarksdale', state: 'MS', kind: 'rows', url: 'https://www.coahomacc.edu/openbids/index.html',
    rows: { row: /<h4[^>]*>\s*Bid\s*\d+[\s\S]*?(?=<h4\b|<footer|$)/, map: (c, H) => { const m = /<h4[^>]*>([\s\S]*?)<\/h4>/i.exec(c.raw), t = m ? one(H.htmlToText(m[1])) : '', n = /^Bid\s*(\d+)\s*(.*)$/.exec(t); return n && n[2] ? { title: n[2] + (/advert/i.test(c.text) && !/bid/i.test(n[2]) ? ' (advertisement for bids)' : ''), number: 'Bid ' + n[1], url: docOf(c), context: decodeURIComponent(docOf(c).split('/').pop()).replace(/[_-]|\.pdf/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2') + '. ' + c.text, note: 'The page gives no date: check in the notice that it is still open.' } : null; } } },
  { id: 'cross-county', name: 'Cross County AR — bids and RFPs', label: 'Cross County AR', owner: 'Cross County AR', city: 'Wynne', state: 'AR', kind: 'rows', url: 'https://www.crosscountyar.org/upages.php?id=105', emptyRe: /None at this time/i,
    rows: { from: /CURRENT BIDS REQUESTED/i, to: /ARCHIVED BIDS/i, row: /<a\b[^>]*href="[^"]+"[^>]*>[\s\S]*?<\/a>/, map: c => c.links[0] && c.links[0].text.length > 5 ? { title: c.links[0].text, url: c.links[0].href } : null } },
  { id: 'wynne-ar', name: 'City of Wynne AR — announcements (bids are posted there)', label: 'City of Wynne', owner: 'City of Wynne', city: 'Wynne', state: 'AR', kind: 'rows', url: 'https://www.cityofwynne.gov/announcements', emptyRe: /Announcements/i, rows: Object.assign({ row: /<a\b[^>]*class="[^"]*newsItem[^"]*"[^>]*>[\s\S]*?<\/a>/ }, dated(ASK)) },
  { id: 'grenada-ms', name: 'City of Grenada MS — RFPs', label: 'City of Grenada', owner: 'City of Grenada', city: 'Grenada', state: 'MS', kind: 'rows', url: 'https://www.cityofgrenada.net/rfps', emptyRe: /RFPs/i,
    rows: { from: /Currently open RFPs/i, row: /<h[2-5][^>]*>[\s\S]*?(?=<h[2-5]\b|<footer|$)/, map: (c, H) => { const m = /<h[2-5][^>]*>([\s\S]*?)<\/h[2-5]>/i.exec(c.raw), t = m ? one(H.htmlToText(m[1])) : '', d = docOf(c); return t && d && !/currently open/i.test(t) ? { title: t, url: d, due: H.firstDue(c.text.slice(t.length)) } : null; } } },
  { id: 'uca', name: 'University of Central Arkansas (Conway) — current bids', label: 'Univ. of Central Arkansas', owner: 'University of Central Arkansas', city: 'Conway', state: 'AR', kind: 'rows', url: 'https://uca.edu/procurement/current-bids/', emptyRe: /Bid Number|Current Bids/i,
    rows: { row: /Bid Number (?:&amp;|&|and) Description:[\s\S]*?(?=Bid Number (?:&amp;|&|and) Description:|<footer|<\/main>|$)/, map: (c, H) => { const m = /Description:\s*(\S*\d\S*)\s+(.{4,140}?)(?=\s+(?:https?:|Opening Date|Buyer))/i.exec(c.text), d = /Opening Date:\s*([A-Z][a-z]+ \d{1,2}, 20\d\d)/.exec(c.text); return m ? { number: m[1], title: m[2], due: d ? H.isoDay(d[1]) : '', status: /Status:\s*(closed|award|cancel)/i.test(c.text) ? 'closed' : '', url: c.hrefs[0], context: 'Bid ' + m[1] + ' ' + m[2] } : null; } } },
  { id: 'ualr', name: 'University of Arkansas at Little Rock — bids', label: 'UA Little Rock', owner: 'UA Little Rock', city: 'Little Rock', state: 'AR', kind: 'rows', url: 'https://ualr.edu/procurement/bids/', emptyRe: /Bid Opportunities/i,
    rows: { map: (c, H) => { const l = /\b(FB-\d\d-\d{3})\s+(?:IFB|RFP|RFQ)?\s*(.{4,120}?)(?=\s+FB-\d\d|$)/.exec(c.cells[1]); if (!l) return null; const d = H.firstDue('Closing ' + c.cells[0]); return { number: l[1], title: l[2], due: d, status: /cancel|award/i.test(c.cells.slice(2).join(' ') + c.cells[0]) || !d ? 'closed' : '', url: c.hrefs[0], context: l[1] + ' ' + l[2] }; } } }
].map(x => Object.assign({ auto: true, type: 'government', rev: REV }, x));

/* pages that moved, or whose list is a table the plain reader took for links */
const FIX = {
  'tn-cpo': { kind: 'rows', rev: REV, rows: { map: (c, H) => { if (c.cells.length < 3) return null; const n = /Event\s+(\d{5}-\d{5})/i.exec(c.cells[0]), ds = c.cells[1].split(/\s+/).map(slipDate).filter(Boolean), title = c.cells[2].replace(/\s*-?\s*(UPDATED|NEW)\s*$/i, ''); if (!n || !title) return null;
      const due = ds.length > 1 ? H.isoDay(ds[1]) : '', posted = H.isoDay(ds[0] || ''), slip = due && posted && due < posted && Date.parse(posted) < Date.now() + 2 * 86400000;   /* the page's own typing slips: a due date before the posting date */
      const next = slip ? (+due.slice(0, 4) + 1) + due.slice(4) : '';
      return { title, number: 'Event ' + n[1], id: n[1].replace('-', ''), due: slip ? '' : due, city: parkCity(title), url: c.hrefs[0], context: title, status: FAR.test(title) && !parkCity(title) ? 'far' : (slip && Date.parse(next) < Date.now() - 86400000) ? 'closed' : '', note: slip ? 'The page gives the bid date as ' + ds[1] + ', before it was posted (' + ds[0] + '). Check the date with them.' : '' }; } } },
  mha: { url: 'https://www.memphisha.org/rfp_rfq/index.php', rev: REV },   /* mha-tn.org is Murfreesboro's housing authority */
  'loc-covington': { auto: true, rev: REV, name: 'City of Covington TN — announcements (bids are posted there)', owner: 'City of Covington', city: 'Covington', state: 'TN', type: 'government', kind: 'rows', url: 'https://www.covingtontn.gov/announcements', emptyRe: /Announcements/i, how: '', rows: Object.assign({ row: /<a\b[^>]*href="\/announcements\/[^"]+"[^>]*>[\s\S]*?<\/a>/ }, dated(ASK)) },
  'loc-horn-lake': { auto: true, rev: REV, name: 'City of Horn Lake MS — bids', owner: 'City of Horn Lake', city: 'Horn Lake', state: 'MS', type: 'government', kind: 'links', hrefRe: /\/bids\/(?!login|signup|password|awards)[^/?#]+/i, url: 'https://www.hornlake.org/bids/', emptyRe: /currently no bids listed/i, how: '' },
  'loc-uthsc': { name: 'University of Tennessee — supplier registration', label: 'UT System', url: 'https://tennessee.edu/about/divisions/finance-admin/treasurer/procurement/', how: 'UT Health Science Center and UT Martin construction bids are read here now. To be invited to the smaller jobs too: open the UT procurement page → Suppliers → Supplier registration (free, about 20 minutes): e-mail leads@grayco-cs.com, NAICS 236220, 238160, 238220, 238320, 238330, 562910.' },
  'loc-tipton-county': { how: 'The county has no page with bids (its site was looked at on 12/4 and 12/28). Tipton County Schools, Munford, Covington and the state-grant jobs of the county\'s towns are read here now. For the county itself: call its office in Covington (about 5 minutes) and ask for bid ads by e-mail to leads@grayco-cs.com, and for the monthly building-permit list.' },
  'loc-tbr': { name: 'Tennessee Board of Regents — OSA Connect (bid documents)', label: 'TN Board of Regents', url: 'https://www.tbr.edu/facilities/construction-bid', how: 'Its construction bids are read here now. The designer named on each job sends the drawings: no sign-up needed.' },
  'shelby-county': { auto: false, kind: '', url: 'https://oneconnectbids.shelbycountytn.gov/', how: 'Shelby County closed its old bid page (bids.shelbycountytn.gov no longer answers) and its new OneConnect list asks robots not to read it. Its bids that are printed in The Daily News are read here. For all of them: oneconnectbids.shelbycountytn.gov → Register (free, about 30 minutes): e-mail leads@grayco-cs.com, your county vendor number and EOC number, commodity codes for building construction, roofing, HVAC, painting, flooring, demolition and repair.' },
  'shelby-notify': { url: 'https://oneconnectbids.shelbycountytn.gov/', how: 'Same sign-up as “Shelby County Government — bid postings”: OneConnect (e-mail leads@grayco-cs.com). The vendor number comes from Shelby County Purchasing and the EOC number from its Office of Equal Opportunity Compliance.' }
};

const SIGN = [
  ['allen-hoshall', 'Allen & Hoshall (engineers) — plan room (DeSoto County Schools work)', 'Allen & Hoshall plan room', 'https://www.allenhoshallplanroom.com/projects/public?status=bidding', 'Free, about 5 minutes. Open the page → Register: company, leads@grayco-cs.com. Then press “Notify me” on each open job (addenda come by e-mail). It carries the DeSoto County Schools buildings.'],
  ['ph-bidding', 'Plan House / PH Bidding — North Mississippi public jobs', 'Plan House', 'https://www.phbidding.co/projects/public?status=bidding', 'Free to look, about 10 minutes. Open the page → Register with leads@grayco-cs.com, choose 100 miles around Memphis and the building trades. The same account opens the rooms of Tupelo, PryorMorrow, JBHM and Neel-Schaffer.'],
  ['jackson-beacon', 'City of Jackson TN — Beacon bid alerts', 'City of Jackson TN', 'https://www.beaconbid.com/solicitations/city-of-jackson/register', 'Free, about 5 minutes. Open the page → Register: leads@grayco-cs.com, categories Construction, Building repair, Roofing, HVAC, Painting, Demolition. The City of Memphis uses the same Beacon account (beaconbid.com/solicitations/city-of-memphis-95/register).'],
  ['tn-notices', 'Tennessee public notices — Smart Search e-mails (every newspaper in the state)', 'TN public notices', 'https://www.tnpublicnotice.com/SmartSearchSignup.aspx', 'Paid: about $25 for 90 days or $99 a year (about 10 minutes). E-mail leads@grayco-cs.com; words: sealed bids, advertisement for bids, invitation to bid, construction manager; counties Shelby, Tipton, Fayette, Lauderdale, Haywood, Hardeman, Madison. This is the only list with the small towns that have no web page for bids (Atoka, Munford, Oakland, Somerville, Tipton County).'],
  ['ms-notices', 'Mississippi public notices — Smart Search e-mails', 'MS public notices', 'https://www.mspublicnotices.org/SmartSearchSignup.aspx', 'Paid ($75 and up; looking by hand is free). Only if Central Bidding misses jobs: words “advertisement for bids”, counties DeSoto, Marshall, Tate, Tunica, Lafayette; e-mail leads@grayco-cs.com.'],
  ['ar-notices', 'Arkansas public notices — Smart Search e-mails', 'AR public notices', 'https://www.arkansaspublicnotices.com/SmartSearchSignup.aspx', 'Paid ($75 and up; looking by hand is free). Words “advertisement for bids”, counties Crittenden, Cross, St. Francis, Mississippi, Craighead; e-mail leads@grayco-cs.com.'],
  ['ar-dba-mail', 'Arkansas Division of Building Authority — bid e-mail list', 'State of AR (Building Authority)', 'https://arkansas.us4.list-manage.com/subscribe?u=84ee0b341423f6392b8dc31ca&id=d28a06279a', 'Free, about 2 minutes: type leads@grayco-cs.com, press Subscribe, then press the link in the e-mail that comes. New state building bids then arrive the day they are posted.'],
  ['tva', 'TVA — supplier registration', 'TVA', 'https://www.tva.com/information/supplier-connections', 'Free, about 30 minutes: supplier-connections → Register, e-mail leads@grayco-cs.com, NAICS 236220, 238160, 238220, 238320. Buildings at the Allen plant and the Memphis area offices are bid to registered suppliers only.'],
  ['army-corps', 'Army Corps of Engineers, Memphis District — small business office', 'Army Corps (Memphis)', 'https://www.mvm.usace.army.mil/Business-With-Us/Small-Business/', 'Its bids come with the SAM.gov key. Free extra step, about 15 minutes: send a one-page company sheet to its small business office and ask to be told of building jobs before they are posted.'],
  ['nw-ms-cc', 'Jackson Housing Authority, Northwest Mississippi Community College — bid lists', 'Housing / colleges', '', 'No page a reader may open. One call or e-mail each (about 5 minutes): ask to be put on the bidders list for construction with leads@grayco-cs.com.']
].map(x => ({ id: x[0], name: x[1], label: x[2], auto: false, url: x[3], how: x[4] }));

function apply(list){
  list.forEach(x => { if (FIX[x.id]) Object.assign(x, FIX[x.id]); });
  const have = {}; list.forEach(x => { have[x.id] = 1; });
  ADD.concat(SIGN).forEach(x => { if (!have[x.id]) list.push(x); });
  return list;
}
module.exports = { REV, ADD, SIGN, FIX, apply, parseRows, noticeParts, press, PRESS_DAY, pressAlso, parkCity, WEST, FAR };
