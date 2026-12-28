// Owner 12/27: "Make sure I'm getting all the public bids around me any state government school federal whatever I can scan for".
// node tools/tests/test_BIDSCAN2_fn.mjs <build-dir>   — every page is made up; in-memory database; nothing leaves this computer.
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

const long = n => d(n).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }), find = re => inbox().find(i => re.test(i.title)), titles = () => inbox().map(i => i.title);
const page = (id, html, extra) => { pages[src(id).url] = Object.assign({ html: '<html><body>' + html + '</body></html>' }, extra); };
const clear = () => { for (const k in DB) delete DB[k]; calls.length = 0; };
const good = (id, t, day, i) => { const x = find(t); ok(id + ': "' + t.source + '" is a lead' + (day ? ' with its bid date' : ''), x && x.status === 'new' && (!day || String(x.bidDue).startsWith(day)), [i, titles(), x && x.bidDue]); return x; };

/* A. one made-up page of each kind */
{ page('tn-gobid', '<table><tr><th>County</th><th>Posted</th><th>Title</th><th>Ad</th></tr>' + [['Tipton', sh(-5), 'Sample Town Fire Hall Renovation'], ['Knox', sh(-5), 'Sample Far Library Renovation'], ['Fayette', sh(-90), 'Sample Old Park Building Repair']].map(r => `<tr><td>${r[0]}</td><td>${r[1].replace(/\/(\d\d)$/, '/20$1')}</td><td>${r[2]}</td><td><a href="https://files.example/${r[0]}.pdf">Ad for Bids</a></td></tr>`).join('') + '</table>');
  const o = await run('tn-gobid'); const x = good('GO-BID', /Sample Town Fire Hall/, '', o); ok('GO-BID: East Tennessee and last season stay out, and the lead says that the list gives no date', !find(/Far Library|Old Park/) && /Tipton County/.test(JSON.stringify(x)) && !x.bidDue, titles()); }
{ page('hubcity-room', `<a class="list-group-item" href='/DisplayJob.aspx?id=901'>NOTE: BID DATE CHANGE - Sample High School HVAC Upgrades<br/>Bid Date: ${us(12)}</a><a class="list-group-item" href='/DisplayJob.aspx?id=900'>Sample Old Court Reroof<br/>Bid Date: ${us(-40)}</a>`);
  const o = await run('hubcity-room'); const x = good('Hub City', /^Sample High School HVAC Upgrades/, iso(12), o); ok('Hub City: the finished job stays out', !find(/Old Court/)); }
{ page('tlm-bids', `<main><h4 class="x fusion-title-heading">Sample Civic Center Roof Replacement</h4><p>Job No. 26-901 Prebid meeting ${long(5)}. Bids Due: ${long(16)} at 2:00 p.m.</p></main>`); const o = await run('tlm-bids'); good('TLM (architect)', /Sample Civic Center Roof/, iso(16), o); }
{ page('tbr-bids', `<table><tr><td>${long(20)} 02:00 PM local time <br/> Memphis<br/> Bid<br/></td><td> in Memphis, TN <br/> 033-09-2026 <br/> Sample Community College<br/> Theatre Lobby Renovation<br/></td><td>Renovation of the lobby</td><td>Sample Architects, PLLC <br/> Contact: Someone<br/></td></tr></table>`); const o = await run('tbr-bids'), x = good('TN Board of Regents', /Theatre Lobby Renovation/, iso(20), o); ok('TN Board of Regents: college and number kept', x && /Sample Community College/.test(x.owner) && /033-09-2026/.test(x.bidNumber), x); }
{ page('uthsc-bids', `<h2>Invitations to Bid</h2><ul><li><a href="https://files.example/ut1.pdf">Sample Hall Laboratory Renovation</a><ul><li>Post Date: ${long(-3)}</li></ul></li></ul><h2>Bid Results</h2>`); const o = await run('uthsc-bids'); good('UT Health Science Center', /Sample Hall Laboratory/, '', o); }
{ page('fayette-rfps', `<h1>RFP Opportunities</h1><table class="pe-table"><tr><td><a href="https://files.example/f1.pdf">Sample Courthouse ADA Door Replacement</a></td><td>Pre-Bid Meeting: ${long(9)}</td></tr><tr><td><a href="https://files.example/f2.pdf">Sample Library Roof Repair</a></td><td>2024</td></tr></table>`);
  const o = await run('fayette-rfps'), x = good('Fayette County', /ADA Door/, '', o); ok('Fayette County: the pre-bid meeting is not taken for the bid date; an old year stays out', x && !x.bidDue && !find(/Library Roof Repair/) && JSON.stringify(x).includes('pre-bid'), x); }
{ page('uca', `<div>Bid Number &amp; Description: UCA-27-901 Sample Track Building Repair Opening Date: ${long(25)} Buyer: x</div>`); const o = await run('uca'); good('Univ. of Central Arkansas', /Sample Track Building/, iso(25), o); }
{ const px = src('daily-news'), day = iso(0).slice(0, 10); pages[px.urlFor(day)] = { html: `<h1>PUBLIC NOTICES</h1><a id="bid"></a><table><tr><td>1</td><td></td><td>LEGAL NOTICE TO BIDDERS Sealed bids will be received by Sample County Housing, for RFP #27-901 Sample Community House Renovation Due Date: ${long(22)}. The deadline is firm. Bd90001</td></tr></table><a id="court"></a><table><tr><td>2</td><td></td><td>Sample court notice Bd1</td></tr></table>` };
  const o = await run('daily-news'), x = good('The Daily News', /Sample Community House Renovation/, iso(22), o); ok('The Daily News: only the bid part of the legal notices is read', o.found === undefined || o.found <= 1 || !find(/court notice/i), o); }

