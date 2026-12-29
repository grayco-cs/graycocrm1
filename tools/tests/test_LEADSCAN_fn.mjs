// Owner 12/25: "something isn't scanning or we have some blocks up somewhere ... I should be getting a lot more leads in".
// node tools/tests/test_LEADSCAN_fn.mjs <build-dir>   — made-up pages, in-memory database, nothing leaves this computer.
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), BUILD = path.resolve(process.argv[2] || '.');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test', ANTHROPIC_API_KEY: '', PLANS_FETCH: '0', BID_PORTAL_DRAFTS: '0', BID_ALERTS_OFF: '1', LEAD_HOLD: '0', PLANROOM_AUTO: '0', URL: '', DEPLOY_PRIME_URL: '', SAM_API_KEY: '' });
const BW = require(path.join(BUILD, 'netlify/functions/bid-watch.js')), BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js')), T = BW._test;
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
const d = n => new Date(Date.now() + n * 86400000), us = n => { const x = d(n); return ('0' + (x.getMonth() + 1)).slice(-2) + '/' + ('0' + x.getDate()).slice(-2) + '/' + x.getFullYear(); }, sh = n => us(n).replace(/\/20(\d\d)$/, '/$1');
const iso = n => us(n).replace(/(\d+)\/(\d+)\/(\d+)/, '$3-$1-$2');
const DB = {}, calls = [], put = (k, v) => { DB[k] = { key: k, value: v, updated_at: new Date(Date.now() + Math.random() * 1000).toISOString() }; };
const pages = {};
const resp = (status, body, u, h) => ({ ok: status < 300, status, url: u, headers: { get: k => (h || {})[k.toLowerCase()] || null }, text: async () => body, json: async () => JSON.parse(body || 'null'), arrayBuffer: async () => new ArrayBuffer(0) });
globalThis.fetch = async (u, o) => {
  o = o || {}; u = String(u); const m = (o.method || 'GET').toUpperCase(), mm = /^https:\/\/sb\.test\/rest\/v1\/([a-z_]+)(?:\?(.*))?$/.exec(u);
  if (mm) { const q = new URLSearchParams(mm[2] || ''), js = v => resp(200, JSON.stringify(v), u); if (mm[1] !== 'gc_lead_inbox_kv') return js([]);
    if (m === 'GET') { const r = DB[(q.get('key') || '').slice(3)]; return js(r ? [r] : []); }
    if (m === 'POST') { [].concat(JSON.parse(o.body)).forEach(x => put(x.key, x.value)); return resp(201, '', u); }
    if (m === 'PATCH') { const k = q.get('key').slice(3); if (!DB[k] || DB[k].updated_at !== (q.get('updated_at') || '').slice(3)) return js([]); put(k, JSON.parse(o.body).value); return js([DB[k]]); } return js([]); }
  calls.push(u); const p = pages[u]; if (p === undefined) return resp(404, '', u);
  if (o.headers && o.headers['If-None-Match'] && o.headers['If-None-Match'] === p.etag) return resp(304, '', u);
  return resp(p.status || 200, p.html, u, { etag: p.etag || '' });
};
if (BI._test && BI._test.resetKvTable) BI._test.resetKvTable();
const inbox = () => (DB.gc_lead_inbox || {}).value || [], run = id => BW.runAll({ only: id, pauseMs: 0, noFlush: true, by: 'test' }).then(o => (o.sources || []).find(x => x.id === id) || {});
const src = id => BW.SOURCES.find(x => x.id === id), stat = id => DB.gc_bid_watch_status.value.sources[id];
const card = (host, n, name, date, desc) => `<a class="row" href="${host}/projects/${n}/details/x"><div class="bid-date">${date} 2:00pm</div><div class="name">${name}</div><div class="company">Sample Owner</div><div class="location">Memphis, TN</div><div class="description">${desc || ''}</div></a>`;

/* 1. a plan room: only its OPEN jobs, every page of them */
{ const x = src('mr-planroom'), host = 'https://www.mrplanroom.com', open = host + '/projects/public?status=bidding';
  pages[host + '/projects/public'] = { html: '<p>Page 1 of 116</p>' + Array.from({ length: 10 }, (_, i) => card(host, 100 + i, 'Old job ' + i, sh(-20 - i), 'Bidding Closed')).join('') };
  pages[open] = { html: '<p>Page 1 of 2</p>' + card(host, 1, 'Maple School Roof Replacement', sh(12)) + card(host, 2, 'Oak Clinic Renovation', sh(15)) };
  pages[open + '&page=2'] = { html: '<p>Page 2 of 2</p>' + card(host, 3, 'Elm Hall HVAC Replacement', sh(18)) };
  const o = await run('mr-planroom'); const t = inbox().map(i => i.title).join('|');
  ok('1a the open jobs of the plan room come in (page 1), not the first ten old ones', /Maple School/.test(t) && /Oak Clinic/.test(t), [o, t]);
  ok('1b and the ones on its second page', /Elm Hall/.test(t), [o, calls]);
  ok('1c all four plan rooms ask for open jobs only', ['mr-planroom', 'a2h-planroom', 'rka-planroom', 'barge-planroom'].every(i => /status=bidding/.test(src(i).url)));
  pages[src('rka-planroom').url] = { html: '<p>Status: All Accepting Bids</p><p>No projects found</p>' }; const e = await run('rka-planroom');
  ok('1d a plan room with nothing open says so (not "the page changed")', /no open bids/.test(e.why || ''), e); }

