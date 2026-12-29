/* ============================================================================
   GrayCo — THE PUBLIC BID WATCHER.   netlify/functions/bid-watch.js  (patch LD, re-anchored as LD2)

   "I want to get leads when Shelby County puts new jobs out to bid, when
    Memphis city does, etc."

   A Netlify SCHEDULED function (netlify.toml: weekdays every 3 hours). For each
   public bid listing in docs/LEAD-INBOX.md that may be read without signing in
   (an RSS feed or a public web page), it:
     · asks robots.txt first and stays away from anything it disallows;
     · fetches ONE page per source, with its own user agent, one source at a
       time, a pause between them, and "has it changed?" headers (ETag /
       Last-Modified) so an unchanged page costs the agency almost nothing;
     · reads the solicitations off it (a small adapter per kind of page);
     · keeps the ones whose title matches the keywords (roof, renovation,
       drywall, …; editable in the CRM) and not the excluded words;
     · puts NEW ones in the lead inbox (gc_kv "gc_lead_inbox") with the bid
       number, the due date and the link to the documents. The same project
       arriving later by e-mail joins the same lead.
   LD2: each NEW one also becomes a draft bid job in the bid portal (never published by itself) and
   is in the admins' alert — one e-mail per new bid, at once (patch LA: bid-inbox.js afterStore →
   _lib/bid-portal.js, _lib/bid-alerts.js); the bid date is read with _lib/bid-due.js; every
   run also creates the drafts that waited for the portal to be set up.
   Every id seen is remembered ("gc_bid_watch_seen"), so nothing is added
   twice. A source that needs a login, or whose terms forbid automated reading,
   has NO adapter here: its e-mail alerts go to leads@ instead (docs/LEAD-INBOX.md).
   Nothing is ever made up: a page that cannot be read, or reads as empty, is
   reported in the CRM ("Shelby County: page changed — 0 bids read"), never filled in.

   BuildingConnected (optional): with BC_CLIENT_ID, BC_CLIENT_SECRET and
   BC_REFRESH_TOKEN set, the opportunities on GrayCo's Bid Board are read
   (read only, Autodesk Platform Services, 3-legged OAuth, scope data:read).
   Until then, BuildingConnected's invitation e-mails to leads@ cover it.
   ========================================================================== */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */

const crypto = require('crypto');
const L = require('./bid-inbox.js')._lib;
const BD = require('./_lib/bid-due.js');
const BF = require('./_lib/bid-filter.js');   /* patch BIDFILTER */
const EW = require('./_lib/envwords.js');   /* patch LEADBOTH: ☢️ asbestos / lead / mold words */
const { env, s, low, arr, nowIso, sha256, sb, kvGet, kvCas, kvPut, upsert, itemId, isoDay, decodeEntities, htmlToText, DEFAULT_SETTINGS, KV, KV_SET } = L;

const BS = require('./_lib/bidsites.js');   /* BIDSITES: more public buyers + the lines reader */
/* BIDSITES: the request says what it is and nothing about who we are (which company looks where is our business only) */
const UA = 'PublicBidReader/1.0 (reads public bid notices once a day; read-only)';
const KV_SEEN = 'gc_bid_watch_seen', KV_STATUS = 'gc_bid_watch_status';
const ROOM_PAUSE_MS = 6000;   /* LEADSCAN: the plan rooms (one company's software) ask for 5 s between pages and refuse two readers at once */
const PAUSE_MS = 1500, TIMEOUT_MS = 10000, MAX_PAGE = 3 * 1024 * 1024, CONCURRENCY = 4;   /* patch BW2: 10 s per page; sources on different sites are read 4 at a time, the same site never twice at once */

/* ── the sources ──────────────────────────────────────────────────────────────
   auto:true  → read here (public page / feed, no login).
   auto:false → e-mail alerts to leads@ (login needed, or automated reading not allowed);
                listed so the CRM can show how to sign up.                         */
/* West Tennessee counties / towns within about 100 miles of Memphis (STREAM lists the whole state) */
const TN_WEST = /\b(Shelby|Fayette|Tipton|Lauderdale|Haywood|Hardeman|Madison|Crockett|Dyer|Gibson|Chester|Henderson|McNairy|Obion|Weakley|Hardin|Memphis|Millington|Bartlett|Germantown|Collierville|Covington|Somerville|Union City|Dyersburg|Arlington|Lakeland|Bolivar|Brownsville|Ripley|Henning|Tiptonville|Savannah|Selmer|Trenton|Humboldt|Milan)\b/;
/* PLANSCAN3 (owner 12/9: "anything within 150 miles of Memphis, Little Rock and Nashville"): the State's STREAM list is kept for West
   AND Middle Tennessee — the counties / cities within ~150 miles of Nashville join the West TN list (state work in East TN still stays out) */