/* B. the same job on two sites = one lead */
{ clear(); page('hubcity-room', `<a class="list-group-item" href='/DisplayJob.aspx?id=910'>Sample Middle School Gym Roof Replacement<br/>Bid Date: ${us(18)}</a>`); await run('hubcity-room');
  page('tlm-bids', `<main><h4 class="fusion-title-heading">Sample Middle School Gym Roof Replacement</h4><p>Job No. 26-910 Bids Due: ${long(18)} at 2:00 p.m.</p></main>`); const o = await run('tlm-bids'); ok('B1 one bid on two sites is one lead', inbox().filter(i => /Middle School Gym Roof/.test(i.title)).length === 1, [o, titles()]); }

/* C. the first look is quiet; what is new later is told as always */
{ clear(); const BA = require(path.join(BUILD, 'netlify/functions/_lib/bid-alerts.js')), real = BA.make, told = []; BA.make = e => Object.assign({}, real(e), { notifyNew: async l => { told.push(...l.map(i => i.title)); return { sent: l.length }; } });
  const cc = (n, t) => `<a class="list-group-item" href='/DisplayJob.aspx?id=${n}'>${t}<br/>Bid Date: ${us(18)}</a>`;
  page('hubcity-room', cc(920, 'Sample City Hall Renovation')); await run('hubcity-room'); ok('C1 the first look at a new site: the lead is there, nobody is told', !!find(/Sample City Hall/) && !told.length, told);
  page('hubcity-room', cc(920, 'Sample City Hall Renovation') + cc(921, 'Sample Fire Station Addition')); await run('hubcity-room'); ok('C2 the next day only the new bid is told', told.length === 1 && /Fire Station/.test(told[0]), told); BA.make = real; }

/* D. a general contractor's work, a doubtful one with a note, and what is not ours */
{ const g = t => { const o = BW._test.BF.check(t, '', { allBids: true, maybe: true }); return o.ok ? (o.hit === 'check' ? 'check' : 'yes') : 'no'; };
  const yes = ['Sample Hall Roof Replacement', 'Gym HVAC Replacement', 'Interior Painting, City Hall', 'Flooring Replacement at Sample School', 'New Fire Station', 'Demolition of Vacant Houses', 'Fire Damage Restoration, Unit 4', 'On-Call Building Repair Services', 'Concrete Sidewalk and Ramp Repair at Sample School'];
  const no = ['Purchase of Two Police Vehicles', 'Milk and Bread for School Cafeterias', 'Student Information Software', 'Copier Lease', 'Janitorial Supplies'];
  ok('D1 our kind of work comes in', yes.every(t => g(t) !== 'no'), yes.map(t => [t, g(t)])); ok('D2 vehicles, food and software stay out', no.every(t => g(t) === 'no'), no.map(t => [t, g(t)]));
  clear(); page('coahoma-cc', `<h4>Bid 77 Sample Memorial Gym</h4><p>Advertisement <a href="https://files.example/SampleGymAd.pdf">open</a></p>`); const o = await run('coahoma-cc'), x = find(/Memorial Gym/); ok('D3 not clearly building work: kept, with "Check" on it', x && /check/i.test(JSON.stringify(x)), [o, x]); }