/* 2. Mississippi Bureau of Building: title, school, date */
{ const li = (k, v) => `<li data-list-item-id="e1"><span>${k}:</span> ${v}</li>`, blk = (gs, t, ag, dt, ex) => `<dt><strong>GS ${gs}</strong></dt><dd><ul>${li('GS No', `<a href="/sites/Bids/${gs}%20Ad.pdf">${gs}</a>`)}${ex || ''}${li('Project Title', t)}${li('Using Agency', ag)}${li('Professional', 'Sample Architects, P.A.')}${li('Date', dt)}</ul></dd>`;
  pages[src('ms-bob').url] = { html: '<h1>CONSTRUCTION SOLICITATIONS AND BID TABS</h1><h6>BIDS</h6><dl>' + blk('421-900', 'ADA Improvements', 'Sample Regional Center', us(12) + ' extended from ' + us(-15), li('Addendum', '<a href="/a.pdf">No. 2</a>')) + blk('204-900', 'New Training Building', 'Sample Community College', us(24)) + '</dl><h6>BID TABS</h6><dl>' + blk('100-900', 'Old Roof Repairs', 'Sample University', us(-40)) + '</dl>' };
  const o = await run('ms-bob'), a = inbox().find(i => /ADA Improvements/.test(i.title)), b = inbox().find(i => /New Training Building/.test(i.title));
  ok('2a both open Mississippi jobs become leads with their real names', a && b && !/GS No/.test(a.title), [o, inbox().map(i => i.title)]);
  ok('2b the new date counts, not the old one it was moved from', a && String(a.bidDue).slice(0, 10) === iso(12), a && a.bidDue);
  ok('2c its number and paper are on the lead; old results stay out', a && a.bidNumber === 'GS 421-900' && /421-900/.test(a.plansLinks[0].url) && !inbox().some(i => /Old Roof/.test(i.title))); }

/* 3. what is our work and what is not */
{ const g = (t, c) => T.matchWords(t, { allBids: true }, c || '').ok;
  const yes = ['To Supply and Install New Windows at Sample School House', 'Sample High School Football Locker Replacement Project', 'Supply and Install Playground Surfacing', 'Provide and Install Carpet, City Hall', 'Boiler Repair', 'New Industrial Training Facility', 'Bus Garage Addition', 'Vehicle Storage Building', 'Equipment Shed, Sample Park'];
  const no = ['Purchase & Installation of Equipment for Sheriff Vehicles', 'Supply and Install Software for the Water Office', 'Supply of Asphalt', 'Purchase of Windows', 'Floor Mat Cloth First Aid', 'Refrigerated Cargo Vans x 7', 'Substation Transformers', 'Produce Bid', 'Supply and Install Truck Beds', 'Training Services for the Fire Department', 'Medical Center Copier Lease', 'Bus Tires', 'Vehicle Maintenance Services', 'Food Service Facility Management'];
  ok('3a work with labor in it comes in', yes.every(t => g(t)), yes.filter(t => !g(t))); ok('3b things, vehicles and food stay out', no.every(t => !g(t)), no.filter(t => g(t))); }