const TN_MIDDLE = /\b(Davidson|Nashville|Williamson|Rutherford|Sumner|Wilson|Montgomery|Maury|Robertson|Dickson|Cheatham|Bedford|Coffee|Franklin|Warren|Putnam|Lawrence|Giles|Marshall|Lincoln|Hickman|Humphreys|Houston|Stewart|Benton|Carroll|Perry|Wayne|Lewis|Decatur|Moore|Cannon|DeKalb|Smith|Macon|Trousdale|Clay|Jackson|Overton|White|Van Buren|Grundy|Murfreesboro|Clarksville|Columbia|Cookeville|Tullahoma|Lebanon|Gallatin|Hendersonville|Brentwood|Smyrna|Shelbyville|Manchester|McMinnville|Pulaski|Fayetteville|Lewisburg|Springfield|Dover|Camden|Huntingdon|Waverly|Centerville|Lawrenceburg|Hohenwald|Linden|Waynesboro|Sewanee|Winchester)\b/;
const TN_NEAR = new RegExp(TN_WEST.source + '|' + TN_MIDDLE.source);
const SOURCES = [
  /*BARGEROOM*/ { id: 'barge-planroom', name: 'Barge Design Solutions — public plan room', label: 'Barge Design (public owner)', owner: '', city: '', state: '', type: 'government',
    auto: true, kind: 'rka', companyIs: 'owner', radius: true, url: 'https://bidding.bargedesign.com/projects/public?status=bidding', pages: 4, noAi: true },
  /*PLANSCAN*/ /* owner 11/23: "make sure a2h planroom is on scan, wtplanroom centralbidding.com ionwave". Checked from the build
     container on 2026-11-23 (robots.txt, terms, one read of each listing):
       · A2H plan room (www.a2hplanroom.com, A2H Inc., Lakeland TN): the same ReproConnect plan room software as MR / RKA / Barge
         (parseRka). robots.txt "User-agent: *" allows /projects/public (Crawl-delay 5; Content-Signal ai-input=no → plain reader,
         no AI); the site terms (/more/disclaimer) say nothing against automated reading; no login. The card's "company" is
         A2H itself (the designer), so it is neither the owner nor a GC (companyIs: 'designer').
       · West Tennessee Plan Room (wtplanroom.com — www. has no working https): a paid, password-protected plan room
         ("Current Private Projects — please login to view"); nothing public to read → its weekly e-mail bulletin to leads@.
       · Central Bidding (centralbidding.com): the bid lists live on www.centralauctionhouse.com and every list
         (rfp.php?cid=…, rfpc…html, List/CategoriesBids) answers 302 → SignIn → e-mail notifications to leads@.
       · Ion Wave (mscsprocurementservices.ionwave.net): robots.txt "User-agent: * / Disallow: /" → e-mail alerts to leads@
         (MSCS's own bid page, scsk12.org, is read above). No other local agency portal on ionwave.net was found. */
  /*A2HROOM*/ { id: 'a2h-planroom', name: 'A2H — public plan room (a2hplanroom.com)', label: 'A2H plan room', owner: '', city: '', state: '', type: 'government',
    auto: true, kind: 'rka', companyIs: 'designer', radius: true, url: 'https://www.a2hplanroom.com/projects/public?status=bidding', pages: 4, noAi: true },
  /*MRPLANROOM*/ { id: 'mr-planroom', name: 'Memphis Reprographics — public plan room (mrplanroom.com)', label: 'MR plan room', owner: '', city: '', state: '', type: 'commercial',
    auto: true, kind: 'rka', companyIs: 'owner', url: 'https://www.mrplanroom.com/projects/public?status=bidding', pages: 4, noAi: true },
  /*RKAROOM*/ { id: 'rka-planroom', name: 'RKA Construction — public plan room', label: 'RKA plan room', owner: '', city: '', state: 'MS', type: 'commercial',
    auto: true, kind: 'rka', url: 'https://www.rkaplanroom.build/projects/public?status=bidding', pages: 4, noAi: true },
  { id: 'shelby-county', name: 'Shelby County Government — bid postings', label: 'Shelby County', owner: 'Shelby County Government', city: 'Memphis', state: 'TN',
    auto: true, kind: 'links', url: 'https://bids.shelbycountytn.gov/', hrefRe: /\/node\/\d+/, listing: 'https://www.shelbycountytn.gov/3243/Bids-Listing',
    /*LEADSCAN*/ down: 'the county took this address off the internet (checked 12/26) and its new page refuses robots: call Shelby County Purchasing, 160 N Main St, Suite 500, and ask for bid notices by e-mail to leads@grayco-cs.com' },
  { id: 'city-of-memphis', name: 'City of Memphis — RFPs & RFQs', label: 'City of Memphis', owner: 'City of Memphis', city: 'Memphis', state: 'TN',
    auto: true, kind: 'links', url: 'https://memphistn.gov/rfp-rfq/', docs: true,
    /*LEADSCAN*/ moved: { re: /beaconbid\.com/i, why: 'the City now posts its bids on Beacon, which robots may not read: sign up free on beaconbid.com with leads@grayco-cs.com and follow City of Memphis' } },
  { id: 'mscs', name: 'Memphis-Shelby County Schools — bids', label: 'MSCS', owner: 'Memphis-Shelby County Schools', city: 'Memphis', state: 'TN',
    auto: true, kind: 'links', url: 'https://www.scsk12.org/procurement25/?PN=232',   /* LEADSCAN: the old address (/procurement/bids) answers with an error since the schools' new site; this month's list */
    /*LEADSTEP*/ also: day => { const y = +day.slice(0, 4), m = +day.slice(5, 7); return ['https://www.scsk12.org/procurement25/?PN=232&byyear=' + (m === 12 ? y + 1 : y) + '&bym=' + MONTH_NAMES[m % 12] + '&page=1']; } },   /* a bid due next month is only on next month's tab: that one is read too */
  { id: 'mscaa', name: 'Memphis-Shelby County Airport Authority — RFPs/RFQs', label: 'Memphis Airport (MSCAA)', owner: 'Memphis-Shelby County Airport Authority', city: 'Memphis', state: 'TN',
    auto: true, kind: 'links', url: 'https://flymemphis.com/rfps-rfqs/' },
  { id: 'desoto-county', name: 'DeSoto County MS — bid postings', label: 'DeSoto County', owner: 'DeSoto County Board of Supervisors', city: 'Hernando', state: 'MS',
    auto: true, kind: 'rss', url: 'https://www.desotocountyms.gov/RSSFeed.aspx?ModID=76&CID=All-bids.xml', html: 'https://www.desotocountyms.gov/Bids.aspx' },
  { id: 'tn-stream', name: 'State of Tennessee — STREAM construction bid list (West TN projects)', label: 'State of TN (STREAM)', owner: 'State of Tennessee (STREAM)', city: '', state: 'TN',
    auto: true, kind: 'stream', near: { test: x => TN_NEAR.test(x) || !!BS.parkCity(x) }, url: 'https://www.tn.gov/generalservices/stream/stream/contractors/construction-bid-list.html' },
  { id: 'tn-cpo', name: 'State of Tennessee — Central Procurement Office invitations to bid', label: 'State of TN (CPO)', owner: 'State of Tennessee (Central Procurement Office)', city: '', state: 'TN',
    auto: true, kind: 'links', url: 'https://www.tn.gov/generalservices/procurement/central-procurement-office--cpo-/supplier-information/invitations-to-bid--itb-.html' },
  { id: 'arkansas-osp', name: 'State of Arkansas — current solicitations', label: 'State of AR', owner: 'State of Arkansas (Office of State Procurement)', city: '', state: 'AR',
    auto: true, kind: 'links', url: 'https://www.arkansas.gov/dfa/procurement/bids/index.php' },
  /* patch BW2: more public buyers, each address fetched and read from the build container on 2026-10-26.
     'civic' = CivicPlus "Bid Postings" (Bids.aspx?bidID=n); 'docs' = only linked PDF/DOC solicitations count. */
  { id: 'bartlett', name: 'City of Bartlett — bid postings', label: 'City of Bartlett', owner: 'City of Bartlett', city: 'Bartlett', state: 'TN', auto: true, kind: 'civic', url: 'https://www.cityofbartlett.org/bids.aspx' },
  { id: 'millington', name: 'City of Millington — bid postings', label: 'City of Millington', owner: 'City of Millington', city: 'Millington', state: 'TN', auto: true, kind: 'civic', url: 'https://www.millingtontn.gov/bids.aspx' },
  { id: 'olive-branch-bids', name: 'City of Olive Branch — bid postings', label: 'Olive Branch', owner: 'City of Olive Branch', city: 'Olive Branch', state: 'MS', auto: true, kind: 'civic', url: 'https://www.obms.us/bids.aspx' },
  { id: 'southaven-bids', name: 'City of Southaven — bid postings', label: 'Southaven', owner: 'City of Southaven', city: 'Southaven', state: 'MS', auto: true, kind: 'civic', url: 'https://www.southaven.org/bids.aspx' },
  { id: 'collierville-schools', name: 'Collierville Schools — bid & RFP opportunities', label: 'Collierville Schools', owner: 'Collierville Schools', city: 'Collierville', state: 'TN', auto: true, kind: 'links', docs: true, url: 'https://www.colliervilleschools.org/bidopportunities', emptyRe: /Solicitations listed below are in Adobe Acrobat/i },   /* LEADSTEP: its standing text and no paper under it = nothing open */
  { id: 'bartlett-schools', name: 'Bartlett City Schools — bid & RFP opportunities', label: 'Bartlett City Schools', owner: 'Bartlett City Schools', city: 'Bartlett', state: 'TN', auto: true, kind: 'links', docs: true, url: 'https://www.bartlettschools.org/departments/purchasing/bid-rfp-opportunities',
    /*LEADSTEP*/ how: 'ask the Bartlett City Schools purchasing office to e-mail its bid notices to leads@grayco-cs.com; a person opens bartlettschools.org → Departments → Purchasing → Bid & RFP Opportunities now and then.' },
  { id: 'millington-schools', name: 'Millington Municipal Schools — bid & RFP opportunities', label: 'Millington Schools', owner: 'Millington Municipal Schools', city: 'Millington', state: 'TN', auto: true, kind: 'links', docs: true, url: 'https://www.millingtonschools.org/16897_4' },
  /*LEADSTEP*/ { id: 'lakeland-schools', name: 'Lakeland School System TN — bids', label: 'Lakeland Schools', auto: false, local: true, url: 'https://www.lakelandk12.org/',
    how: 'The address read here until 12/27 (lakelandschools.org) belongs to a Lakeland school district in New York, not ours. The Tennessee one (lakelandk12.org) asks for a person ("Just a moment…"), so it is not read here: ask its business office to e-mail bid notices to leads@grayco-cs.com.' },
  { id: 'fayette-schools', name: 'Fayette County Public Schools — bids & RFPs', label: 'Fayette Schools', owner: 'Fayette County Public Schools', city: 'Somerville', state: 'TN', auto: true, kind: 'links', docs: true, url: 'https://www.fcsk12.net/apps/pages/index.jsp?uREC_ID=1650948&type=d' },
  { id: 'mha', name: 'Memphis Housing Authority — procurement solicitations', label: 'Memphis Housing Authority', owner: 'Memphis Housing Authority', city: 'Memphis', state: 'TN', auto: true, kind: 'links', docs: true, url: 'https://www.mha-tn.org/Procurement.aspx' },
  { id: 'ms-bob', name: 'Mississippi DFA Bureau of Building — construction solicitations', label: 'State of MS (Bureau of Building)', owner: 'Mississippi DFA, Bureau of Building, Grounds & Real Property Mgmt', city: 'Jackson', state: 'MS', auto: true, kind: 'msbob', url: 'https://www.dfa.ms.gov/construction-solicitations-bid-tabs' },   /* LEADSCAN: its own reader (every title came out as "GS No:") */
  { id: 'ar-dba', name: 'Arkansas Division of Building Authority — bid announcements', label: 'State of AR (Building Authority)', owner: 'Arkansas Division of Building Authority', city: '', state: 'AR', auto: true, kind: 'ardba', url: 'https://sas.arkansas.gov/building-authority/bid-announcements/' },   /* LEADSTEP: its own reader: the page shows only the ten OLDEST lines of its table (the open bids are on the next ones), and the jobs are all over the state */
  /*PLANSCAN2*/ /* owner 12/4: "i feel like we have a lot more public and other planrooms we can be scanning for new leads — as a prime GC".
     Each page below was fetched from the build container on 2026-12-04 with our user agent: robots.txt first (all allow the
     page; Lakeland / Jonesboro ask a Crawl-delay of 10 s — we read one page per run), then the page itself; none needs a login
     and none has terms against automated reading. 'apptegy' = an Apptegy site whose bids are accordion panels kept as JSON in
     the page; 'blocks' = one card / list per bid, read with the patterns on the entry (parseBlocks). */
  { id: 'arlington', name: 'Town of Arlington — bids and RFQs', label: 'Town of Arlington', owner: 'Town of Arlington', city: 'Arlington', state: 'TN', auto: true, kind: 'apptegy', url: 'https://www.townofarlington.org/page/bids-and-rfqs',
    /*LEADSTEP*/ how: 'ask Arlington Town Hall to e-mail its bid and RFQ notices to leads@grayco-cs.com; a person opens townofarlington.org → Bids and RFQs now and then.' },
  { id: 'lakeland', name: 'City of Lakeland — bid postings', label: 'City of Lakeland', owner: 'City of Lakeland', city: 'Lakeland', state: 'TN', auto: true, kind: 'civic', url: 'https://www.lakelandtn.gov/bids.aspx' },
  { id: 'munford', name: 'City of Munford — current solicitations and requests for quotes', label: 'City of Munford', owner: 'City of Munford', city: 'Munford', state: 'TN', auto: true, kind: 'blocks',
    url: 'https://www.munford.com/current-sealed-submission-solicitations-and-requests-for-quotes/',
    blocks: { split: /<div class="teaser\b/i, titleRe: [/entry-title[^>]*>[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/i], postedRe: /Posted on\s+([A-Za-z]{3,9}\.?\s+\d{1,2},?\s+\d{4})/i, maxAgeDays: 120 } },
  { id: 'fayette-county', name: 'Fayette County TN — public notices (county and its towns\' bids)', label: 'Fayette County TN', owner: 'Fayette County, TN (public notice)', city: 'Somerville', state: 'TN', auto: true, kind: 'blocks',
    url: 'https://fayettetn.us/contact/public-notices/', blocks: { split: /<div class="item col-md-\d/i, titleRe: [/class="pe-label"[^>]*>([\s\S]*?)<\/div>/i] } },
  { id: 'jonesboro', name: 'City of Jonesboro AR — bid postings', label: 'City of Jonesboro', owner: 'City of Jonesboro', city: 'Jonesboro', state: 'AR', auto: true, kind: 'civic', url: 'https://www.jonesboroar.gov/bids.aspx' },
  { id: 'uofm', name: 'University of Memphis — bid openings (Procurement and Contract Services)', label: 'University of Memphis', owner: 'University of Memphis', city: 'Memphis', state: 'TN', auto: true, kind: 'blocks',
    url: 'https://umwa.memphis.edu/bid_openings/index.php/main/report',
    blocks: { split: /<ul class="listitem">/i, drop: /<li><strong>Procurement Agent[\s\S]*?<\/li>/gi, numRe: /<strong>Bid Number<\/strong>\s*:\s*([A-Z]{2,}\d{3,})/i, dueRe: /<strong>Date<\/strong>\s*:\s*([^<]+)/i,
      titleRe: [/<strong>Bid Number<\/strong>\s*:\s*[A-Z]{2,}\d{3,}\s+([^<]{6,})/i, /Project:\s*([^<\n]{6,}?)\s*(?:SBC No|\n|<)/i, /<strong>Description<\/strong>\s*:\s*([^<\n]{6,140})/i], need: /./ } },
  { id: 'mata', name: 'MATA (Memphis Area Transit Authority) — current solicitations', label: 'MATA', owner: 'Memphis Area Transit Authority', city: 'Memphis', state: 'TN', auto: true, kind: 'links', noComments: true, url: 'https://www.matatransit.com/doing-business/' },
  { id: 'astate', name: 'Arkansas State University — bids, RFPs and results', label: 'Arkansas State University', owner: 'Arkansas State University', city: 'Jonesboro', state: 'AR', auto: true, kind: 'links',
    url: 'https://kb.astate.edu/books/current-bids-legal-notice-bid-results/page/bids-rfp-and-results' },
  /*OXFORD*/ /* owner 12/10: "scan the City of Oxford, MS and Mississippi state work near Oxford". Each official site below was checked
     from the build container on 2026-12-10 (robots.txt first, then one read of its home / purchasing page). Only Lafayette County
     School District posts its requests for proposals on a public page that robots may read (an Apptegy page: the document links under
     its "Request for Proposals" heading — docLinks). The others have no bid list, block readers, or use a sign-in portal; their bids
     are on Mississippi's procurement search (ms.gov/dfa/contract_bid_search — a Cloudflare challenge to robots, so never read here),
     Central Bidding, Plan House and the newspapers' legal notices → the sign-ups below (all to leads@grayco-cs.com). State building
     work near Oxford is read as planning (plan-scan.js: PPRB, IHL board books, Bureau of Building in-design lists). */
  { id: 'lafayette-schools', name: 'Lafayette County School District (Oxford MS) — requests for proposals', label: 'Lafayette County Schools', owner: 'Lafayette County School District', city: 'Oxford', state: 'MS', auto: true, kind: 'apptegy', docLinks: true, url: 'https://www.gocommodores.org/page/finance-department/',
    /*LEADSTEP*/ how: 'ask the Lafayette County School District finance department to e-mail its requests for proposals to leads@grayco-cs.com.' },
  { id: 'loc-oxford', name: 'City of Oxford MS — bids (incl. Oxford Utilities)', label: 'City of Oxford MS', auto: false, local: true, url: 'https://www.oxfordms.net/email-notifications',
    how: 'oxfordms.net has no bid list (12/10: its Public Notices page carries only commission hearing notices); City of Oxford and Oxford Utilities bids are posted on Mississippi\'s procurement search and in the Oxford Eagle\'s legal notices. 1) oxfordms.net → E-mail Notifications → sign up leads@grayco-cs.com for "Board of Aldermen meeting agendas" (the board authorizes each bid advertisement there; the agendas are also read by the planning scan). 2) Ask the City Clerk / Purchasing to add leads@grayco-cs.com to the bidders list for construction / roofing / building repair. 3) Register in MAGIC (see "Mississippi — MAGIC procurement").' },
  { id: 'loc-lafayette-county', name: 'Lafayette County MS — bids (Board of Supervisors)', label: 'Lafayette County MS', auto: false, local: true, url: 'https://lafayettems.com/',
    how: 'lafayettems.com has no bid page (12/10); county bids are advertised in the Oxford Eagle\'s legal notices (marketplace.oxfordeagle.com → Public Notices) and on Mississippi\'s procurement search. Ask the Board of Supervisors\' office (Chancery Building, 300 N. Lamar Blvd., Oxford) to put leads@grayco-cs.com on the bidders list for construction / building work; a person can glance at the Oxford Eagle public notices weekly.' },
  { id: 'loc-oxford-schools', name: 'Oxford School District — bids', label: 'Oxford School District', auto: false, local: true, url: 'https://www.oxfordsd.org/',
    how: 'oxfordsd.org answers robots with a "Just a moment…" browser check (12/10), so it is not read here. Its construction bids (e.g. school additions / renovations) are posted on Mississippi\'s procurement search: register in MAGIC (see "Mississippi — MAGIC procurement") and ask the district\'s Business Office to add leads@grayco-cs.com to its bidders list.' },
  { id: 'loc-tupelo', name: 'City of Tupelo — Plan House bid room + Central Bidding', label: 'City of Tupelo', auto: false, local: true, url: 'https://www.tupelomsbids.com/',
    how: 'Tupelo posts its bids on its Plan House room (tupelomsbids.com) and Central Bidding (both linked from tupeloms.gov → Departments → Finance → Online Bidding Portal). The Plan House room refuses automated readers ("Access Denied") and its terms forbid systematic collecting, so it is not read here. tupelomsbids.com → Register / Login → Get Started: free account with leads@grayco-cs.com, then follow / turn on notices for City of Tupelo public bids; also follow the City of Tupelo on Central Bidding (see "Central Bidding").' },
  { id: 'loc-holly-springs-batesville-new-albany', name: 'Holly Springs, Batesville, New Albany MS — bids', label: 'Holly Springs / Batesville / New Albany', auto: false, local: true, url: '',
    how: 'hollyspringsms.gov and batesvillems.gov have no bid page (12/10, page lists checked) and New Albany has no city website we could find; their bids are on Mississippi\'s procurement search and in the local papers (Batesville: The Panolian legal notices). Ask each City Clerk (Holly Springs City Hall; Batesville City Hall, 103 College St.; New Albany City Hall, 101 W. Bankhead St.) to add leads@grayco-cs.com to the bidders list, and register in MAGIC (see "Mississippi — MAGIC procurement").' },
  { id: 'loc-ms-colleges-near-oxford', name: 'Northwest MS CC (Senatobia / Oxford), Itawamba CC (Fulton / Tupelo), Northeast MS CC (Booneville), Holmes CC (Grenada) — bids', label: 'MS community colleges near Oxford', auto: false, local: true, url: 'https://www.centralbidding.com/register/',
    how: 'northwestms.edu answers robots with a "Just a moment…" browser check; iccms.edu, nemcc.edu and holmescc.edu have no bid page (12/10). Their construction bids are on Mississippi\'s procurement search and Central Bidding (Itawamba takes e-bids there). Follow Northwest Mississippi Community College, Itawamba Community College, Northeast Mississippi Community College and Holmes Community College on Central Bidding (see "Central Bidding") with leads@grayco-cs.com, and register in MAGIC. Their state-funded building projects are also followed in the planning scan (Bureau of Building in-design list).' },
  /*PLANSCAN3*/ /* owner 12/9: "Are we scanning Fayette and Tipton county's bid boards too" + the big ones in the Nashville / Little Rock
     radii. Each page below was read from the build container on 2026-12-09 (robots.txt first — all allow Bids.aspx — then the page;
     the CivicPlus "Bid Postings" reader found its bids; no sign-in, no terms against automated reading). */
  /*LEADSTEP*/ { id: 'williamson-county-tn', name: 'Williamson County TN — bids (Vendor Registry)', label: 'Williamson County TN', auto: false, url: 'https://www.williamsoncounty-tn.gov/406/Purchasing',
    how: 'The county moved its bids to Vendor Registry (12/2026), whose terms forbid automatic readers, so it is not read here. williamsoncounty-tn.gov → Purchasing → Bids & Bid Registration: register free with leads@grayco-cs.com and the construction / roofing categories; new bids then come by e-mail.' },
  { id: 'gallatin', name: 'City of Gallatin — bid postings', label: 'City of Gallatin', owner: 'City of Gallatin', city: 'Gallatin', state: 'TN', auto: true, kind: 'civic', url: 'https://www.gallatintn.gov/Bids.aspx' },
  { id: 'mt-juliet', name: 'City of Mt. Juliet — bid postings', label: 'City of Mt. Juliet', owner: 'City of Mt. Juliet', city: 'Mt. Juliet', state: 'TN', auto: true, kind: 'civic', url: 'https://www.mtjuliet-tn.gov/Bids.aspx' },
  { id: 'cookeville', name: 'City of Cookeville — bid postings', label: 'City of Cookeville', owner: 'City of Cookeville', city: 'Cookeville', state: 'TN', auto: true, kind: 'civic', url: 'https://www.cookeville-tn.gov/Bids.aspx' },
  { id: 'cabot', name: 'City of Cabot AR — bid postings', label: 'City of Cabot', owner: 'City of Cabot', city: 'Cabot', state: 'AR', auto: true, kind: 'civic', url: 'https://www.cabotar.gov/Bids.aspx' },
  /*PLANSCAN2 (owner 12/10: "MS and Arkansas closer to Memphis"): CivicPlus bid pages, robots.txt allows, read daily (no open bids on 12/10) */
  { id: 'west-memphis', name: 'City of West Memphis AR — bid postings', label: 'City of West Memphis', owner: 'City of West Memphis', city: 'West Memphis', state: 'AR', auto: true, kind: 'civic', url: 'https://www.westmemphisar.gov/Bids.aspx' },
  { id: 'marion-ar', name: 'City of Marion AR — bid postings', label: 'City of Marion', owner: 'City of Marion', city: 'Marion', state: 'AR', auto: true, kind: 'civic', url: 'https://www.marionar.gov/Bids.aspx' },
  { id: 'paragould', name: 'City of Paragould AR — bid postings', label: 'City of Paragould', owner: 'City of Paragould', city: 'Paragould', state: 'AR', auto: true, kind: 'civic', url: 'https://www.paragouldcityar.gov/Bids.aspx' },
  { id: 'loc-horn-lake', name: 'City of Horn Lake MS — bids', label: 'City of Horn Lake', auto: false, local: true, url: 'https://www.hornlake.org/bids/',
    how: 'hornlake.org/bids is a vendor portal whose list our reader cannot parse yet (12/10). Sign up as a vendor there for e-mailed bid notices.' },
  { id: 'loc-ms-ar-near-memphis', name: 'Hernando, Blytheville, Wynne, Forrest City, Osceola, Earle, Helena-West Helena; Tunica, Tate, Panola, Marshall, Crittenden, St. Francis, Craighead, Mississippi counties — bids (Oxford, Lafayette County, Tupelo, Batesville, Holly Springs: see their own entries)', label: 'MS / AR towns near Memphis', auto: false, local: true, url: '',
    how: 'No public bid list found on these official sites on 12/10 (no Bids page; Hernando answers 403 to robots; Craighead County\'s certificate does not verify; several counties have no website we could find). Their bids reach us through the e-mailed invitations and the newspapers\' legal notices.' },
  /*PLANSCAN3*/ /* not read (checked 12/9) — e-mail alerts / a person instead */
  { id: 'little-rock-bonfire', name: 'City of Little Rock — Bonfire bid portal', label: 'City of Little Rock', auto: false, url: 'https://littlerock.bonfirehub.com/portal/?tab=openOpportunities',
    how: 'Little Rock posts its bids on Bonfire (littlerock.bonfirehub.com), whose robots.txt says "Disallow: /", so it is not read here. littlerock.bonfirehub.com → Register (free vendor account) with leads@grayco-cs.com and the construction / roofing commodity codes; Bonfire e-mails each new opportunity to leads@ (bids@ / leads@ mail already becomes a lead).' },
  { id: 'pulaski-county-ar', name: 'Pulaski County AR — purchasing (Ion Wave)', label: 'Pulaski County AR', auto: false, url: 'https://www.pulaskicounty.net/purchasing/',
    how: 'Pulaski County takes bids on Arkansas Ion Wave (arkansas.ionwave.net, a sign-in; robots refuse readers), so it is not read here. arkansas.ionwave.net → Supplier Registration (free) with leads@grayco-cs.com and the construction codes; the county\'s "Bidding Specifications" page lists the documents.' },
  { id: 'nashville-metro', name: 'Metro Nashville — procurement solicitations (iSupplier)', label: 'Metro Nashville', auto: false, url: 'https://www.nashville.gov/departments/finance/procurement',
    how: 'Metro Nashville\'s solicitations are in its supplier portal (a sign-in), so they are not read here. nashville.gov/departments/finance/procurement → Supplier Registration (free) with leads@grayco-cs.com and the construction / roofing commodity codes; Metro e-mails new solicitations to registered suppliers.' },
  { id: 'loc-covington', name: 'City of Covington TN — bids (legal notices)', label: 'City of Covington', auto: false, local: true, url: 'https://www.covingtontn.gov/',
    how: 'covingtontn.gov (robots allow it) has no bid list on 12/9 — no Bids page, no bid links; city bids are advertised in The Leader (Covington). Call City Hall (Purchasing) to be put on the bidders list with leads@grayco-cs.com.' },
  { id: 'loc-atoka', name: 'Town of Atoka — bids', label: 'Town of Atoka', auto: false, local: true, how: 'townofatoka.com answered with an expired security certificate on 12/9, so it is not read here. Ask Town Hall to add leads@grayco-cs.com to its bidders list; bids are also advertised in The Leader.' },
  { id: 'loc-somerville', name: 'Town of Somerville — bids', label: 'Town of Somerville', auto: false, local: true, how: 'somervilletn.org answers robots with a "Just a moment…" browser check, so it is not read here. Fayette County\'s public notices page (read above) carries most Somerville / county bid notices.' },
  { id: 'loc-oakland', name: 'Town of Oakland TN — bids', label: 'Town of Oakland', auto: false, local: true, url: 'https://www.oaklandtn.gov/',
    how: 'oaklandtn.gov has no bid list (no Bids page, no bid links on 12/9). Ask Town Hall to add leads@grayco-cs.com to its bidders list; Fayette County\'s public notices page (read above) carries many Oakland notices.' },
  { id: 'bid-hosts', name: 'Bid hosts — Bonfire, BidNet Direct, DemandStar, OpenGov Procurement, Periscope (BidSync), Bid Express', label: 'Bid hosts', auto: false,
    how: 'These hosts keep their bid lists behind a vendor sign-in (or ask robots not to read them), so they are not read here. Each has a free vendor registration that e-mails new bids from the agencies you follow: register each with leads@grayco-cs.com, the construction / roofing / renovation codes and the TN / AR / MS agencies. The e-mails become leads through bids@ / leads@ like any other invitation (duplicates merge).' },
  /* e-mail alerts only */
  { id: 'mlgw', name: 'MLGW — Bid Notification System / iSupplier', label: 'MLGW', auto: false, url: 'https://www.mlgw.com/purchasingcontracting',
    how: 'MLGW\'s bid list is behind a sign-in (public.mlgw.org/bidtracker is a log-in page), so it is not read here. mlgw.com/purchasingcontracting → Current Bid Solicitations → MLGW Bid Notification Service (https://public.mlgw.org/bidtracker/) → New Users: create an account with leads@grayco-cs.com; to bid, also register on the MLGW iSupplier Portal (New Suppliers) linked on that page.' },
  /*PLANSCAN*/ { id: 'central-bidding', name: 'Central Bidding — Mississippi / Arkansas / Alabama agencies (centralbidding.com)', label: 'Central Bidding', auto: false, url: 'https://www.centralbidding.com/register/',
    how: 'Its bid lists need a sign-in, so they are not read here. centralbidding.com → Register Now: vendor account with leads@grayco-cs.com as the e-mail. E-mail bid notifications come with a paid subscription (its Pricing page, 11/2026: $99–$109 a month, $499–$549 for 6 months or $899 a year). Then pick the Mississippi agencies (City of Southaven, City of Olive Branch, DeSoto County…) and the construction / roofing categories, with notifications to leads@grayco-cs.com.' },
  { id: 'southaven', name: 'City of Southaven — Central Bidding', label: 'Southaven', auto: false, how: 'Central Bidding vendor account (see “Central Bidding”), follow City of Southaven, notification e-mail leads@grayco-cs.com.' },
  { id: 'olive-branch', name: 'City of Olive Branch — bid notices', label: 'Olive Branch', auto: false, how: 'Follow the City of Olive Branch on Central Bidding (see “Central Bidding”) or its legal notices; notification e-mail leads@grayco-cs.com.' },
  { id: 'desoto-central', name: 'DeSoto County — Central Bidding documents', label: 'DeSoto County', auto: false, how: 'Follow DeSoto County on Central Bidding (see “Central Bidding”) for bid packages; notification e-mail leads@grayco-cs.com.' },
  /*PLANSCAN*/ { id: 'wt-planroom', name: 'West Tennessee Plan Room (wtplanroom.com, Jackson TN)', label: 'WT plan room', auto: false, url: 'https://wtplanroom.com/',
    how: 'Members only (password protected), so it is not read here. wtplanroom.com → New Account, or call the plan room: a subscription is $65 a quarter (its Services/Rates page, 11/2026) and brings the weekly bulletin (published each Tuesday) by e-mail. Ask for the bulletin to go to leads@grayco-cs.com (one subscription may send it to several addresses).' },
  /*PLANSCAN2*/ { id: 'arbuy', name: 'Arkansas — state eProcurement (SAP Ariba; replaced ARBuy)', label: 'State of AR', auto: false, url: 'https://sas.arkansas.gov/procurement/vendor-registration-resources/',
    how: 'Arkansas moved state purchasing from ARBuy to SAP Ariba (July 2026); ARBuy accounts were not carried over, so register again. sas.arkansas.gov/procurement → Vendor Registration & Resources → "Arkansas Vendor Registration Portal" (Ariba self-registration, free: https://745308655.sourcing3.ariba.com/ad/selfRegistration): company details, leads@grayco-cs.com as the contact e-mail, and the commodity codes for building construction, roofing and repair, so new state bids are e-mailed to leads@.' },
  { id: 'ms-magic', name: 'Mississippi — MAGIC procurement', label: 'State of MS', auto: false, url: 'https://www.dfa.ms.gov/vendors',
    how: 'dfa.ms.gov/vendors → Vendor Registration / Self Service (MAGIC eProcurement, free): register with the construction / roofing product codes and leads@grayco-cs.com as the e-mail. Mississippi cities, counties, school districts and colleges (Horn Lake, Hernando, DeSoto County Schools, Marshall and Tate counties, Northwest MS CC, Ole Miss) post their bids on the state\'s procurement search, whose site blocks automated readers — the MAGIC registration and Central Bidding are how they reach leads@.' },
  { id: 'tn-edison', name: 'Tennessee — Edison supplier alerts', label: 'State of TN (CPO)', auto: false, how: 'Register in Edison and choose the UNSPSC codes for roofing / building repair; alerts go to leads@grayco-cs.com.' },
  { id: 'mscs-ionwave', name: 'MSCS — Ion Wave e-bid alerts', label: 'MSCS', auto: false, url: 'https://mscsprocurementservices.ionwave.net/',
    how: 'Ion Wave asks robots not to read it (robots.txt), so it is not read here. mscsprocurementservices.ionwave.net → Supplier Registration (free): company details, leads@grayco-cs.com as the contact e-mail, and the commodity codes for construction, roofing, maintenance and repair; e-mail notifications of new bid events then reach leads@.' },
  { id: 'memphis-oracle', name: 'City of Memphis — supplier registration and Beacon bid alerts', label: 'City of Memphis', auto: false, url: 'https://www.memphistn.gov/become-a-supplier/',
    how: 'memphistn.gov/become-a-supplier → register as a City supplier (Purchasing Service Center) with the construction / roofing commodity codes and leads@grayco-cs.com; on the same page, "Register for Beacon Bids" (the City now shares its solicitations on Beacon, free) with leads@grayco-cs.com so new solicitations are e-mailed. The City\'s RFP page is also read here.' },
  { id: 'shelby-notify', name: 'Shelby County — vendor registration', label: 'Shelby County', auto: false, how: 'No current online registration page was found: call Shelby County Purchasing (160 N Main St, Suite 500, Memphis) to keep the county vendor registration (BRN + vendor number) current with the NIGP codes for roofing / building repair and leads@grayco-cs.com as the e-mail. Its bid list is read here.' },
  { id: 'mscaa-opengov', name: 'MSCAA — OpenGov procurement portal', label: 'Memphis Airport (MSCAA)', auto: false, url: 'https://flymemphis.com/rfps-rfqs',
    how: 'flymemphis.com/rfps-rfqs says MEM\'s bid listings are moving to OpenGov Procurement: "Register your account early" (procurement.opengov.com/signup, free) with leads@grayco-cs.com and follow the Memphis-Shelby County Airport Authority, so its bid / RFP / RFQ notices reach leads@. The airport\'s RFP page is also read here.' },
  /*PLANSCAN2*/ { id: 'munford-register', name: 'City of Munford — bid and RFP vendor registration', label: 'City of Munford', auto: false, url: 'https://www.munford.com/bid-and-rfp-vendor-registration/',
    how: 'Its current solicitations are read here. To be e-mailed bids too: munford.com → Bid and RFP Vendor Registration form (business name, contact, services: general construction / roofing / renovation) with leads@grayco-cs.com.' },
  /*PLANSCAN2*/ { id: 'olemiss', name: 'University of Mississippi (Ole Miss) — current bids, RFPs, RFQs', label: 'Ole Miss', auto: false, url: 'https://olemiss.edu/procurement/purchasing/',
    how: 'Its "Current Bids, RFPs, RFQs, and Sole Source Notices" list (secure24.olemiss.edu) asks robots not to read it (robots.txt: Disallow /), so it is not read here. Ole Miss construction bids are also posted on Mississippi\'s procurement search: register in MAGIC (see "Mississippi — MAGIC procurement") with leads@grayco-cs.com; a person can check the list from olemiss.edu/procurement/purchasing.' },
  /*PLANSCAN2*/ { id: 'msstate-planroom', name: 'Mississippi State University — plan room (plans.fm.msstate.edu)', label: 'MSU plan room', auto: false, url: 'https://plans.fm.msstate.edu/projects/public',
    how: 'A public ReproConnect plan room like A2H\'s, but its terms of use forbid "systematically collecting" its content and data mining, so it is not read here. Starkville / Meridian work: a person checks the public list now and then; downloading plans needs a plan-room login.' },
  /* patch BW: more local public buyers. Their listing pages were not verified from here, so they start as
     e-mail-alert sources; an admin adds a verified public page with "＋ Add a bid board". */
  /*PLANSCAN2*/ { id: 'loc-germantown', name: 'City of Germantown — bid notices (Vendor Registry e-mails)', label: 'City of Germantown', auto: false, local: true, how: 'Germantown\'s website refuses automated readers (it answered "Access Denied" to the bid watcher and to a page check on 12/4), so it is not read here and its pages could not be opened from the build. On germantown-tn.gov → Services → Procurement → Bid/RFP Opportunities, use the vendor registration / e-mail notices (eNotices) sign-up it links to, with leads@grayco-cs.com and the construction / roofing categories.' },
  /*PLANSCAN2*/ { id: 'loc-collierville', name: 'Town of Collierville — BuySpeed vendor registration (bid notices)', label: 'Town of Collierville', auto: false, local: true, url: 'https://tocpurchasing.colliervilletn.gov/bso/',
    how: 'Collierville\'s own bid page (colliervilletn.gov) refuses automated readers, and its BuySpeed "Open Bids" list showed none on 12/4, so neither is read here. tocpurchasing.colliervilletn.gov/bso → Create a Vendor Account (EIN, company name, leads@grayco-cs.com) and choose the categories "Public Works, Park Equipment, and Construction Services" and "The Trades: Electrical, Engineering, HVAC, Plumbing, and Welding", so the Town e-mails new bids to leads@.' },
  /*PLANSCAN2*/ { id: 'loc-germantown-schools', name: 'Germantown Municipal School District — purchasing (bids)', label: 'Germantown Schools', auto: false, local: true, how: 'gmsdk12.org answers robots with a "Just a moment…" browser check, so it is not read here. A person opens gmsdk12.org → Finance → Purchasing to see open bids and asks the purchasing office to add leads@grayco-cs.com to its bidders list for construction / roofing work.' },
  /*PLANSCAN2*/ { id: 'loc-arlington-schools', name: 'Arlington Community Schools — finance & purchasing (bids)', label: 'Arlington Schools', auto: false, local: true, how: 'acsk-12.org answers robots with a "Just a moment…" browser check, so it is not read here. A person opens acsk-12.org → Our District → Finance & Purchasing for open bids and asks purchasing to add leads@grayco-cs.com to its bidders list.' },
  /*PLANSCAN2*/ { id: 'loc-uofm', name: 'University of Memphis — Oracle supplier registration', label: 'University of Memphis', auto: false, local: true, url: 'https://www.memphis.edu/procurement/oracle/',
    how: 'Its bid openings list is read here. To be invited (sealed bids go to registered vendors): memphis.edu/procurement/oracle → New Supplier Registration (free), with leads@grayco-cs.com and the construction / roofing commodity codes.' },
  /*PLANSCAN2*/ { id: 'loc-southwest-tn', name: 'Southwest Tennessee Community College — bid opportunities', label: 'Southwest TN CC', auto: false, local: true, how: 'Its bid page lists goods and services RFPs only; state-funded building work at Southwest is advertised on the State\'s STREAM construction bid list, which is read here. Nothing more to sign up for.' },
  { id: 'loc-uthsc', name: 'UT Health Science Center — bids (find the vendor page)', label: 'UTHSC', auto: false, local: true, how: 'Find UT Health Science Center\'s bid / purchasing page (search “UT Health Science Center bids” or “UT Health Science Center purchasing”) and register as a vendor with leads@grayco-cs.com for construction / roofing / repair. If its bid list is a public page, add it with “＋ Add a bid board” so the CRM reads it every few hours.' },
  { id: 'loc-tbr', name: 'Tennessee Board of Regents — bids (find the vendor page)', label: 'TN Board of Regents', auto: false, local: true, how: 'Find Tennessee Board of Regents\'s bid / purchasing page (search “Tennessee Board of Regents bids” or “Tennessee Board of Regents purchasing”) and register as a vendor with leads@grayco-cs.com for construction / roofing / repair. If its bid list is a public page, add it with “＋ Add a bid board” so the CRM reads it every few hours.' },
  /*PLANSCAN2*/ { id: 'loc-desoto-schools', name: 'DeSoto County Schools — bids (Mississippi procurement search / Central Bidding)', label: 'DeSoto County Schools', auto: false, local: true, how: 'dcsms.org did not answer the bid watcher (connection reset, 12/4) and the district posts its bids on Mississippi\'s procurement search and Central Bidding, so it is not read here. Follow DeSoto County Schools on Central Bidding (see "Central Bidding") and register in MAGIC (see "Mississippi — MAGIC procurement"), both with leads@grayco-cs.com.' },
  /*PLANSCAN2*/ { id: 'loc-tipton-county', name: 'Tipton County — bids (newspaper / purchasing committee)', label: 'Tipton County', auto: false, local: true, how: 'tiptonco.com has no bid list (its news list holds no bids on 12/4); county bids are advertised in the newspaper. Call the Tipton County Purchasing Committee (Covington) to be put on its bidders list with leads@grayco-cs.com. Munford\'s list is read here; Tipton County Schools\' site has no bid page.' },
];
BS.apply(SOURCES);   /* BIDSITES */

/* ── fetching, politely ─────────────────────────────────────────────────────── */
async function get(url, extra, fetchImpl, noRetry, ms){
  const r1 = await get1(url, extra, fetchImpl, ms);
  /* some state sites (tn.gov) answer a random 403 / 5xx / reset to polite robots; one more try after a breath */
  if (!noRetry && (r1.status === 0 || r1.status === 403 || r1.status === 429 || r1.status >= 500)) { await new Promise(r => setTimeout(r, 1200)); const r2 = await get1(url, extra, fetchImpl, ms); if (r2.status === 200 || r1.status === 0) return r2; }
  return r1;
}
async function get1(url, extra, fetchImpl, ms){
  const f = fetchImpl || fetch;
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), ms || TIMEOUT_MS);
  try {
    const r = await f(url, { headers: Object.assign({ 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,application/rss+xml,application/xml;q=0.9,*/*;q=0.5' }, extra || {}), signal: ctl.signal, redirect: 'follow' });
    let text = '';
    if (r.status === 200) { text = await r.text(); if (text.length > MAX_PAGE) text = text.slice(0, MAX_PAGE); }
    const h = k => { try { return s(r.headers && r.headers.get && r.headers.get(k)); } catch (e) { return ''; } };
    return { status: r.status, text, etag: h('etag'), lastModified: h('last-modified') };
  } catch (e) { return { status: 0, text: '', why: e && e.name === 'AbortError' ? 'timed out' : 'unreachable' }; }
  finally { clearTimeout(timer); }
}
/* robots.txt: the group for our agent, else "*"; longest matching rule wins; Allow beats an equal Disallow */
function robotsAllows(txt, path){
  const lines = String(txt || '').split(/\r?\n/).map(l => l.replace(/#.*$/, '').trim()).filter(Boolean);
  const groups = []; let g = null, lastWasAgent = false;
  lines.forEach(l => {
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(l); if (!m) return;
    const k = low(m[1]), v = m[2].trim();
    if (k === 'user-agent') { if (!g || !lastWasAgent) { g = { agents: [], rules: [] }; groups.push(g); } g.agents.push(low(v)); lastWasAgent = true; return; }
    lastWasAgent = false; if (!g) return;
    if (k === 'allow' || k === 'disallow') g.rules.push({ allow: k === 'allow', path: v });
  });
  const mine = groups.find(x => x.agents.some(a => /^publicbidreader(\/|$)/.test(a))) || groups.find(x => x.agents.indexOf('*') >= 0);
  if (!mine) return true;
  let best = null;
  mine.rules.forEach(r => {
    if (!r.path) return;   /* "Disallow:" (empty) allows everything */
    const re = new RegExp('^' + r.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    if (re.test(path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  });
  return !best || best.allow;
}

/* ── adapters: page → [{ id, title, number, due, url, context, status }] ───── */
const DATE_RE = /\b(?:\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{4}-\d{2}-\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})\b/ig;
const NUM_RE = /\b(RFP|RFQ|RFB|IFB|ITB|RFI|RFS|SOQ|NTB|SBC|SB-?I?|Bid|Solicitation|Contract|Project|Event)\s*(?:No\.?|Number|#)?\s*[:#]?\s*([A-Z0-9][A-Z0-9\-\/.]{2,30})/i;
const SOLICIT_RE = /\b(RFP|RFQ|RFB|IFB|ITB|RFI|RFS|SOQ|NTB|invitation (?:to|for) bid|request for (?:proposals?|qualifications?|quotes?|bids?)|notice to (?:bidders|contractors)|sealed bids?|solicitation|bid (?:no|number|#)|advertisement for bids?|bid opportunit)/i;
const NAV_RE = /^(home|contact|login|log in|sign in|register|faq|help|search|back|next|previous|more|menu|bid results|bid tabulations?|awards?|archive|closed bids|vendor registration|how to do business.*|doing business.*|become a (supplier|vendor)|supplier (portal|registration)|subscribe|notify me|rss|bids?( (&|&amp;|and) rfps?)?( opportunities)?|bid (&|and) rfp opportunities|bids? (and|&) rfps?|rfp (&|and) rfqs?|rfps?|rfqs?|invitations? (to|for) bids?|request for proposals?|amendments?.*)$/i;
const GENERIC = /^(click here|here|download|view|view (bid|details|document|more)|pdf|details|more info|read more|documents?|link|open|bid info(rmation)?|bid packet|advertisement|ad|[\d\-\s.]{3,14})$/i;
const CLOSED_RE = /\b(closed|awarded|cancel+ed|rescinded|bid results?|tabulation|intent to award)\b/i;
function absUrl(href, base){ try { return new URL(decodeEntities(href), base).href; } catch (e) { return ''; } }
const WORKDONE_RE = new RegExp('\\b(?:must|shall|will|to) be (?:fully |substantially )?(?:installed|completed?|billed|finished)\\b(?:(?!\\b(?:bids?|proposals?|submi\\w*|receiv\\w*|respon\\w*)\\b)[^.]){0,80}?\\b(?:no later than|by|before|on or before)\\s+' + DATE_RE.source, 'ig');
const PREBID_DATE_RE = new RegExp('\\bpre-?\\s?(?:bid|proposal|submittal)\\s+(?:meeting|conference|walk\\S*|site)[^.]{0,140}?' + DATE_RE.source, 'ig');
function firstDue(ctx){
  /* the day the WORK must be done is not the bid date ("must be installed and billed to the county no later than February 28, 2027") */
  const t = s(ctx).replace(WORKDONE_RE, ' '); if (!t.trim()) return '';
  /* LA: a labelled bid date ("Bid Opening: …", "Closes …", "Proposals due …"), with its time and time zone */
  const bd = BD.findDue(t); if (bd.due) return bd.due;
  const m = /(due|clos\w*|deadline|opening|open date|submi\w*|receiv\w*|response)[^0-9a-z]{0,30}/i.exec(t);
  const at = (txt, d) => { const iso = isoDay(d); const k = txt.indexOf(d) + d.length; const tm = L.hhmm(txt.slice(k, k + 20)); return iso ? (tm ? iso + 'T' + tm : iso) : ''; };
  if (m) { const rest = t.slice(m.index); const d = rest.match(DATE_RE); DATE_RE.lastIndex = 0; if (d) { const v = at(rest, d[0]); if (v) return v; } }
  /* a table row with no words by the dates (Pre-bid | Bid opening columns): the last date is the bid date */
  const t2 = t.replace(PREBID_DATE_RE, ' '), all = t2.match(DATE_RE) || []; DATE_RE.lastIndex = 0;   /* a pre-bid meeting alone is not a bid date either */
  if (all.length) { const last = all[all.length - 1]; const k = t2.lastIndexOf(last); return at(t2.slice(k), last); }
  return '';
}
function numberOf(t){ const m = NUM_RE.exec(t); if (!m || !/\d/.test(m[2])) return ''; return (m[1].toUpperCase() === 'BID' || m[1].toUpperCase() === 'PROJECT' || m[1].toUpperCase() === 'CONTRACT' || m[1].toUpperCase() === 'EVENT' ? '' : m[1].toUpperCase() + ' ') + m[2].replace(/[.\/-]+$/, ''); }
function blockAround(html, i, j){
  const lo = Math.max(0, i - 2500), before = html.slice(lo, i).toLowerCase();
  let start = lo, tag = '';
  ['<tr', '<li', '<p', '<h2', '<h3', '<h4', '<article', '<dt'].forEach(tg => { const k = before.lastIndexOf(tg); if (k >= 0 && lo + k > start) { start = lo + k; tag = tg.slice(1); } });
  if (!tag) start = Math.max(0, i - 300);
  const after = html.slice(j, j + 2500).toLowerCase();
  let end = tag ? after.indexOf('</' + tag) : -1; end = end < 0 ? Math.min(html.length, j + 300) : j + end;
  return html.slice(start, end);
}
function parseLinks(html, base, opt){
  opt = opt || {};
  const out = [], seen = {}, H = opt.noComments ? String(html || '').replace(/<!--[\s\S]*?-->/g, '') : String(html || '');   /* PLANSCAN2: MATA keeps old bids in an HTML comment */
  const re = /<a\b[^>]*href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi; let m;
  while ((m = re.exec(H))) {
    const href = absUrl(m[1], base); if (!href || /^(mailto|tel|javascript):/i.test(m[1])) continue;
    const text = htmlToText(m[2]).replace(/\s+/g, ' ').trim();
    if (!text || NAV_RE.test(text)) continue;
    const ctx = htmlToText(blockAround(H, m.index, re.lastIndex)).replace(/\s+/g, ' ').trim().slice(0, 1200);
    /* the link itself names a solicitation, or it opens a document in a row that does */
    const isDoc = /\.(pdf|docx?)(\?|$)/i.test(href);
    const isSol = opt.hrefRe ? opt.hrefRe.test(href) : opt.docs ? (isDoc && (SOLICIT_RE.test(text) || SOLICIT_RE.test(ctx)) && !CLOSED_RE.test(text)) : (SOLICIT_RE.test(text) || (isDoc && SOLICIT_RE.test(ctx)) || (opt.anyRow && isDoc && DATE_RE.test(ctx)));
    DATE_RE.lastIndex = 0;
    if (!isSol) continue;
    /* patch BW2: a plain page-to-page link with no number, no date and no document is the site's own menu, not a solicitation */
    if (!opt.hrefRe && !opt.docs && !isDoc && !/\d/.test(text) && !numberOf(ctx) && !firstDue(ctx)) { let sameHost = true; try { sameHost = new URL(href).host === new URL(base).host; } catch (e) {} if (sameHost) continue; }
    let title = GENERIC.test(text) || text.length < 6 ? ctx.replace(text, '').trim().slice(0, 180) : text.slice(0, 180);
    const pt = /Project Title:\s*(.+?)\s+(?:Using Agency|Professional|Date|Location):/i.exec(ctx); if (pt && (GENERIC.test(text) || /^GS\b/i.test(title))) title = pt[1].slice(0, 180);
    title = title.replace(/\.pdf$/i, '').replace(/\s*[-–|]\s*$/, '').trim();
    if (!title) continue;
    const number = numberOf(text) || numberOf(ctx) || (/^\d{3}-\d{3}$/.test(text) ? 'GS ' + text : '');
    const id = number ? low(number).replace(/[^a-z0-9]+/g, '') : sha256(href.replace(/[#?].*$/, '')).slice(0, 16);
    if (seen[id]) continue; seen[id] = 1;
    out.push({ id, title, number, due: firstDue(ctx) || firstDue(text), url: href, context: ctx.slice(0, 600), status: CLOSED_RE.test(ctx.replace(/closing/ig, '')) ? 'closed' : '' });
  }
  return out;
}
/* LEADSCAN: Mississippi Bureau of Building — one <dt>GS 421-108</dt><dd><ul><li>GS No: <a pdf></li><li>Project Title: …</li><li>Using Agency: …</li>
   <li>Date: 01/07/2027 extended from 12/10/2026</li></ul></dd> per open bid, then the "BID TABS" (old results: not read) */
function parseMsBob(html, base){
  let H = String(html || ''); const out = [], seen = {};
  const a = H.search(/<h\d[^>]*>\s*(?:<[^>]+>\s*)*BIDS\b/i); if (a >= 0) H = H.slice(a);
  const b = H.search(/<h\d[^>]*>\s*(?:<[^>]+>\s*)*BID\s+TABS/i); if (b > 0) H = H.slice(0, b);
  H.split(/<dt\b/i).slice(1).forEach(seg => {
    const f = {}; let addenda = 0, url = '';
    (seg.match(/<li\b[^>]*>[\s\S]*?<\/li>/gi) || []).forEach(li => {
      const t = htmlToText(li).replace(/\s+/g, ' ').trim(), m = /^([A-Za-z#. ]{2,24}?)\s*:\s*(.*)$/.exec(t); if (!m) return;
      const k = low(m[1]).replace(/[^a-z]/g, ''); if (k === 'addendum') { addenda++; return; }
      if (!f[k]) f[k] = m[2];
      if (k === 'gsno') { const h = /href\s*=\s*["']([^"']+)["']/i.exec(li); if (h) url = absUrl(h[1], base); }
    });
    const gs = (/\b(\d{3}-\d{3})\b/.exec(s(f.gsno) + ' ' + htmlToText(seg.slice(0, 200))) || [])[1], title = s(f.projecttitle).slice(0, 180);
    if (!gs || !title || seen[gs]) return; seen[gs] = 1;
    const ctx = ['Project Title: ' + title, f.usingagency ? 'Using Agency: ' + f.usingagency : '', f.professional ? 'Professional: ' + f.professional : '', f.date ? 'Bid date: ' + f.date : '', addenda ? addenda + ' addenda' : ''].filter(Boolean).join(' · ');
    out.push({ id: 'gs' + gs.replace('-', ''), title: title + (f.usingagency ? ' — ' + s(f.usingagency).slice(0, 80) : ''), number: 'GS ' + gs, due: firstDue('Bid date: ' + s(f.date)), url: url || base, context: ctx.slice(0, 600), status: '' });
  });
  return out;
}
/* LEADSTEP: Arkansas Building Authority: rows of [line, project, agency, date and time, status, project number, ad, results]. Only "Open" ones are bids */
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function arDbaRows(rows, base){
  const out = [], seen = {}, txt = x => htmlToText(s(x)).replace(/\s+/g, ' ').trim();
  arr(rows).forEach(r => {
    const name = txt(r[1]), href = (/href\s*=\s*["']([^"']+)["']/i.exec(s(r[6])) || [])[1], url = href ? absUrl(href, base) : ''; if (!name || !url) return;
    const id = sha256(url.replace(/[#?].*$/, '')).slice(0, 16); if (seen[id]) return; seen[id] = 1;
    const when = txt(r[3]), st = txt(r[4]);
    out.push({ id, title: name.slice(0, 180), number: txt(r[5]), due: firstDue('Bid date: ' + when), url, context: ['Agency: ' + txt(r[2]), 'Bid date: ' + when, 'Status: ' + st].join(' · ').slice(0, 600), status: !st || /^open$/i.test(st) ? '' : 'closed' });
  });
  return out;
}
function parseArDba(html, base){ return arDbaRows((String(html || '').match(/<tr\b[\s\S]*?<\/tr>/gi) || []).map(r => (r.match(/<td\b[\s\S]*?<\/td>/gi) || [])).filter(r => r.length >= 7), base); }
/* the rest of that public table, asked for the way the page itself does (newest line first); null = could not be read, 'paused' = data-entry mode */
async function arDbaMore(html, base, f){
  const m = /id="wdtNonceFrontendServerSide_(\d+)"[^>]*value="([^"]+)"/i.exec(String(html || '')); if (!m) return null;
  const q = new URLSearchParams({ draw: '1', start: '0', length: '50', 'order[0][column]': '0', 'order[0][dir]': 'desc', 'search[value]': '', 'search[regex]': 'false', wdtNonce: m[2] });
  for (let i = 0; i < 8; i++) { q.set('columns[' + i + '][data]', String(i)); q.set('columns[' + i + '][searchable]', 'true'); q.set('columns[' + i + '][orderable]', 'true'); q.set('columns[' + i + '][search][value]', ''); q.set('columns[' + i + '][search][regex]', 'false'); }
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try { const r = await (f || fetch)(new URL('/wp-admin/admin-ajax.php?action=get_wdtable&table_id=' + m[1], base).href, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', Accept: 'application/json' }, body: q.toString(), signal: ctl.signal });
    if (r.headers && r.headers.get && r.headers.get('x-gc-paused')) return 'paused';   /* data-entry mode holds every outside call that is not a plain read (_lib/pause.js): respected, said plainly */
    const j = r.status === 200 ? JSON.parse(await r.text()) : null; return j && Array.isArray(j.data) ? arDbaRows(j.data, base) : null; }
  catch (e) { return null; } finally { clearTimeout(timer); }
}
/* LEADSTEP: the page itself says the bid opened before its own pre-bid meeting ("Pre-Bid December 14, 2026 … Bid Opening January 07, 2026"):
   a typing slip in the year, not an old bid. It comes in WITHOUT a date (never a guessed one) and says to check it. */
function yearSlip(it){
  if (!expired(it.due)) return it;
  const DAY = 86400000, due = Date.parse(s(it.due).slice(0, 10) + 'T12:00:00'), next = new Date(due); next.setFullYear(next.getFullYear() + 1);
  if (next < Date.now() - DAY || next > Date.now() + 120 * DAY) return it;
  const t = s(it.context), all = t.match(DATE_RE) || []; DATE_RE.lastIndex = 0;
  const later = all.map(d => Date.parse(isoDay(d) + 'T12:00:00')).some(x => isFinite(x) && x - due > 200 * DAY && x <= +next && +next - x < 120 * DAY);
  if (!later) return it;
  return Object.assign({}, it, { due: '', dueSlip: 'The page gives the bid date as ' + mdy(s(it.due).slice(0, 10)) + ', before its own pre-bid date. Check the year with them.' });
}
/* LEADSTEP: "prove you are a person" pages (some answer 200) */
const WALL_RE = /<title>\s*(just a moment|client challenge|attention required!|access denied|human verification|pardon our interruption)/i;
/* LEADSCAN: one place that picks the reader */
function readPage(src, text, url){
  return src.kind === 'rows' ? BS.parseRows(text, url, src.rows, { htmlToText, isoDay, firstDue, absUrl, sha256 }) : src.kind === 'rss' ? parseRss(text) : src.kind === 'civic' ? parseCivicBids(text, url) : src.kind === 'rka' ? parseRka(text, url) : src.kind === 'msbob' ? parseMsBob(text, url) : src.kind === 'ardba' ? parseArDba(text, url) : src.kind === 'stream' ? parseAccordion(text, url, { near: src.near })
    : src.kind === 'apptegy' ? parseApptegy(text, url, src) : src.kind === 'blocks' ? parseBlocks(text, url, src.blocks) : parseLinks(text, url, { hrefRe: src.hrefRe, anyRow: src.anyRow, docs: src.docs, noComments: src.noComments });
}
/* LEADSCAN: the readers / the filter got better, or an admin changed the words or the miles → every page is looked at once more, and a bid that
   was thrown out before gets its second chance (what is already a lead, or was dismissed, stays as it is: upsert) */
const LOOK = 'r3';   /* LEADSTEP: once more: a bid that was marked as seen but never became a lead comes in now · SCANLIVE: and once more with the wider filter */
/* SCANLIVE: a page that was already read by an earlier version of this program: this one look is quiet (on the list, no text, no e-mail) */
function lookNew(prev){ const was = s(prev && prev.look); return was ? was.split('-')[0] !== LOOK : !!(prev && prev.at); }   /* … and so is the first good look at a site that never answered before */
function lookOf(st){ return LOOK + '-' + sha256(JSON.stringify([arr(st.keywords), arr(st.exclude), !!st.allBids, st.maxMiles])).slice(0, 8); }
function rssTag(x, tag){ const m = new RegExp('<' + tag + '\\b[^>]*>([\\s\\S]*?)<\\/' + tag + '>', 'i').exec(x); return m ? decodeEntities(m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')).trim() : ''; }
function parseRss(xml){
  const out = []; const re = /<item\b[\s\S]*?<\/item>/gi; let m;
  while ((m = re.exec(String(xml || '')))) {
    const x = m[0], title = htmlToText(rssTag(x, 'title')), link = rssTag(x, 'link'), guid = rssTag(x, 'guid'), desc = htmlToText(rssTag(x, 'description'));
    if (!title) continue;
    const ctx = (title + ' ' + desc).replace(/\s+/g, ' ');
    const idm = /bidID=(\d+)/i.exec(link || guid);
    const number = numberOf(ctx);
    out.push({ id: idm ? 'bid' + idm[1] : (number ? low(number).replace(/[^a-z0-9]+/g, '') : sha256(guid || link || title).slice(0, 16)), title: title.slice(0, 180), number,
      due: firstDue(desc) || firstDue(ctx), url: link || guid, context: desc.slice(0, 600), status: /\bstatus\s*:?\s*(closed|awarded|cancel+ed)/i.test(desc) ? 'closed' : '' });
  }
  return out;
}
/* Tennessee STREAM "Construction Bid List": one accordion item per project (SBC number - title; table with Project / Designer / Pre-Bid / Bid Opening) */
function parseAccordion(html, base, opt){
  const H = String(html || ''), out = [], parts = H.split(/<div class="accordion-item"/i); opt = opt || {};
  parts.slice(1).forEach(seg => {
    const tm = /<button[^>]*accordion-button[^>]*>([\s\S]*?)<\/button>/i.exec(seg); if (!tm) return;
    const head = htmlToText(tm[1]).replace(/\s+/g, ' ').trim(); if (!head) return;
    const ctx = htmlToText(seg).replace(/\s+/g, ' ').trim().slice(0, 1200);
    if (opt.near && !opt.near.test(ctx)) return;
    const nm = /^(\d{3}\/\d{3}-\d{2}-\d{4})\s*[-–]\s*(.*)$/.exec(head);
    const number = nm ? nm[1] : '', title = (nm ? nm[2] : head).slice(0, 180);
    const bo = /bid opening[\s\S]{0,200}/i.exec(ctx);
    out.push({ id: number ? low(number).replace(/[^a-z0-9]+/g, '') : sha256(head).slice(0, 16), title, number: number ? 'SBC ' + number : '', due: firstDue(bo ? bo[0] : ctx), url: absUrl('#' + encodeURIComponent(number || title.slice(0, 40)), base), context: ctx.slice(0, 600), status: '' });
  });
  return out;
}
/* CivicPlus "Bid Postings" page (Bids.aspx): each bid is a link to bids.aspx?bidID=n with Bid No., Status, Closes */
/* RKAROOM: rkaplanroom.build/projects/public — <a class="row" href=".../projects/<id>/details/<slug>"> … <div class="bid-date">11/18/26 2:00pm</div>
   … <div class="name">Name</div> … <div class="company">GC</div> <div class="location">City, ST</div> <div class="description">…</div></a> */
function parseRka(html, base){
  const H = String(html || ''), out = [], seen = {};
  const re = /<a\b[^>]*class=["'][^"']*\brow\b[^"']*["'][^>]*href=["']([^"']*\/projects\/(\d+)\/details\/[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi; let m;
  const pick = (blk, cls) => { const r = new RegExp('<div[^>]*class=["\'][^"\']*\\b' + cls + '\\b[^"\']*["\'][^>]*>([\\s\\S]*?)<\\/div>', 'i').exec(blk); return r ? htmlToText(r[1].replace(/<svg[\s\S]*?<\/svg>/gi, '')).replace(/\s+/g, ' ').trim() : ''; };
  while ((m = re.exec(H))) {
    const id = m[2], blk = m[3]; if (seen[id]) continue; seen[id] = 1;
    const name = pick(blk, 'name'); if (!name) continue;
    if (/bidding\s+closed/i.test(blk.replace(/<[^>]+>/g, ' '))) continue;
    const bd = pick(blk, 'bid-date'), dm = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(bd);
    const due = dm ? (dm[3].length === 2 ? '20' + dm[3] : dm[3]) + '-' + ('0' + dm[1]).slice(-2) + '-' + ('0' + dm[2]).slice(-2) : '';
    const loc = pick(blk, 'location'), lm = /([^,]+),\s*([A-Z]{2}|Mississippi|Tennessee|Arkansas|Alabama)\s*$/i.exec(loc);
    const ST = { mississippi: 'MS', tennessee: 'TN', arkansas: 'AR', alabama: 'AL' };
    out.push({ id: 'rka' + id, title: name.slice(0, 180), number: '', due: due, url: absUrl(m[1], base), context: (pick(blk, 'description') + ' — ' + loc).slice(0, 600), status: '',
      city: lm ? s(lm[1]).replace(/^the university of mississippi$/i, 'Oxford') : '', state: lm ? (ST[low(lm[2])] || s(lm[2]).toUpperCase()) : '', gc: pick(blk, 'company') });
  }
  return out;
}
function parseCivicBids(html, base){
  const H = String(html || ''), out = [], seen = {};
  const re = /<a\b[^>]*href\s*=\s*["']([^"']*bids\.aspx\?bidID=(\d+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi; let m; const hits = [];
  while ((m = re.exec(H))) hits.push({ href: m[1], id: m[2], text: htmlToText(m[3]).replace(/\s+/g, ' ').trim(), at: m.index, end: re.lastIndex });
  hits.forEach((h, i) => {
    if (seen[h.id] || !h.text || GENERIC.test(h.text)) return; seen[h.id] = 1;
    const next = hits.slice(i + 1).find(x => x.id !== h.id);
    const ctx = htmlToText(H.slice(h.end, next ? next.at : h.end + 2000)).replace(/\s+/g, ' ').trim().slice(0, 800);
    const num = (/bid\s*(?:no\.?|number|#)\s*:?\s*([A-Z0-9][A-Z0-9\-\/.]{2,30})/i.exec(ctx) || [])[1] || '';
    out.push({ id: 'bid' + h.id, title: h.text.slice(0, 180), number: num, due: firstDue(ctx), url: absUrl(h.href, base), context: ctx.slice(0, 600),
      status: /status\s*:?\s*(closed|awarded|cancel+ed)/i.test(ctx) || /\btabulations?\b|\bbid results?\b/i.test(h.text) ? 'closed' : '' });   /* PLANSCAN2: Jonesboro's yearly "Bid Tabulations" posts are not bids */
  });
  return out;
}

/* PLANSCAN2: Apptegy town / school sites (townofarlington.org): the page's content is a JSON string in the page
   (window.clientWorkStateTemp = JSON.parse("…")); each accordion panel (CONTENT_NODE_PANEL) is one solicitation —
   its heading is the title ("… (due Sept. 17, 2026 @ 2pm CST)"), the text inside is the advertisement. */
function parseApptegy(html, base, opt){
  const H = String(html || ''), out = [], seen = {};
  const k = H.indexOf('clientWorkStateTemp'); if (k < 0) return out;
  const i0 = H.indexOf('JSON.parse("', k); if (i0 < 0 || i0 - k > 40) return out;
  let i = i0 + 12, j = i; while (j < H.length && H[j] !== '"') j += H[j] === '\\' ? 2 : 1;
  let o; try { o = JSON.parse(JSON.parse('"' + H.slice(i, j) + '"')); } catch (e) { return out; }
  const page = (o && o.page && o.page.content) || o;
  const htmlOf = x => { let t = ''; (function w(y){ if (!y || typeof y !== 'object') return; if (Array.isArray(y)) { y.forEach(w); return; } if (y.content && typeof y.content.html === 'string') t += y.content.html + ' '; Object.keys(y).forEach(q => w(y[q])); })(x); return t; };
  (function walk(x){
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) { x.forEach(walk); return; }
    if (x.type === 'CONTENT_NODE_PANEL') {
      const head = htmlToText(s(x.properties && x.properties.text)).replace(/\s+/g, ' ').trim(), body = htmlOf(x.nodes);
      const ctx = htmlToText(body).replace(/\s+/g, ' ').trim();
      if (head && (SOLICIT_RE.test(head + ' ' + ctx) || /\bbids?\b/i.test(head + ' ' + ctx))) {
        const title = head.replace(/\s*\((?:bids?\s+)?due\b[^)]*\)\s*$/i, '').trim().slice(0, 180) || head.slice(0, 180);
        const id = 'ap' + sha256(low(title)).slice(0, 14);
        if (!seen[id]) { seen[id] = 1;
          const doc = (/href\s*=\s*["']([^"']+\.(?:pdf|docx?))["']/i.exec(body) || [])[1];
          out.push({ id, title, number: numberOf(ctx), due: firstDue(head) || firstDue(ctx), url: doc ? absUrl(doc, base) : absUrl('#' + encodeURIComponent(title.slice(0, 60)), base),
            context: ctx.slice(0, 600), status: CLOSED_RE.test(head) ? 'closed' : '' }); }
      }
      return;
    }
    Object.keys(x).forEach(q => walk(x[q]));
  })(page);
  if (opt && opt.docLinks) apptegyDocs(page, base).forEach(x => { if (!seen[x.id]) { seen[x.id] = 1; out.push(x); } });   /* OXFORD */
  return out;
}
/* OXFORD: an Apptegy page that lists its bids as plain text (a "Request for Proposals" heading, then a document link under it —
   Lafayette County School District's finance page): each PDF / Word link in a text block counts when its own words, its
   sub-heading or its section heading name a solicitation. Staff names are separate headings and never kept; "questions …"
   sentences, phones and e-mails are dropped from the context. */
function apptegyDocs(page, base){
  const out = [], seen = {}; let section = '', sub = '';
  const clean = t => htmlToText(t).replace(/\S+@\S+/g, ' ').replace(/\(?\b\d{3}\)?[ .-]\d{3}-\d{4}\b/g, ' ').replace(/[^.]*\b(?:questions?|contact|inquiries)\b[^.]*\.?/gi, ' ').replace(/\s+/g, ' ').trim();
  const isBid = t => SOLICIT_RE.test(t) || /\bbids?\b|\bproposals?\b/i.test(t);
  (function walk(x, type){
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) { x.forEach(y => walk(y, type)); return; }
    if (x.type) type = x.type;
    if (x.content && typeof x.content.html === 'string') {
      const h = x.content.html;
      if (type === 'CONTENT_NODE_HEADING') { const txt = htmlToText(h).replace(/\s+/g, ' ').trim(); if (/<h[1-3]\b/i.test(h)) { section = txt; sub = ''; } else sub = txt; }
      else {
        const re = /<a\b[^>]*href\s*=\s*["']([^"']+\.(?:pdf|docx?)(?:\?[^"']*)?)["'][^>]*>([\s\S]*?)<\/a>/gi; let m;
        while ((m = re.exec(h))) {
          const text = htmlToText(m[2]).replace(/\s+/g, ' ').trim(), url = absUrl(m[1], base);
          if (!url || !(isBid(text) || isBid(sub) || isBid(section))) continue;
          const title = (text.length >= 6 && !GENERIC.test(text) ? text : sub || text || section).replace(/\.(pdf|docx?)$/i, '').slice(0, 180);
          const ctx = clean([section, sub, h].filter(x => htmlToText(x).trim()).join(' — ')).slice(0, 600);
          const id = 'ad' + sha256(url.replace(/[#?].*$/, '')).slice(0, 14);
          if (!title || seen[id]) continue; seen[id] = 1;
          out.push({ id, title, number: numberOf(text) || numberOf(ctx), due: firstDue(ctx), url, context: ctx, status: CLOSED_RE.test(text) ? 'closed' : '' });
        }
      }
    }
    Object.keys(x).forEach(q => { if (q !== 'content') walk(x[q], type); });
  })(page);
  return out;
}
/* PLANSCAN2: one card per solicitation, read with a few patterns kept on the source entry (no code from outside):
   split = where each card starts; titleRe = the title (group 1; several tried in order); need = the card must say it is
   a bid (default: a solicitation word or "bid"); numRe / dueRe = where the number / bid date are; drop = parts never kept
   (a buyer's name and phone); postedRe + maxAgeDays = a card posted long ago counts as closed (its posted date is never
   taken for the bid date). Used by the UofM bid openings list, Fayette County's notices and Munford's documents. */
function parseBlocks(html, base, opt){
  opt = opt || {}; const out = [], seen = {};
  const H = String(html || '').replace(/<!--[\s\S]*?-->/g, '');
  if (!opt.split) return out;
  const parts = H.split(opt.split); parts.shift();
  parts.forEach(seg0 => {
    let seg = seg0.slice(seg0.indexOf('>') + 1).split(/<\/main>|<footer\b|<\/article>/i)[0].slice(0, 8000);   /* the card only: not the rest of its opening tag, not the page footer */
    if (opt.drop) seg = seg.replace(opt.drop, ' ');
    let title = '';
    for (const re of [].concat(opt.titleRe || [])) { const m = re.exec(seg); const t = m ? htmlToText(m[1]).replace(/\s+/g, ' ').trim() : ''; if (t.length >= 6 && /[a-z]{3}/i.test(t)) { title = t; break; } }
    if (!title) return;
    const pm = opt.postedRe ? opt.postedRe.exec(seg) : null;
    const ctx = htmlToText(pm ? seg.replace(pm[0], ' ') : seg).replace(/\s+/g, ' ').trim().slice(0, 1200);
    if (!(opt.need ? opt.need.test(title + ' ' + ctx) : (SOLICIT_RE.test(title + ' ' + ctx) || /\bbids?\b/i.test(title + ' ' + ctx)))) return;
    const hrefs = []; seg.replace(/href\s*=\s*["']([^"'#][^"']*)["']/gi, (m, h) => { if (!/^(mailto|tel|javascript):|[?&]filter_/i.test(h)) hrefs.push(h); return m; });
    const doc = hrefs.find(h => /\.(pdf|docx?)(\?|$)/i.test(h)) || hrefs[0];
    const nm = opt.numRe ? opt.numRe.exec(seg) : null;
    const number = nm ? s(nm[1]) : (numberOf(title) || numberOf(ctx));
    const dm = opt.dueRe ? opt.dueRe.exec(seg) : null;
    const due = opt.dueRe ? (dm ? firstDue(htmlToText(dm[1])) : '') : firstDue(ctx);
    const id = number ? low(number).replace(/[^a-z0-9]+/g, '') : sha256(low(title)).slice(0, 16);
    if (seen[id]) return; seen[id] = 1;
    let old = false;
    if (pm && opt.maxAgeDays) { const d = Date.parse(isoDay(pm[1]) + 'T12:00:00'); old = isFinite(d) && d < Date.now() - opt.maxAgeDays * 86400000; }
    out.push({ id, title: title.slice(0, 180), number, due, url: doc ? absUrl(doc, base) : absUrl('#' + encodeURIComponent(number || title.slice(0, 60)), base),
      context: (pm ? 'Posted ' + s(pm[1]) + '. ' : '') + ctx.slice(0, 560), status: old || CLOSED_RE.test(title) ? 'closed' : '' });
  });
  return out;
}
/* a list that says it is empty today is read fine, not "changed" */
const EMPTY_RE = /no open bid postings|there are no (?:open |current |active )?(?:bids|solicitations|opportunities)|no bids returned|sorry,? no content could be found|no projects found|check back soon/i;

/* ── the keyword filter ─────────────────────────────────────────────────────── */
function wordRe(w){ return w.indexOf(' ') >= 0 || /[^a-z0-9]/.test(w) ? new RegExp(w.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'i') : new RegExp('\\b' + w, 'i'); }
function matchWords(text, settings, desc){
  const st = Object.assign({}, DEFAULT_SETTINGS, settings || {});
  const hits = arr(st.keywords).filter(w => w && wordRe(low(w)).test(text));
  const bad = arr(st.exclude).filter(w => w && wordRe(low(w)).test(text));
  /* patch BIDFILTER: the construction gate is ALWAYS on. "All public bids" now means all CONSTRUCTION bids, any trade:
     it lifts the keyword requirement, never the gate (equipment, vehicles, supplies and services are skipped) */
  const g = BF.check(text, desc, Object.assign(BF.optsFrom(st), { maybe: true }));   /* BIDSITES: a public bid that could be building work is kept, marked “check” */
  if (!g.ok) return { ok: false, hits: [], bad: bad.concat(g.hit ? [g.hit] : []), gate: g };
  if (arr(g.env).length) return { ok: true, hits: hits.concat(g.env.filter(w => hits.indexOf(w) < 0)), bad: [], gate: g };   /* patch LEADBOTH: an abatement / mold bid is always kept (any keyword list) */
  if (st.allBids) return { ok: true, hits: hits.length ? hits : [g.hit || 'construction'], bad: [], gate: g };
  return { ok: hits.length > 0, hits, bad: [], gate: g };
}
function expired(due){ if (!due) return false; const d = Date.parse(s(due).slice(0, 10) + 'T23:59:59'); return isFinite(d) && d < Date.now() - 86400000; }

function signUp(src){ return s(src.how) || 'ask ' + (s(src.owner) || s(src.name)) + ' to e-mail its bid notices to leads@grayco-cs.com.'; }   /* LEADSTEP */

/* a listing → a lead-inbox record (only what the page says) */
/* a name of one word ("ADA RFQ") says nothing, and it would join every other job of that town: the place's name goes in front */
function fullTitle(src, t){ const w = low(t).split(/[^a-z0-9]+/).filter(x => x && !/^(rfp|rfq|rfb|ifb|itb|bids?|the|for|of|and|\d+)$/.test(x)); return w.length < 2 && src.label && low(t).indexOf(low(src.label)) < 0 ? src.label + ': ' + t : t; }
function toRecord(src, it, hits){
  let host = ''; try { host = new URL(it.url).hostname; } catch (e) {}
  return {
    id: itemId('watch|' + src.id + '|' + it.id), title: fullTitle(src, it.title), source: src.label, sourceKind: 'public_bid', sourceRef: src.name, type: src.type || 'government',
    owner: (src.companyIs === 'owner' ? it.gc : '') || it.owner || src.owner || '', gc: src.companyIs ? '' : (it.gc || ''),   /* PLANSCAN: 'designer' = the architect / engineer, neither */ address: '', city: it.city || src.city || '', state: it.state || src.state || '', zip: '', bidDue: it.due || '', preBid: it.preBid || '', trades: [], scope: it.context ? it.context.slice(0, 300) : '',
    bidNumber: it.number || '', contact: { name: '', email: '', phone: '' }, estValue: null,
    plansLinks: it.url ? [{ url: it.url, label: 'Solicitation & documents (' + src.label + ')', board: 'Government', host }] : [],
    files: [], emails: [], emailIds: [], watchKeys: ['w:' + src.id + ':' + it.id], notes: ['Found on ' + src.name + '. Matched: ' + hits.join(', ') + '.'].concat(hits.length === 1 && hits[0] === 'check' ? ['Check: the page does not say clearly that this is building work.'] : []).concat(it.dueSlip ? [it.dueSlip] : []).concat(src.companyIs === 'designer' && it.gc ? ['Designer: ' + s(it.gc).replace(/\.$/, '') + '.'] : []),
    matchWords: hits, origin: 'watch', addendum: 0
  };
}

/* ── BuildingConnected (optional; read only) ────────────────────────────────── */
function bcReady(){ return !!(env('BC_CLIENT_ID') && env('BC_CLIENT_SECRET') && env('BC_REFRESH_TOKEN')); }
function bcKey(){ return crypto.createHash('sha256').update('gc-bc:' + env('BC_CLIENT_SECRET')).digest(); }
function seal(txt){ const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', bcKey(), iv); const enc = Buffer.concat([c.update(txt, 'utf8'), c.final()]); return [iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join('.'); }
function unseal(v){ try { const [iv, tag, enc] = s(v).split('.').map(x => Buffer.from(x, 'base64')); const d = crypto.createDecipheriv('aes-256-gcm', bcKey(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(enc), d.final()]).toString('utf8'); } catch (e) { return ''; } }
async function adminKv(key, value){
  try {
    if (value === undefined) { const r = await sb('gc_admin_kv?select=value&key=eq.' + encodeURIComponent(key)); if (!r.ok) return null; const rows = await r.json(); return rows && rows[0] ? rows[0].value : null; }
    const r = await sb('gc_admin_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key, value, updated_at: nowIso() }) });
    return r.ok;
  } catch (e) { return null; }
}
async function bcToken(fetchImpl){
  const f = fetchImpl || fetch;
  const saved = await adminKv('srv_bc_oauth');
  const refresh = (saved && saved.sealed && unseal(saved.sealed)) || env('BC_REFRESH_TOKEN');
  const basic = Buffer.from(env('BC_CLIENT_ID') + ':' + env('BC_CLIENT_SECRET')).toString('base64');
  const r = await f('https://developer.api.autodesk.com/authentication/v2/token', { method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + basic, Accept: 'application/json' },
    body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(refresh) + '&scope=data%3Aread' });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || !j.access_token) return { ok: false, why: 'Autodesk sign-in refused (' + r.status + ') — make a new BC_REFRESH_TOKEN (docs/LEAD-INBOX.md)' };
  /* Autodesk hands out a new refresh token each time: keep it, sealed with the client secret */
  if (j.refresh_token) await adminKv('srv_bc_oauth', { sealed: seal(j.refresh_token), at: nowIso() });
  return { ok: true, token: j.access_token };
}
function bcRecord(o){
  const loc = o.location || o.address || {}, client = o.client || {}, comp = client.company || {}, lead = client.lead || client.contact || {};
  const due = s(o.dueAt || o.bidDueAt || o.bidsDueAt || o.dueDate);
  const id = s(o.id);
  return {
    id: itemId('bc|' + id), title: s(o.name || o.projectName || o.title) || 'BuildingConnected opportunity', source: 'BuildingConnected', sourceKind: 'invitation', sourceRef: 'BuildingConnected API',
    type: /insurance|claim/i.test(s(o.name) + ' ' + s(o.description)) ? 'insurance' : 'commercial',
    owner: s(o.ownerName), gc: s(comp.name || client.companyName), address: s(loc.streetName || loc.street || loc.address1 || loc.complete), city: s(loc.city), state: s(loc.state || loc.stateCode).slice(0, 2).toUpperCase(), zip: s(loc.zip || loc.zipCode || loc.postalCode),
    bidDue: due ? (due.length > 10 ? new Date(due).toLocaleString('sv-SE', { timeZone: 'America/Chicago' }).slice(0, 16).replace(' ', 'T') : due) : '',
    preBid: '', trades: [s(o.tradeName || o.trade)].filter(Boolean), scope: s(o.description).slice(0, 600), bidNumber: s(o.number || o.projectNumber),
    contact: { name: s(lead.name || [lead.firstName, lead.lastName].filter(Boolean).join(' ')), email: low(lead.email), phone: s(lead.phoneNumber || lead.phone) }, estValue: o.projectSize != null && isFinite(o.projectSize) ? +o.projectSize : null,
    plansLinks: id ? [{ url: 'https://app.buildingconnected.com/opportunities/' + encodeURIComponent(id) + '/info', label: 'Open on BuildingConnected', board: 'BuildingConnected', host: 'app.buildingconnected.com' }] : [],
    files: [], emails: [], emailIds: [], watchKeys: ['bc:' + id], notes: ['From the BuildingConnected Bid Board (API).'], origin: 'api', addendum: 0, bcId: id
  };
}
async function bcRun(state, fetchImpl){
  const f = fetchImpl || fetch;
  const tok = await bcToken(f); if (!tok.ok) return { ok: false, why: tok.why, records: [] };
  const since = s(state && state.since) || new Date(Date.now() - 30 * 86400000).toISOString();
  let url = 'https://developer.api.autodesk.com/construction/buildingconnected/v2/opportunities?limit=100&filter%5BupdatedAt%5D=' + encodeURIComponent(since + '..');
  const records = []; let pages = 0;
  while (url && pages++ < 10) {
    const r = await f(url, { headers: { Authorization: 'Bearer ' + tok.token, Accept: 'application/json', 'User-Agent': UA } });
    if (!r.ok) return { ok: false, why: 'BuildingConnected answered ' + r.status + (r.status === 403 ? ' (needs a Bid Board Pro subscription and API access for the account)' : ''), records };
    const j = await r.json().catch(() => null);
    arr(j && (j.results || j.data)).forEach(o => { if (!o || o.isArchived || /declined|lost|won/i.test(s(o.outcome && (o.outcome.state || o.outcome)))) return; records.push(bcRecord(o)); });
    url = s(j && j.pagination && j.pagination.nextUrl);
    if (url && !/^https:/.test(url)) url = 'https://developer.api.autodesk.com' + url;
  }
  return { ok: true, records, since: nowIso() };
}

/* ── patch BW: bid boards an admin adds in the CRM (Leads → Lead Inbox ⚙ → 🔎 Bid boards) ───────────
   Kept in the lead-inbox settings (the service-only store) as settings.custom = [{ id, name, label, url, kind,
   pattern, anyRow, city, state, how, on }]. Only the generic adapters read them (a "links" page or an RSS feed) — never code. */
function urlOk(u){
  let x; try { x = new URL(s(u)); } catch (e) { return false; }
  if (x.protocol !== 'https:' || x.username || x.password || (x.port && x.port !== '443')) return false;
  const h = low(x.hostname);
  if (!h || h === 'localhost' || /\.(local|internal|localhost|lan|home|corp)$/.test(h) || !/\./.test(h)) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.indexOf(':') >= 0 || /^\[/.test(h)) return false;   /* no bare IP addresses */
  if (/(^|\.)netlify\.(app|com)$|(^|\.)supabase\.co$|(^|\.)grayco-cs\.com$/.test(h)) return false;   /* never our own services */
  return true;
}
function safeRe(p){
  p = s(p); if (!p) return null;
  if (p.length > 120 || /\([^)]*[+*][^)]*\)\s*[+*{]/.test(p)) return null;   /* no nested repeats */
  try { return new RegExp(p.replace(/^\/|\/[a-z]*$/g, ''), 'i'); } catch (e) { return null; }
}
function cleanCustom(x, old){
  x = x || {}; old = old || {};
  const kind = /^(links|rss|email)$/.test(s(x.kind)) ? s(x.kind) : 'links';
  const name = s(x.name).replace(/\s+/g, ' ').slice(0, 100);
  if (!name) return { err: 'Give the bid board a name (the agency).' };
  const url = s(x.url).slice(0, 400);
  if (kind !== 'email' && !urlOk(url)) return { err: 'The address must be a public https:// web page (not a log-in page, an IP address or one of our own sites).' };
  if (kind === 'email' && url && !urlOk(url)) return { err: 'The sign-up page must be an https:// address.' };
  if (kind === 'links' && s(x.pattern) && !safeRe(x.pattern)) return { err: 'The link pattern is not a simple pattern — leave it empty or use plain words like /bid/ or Bids.aspx.' };
  const st = s(x.state).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
  const id = /^c-[a-f0-9]{8}$/.test(s(old.id)) ? s(old.id) : 'c-' + crypto.randomBytes(4).toString('hex');
  return { src: { id, name, label: s(x.label).slice(0, 40) || name.slice(0, 40), url, kind, pattern: kind === 'links' ? s(x.pattern).slice(0, 120) : '', anyRow: kind === 'links' && !!x.anyRow,
    city: s(x.city).slice(0, 60), state: st, how: s(x.how).slice(0, 400), on: x.on !== false, addedBy: s(old.addedBy || x.addedBy).slice(0, 120), addedAt: s(old.addedAt) || nowIso(), updatedAt: nowIso() } };
}
function customSources(settings){
  return arr(settings && settings.custom).filter(c => c && c.id && c.name).map(c => ({
    id: c.id, name: c.name, label: c.label || c.name, owner: c.name, city: c.city || '', state: c.state || '', url: c.url, custom: true, on: c.on !== false,
    auto: c.kind === 'links' || c.kind === 'rss', kind: c.kind === 'rss' ? 'rss' : (c.kind === 'email' ? 'email' : 'links'),
    hrefRe: c.kind === 'links' ? safeRe(c.pattern) : null, anyRow: !!c.anyRow,
    how: c.how || (c.kind === 'email' ? 'Register with ' + c.name + (c.url ? ' (' + c.url + ')' : '') + ' for bid notices; notification e-mail leads@grayco-cs.com.' : '') }));
}
/* "Test read": one look now, nothing stored — what the watcher WOULD find on that page */
async function testRead(b, opts){
  opts = opts || {}; const f = opts.fetchImpl;
  const c = cleanCustom(Object.assign({}, b, { name: s(b && b.name) || 'Test' }));
  if (c.err) return { ok: false, why: c.err };
  const src = customSources({ custom: [c.src] })[0];
  if (!src.auto) return { ok: false, why: 'E-mail-alert boards are not read — nothing to test.' };
  const u = new URL(src.url);
  const rb = await get(u.origin + '/robots.txt', {}, f, true);
  if (!robotsAllows(rb.status === 200 ? rb.text : '', u.pathname + u.search)) return { ok: false, robots: false, why: 'This site\'s robots.txt asks robots not to read that page. Choose "E-mail alerts only" and sign up there instead.' };
  const page = await get(src.url, {}, f);
  if (page.status !== 200) return { ok: false, robots: true, http: page.status, why: page.why || ('The site answered ' + page.status + (page.status === 401 || page.status === 403 ? ' — it needs a log-in. Choose "E-mail alerts only".' : '.')) };
  if (/<input[^>]+type=["']?password/i.test(page.text) && (page.text.match(/<a\b/gi) || []).length < 15) return { ok: false, robots: true, http: 200, why: 'That page is a log-in page. Choose "E-mail alerts only".' };
  const items = src.kind === 'rss' ? parseRss(page.text) : parseLinks(page.text, src.url, { hrefRe: src.hrefRe, anyRow: src.anyRow, docs: src.docs });
  const settings = Object.assign({}, DEFAULT_SETTINGS, opts.settings || {});
  const out = items.slice(0, 40).map(it => { const mw = matchWords(it.title, settings, it.context); return { title: it.title, number: it.number, due: it.due, url: it.url, closed: it.status === 'closed' || expired(it.due), matched: mw.ok, words: mw.hits.slice(0, 4) }; });
  return { ok: true, http: 200, robots: true, parsed: items.length, matched: out.filter(x => x.matched && !x.closed).length, items: out,
    why: items.length ? '' : 'The page was read but no bids were recognised on it. Try the page that lists the bids itself, a link pattern, or "every row with a PDF and a date".' };
}

/* ── patch BW: SAM.gov (federal) — the official public API with a free api.data.gov key (env SAM_API_KEY) ─────
   Once a day (Central): solicitations / presolicitations posted since the last look whose place of performance is in
   the chosen states and whose NAICS is one of ours. One call per state (a key with no SAM.gov role gets about 10 calls
   a day). The key is never stored, logged or shown. */
/* the key: entered in the CRM (🔎 Bid boards, admins) and kept sealed in the service-only gc_admin_kv, else env SAM_API_KEY */
function samSealKey(){ return crypto.createHash('sha256').update('gc-sam:' + (env('SUPABASE_SERVICE_ROLE_KEY') || env('SUPABASE_SERVICE_KEY'))).digest(); }
function samSeal(txt){ const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', samSealKey(), iv); const enc = Buffer.concat([c.update(txt, 'utf8'), c.final()]); return [iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join('.'); }
function samUnseal(v){ try { const [iv, tag, enc] = s(v).split('.').map(x => Buffer.from(x, 'base64')); const d = crypto.createDecipheriv('aes-256-gcm', samSealKey(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(enc), d.final()]).toString('utf8'); } catch (e) { return ''; } }
async function samKey(){
  const st = await adminKv('srv_sam_key');
  const k = st && st.sealed ? samUnseal(st.sealed) : '';
  if (k) return { key: k, from: 'crm', last4: k.slice(-4), at: s(st.at), by: s(st.by) };
  if (env('SAM_API_KEY')) return { key: env('SAM_API_KEY'), from: 'env', last4: env('SAM_API_KEY').slice(-4) };
  return { key: '', from: '', last4: '' };
}
async function samKeySet(key, by){
  key = s(key);
  if (!key) return adminKv('srv_sam_key', { sealed: '', last4: '', at: nowIso(), by: s(by) });
  if (!/^[A-Za-z0-9_\-]{20,80}$/.test(key)) return false;
  return adminKv('srv_sam_key', { sealed: samSeal(key), last4: key.slice(-4), at: nowIso(), by: s(by) });
}
/* "Test": one small call with the key, nothing kept */
async function samTest(key, opts){
  opts = opts || {}; const f = opts.fetchImpl || fetch;
  key = s(key) || (await samKey()).key; if (!key) return { ok: false, why: 'No SAM.gov key yet.' };
  const q = 'https://api.sam.gov/opportunities/v2/search?limit=1&postedFrom=' + encodeURIComponent(mdy(chiDay((opts.now || Date.now()) - 7 * 86400000))) + '&postedTo=' + encodeURIComponent(mdy(chiDay(opts.now))) + '&state=TN';
  try {
    const r = await f(q + '&api_key=' + encodeURIComponent(key), { headers: { Accept: 'application/json', 'User-Agent': UA } }); const j = await r.json().catch(() => null);
    if (r.ok) return { ok: true, total: (j && j.totalRecords) || 0 };
    return { ok: false, why: r.status === 401 || r.status === 403 ? 'SAM.gov refused this key.' : r.status === 429 ? 'SAM.gov says today\'s limit is used up (the key itself may be fine).' : 'SAM.gov answered ' + r.status + '.' };
  } catch (e) { return { ok: false, why: 'SAM.gov could not be reached.' }; }
}
const SAM_DEFAULT = { on: true, states: ['TN', 'MS', 'AR'], naics: ['236', '237', '238', '562910'] };   /* patch BW2: all construction NAICS 236xxx-238xxx */
function samSettings(settings){
  const x = Object.assign({}, SAM_DEFAULT, (settings && settings.sam) || {});
  x.states = arr(x.states).map(v => s(v).toUpperCase()).filter(v => /^[A-Z]{2}$/.test(v)).slice(0, 6);
  x.naics = arr(x.naics).map(v => s(v).replace(/\D/g, '')).filter(v => /^\d{2,6}$/.test(v)).slice(0, 20);
  if (!x.states.length) x.states = SAM_DEFAULT.states.slice(); if (!x.naics.length) x.naics = SAM_DEFAULT.naics.slice();
  return x;
}
function chiDay(t){ return new Date(t || Date.now()).toLocaleString('sv-SE', { timeZone: 'America/Chicago' }).slice(0, 10); }
function mdy(day){ const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day); return m ? m[2] + '/' + m[3] + '/' + m[1] : ''; }
function samDue(v){ v = s(v); if (!v) return ''; const t = Date.parse(v); if (!isFinite(t)) return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : ''; return new Date(t).toLocaleString('sv-SE', { timeZone: 'America/Chicago' }).slice(0, 16).replace(' ', 'T'); }
const SAM_TYPES = /^(solicitation|combined synopsis\/solicitation|presolicitation)$/i;
function samRecord(o){
  const pop = o.placeOfPerformance || {}, city = s(pop.city && pop.city.name), st = s(pop.state && pop.state.code).toUpperCase().slice(0, 2);
  const id = s(o.noticeId), agency = s(o.fullParentPathName).split('.').map(x => s(x)).filter(Boolean);
  const link = /^https:\/\/sam\.gov\//.test(s(o.uiLink)) ? s(o.uiLink) : (id ? 'https://sam.gov/opp/' + encodeURIComponent(id) + '/view' : '');
  const what = [s(o.type), o.naicsCode ? 'NAICS ' + s(o.naicsCode) : '', s(o.typeOfSetAsideDescription) ? 'Set-aside: ' + s(o.typeOfSetAsideDescription) : ''].filter(Boolean);
  return {
    id: itemId('sam|' + id), title: s(o.title).slice(0, 200) || 'Federal opportunity', source: 'SAM.gov (federal)', sourceKind: 'public_bid', sourceRef: 'SAM.gov — federal contract opportunities', type: 'government',
    owner: agency.slice(-1)[0] || 'U.S. government', gc: '', address: '', city, state: st, zip: s(pop.zip).slice(0, 10), bidDue: samDue(o.responseDeadLine), preBid: '', trades: [],
    scope: what.concat(agency.length ? [agency.join(' › ')] : []).join(' · ').slice(0, 300),
    bidNumber: s(o.solicitationNumber), contact: { name: '', email: '', phone: '' }, estValue: null,
    plansLinks: link ? [{ url: link, label: 'Notice & documents (SAM.gov)', board: 'Government', host: 'sam.gov' }] : [],
    files: [], emails: [], emailIds: [], watchKeys: ['w:sam-gov:' + id], notes: ['Found on SAM.gov (federal). ' + what.join(' · ') + '.'],
    matchWords: o.naicsCode ? ['NAICS ' + s(o.naicsCode)] : [], origin: 'watch', addendum: 0, samId: id
  };
}
async function samRun(settings, prev, opts){
  opts = opts || {}; const f = opts.fetchImpl || fetch, key = opts.key || env('SAM_API_KEY');
  const cfg = samSettings(settings), today = chiDay(opts.now), out = { ok: true, records: [], parsed: 0, why: '', day: today, calls: 0 };
  const from = /^\d{4}-\d{2}-\d{2}$/.test(s(prev && prev.lastDay)) ? s(prev.lastDay) : chiDay((opts.now || Date.now()) - 14 * 86400000);
  const st = Object.assign({}, DEFAULT_SETTINGS, settings || {}), seenId = {};
  for (const state of cfg.states) {
    const q = 'https://api.sam.gov/opportunities/v2/search?limit=1000&postedFrom=' + encodeURIComponent(mdy(from)) + '&postedTo=' + encodeURIComponent(mdy(today)) + '&state=' + state;
    let r, j = null;
    try { out.calls++; r = await f(q + '&api_key=' + encodeURIComponent(key), { headers: { Accept: 'application/json', 'User-Agent': UA } }); j = await r.json().catch(() => null); }
    catch (e) { out.ok = false; out.why = 'SAM.gov could not be reached'; break; }
    if (!r.ok) { out.ok = false; out.why = r.status === 401 || r.status === 403 ? 'SAM.gov refused the key — check SAM_API_KEY on Netlify' : r.status === 429 ? 'SAM.gov daily limit reached — it tries again tomorrow' : 'SAM.gov answered ' + r.status; break; }
    arr(j && j.opportunitiesData).forEach(o => {
      out.parsed++;
      if (!o || !s(o.noticeId) || seenId[o.noticeId] || low(o.active) === 'no' || !SAM_TYPES.test(s(o.type))) return;
      const n = s(o.naicsCode).replace(/\D/g, ''); if (!cfg.naics.some(w => n.indexOf(w) === 0)) return;
      if (!BF.check(s(o.title), 'NAICS ' + n, BF.optsFrom(st)).ok) return;   /* patch BIDFILTER: the construction gate (replaces the bare exclude list) */
      const rec = samRecord(o); if (expired(rec.bidDue)) return;
      seenId[o.noticeId] = 1; out.records.push(EW.tag(rec, s(o.title) + (n.indexOf('562910') === 0 ? ' environmental remediation' : '')));   /* patch LEADBOTH: ☢️ tag (NAICS 562910 = remediation) */
    });
  }
  return out;
}

/* ── one run ───────────────────────────────────────────────────────────────── */
async function runAll(opts){
  opts = opts || {};
  const t0 = Date.now(), budget = opts.budgetMs || 8 * 60000, f = opts.fetchImpl;
  const settings = Object.assign({}, DEFAULT_SETTINGS, (await kvGet(KV_SET)) || {});
  const seen = (await kvGet(KV_SEEN)) || {}, status = (await kvGet(KV_STATUS)) || {};
  status.sources = status.sources || {};
  const robots = {}, records = [], summary = [], look = lookOf(settings); let relooked = false;
  const inInbox = {}; arr(await kvGet(KV)).forEach(x => arr(x && x.watchKeys).forEach(k => { inInbox[k] = x.status === 'dismissed' ? 'aside' : 'open'; }));   /* LEADSCAN: a second look never touches a lead that is already there */
  const quiet = new Set(), late = new Set(), today = chiDay(opts.now);   /* LEADSTEP: open bids seen on an earlier look that are in no lead: they come in quietly */
  const list = SOURCES.filter(x => x.auto).concat(customSources(settings).filter(x => x.auto)).filter(x => !opts.only || x.id === opts.only);   /* patch BW: + the admins' own boards */
  SOURCES.forEach(x => { if (!x.auto && status.sources[x.id]) status.sources[x.id].off = true; });   /* LEADSTEP: a site that is by e-mail now is not counted as read */
  const hostChain = {};   /* one request at a time per site, with a pause */
  const one = async (src0) => {
    if (Date.now() - t0 > budget) { summary.push({ id: src0.id, skipped: 'out of time this run' }); return; }
    const cfg = (settings.sources || {})[src0.id] || {};
    const prev = status.sources[src0.id] || {};
    if (cfg.on === false || src0.on === false) { status.sources[src0.id] = Object.assign({}, prev, { off: true }); return; }
    const slowMs = budget >= 60000 ? src0.slowMs : 0;   /* the short look (cut off after 30 s) never waits for a slow page */
    const src = Object.assign({}, src0, src0.urlFor ? { url: src0.urlFor(today) } : {}, cfg.url && !src0.custom && !src0.urlFor ? { url: cfg.url } : {});
    const calm = (!!src.rev && prev.rev !== src.rev) || lookNew(prev);   /* BIDSITES: the first look at a new page comes in quietly · SCANLIVE: so does the first look of a new version */
    if (src.custom && !urlOk(src.url)) { status.sources[src.id] = { at: nowIso(), url: src.url, http: 0, parsed: 0, matched: 0, added: 0, why: 'not a public https address — edit it in 🔎 Bid boards' }; return; }
    const st = { at: nowIso(), url: src.url, http: 0, parsed: 0, matched: 0, added: 0, why: '', ok: false, unverified: !!src.unverified };
    let host = ''; try { host = src.kind === 'rka' ? 'plan rooms' : new URL(src.url).host; } catch (e) {}
    const prevLink = hostChain[host] || Promise.resolve();
    let release; hostChain[host] = new Promise(r => { release = r; });
    await prevLink;
    try {
      const u = new URL(src.url);
      if (robots[u.host] === undefined) { const rb = await get(u.origin + '/robots.txt', {}, f, true); robots[u.host] = rb.status === 200 ? rb.text : ''; }
      if (!robotsAllows(robots[u.host], u.pathname + u.search)) { st.why = 'robots.txt asks robots not to read this page — use its e-mail alerts'; return; }
      const relook = prev.look !== look || calm; if (relook && !calm) relooked = true;   /* LEADSCAN */
      const slow = src.kind === 'rka', rest = () => new Promise(r => setTimeout(r, opts.pauseMs != null ? opts.pauseMs : ROOM_PAUSE_MS));
      if (slow) await rest();   /* LEADSCAN: a plan room refuses (403) a page asked for right after its robots.txt */
      const cond = {}; if (!relook && !src.also && src.kind !== 'ardba' && prev.etag && prev.url === src.url) cond['If-None-Match'] = prev.etag; if (!relook && !src.also && src.kind !== 'ardba' && prev.lastModified && prev.url === src.url) cond['If-Modified-Since'] = prev.lastModified;
      let page = await get(src.url, cond, f, slow, slowMs);
      if (slowMs && !page.robots && (!page.status || page.status >= 500)) { await new Promise(r => setTimeout(r, opts.pauseMs != null ? opts.pauseMs : 15000)); page = await get(src.url, cond, f, slow, slowMs); }   /* BIDSITES: the newspaper's site is slow in the morning: once more, a little later */
      for (let n = 0; slow && n < 2 && page.status === 403; n++) { await rest(); await rest(); page = await get(src.url, cond, f, true); }   /* refused for being quick: wait, then ask again, twice at most */
      let items = [];
      st.http = page.status;
      if (page.status === 304) { st.why = 'no change since the last look'; st.parsed = prev.parsed || 0; ['over', 'skipped', 'tooFar', 'aside'].forEach(k => { if (prev[k]) st[k] = prev[k]; }); st.known = (prev.known || 0) + (prev.matched || 0); st.etag = prev.etag; st.lastModified = prev.lastModified; st.ok = true; }
      else if (page.status === 200 && page.text.length < 60000 && WALL_RE.test(page.text)) { st.need = 'signup'; st.why = 'the site now asks for proof that a person is looking, so it can not be read here. This site needs an e-mail sign-up: ' + signUp(src); }   /* LEADSTEP */
      else if (page.status === 200) {
        items = readPage(src, page.text, src.url);
        if (src.kind === 'ardba') { await new Promise(r => setTimeout(r, opts.pauseMs != null ? opts.pauseMs : 10000)); const all = await arDbaMore(page.text, src.url, f); if (Array.isArray(all)) items = all; else st.why = 'only the oldest lines of its list could be read' + (all === 'paused' ? ': the rest is read by itself once data-entry mode ends. Until then open the page to see its new bids' : ' today'); }   /* LEADSTEP */
        if (src.also) for (const u2 of src.also(today, calm)) { if (Date.now() - t0 > budget * 0.6) { st.why = 'the older pages are read tomorrow (out of time today)'; st.cut = true; break; } await new Promise(r => setTimeout(r, opts.pauseMs != null ? opts.pauseMs : src.alsoPauseMs || PAUSE_MS)); const p2 = await get(u2, {}, f, false, slowMs); if (p2.status !== 200) { st.why = src.urlFor ? 'last week\'s page could not be read today' : 'next month\'s list could not be read today'; continue; } const have = {}; items.forEach(x => { have[x.id] = 1; }); readPage(src, p2.text, src.url).forEach(x => { if (!have[x.id]) { have[x.id] = 1; items.push(x); } }); }   /* LEADSTEP */
        /* LEADSCAN: a plan room's open jobs on more than one page → the next pages too (a pause between, never more than src.pages) */
        if (src.pages > 1) {
          const last = Math.min(src.pages, +(/Page\s+1\s+of\s+(\d+)/i.exec(htmlToText(page.text)) || [])[1] || 1), have = {}; items.forEach(x => { have[x.id] = 1; });
          for (let n = 2; n <= last && Date.now() - t0 < budget; n++) {
            await rest();
            const nu = new URL(src.url); nu.searchParams.set('page', String(n));
            const pn = await get(nu.toString(), {}, f, true); if (pn.status !== 200) break;
            const more = readPage(src, pn.text, src.url).filter(x => !have[x.id]); if (!more.length) break;
            more.forEach(x => { have[x.id] = 1; items.push(x); });
          }
        }
        if (src.kind === 'civic' && !items.length) items = parseLinks(page.text, src.url, {});
        /*RSSPAGES*/ if (src.kind === 'rss' && src.html && items.length && !items.some(i => /bid/i.test(s(i.url) + ' ' + s(i.link)))) items = [];   /* the feed now lists the county's web pages, not bids (DeSoto 11/2026): read the Bids page instead */   /* a CivicPlus page laid out differently */
        if (!items.length && src.kind === 'rss' && src.html) {   /* feed empty or switched off: the listing page */
          await new Promise(r => setTimeout(r, opts.pauseMs != null ? opts.pauseMs : PAUSE_MS));
          const p2 = await get(src.html, {}, f); if (p2.status === 200) items = parseCivicBids(p2.text, src.html);
        }
        st.etag = page.etag; st.lastModified = page.lastModified;
        st.parsed = items.length; st.ok = true;
        if (!items.length && src.moved && src.moved.re.test(page.text)) st.need = 'signup';   /* LEADSTEP */
        if (!items.length) st.why = src.moved && src.moved.re.test(page.text) ? src.moved.why : EMPTY_RE.test(htmlToText(page.text)) || (src.emptyRe && src.emptyRe.test(htmlToText(page.text))) ? 'no open bids posted right now' : 'the page was read but no solicitations were found on it — it may have changed (check the link)';   /* PLANSCAN2 */
      } else {
        /* LEADSTEP: a refusal that lasts (or a "prove you are a person" page) says what to do; one bad answer on a site that worked this week does not */
        const refused = page.status === 401 || page.status === 403, wall = WALL_RE.test(page.text || ''), lasts = !prev.okAt || Date.parse(prev.okAt) < Date.now() - 3 * 86400000;
        if (src.down || (refused && (wall || lasts))) st.need = 'signup';
        st.why = src.down || (st.need ? 'the site refuses automatic readers (' + page.status + '). This site needs an e-mail sign-up: ' + signUp(src) : page.why || ('the site answered ' + page.status + (refused ? ' today; it is tried again tomorrow' : '')));
      }
      const mine = seen[src.id] = seen[src.id] || {};
      const from0 = records.length;   /* BARGEROOM */
      const n1 = k => { st[k] = (st[k] || 0) + 1; };
      items.map(it => it.status === 'closed' ? it : yearSlip(it)).forEach(it => {
        /* LEADSCAN: remembered only once it became a lead (or is over): a bid the filter threw out is looked at again, not forgotten for good */
        const over = it.status === 'closed' || expired(it.due), mw = over ? null : matchWords(it.title, settings, it.context), was = s(mine[it.id]);
        if (it.status === 'far') { n1('tooFar'); return; }   /* BIDSITES: a state list's jobs at the other end of the state */
        if (over) { n1('over'); mine[it.id] = was || nowIso().slice(0, 10); return; }
        if (!mw.ok) { n1('skipped'); if (relook) delete mine[it.id]; return; }
        /* LEADSTEP: what counts is whether it IS a lead, not whether it was seen: "seen" alone lost bids for good (a run cut off, a bid that
           was over and then got a later date). Too far away stays out until the miles change (a second look). */
        const there = inInbox['w:' + src.id + ':' + it.id];
        if (there) { n1(there === 'aside' ? 'aside' : 'known'); mine[it.id] = was || nowIso().slice(0, 10); return; }
        if (!relook && / far$/.test(was)) { n1('tooFar'); return; }
        mine[it.id] = was.slice(0, 10) || nowIso().slice(0, 10);
        st.matched++;
        const rec = EW.tag(toRecord(src, it, mw.hits), [it.title, it.context].join(' '));   /* patch LEADBOTH: ☢️ tag */
        records.push(rec); if (was) late.add(rec); if (calm) quiet.add(rec);
      });
      /* BARGEROOM: only the jobs within range (300 mi of Memphis + the Atlanta area) */
      if (src.radius && records.length > from0) {
        const got = records.splice(from0);
        try { const g = { leads: [], dropped: [] }, rg = require('./bid-inbox.js')._test.radiusGate; for (let i = 0; i < got.length; i += 20) { const o = await rg(got.slice(i, i + 20).map(r => ({ city: r.city, state: r.state, project_name: r.title, _r: r })), settings); g.leads.push(...o.leads); g.dropped.push(...o.dropped); }
          const near = new Set(g.leads.map(l => l._r)); got.forEach(r => { if (!near.has(r)) { const k = r.watchKeys[0].slice(('w:' + src.id + ':').length); mine[k] = s(mine[k]).slice(0, 10) + ' far'; } });   /* LEADSTEP */
          g.leads.forEach(l => records.push(l._r)); st.tooFar = (st.tooFar || 0) + g.dropped.length; st.matched -= g.dropped.length; if (g.dropped.length) st.why = (st.why ? st.why + ' · ' : '') + g.dropped.length + ' too far away (' + g.dropped.map(d => d.where + ' ' + d.miles + ' mi').slice(0, 3).join(', ') + ')'; }
        catch (e) { got.forEach(r => records.push(r)); }
      }
    } catch (e) { st.why = 'could not read: ' + s(e && e.message); }
    finally {
      /* LEADSCAN: since when this page gives nothing it should (an honest "no open bids" is fine) — counted in the morning check */
      st.look = st.ok ? look : prev.look || ''; if (src.rev || prev.rev) st.rev = st.ok && !st.cut ? src.rev || '' : prev.rev || '';
      const fine = st.ok && (st.parsed > 0 || /^no open bids|^no change/.test(st.why)); st.okAt = fine ? st.at : prev.okAt || ''; st.badSince = fine ? '' : prev.badSince || st.at;
      status.sources[src.id] = st; summary.push({ id: src.id, http: st.http, parsed: st.parsed, matched: st.matched, why: st.why });
      setTimeout(release, opts.pauseMs != null ? opts.pauseMs : src.kind === 'rka' ? ROOM_PAUSE_MS : PAUSE_MS);
    }
  };
  /* limited concurrency: one failing source never stops the others (each has its own try/catch) */
  let nextIdx = 0;
  await Promise.all(Array.from({ length: Math.min(opts.concurrency || CONCURRENCY, list.length) }, async () => {
    while (nextIdx < list.length) { const src0 = list[nextIdx++]; try { await one(src0); } catch (e) { summary.push({ id: src0.id, why: 'error: ' + s(e && e.message) }); } }
  }));
  /* patch BW: SAM.gov once a day (Central), or now when asked for by name; the key from the CRM, else env SAM_API_KEY */
  const samK = (!opts.only || opts.only === 'sam-gov') ? await samKey().catch(() => ({ key: '' })) : { key: '' };
  if (samK.key && samSettings(settings).on !== false) {
    const ps = status.sources['sam-gov'] || {};
    if (opts.only === 'sam-gov' || ps.day !== chiDay(opts.now)) {
      const out = await samRun(settings, ps, { fetchImpl: f, now: opts.now, key: samK.key }).catch(e => ({ ok: false, why: s(e && e.message).replace(/api_key=[^&\s]+/g, 'api_key=…'), records: [], parsed: 0 }));
      const m = seen['sam-gov'] = seen['sam-gov'] || {};
      const fresh = out.records.filter(r => { const n = !m[r.samId]; m[r.samId] = m[r.samId] || nowIso().slice(0, 10); return n; });
      records.push.apply(records, fresh);
      status.sources['sam-gov'] = { at: nowIso(), http: out.ok ? 200 : 0, parsed: out.parsed, matched: fresh.length, added: 0, ok: !!out.ok, why: out.ok ? '' : out.why, day: out.ok ? out.day : ps.day, lastDay: out.ok ? out.day : ps.lastDay, calls: out.calls };
      summary.push({ id: 'sam-gov', parsed: out.parsed, matched: fresh.length, why: out.ok ? '' : out.why });
    }
  }
  /* BuildingConnected's Bid Board, when the owner has given the API keys */
  let bcFirst = false;
  if (bcReady() && (!opts.only || opts.only === 'buildingconnected')) {
    const bs = status.sources.buildingconnected || {}; bcFirst = !bs.since;
    const out = await bcRun(bs, f).catch(e => ({ ok: false, why: s(e && e.message), records: [] }));
    const fresh = out.records.filter(r => { const k = r.bcId + '|' + r.bidDue; const m = seen.buildingconnected = seen.buildingconnected || {}; const n = !m[k]; m[k] = m[k] || nowIso().slice(0, 10); return n; });
    records.push.apply(records, fresh);
    status.sources.buildingconnected = { at: nowIso(), http: out.ok ? 200 : 0, parsed: out.records.length, matched: fresh.length, ok: !!out.ok, why: out.ok ? '' : out.why, since: out.ok ? out.since : bs.since };
    summary.push({ id: 'buildingconnected', parsed: out.records.length, why: out.ok ? '' : out.why });
  }
  /* into the lead inbox, all at once */
  let added = 0, after = null;
  if (records.length) {
    const results = []; let stored = [];
    await kvCas(KV, v => { let items = arr(v); results.length = 0; records.forEach(r => { const o = upsert(items, r); items = o.items; results.push(o); }); stored = items; return items; });
    const isLate = i => late.has(records[i]), calmed = i => isLate(i) || quiet.has(records[i]);   /* LEADSTEP: the ones that should have been leads already: on the list, no text, no e-mail */
    if (late.size || quiet.size) await L.afterStore(results.filter((x, i) => calmed(i)).map(x => Object.assign({}, x, { sooner: undefined, dueMove: undefined })), stored, { quiet: true });
    after = await L.afterStore(results.filter((x, i) => !calmed(i)), stored, { first: bcFirst, group: relooked });   /* LEADSCAN: a second look = one e-mail, not one per bid */   /* patch GCINVITE: the bid board's first import texts nobody */
    added = results.filter(x => x.action === 'added').length;
    records.forEach((r, i) => { const res = results[i]; const sid = (r.watchKeys[0] || '').split(':')[1] || (r.bcId ? 'buildingconnected' : ''); const ss = status.sources[sid]; if (res && ss) { const k = res.action === 'added' ? 'added' : res.action === 'dismissed-repeat' ? 'aside' : 'joined'; ss[k] = (ss[k] || 0) + 1; if (k === 'added' && isLate(i)) ss.late = (ss.late || 0) + 1; } });
  }
  /* forget ids not seen for 400 days */
  const cutoff = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
  Object.keys(seen).forEach(k => { Object.keys(seen[k] || {}).forEach(id => { if (seen[k][id] < cutoff) delete seen[k][id]; }); });
  const steps = { found: 0, over: 0, filtered: 0, tooFar: 0, known: 0, aside: 0, joined: 0, added: 0, late: 0 };   /* LEADSTEP: where the bids on the pages went on this look (the morning check shows them as steps) */
  Object.keys(status.sources).forEach(k => { const x = status.sources[k]; if (!x || x.off || !x.at || Date.parse(x.at) < t0) return; steps.found += x.parsed || 0; steps.over += x.over || 0; steps.filtered += x.skipped || 0; ['tooFar', 'known', 'aside', 'joined', 'added', 'late'].forEach(q => { steps[q] += x[q] || 0; }); });
  if (!opts.only || !status.lastRun) status.lastRun = { at: nowIso(), by: opts.by || 'schedule', ms: Date.now() - t0, found: records.length, added, steps };
  if (!opts.only) status.runs = arr(status.runs).concat([{ at: nowIso(), ms: Date.now() - t0, added }]).slice(-14);   /* LEADSCAN: the last two weeks of looks, for the morning check */
  await kvPut(KV_SEEN, seen); await kvPut(KV_STATUS, status);
  const portalQueue = opts.noFlush ? null : await L.flushPortal();
  return { ok: true, found: records.length, added, steps, sources: summary, portal: after && after.portal, alerts: after && after.alerts, portalQueue };
}

exports.handler = async function(){
  if (!L.dbReady()) return { statusCode: 500, body: JSON.stringify({ error: 'Supabase is not configured on Netlify.' }) };
  { const h = await require('./_lib/automations.js').gate('bid_watch'); if (h) return { statusCode: 200, body: JSON.stringify(h) }; }   /* patch AUTOPANEL */
  /* LEADSCAN: a scheduled function is cut off after 30 seconds, and this one saves at its very end: reading ~40 sites one after another went over
     it and that morning's bids were lost. The background function (15 minutes) does the reading; only when it can't be reached a short look here */
  if (await L.handOff(JSON.stringify({ type: 'watch.run', by: 'schedule', source: '' })).catch(() => false)) { console.log('[bid-watch] handed to the background'); return { statusCode: 200, body: JSON.stringify({ ok: true, started: true }) }; }
  try { const out = await runAll({ budgetMs: 12000 }); console.log('[bid-watch] ' + JSON.stringify({ found: out.found, added: out.added })); return { statusCode: 200, body: JSON.stringify(out) }; }
  catch (e) { console.error('[bid-watch] ' + (e && e.message)); return { statusCode: 500, body: JSON.stringify({ error: s(e && e.message) }) }; }
};
exports.runAll = runAll;
exports.SOURCES = SOURCES;
/* patch BW */
exports.testRead = testRead; exports.samKey = samKey; exports.samKeySet = samKeySet; exports.samTest = samTest; exports.cleanCustom = cleanCustom; exports.customSources = customSources; exports.samSettings = samSettings; exports.SAM_DEFAULT = SAM_DEFAULT; exports.urlOk = urlOk;
exports._test = { parseArDba, arDbaRows, yearSlip, parseMsBob, readPage, lookOf, bcRecord, parseApptegy, apptegyDocs, parseBlocks, EMPTY_RE, parseRka, BF, parseAccordion, samRun, samRecord, safeRe, urlOk, testRead, cleanCustom, customSources, chiDay, parseLinks, parseRss, parseCivicBids, robotsAllows, matchWords, toRecord, firstDue, numberOf, bcRecord, bcRun, seal, unseal, expired, UA };
