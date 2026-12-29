// test_PLANSCAN2_fn.mjs <build-dir> — patch PLANSCAN2, node only (owner 12/4: "i feel like we have a lot more public and other planrooms
// we can be scanning for new leads — as a prime GC"). Saved, trimmed copies of each new public bid page (tools/tests/fixtures/planscan2 —
// the page structure seen on 12/4; every name, number, date and place MADE UP) served by a fake fetch. Nothing reaches the network.
//   A. the sources: the new public pages are read here (kind, address, owner); the sites that refuse robots, need a sign-in or forbid
//      collecting are e-mail / sign-up entries with their steps (Ariba for Arkansas, verified sign-up links); no "find the vendor page"
//      placeholder is left for an agency that is now read
//   B. robots.txt: every new page is allowed for us; Ole Miss's bid list (Disallow: /) is not
//   C. each new reader: at least one bid from its page (title, number, bid date, link); not-bids skipped (a parade map, a job posting,
//      a yearly tabulation, a bid hidden in an HTML comment); a buyer's name / phone / e-mail never kept; an old posting counts as closed
//   D. an empty list ("There are no open bid postings at this time") is read fine — not reported as a changed page
//   E. one watcher run per new source (runAll, in-memory database): robots.txt first, then ONE page, our user agent, the leads stored
//      with the agency as owner; the next run asks "changed?" (If-None-Match / If-Modified-Since) and a 304 costs nothing
//   F. SAM.gov (federal): with no key nothing is asked of api.sam.gov; with SAM_API_KEY set the official API is called (USACE / VA /
//      NSA Mid-South notices in TN, MS, AR), the key never kept in a lead
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const FX = path.join(BUILD, 'tools/tests/fixtures/planscan2');
const day = n => new Date(Date.now() + n * 86400000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const fx = n => fs.readFileSync(path.join(FX, n), 'utf8').replace('{{RECENT}}', day(-10)).replace('{{OLD}}', day(-200));
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test', ANTHROPIC_API_KEY: '', PLANS_FETCH: '0', BID_PORTAL_DRAFTS: '0', BID_ALERTS_OFF: '1', LEAD_HOLD: '0', PLANROOM_AUTO: '0', URL: '', DEPLOY_PRIME_URL: '', SAM_API_KEY: '' });
const BW = require(path.join(BUILD, 'netlify/functions/bid-watch.js'));
const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
const ROLE = require(path.join(BUILD, 'netlify/functions/_lib/bid-role.js'));
const T = BW._test;
const byId = id => BW.SOURCES.find(x => x.id === id) || {};
const NEW = {
  arlington: { kind: 'apptegy', url: 'https://www.townofarlington.org/page/bids-and-rfqs', page: 'arlington_bids.html', robots: 'robots_arlington.txt' },
  lakeland: { kind: 'civic', url: 'https://www.lakelandtn.gov/bids.aspx', page: 'lakeland_bids.html', robots: 'robots_civic.txt' },
  munford: { kind: 'blocks', url: 'https://www.munford.com/current-sealed-submission-solicitations-and-requests-for-quotes/', page: 'munford_current.html', robots: 'robots_munford.txt' },
  'fayette-county': { kind: 'blocks', url: 'https://fayettetn.us/contact/public-notices/', page: 'fayette_notices.html', robots: 'robots_fayette.txt' },
  jonesboro: { kind: 'civic', url: 'https://www.jonesboroar.gov/bids.aspx', page: 'jonesboro_bids.html', robots: 'robots_civic.txt' },
  uofm: { kind: 'blocks', url: 'https://umwa.memphis.edu/bid_openings/index.php/main/report', page: 'uofm_openings.html', robots: 'robots_umwa.txt' },
  mata: { kind: 'links', url: 'https://www.matatransit.com/doing-business/', page: 'mata_doing_business.html', robots: 'robots_mata.txt' },
  astate: { kind: 'links', url: 'https://kb.astate.edu/books/current-bids-legal-notice-bid-results/page/bids-rfp-and-results', page: 'astate_bids.html', robots: null }
};
const parse = (id, html) => { const x = byId(id); return x.kind === 'apptegy' ? T.parseApptegy(html, x.url) : x.kind === 'blocks' ? T.parseBlocks(html, x.url, x.blocks) : x.kind === 'civic' ? T.parseCivicBids(html, x.url) : T.parseLinks(html, x.url, { hrefRe: x.hrefRe, docs: x.docs, anyRow: x.anyRow, noComments: x.noComments }); };

/* ── A. the sources ── */
{
  const bad = Object.keys(NEW).filter(id => { const x = byId(id); return !(x.auto === true && x.kind === NEW[id].kind && x.url === NEW[id].url && x.owner && x.state && x.label); });
  ok('A1 the eight new public pages are read here: Arlington, Lakeland, Munford, Fayette County, Jonesboro, UofM, MATA, Arkansas State (kind, address, owner, state)', !bad.length, bad);
  ok('A2 every auto source is a public https page and ids are unique', BW.SOURCES.filter(x => x.auto).every(x => BW.urlOk(x.url)) && new Set(BW.SOURCES.map(x => x.id)).size === BW.SOURCES.length);
  const walled = /germantown-tn\.gov|colliervilletn\.gov|gmsdk12\.org|acsk-12\.org|secure24\.olemiss\.edu|plans\.fm\.msstate\.edu|cityofhernando\.org|cityofmarion\.org|ms\.gov\/dfa\/contract_bid_search|beaconbid\.com|public\.mlgw\.org/;
  ok('A3 no robot reads a site that refuses robots, needs a sign-in or forbids collecting (Germantown, Collierville, GMSD, ACS, Ole Miss list, MSU plan room, Hernando, Marion, MS bid search, Beacon, MLGW)', !BW.SOURCES.some(x => x.auto && walled.test(x.url || '')));
  const manual = ['loc-germantown', 'loc-collierville', 'loc-germantown-schools', 'loc-arlington-schools', 'loc-uofm', 'loc-desoto-schools', 'loc-tipton-county', 'munford-register', 'olemiss', 'msstate-planroom', 'mlgw', 'arbuy', 'ms-magic', 'memphis-oracle', 'mscaa-opengov', 'shelby-notify'].map(byId);
  ok('A4 the sign-up / e-mail entries: never read, each with its steps', manual.every(x => x.id && x.auto === false && x.how && x.how.length > 80) && manual.filter(x => !/msstate|southwest/.test(x.id)).every(x => /leads@grayco-cs\.com/.test(x.how) || x.id === 'msstate-planroom'), manual.map(x => [x.id, x.auto, (x.how || '').length]));
  ok('A5 Arkansas: SAP Ariba (ARBuy replaced, register again) on sas.arkansas.gov', /Ariba/.test(byId('arbuy').how) && /not carried over/.test(byId('arbuy').how) && byId('arbuy').url === 'https://sas.arkansas.gov/procurement/vendor-registration-resources/' && !/Register \(free\) in ARBuy/.test(byId('arbuy').how));
  const urls = { 'memphis-oracle': 'https://www.memphistn.gov/become-a-supplier/', 'ms-magic': 'https://www.dfa.ms.gov/vendors', mlgw: 'https://www.mlgw.com/purchasingcontracting', 'mscaa-opengov': 'https://flymemphis.com/rfps-rfqs', 'loc-collierville': 'https://tocpurchasing.colliervilletn.gov/bso/', 'loc-uofm': 'https://www.memphis.edu/procurement/oracle/', 'munford-register': 'https://www.munford.com/bid-and-rfp-vendor-registration/', olemiss: 'https://olemiss.edu/procurement/purchasing/' };
  ok('A6 the verified sign-up links are on their entries', Object.keys(urls).every(id => byId(id).url === urls[id]), Object.keys(urls).map(id => [id, byId(id).url]));
  ok('A7 Shelby County (BIDSITES): the new OneConnect sign-up, with who gives the numbers', /OneConnect/.test(byId('shelby-notify').how) && /Purchasing/.test(byId('shelby-notify').how) && /oneconnectbids/.test(byId('shelby-notify').url));
  ok('A8 the reasons are said: robots / browser check / sign-in / terms', /Access Denied/.test(byId('loc-germantown').how) && /Just a moment/.test(byId('loc-germantown-schools').how) && /robots/.test(byId('olemiss').how) && /terms of use/.test(byId('msstate-planroom').how) && /sign-in|log-in/.test(byId('mlgw').how));
  const gone = ['loc-arlington', 'loc-lakeland', 'loc-mata', 'loc-fayette-county', 'loc-bartlett', 'loc-millington', 'loc-mha', 'loc-bartlett-schools', 'loc-collierville-schools', 'loc-lakeland-schools', 'loc-millington-schools'];
  ok('A9 no "find the vendor page" placeholder is left for an agency whose list is read', gone.every(id => !BW.SOURCES.some(x => x.id === id)) && !BW.SOURCES.some(x => /find the vendor page/.test(x.name) && /Arlington|Lakeland|MATA|Fayette|Bartlett|Millington|Memphis Housing/.test(x.name) && !/Schools/.test(x.name) && x.id !== 'loc-tbr'));
  ok('A10 the earlier plan rooms and agencies are unchanged (A2H, MR, Barge, RKA, Shelby County, MSCS, STREAM)', byId('a2h-planroom').kind === 'rka' && byId('mr-planroom').auto && byId('barge-planroom').auto && byId('rka-planroom').auto && !byId('shelby-county').auto && byId('mscs').auto && byId('tn-stream').kind === 'stream');
}

/* ── B. robots.txt ── */
{
  const no = Object.keys(NEW).filter(id => { const u = new URL(NEW[id].url); return !T.robotsAllows(NEW[id].robots ? fx(NEW[id].robots) : '', u.pathname + u.search); });
  ok('B1 every new page is allowed for our agent by its robots.txt (A-State has none: allowed)', !no.length, no);
  ok('B2 the CivicPlus robots.txt still keeps us out of its search / RSS pages', T.robotsAllows(fx('robots_civic.txt'), '/search.aspx') === false && T.robotsAllows(fx('robots_civic.txt'), '/RSS.aspx') === false);
  ok('B3 Ole Miss\'s bid list asks robots not to read it (User-agent: * / Disallow: /) — why it is a sign-up entry', T.robotsAllows('User-agent: *\nDisallow: /\n', '/prelecbids/CurrentBids') === false);
}

/* ── C. the readers ── */
const P = {}; Object.keys(NEW).forEach(id => { P[id] = parse(id, fx(NEW[id].page)); });
{
  const few = Object.keys(P).filter(id => !P[id].some(i => i.status !== 'closed'));
  ok('C1 each new reader finds at least one open bid on its page', !few.length, Object.keys(P).map(id => [id, P[id].length]));
  const a = P.arlington;
  ok('C2 Arlington (Apptegy JSON): the bid panel read — title without "(due …)", bid date and time, project number, the PDF; the parade-map panel skipped',
    a.length === 1 && a[0].title === 'Sampleton Town Hall Roof Replacement' && a[0].due === '2028-02-10T14:00' && a[0].number === '9001' && a[0].url === 'https://www.townofarlington.org/documents/sample/town-hall-roof-itb.pdf', a);
  const l = P.lakeland[0] || {};
  ok('C3 Lakeland (CivicPlus): title, bid no., closing date, link', P.lakeland.length === 1 && l.title === 'Fire Station 2 Interior Renovation' && l.number === 'SMP-2028-04' && l.due === '2028-02-03T14:00' && l.url === 'https://www.lakelandtn.gov/bids.aspx?bidID=901', l);
  const j = P.jonesboro;
  ok('C4 Jonesboro (CivicPlus): the re-roof read, the yearly "Bid Tabulations" post counted as closed', j.length === 2 && j.find(i => /Re-Roof/.test(i.title)).status === '' && j.find(i => /Tabulations/.test(i.title)).status === 'closed' && j.find(i => /Re-Roof/.test(i.title)).due === '2028-01-20T10:00', j);
  const m = P.munford;
  ok('C5 Munford (document teasers): the RFQ posted 10 days ago is open (its posted date is not taken as the bid date); the one posted 200 days ago counts as closed',
    m.length === 2 && m[0].title === 'Request for Quote – Library Roof Repair' && m[0].status === '' && m[0].due === '' && m[0].url === 'https://storage.example.com/sampleton/rfq-library-roof.pdf' && /^Posted /.test(m[0].context) && m[1].status === 'closed', m);
  const f = P['fayette-county'];
  ok('C6 Fayette County (notice cards): the renovation bid read with its due date and plans PDF; the job posting, the boards card and the footer skipped',
    f.length === 1 && f[0].title === 'Sampleton Community Center Renovation Bid' && f[0].due === '2028-03-02T14:00' && /Project No\. 7788/.test(f[0].context) && f[0].url === 'https://fayettetn.us/wp-content/uploads/2028/01/Community-Center-Renovation.pdf', f);
  const u = P.uofm;
  ok('C7 UofM (bid openings): both read — the number, the title after it (or the "Project:" line when there is none), the opening date as the bid date',
    u.length === 2 && u[0].number === 'NEGM0000901' && u[0].title === 'Campus Food Service Consulting' && u[0].due === '2028-01-24T15:00' && u[1].title === 'Sample Hall Restroom Renovations' && u[1].due === '2028-02-11T14:00' && u[1].url === 'https://umwa.memphis.edu/bid_openings/index.php/main/report#NEGM0000902', u);
  ok('C8 UofM: the buyer\'s name, phone and e-mail are never kept', u.every(i => !/Agent|@|000-0000/.test(i.context + i.title)), u.map(i => i.context));
  const t = P.mata;
  ok('C9 MATA: the roof IFB read once (its bid form and Q&A join it), the brake-parts IFB read, the tabulation closed, the 2019 bid hidden in an HTML comment NOT read',
    t.filter(i => /010528AB/.test(i.number)).length === 1 && t.some(i => /BRAKE PARTS/.test(i.title)) && t.find(i => /Tabulation/.test(i.title)).status === 'closed' && !t.some(i => /19-10|OLD SIDEWALK/.test(i.title + i.number)), t.map(i => [i.title, i.number, i.status]));
  ok('C10 Arkansas State: the solicitations read with their numbers', P.astate.length === 2 && P.astate[0].number === 'RFP 28-04' && /JOC General Contractors/.test(P.astate[0].title), P.astate);
  const roof = BW._test.matchWords(P.arlington[0].title, {}, P.arlington[0].context), brake = BW._test.matchWords('IFB 011228CV BRAKE PARTS FOR TRANSIT VANS', {}, '');
  ok('C11 the usual filter: a roof replacement is a lead, transit van brake parts are not', roof.ok && !brake.ok, { roof, brake });
}

/* ── D. empty lists ── */
{
  ok('D1 "There are no open bid postings at this time" → no bids, and the page counts as read (EMPTY_RE)', parse('lakeland', fx('lakeland_empty.html')).length === 0 && T.EMPTY_RE.test(fx('lakeland_empty.html')));
  ok('D2 ProudCity\'s "Sorry no content could be found" also counts as an empty list', T.EMPTY_RE.test('<p>Sorry no content could be found.</p>'));
}

/* ── E. the watcher runs ── */
const resp = (status, body, type, url, hdr) => ({ status, ok: status >= 200 && status < 300, url, headers: { get: k => (hdr || {})[k.toLowerCase()] || (k.toLowerCase() === 'content-type' ? type : null) }, text: async () => body, json: async () => JSON.parse(body) });
const DB = { gc_lead_inbox_kv: {}, gc_kv: {}, gc_admin_kv: {} }, calls = [], sent = [];
const put = (tb, k, v) => { DB[tb][k] = { key: k, value: v, updated_at: new Date(Date.now() + Math.random() * 1000).toISOString() }; };
const pages = {}; let lakelandEmpty = false;
Object.keys(NEW).forEach(id => { const u = new URL(NEW[id].url); pages[NEW[id].url] = id; pages[u.origin + '/robots.txt'] = NEW[id].robots || '404'; });
globalThis.fetch = async (u, o) => {
  o = o || {}; const m = (o.method || 'GET').toUpperCase(); u = String(u);
  const mm = /^https:\/\/sb\.test\/rest\/v1\/([a-z_]+)(?:\?(.*))?$/.exec(u);
  if (mm) {
    const tb = mm[1], q = new URLSearchParams(mm[2] || ''); const js = v => resp(200, JSON.stringify(v), 'application/json', u);
    if (!DB[tb]) return js([]);
    if (m === 'GET') { const k = q.get('key') || ''; if (/^eq\./.test(k)) { const r = DB[tb][k.slice(3)]; return js(r ? [r] : []); } return js([]); }
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => put(tb, x.key, x.value)); return resp(201, '', 'application/json', u); }
    if (m === 'PATCH') { const k = (q.get('key') || '').slice(3), at = (q.get('updated_at') || '').slice(3); const r = DB[tb][k]; if (!r || r.updated_at !== at) return js([]); put(tb, k, JSON.parse(o.body).value); return js([DB[tb][k]]); }
    return js([]);
  }
  calls.push({ u, h: o.headers || {} });
  if (/resend|twilio|anthropic/.test(u)) { sent.push(u); return resp(500, '{}', 'application/json', u); }
  if (/api\.sam\.gov/.test(u)) return resp(200, JSON.stringify({ totalRecords: 1, opportunitiesData: [{ noticeId: 'n-1', title: 'Building 12 Roof Replacement, Sample Army Reserve Center', type: 'Solicitation', active: 'Yes', naicsCode: '238160', solicitationNumber: 'W912EQ28B0001', responseDeadLine: '2028-02-15T14:00:00-06:00', fullParentPathName: 'DEPT OF DEFENSE.DEPT OF THE ARMY.USACE.MEMPHIS DISTRICT', placeOfPerformance: { city: { name: 'Millington' }, state: { code: 'TN' } }, uiLink: 'https://sam.gov/opp/n-1/view' }] }), 'application/json', u);
  const p = pages[u];
  if (p && /^robots_/.test(p)) return resp(200, fx(p), 'text/plain', u);
  if (p === '404') return resp(404, '', 'text/plain', u);
  if (p) {
    if (o.headers && o.headers['If-None-Match'] === '"fx-' + p + '"') return resp(304, '', 'text/html', u);
    return resp(200, p === 'lakeland' && lakelandEmpty ? fx('lakeland_empty.html') : fx(NEW[p].page), 'text/html', u, { etag: '"fx-' + p + '"', 'last-modified': 'Mon, 03 Jan 2028 12:00:00 GMT' });
  }
  return resp(404, '', 'text/plain', u);
};
if (BI._test && BI._test.resetKvTable) BI._test.resetKvTable();
put('gc_lead_inbox_kv', 'gc_lead_inbox_settings', { allBids: true });
const inbox = () => { for (const tb of ['gc_lead_inbox_kv', 'gc_kv']) { const r = DB[tb].gc_lead_inbox; if (r) return r.value || []; } return []; };
{
  const per = {};
  for (const id of Object.keys(NEW)) {
    const c0 = calls.length;
    const out = await BW.runAll({ only: id, pauseMs: 0, noFlush: true, by: 'test' });
    const site = calls.slice(c0).filter(c => !/nominatim|census|geocod/.test(c.u));
    per[id] = { out: (out.sources || []).find(x => x.id === id) || {}, site };
  }
  const order = Object.keys(per).filter(id => { const s = per[id].site; return !(s.length === 2 && /\/robots\.txt$/.test(s[0].u) && s[1].u === NEW[id].url && s.every(c => /^PublicBidReader\//.test(c.h['User-Agent'] || ''))); });
  ok('E1 each new source: robots.txt asked first, then ONE page, both with our own user agent', !order.length, order.map(id => [id, per[id].site.map(c => c.u)]));
  const noBids = Object.keys(per).filter(id => !(per[id].out.http === 200 && per[id].out.parsed >= 1));
  ok('E2 each run read its page (200) and at least one bid from it', !noBids.length, noBids.map(id => [id, per[id].out]));
  const inb = inbox();
  const arl = inb.find(x => x.source === 'Town of Arlington'), fay = inb.find(x => x.source === 'Fayette County TN'), uofm = inb.find(x => x.source === 'University of Memphis' && /Restroom/.test(x.title));
  ok('E3 the leads are stored: Arlington\'s roof (owner Town of Arlington, bid due, the PDF), Fayette\'s renovation, UofM\'s restroom renovation',
    arl && arl.owner === 'Town of Arlington' && arl.bidDue === '2028-02-10T14:00' && arl.plansLinks[0].url === P.arlington[0].url && arl.city === 'Arlington' && arl.state === 'TN' && fay && fay.bidDue === '2028-03-02T14:00' && uofm && uofm.bidNumber === 'NEGM0000902', inb.map(x => [x.source, x.title, x.bidDue]));
  ok('E4 a public agency\'s posting is a PRIME bid (bid-role)', [arl, fay, uofm].every(r => r && ROLE.roleOf(r).role === 'prime'), [arl, fay, uofm].map(r => r && ROLE.roleOf(r)));
  ok('E5 not-bids and old ones never become leads (brake parts, tabulations, the 200-day-old Munford post)', !inb.some(x => /BRAKE PARTS|Tabulation|Lift Station/i.test(x.title)), inb.map(x => x.title));
  ok('E6 nothing was sent to anyone (no e-mail, text or AI call)', sent.length === 0, sent);
  /* the next run: "has it changed?" */
  const c1 = calls.length;
  const again = await BW.runAll({ only: 'arlington', pauseMs: 0, noFlush: true, by: 'test' });
  const pg = calls.slice(c1).find(c => c.u === NEW.arlington.url) || { h: {} };
  const st = (again.sources || []).find(x => x.id === 'arlington') || {};
  ok('E7 the next run asks "changed?" with the saved ETag and Last-Modified; the 304 is read as "no change", nothing added twice',
    pg.h['If-None-Match'] === '"fx-arlington"' && pg.h['If-Modified-Since'] === 'Mon, 03 Jan 2028 12:00:00 GMT' && st.http === 304 && again.added === 0 && inbox().filter(x => x.source === 'Town of Arlington').length === 1, { h: pg.h, st, added: again.added });
  lakelandEmpty = true; DB.gc_lead_inbox_kv.gc_bid_watch_status && (DB.gc_lead_inbox_kv.gc_bid_watch_status.value.sources.lakeland = {});
  if (DB.gc_kv.gc_bid_watch_status) DB.gc_kv.gc_bid_watch_status.value.sources.lakeland = {};
  const emp = await BW.runAll({ only: 'lakeland', pauseMs: 0, noFlush: true, by: 'test' });
  const es = (emp.sources || []).find(x => x.id === 'lakeland') || {};
  ok('E8 Lakeland with no open bids: read fine, "no open bids posted right now" (not "page changed")', es.http === 200 && es.parsed === 0 && es.why === 'no open bids posted right now', es);
}

/* ── F. SAM.gov ── */
{
  ok('F1 no SAM.gov key anywhere → the watcher never calls api.sam.gov', !calls.some(c => /api\.sam\.gov/.test(c.u)));
  process.env.SAM_API_KEY = 'test_key_ABCDEFGHIJKLMNOPQRSTUV';
  const c0 = calls.length;
  const out = await BW.runAll({ only: 'sam-gov', pauseMs: 0, noFlush: true, by: 'test' });
  const sam = calls.slice(c0).filter(c => /api\.sam\.gov/.test(c.u));
  ok('F2 with SAM_API_KEY set: the official API is asked, one call per state (TN, MS, AR), our user agent', sam.length === 3 && ['TN', 'MS', 'AR'].every(s => sam.some(c => new RegExp('[?&]state=' + s + '(&|$)').test(c.u))) && sam.every(c => /^PublicBidReader\//.test(c.h['User-Agent'] || '')), sam.map(c => c.u.replace(/api_key=[^&]+/, 'api_key=…')));
  const fed = inbox().find(x => x.samId === 'n-1');
  ok('F3 the federal roof notice is a lead (Millington TN, USACE Memphis District), the key is in no lead', fed && fed.city === 'Millington' && /MEMPHIS DISTRICT/.test(fed.owner) && !JSON.stringify(inbox()).includes('test_key_'), fed);
  process.env.SAM_API_KEY = '';
}

const pass = R.filter(Boolean).length;
console.log(`\n${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