/* 4. a bid thrown out yesterday by the old filter gets its second chance; nothing comes in twice */
{ const x = src('bartlett'), bid = (n, t) => `<a href="/bids.aspx?bidID=${n}">${t}</a> Bid No. ${n}-26 Status: Open Closes: ${us(14)} `;
  pages[x.url] = { html: bid(501, 'To Supply and Install New Windows at Sample House') + bid(502, 'Sample Park Restroom Renovation') + bid(503, 'Police Patrol Vehicles') + bid(504, 'Sample Gym Roof Replacement'), etag: '"v1"' };
  const day = iso(-1), seen = Object.assign({}, (DB.gc_bid_watch_seen || {}).value); seen.bartlett = { bid501: day, bid502: day, bid503: day, bid504: day }; put('gc_bid_watch_seen', seen);
  put('gc_bid_watch_status', Object.assign({}, DB.gc_bid_watch_status.value, { sources: Object.assign({}, DB.gc_bid_watch_status.value.sources, { bartlett: { url: x.url, etag: '"v1"', parsed: 4, ok: true } }) }));
  const mk = (n, title, extra) => Object.assign({ id: 'LI-' + n, title, status: 'new', source: 'City of Bartlett', watchKeys: ['w:bartlett:bid' + n], receivedAt: d(-1).toISOString(), updatedAt: d(-1).toISOString(), rev: 3 }, extra);
  put('gc_lead_inbox', inbox().concat([mk(502, 'Restroom job (renamed by the office)'), mk(504, 'Sample Gym Roof Replacement', { status: 'dismissed' })]));
  const o = await run('bartlett'), L = inbox();
  ok('4a the window job comes back although the page itself did not change', L.filter(i => /New Windows/.test(i.title)).length === 1, [o, L.map(i => i.title)]);
  ok('4b the lead already there is not doubled or renamed', L.filter(i => (i.watchKeys || []).includes('w:bartlett:bid502')).length === 1 && L.some(i => i.title === 'Restroom job (renamed by the office)' && i.rev === 3));
  ok('4c a lead somebody dismissed stays dismissed', L.filter(i => (i.watchKeys || []).includes('w:bartlett:bid504')).length === 1 && L.find(i => i.id === 'LI-504').status === 'dismissed'); ok('4d vehicles still stay out', !L.some(i => /Vehicles/.test(i.title)));
  const n = L.length; pages[x.url].etag = '"v2"'; await run('bartlett'); ok('4e the next day nothing comes in twice', inbox().length === n, [n, inbox().length]);
  const o3 = await run('bartlett'); ok('4f and an unchanged page is not downloaded again', o3.http === 304, o3);
  put('gc_lead_inbox_settings', { allBids: true, keywords: ['patrol'] }); const o4 = await run('bartlett'); ok('4g new words from an admin → the page is looked at once more', o4.http === 200, o4); }

/* 5. a site that moved or is gone says what to do, and since when */
{ pages[src('city-of-memphis').url] = { html: '<p>City bids are now on <a href="https://www.beaconbid.com/solicitations/city-of-memphis-95/open">Beacon</a></p>' };
  const m = await run('city-of-memphis'), s = src('shelby-county'); await run('gallatin');   /* BIDSITES: Shelby County is a sign-up now; Gallatin's page is not answering in this test */
  ok('5a City of Memphis: "now on Beacon, sign up with leads@"', /Beacon/.test(m.why) && /leads@/.test(m.why), m); ok('5b Shelby County: not read any more, the sign-up steps', s.auto === false && /OneConnect/.test(s.how) && /leads@/.test(s.how), s);
  ok('5c how long a site gives nothing is kept', stat('city-of-memphis').badSince && stat('gallatin').badSince && !stat('bartlett').badSince && !stat('rka-planroom').badSince);
  const was = stat('city-of-memphis').badSince; await run('city-of-memphis'); ok('5d and stays the first day it went quiet', stat('city-of-memphis').badSince === was);
  ok('5e the schools are read at their new address', /procurement25\/\?PN=232/.test(src('mscs').url)); }
/* 6. the morning look is done by the long-running job, not cut off at 30 seconds */
{ const real = globalThis.fetch, got = []; process.env.URL = 'https://crm.test'; process.env.BID_INBOUND_SECRET = process.env.BID_INBOUND_SECRET || 'made-up-for-the-test';
  globalThis.fetch = async (u, o) => { if (/crm\.test/.test(String(u))) { got.push([String(u), o && o.body]); return resp(202, '', String(u)); } return real(u, o); };
  const n0 = calls.length, r = await BW.handler({}), b = JSON.parse(r.body || '{}');
  ok('6a the scheduled function only hands the work over', got.length === 1 && /bid-inbox-background/.test(got[0][0]) && /watch\.run/.test(got[0][1]) && b.started === true && calls.length === n0, [got, b]); globalThis.fetch = real; }
/* 7. the morning check can see it, in counts only */
{ put('gc_mail_log', Array.from({ length: 3 }, (_, i) => ({ id: 'm' + i, at: d(-2).toISOString(), to: ['leads@grayco-cs.com'], from: 'somebody@example.test', subject: 'Private subject' })));
  const LS = require(path.join(BUILD, 'netlify/functions/localsafe.js')), r = await LS.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { digest: '1' } }), l = JSON.parse(r.body || '{}').leads;
  ok('7a the health line says it was looked at, how many sites are quiet and roughly what came in', l && l.looked && l.sites >= 5 && Array.isArray(l.newFromSites) && Array.isArray(l.mailLeads), l || r.body);
  ok('7b and names no site, bid, person or subject', l && !/Memphis|Maple|example\.test|Private|beacon|County/i.test(JSON.stringify(l)), l); }
console.log(R.every(Boolean) ? 'ALL PASS ' + R.length + '/' + R.length : R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