/* E. one site down never stops the others; robots.txt that says no is respected */
{ clear(); page('hubcity-room', `<a class="list-group-item" href='/DisplayJob.aspx?id=930'>Sample Clinic Renovation<br/>Bid Date: ${us(18)}</a>`); pages[src('uca').url] = { status: 503, html: '' }; const a = await run('uca'), b = await run('hubcity-room'); ok('E1 a site that is down says so', a.ok === false || /503|answer/i.test(a.why || a.error || ''), a); ok('E2 the next site still comes in', !!find(/Sample Clinic/));
  pages['https://www.coahomacc.edu/robots.txt'] = { html: 'User-agent: *\nDisallow: /openbids/' }; calls.length = 0; clear(); const r = await BW.runAll({ only: 'coahoma-cc', pauseMs: 0, noFlush: true, by: 'test', freshRobots: true }).then(o => o.sources.find(x => x.id === 'coahoma-cc')); ok('E3 robots.txt says no: the page is not opened', !calls.includes(src('coahoma-cc').url), [r, calls]); }

/* F. the site list */
{ const ids = BW.SOURCES.map(x => x.id); ok('F1 no site twice', new Set(ids).size === ids.length, ids.filter((x, i) => ids.indexOf(x) !== i)); const lost = BW.SOURCES.filter(x => !x.auto && !x.local && !x.how).map(x => x.id); ok('F2 every sign-up site says how', !lost.length, lost);
  const html = require('fs').readFileSync(path.join(BUILD, 'index.html'), 'utf8'), miss = BW.SOURCES.filter(x => x.auto).filter(x => !html.includes("id: '" + x.id + "', auto: true")).map(x => x.id); ok('F3 the CRM page lists the same sites', !miss.length, miss);
  ok('F4 no request names the company', !/grayco/i.test(String(BW._test.UA || require('fs').readFileSync(path.join(BUILD, 'netlify/functions/bid-watch.js'), 'utf8').match(/const UA = '([^']+)'/)[1]))); }
/* G. found by the independent check on real pages (12/28), here with made-up words */
{ clear(); for (const k in pages) if (/memphisdailynews/.test(k)) delete pages[k];
  const px = src('daily-news'), up = n => long(n).toUpperCase(), row = (n, t) => `<tr><td>1</td><td></td><td>LEGAL NOTICE TO BIDDERS ${t} Bd${n}</td></tr>`, paper = b => ({ html: `<h1>PUBLIC NOTICES</h1><a id="bid"></a><table>${b}</table><a id="court"></a>` });
  const day = new Date().toLocaleString('sv-SE', { timeZone: 'America/Chicago' }).slice(0, 10), back = px.also(day, true), next = px.also(day, false);
  [px.urlFor(day)].concat(back).forEach(u => { pages[u] = paper(''); });
  pages[back[12]] = paper(row(91001, `Sealed bids (or Request for Proposals, where indicated as RFP) will be received at the Office of the City of Memphis Purchasing Agent, Room 546, until 12:00 noon Wednesday, on the dates indicated below, for furnishing the City of Memphis with the following: GOODS AND/OR SERVICES DUE ${up(9)} (1) RFQ/ITB #990001 SAMPLE MOWER PARTS DIVISION: GENERAL SERVICES Project Note: call us. (2) RFQ/ITB #990002 FENCING AT SAMPLE LOCATIONS Project Note: call us. CONSTRUCTION PROJECTS DUE ${up(23)} (3) RFQ #990003 SAMPLE COMMUNITY CENTER ROOF REPLACEMENT Project Note: call us. By Order of the Mayor`)
    + row(91002, `Sample County Government has issued Sealed Bid number 20279901 – Sample Engineering Building Roof Replacement. Information regarding this Bid is on the website. SEALED BID 20279901 DUE DATE ${up(14)} AT 2:00 PM CST`)
    + row(91003, `ADVERTISEMENT FOR BIDS SAMPLE CONSERVANCY (Owner) is requesting Bids for the construction of the following Project: SAMPLE CONSERVANCY PAVILION REPAIRS Bids for the construction of the Project will be received at the Clubhouse until 2:00 PM local time on ${long(19)}.`));
  const o = await run('daily-news'), n1 = calls.filter(u => /notices\/20/.test(u)).length;
  ok('G1 the first look goes back three weeks of papers, once', back.length === 16 && n1 === 17 && next.length <= 2, [n1, next]);
  const f = find(/FENCING AT SAMPLE/i), rf = find(/SAMPLE COMMUNITY CENTER ROOF/i); ok('G2 a City notice with three bids: each building one is its own lead with its own day', f && rf && f.bidDue.startsWith(iso(9)) && rf.bidDue.startsWith(iso(23)) && /990003/.test(rf.bidNumber) && !find(/MOWER/i), [o, inbox().map(i => [i.title, i.bidDue])]);
  ok('G3 the job\'s own name, not the first words of the notice', find(/^Sample Engineering Building Roof Replacement$/) && find(/^SAMPLE CONSERVANCY PAVILION REPAIRS$/i), titles());
  calls.length = 0; await run('daily-news'); const n2 = calls.filter(u => /notices\/20/.test(u)).length; ok('G4 the next look: two or three papers only', n2 >= 2 && n2 <= 3, calls); }
{ const fd = BW._test.firstDue; ok('G5 the day the work must be done, or a pre-bid meeting alone, is not the bid date', !fd(`Taking bids for new doors. There is a pre-bid meeting for contractors on ${long(9)}, at 9:00 a.m. The doors must be installed and billed to the county no later than ${long(60)}.`) && fd(`Pre-bid meeting ${long(9)}. Bids due ${long(20)}. The work must be completed by ${long(90)}.`).startsWith(iso(20)) && fd(`Completed bids must be received by ${long(20)}`).startsWith(iso(20))); }
{ clear(); page('fayette-schools', `<a href="https://files.example/ADA.pdf">ADA RFQ</a>`); const a = await run('fayette-schools'); page('fayette-rfps', `<h1>RFP Opportunities</h1><table class="pe-table"><tr><td><a href="https://files.example/f1.pdf">Sample Health Office ADA Entrance Doors</a></td><td>${long(20)}</td></tr></table>`); await run('fayette-rfps');
  ok('G6 "ADA RFQ" of the schools and the county\'s ADA doors stay two leads', inbox().length === 2 && !!find(/^Fayette Schools/), [a, titles()]); }
{ clear(); page('tlm-bids', `<main><h4 class="fusion-title-heading">Sample Bottoms Visitor Center, Maintenance Facility, and Amenities</h4><p>Job No. J-9117 Bids Due: ${long(18)} at 2:00 p.m.</p></main>`); await run('tlm-bids'); page('hubcity-room', `<a class="list-group-item" href='/DisplayJob.aspx?id=940'>Sample Bottoms Visitor Center<br/>Bid Date: ${us(18)}</a><a class="list-group-item" href='/DisplayJob.aspx?id=941'>Sample Bottoms Visitor Center<br/>Bid Date: ${us(25)}</a>`); await run('hubcity-room');
  ok('G7 the short name in a plan room joins the architect\'s long one, only when the bid day is the same', inbox().length === 2, titles()); }
{ const st = src('tn-stream'); ok('G8 a state list that names only the park: Fuller and Herb Parsons are near, the Smokies are not', st.near.test('Concessions building at Herb Parsons Lake') && st.near.test('T.O. Fuller State Park repair') && !st.near.test('Roan Mountain State Park cabin repair')); }
console.log(R.every(Boolean) ? 'ALL PASS ' + R.length + '/' + R.length : 'FAILED ' + R.filter(x => !x).length + '/' + R.length); process.exit(R.every(Boolean) ? 0 : 1);
