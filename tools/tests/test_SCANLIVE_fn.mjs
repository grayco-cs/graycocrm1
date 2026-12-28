// Owner 12/28: "is the lead scan working cuz i dont have many new jobs in here".
// node tools/tests/test_SCANLIVE_fn.mjs [build-dir]   — made-up pages, people and jobs; in-memory database; nothing leaves this computer.
//   A. building work that was left out by its name comes in; things, services, consultants and roads' own rules stay as they were
//   B. the first morning: about 45 new bids at once — each project once, nothing old again, no text, no e-mail, nobody assigned, no portal draft, no priority
//   C. the next day only a new bid is told
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), BUILD = path.resolve(process.argv[2] || '.');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test', SUPABASE_SERVICE_KEY: 'sb_secret_test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.example', PLANS_FETCH: '0' });
['ANTHROPIC_API_KEY', 'BID_ALERTS_OFF', 'BID_PORTAL_DRAFTS', 'BID_PORTAL_AUTO', 'LEAD_HOLD', 'SAM_API_KEY', 'SMS_ALERTS_OFF', 'OWNER_EMAILS', 'BID_ALERT_TO', 'URL', 'DEPLOY_PRIME_URL', 'TWILIO_FROM_ALERTS'].forEach(k => delete process.env[k]);
const F = p => path.join(BUILD, 'netlify/functions', p), BW = require(F('bid-watch.js')), BI = require(F('bid-inbox.js')), AUTO = require(F('_lib/automations.js'));
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? Object.assign(AUTO.defaults(), { staff_text_alerts: true }) : null, put: async () => true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 900))); };
/* a Tuesday 10 AM in Memphis, so the staff quiet hours never hide a message in this test */
const RD = Date, T0 = RD.now(); let T = RD.parse('2027-01-05T16:00:00Z'); const now = () => T + (RD.now() - T0);
globalThis.Date = class extends RD { constructor(...a){ super(...(a.length ? a : [now()])); } static now(){ return now(); } };
const d = n => new Date(now() + n * 864e5), us = n => { const x = d(n); return ('0' + (x.getMonth() + 1)).slice(-2) + '/' + ('0' + x.getDate()).slice(-2) + '/' + x.getFullYear(); }, iso = n => d(n).toISOString().slice(0, 10), long = n => d(n).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

/* ── A. the words ── */
{ const g = (t, c) => { const o = BW._test.BF.check(t, c || '', { allBids: true, maybe: true }); return o.ok ? (o.hit === 'check' ? 'check' : 'yes') : 'no'; };
  const yes = ['Medical Clinic Interior Painting', 'Computer Lab Flooring', 'Bus Lot Fencing', 'Food Service Area Ceiling Repairs', 'Food Bank Warehouse Roof', 'Carpet Replacement, Sample Library', 'Skylight Replacement at Sample Gym', 'Gutter Repairs, Building 4', 'Water Heater Replacement, Sample School', 'Rooftop Unit Replacement', 'Hail Damage, Sample City Hall', 'Raze Two Vacant Houses',
    'Housing Rehab, 12 Sample Street', 'Weatherization of Four Homes', 'Sheetrock and Paint, Unit 9', 'Refurbishment of Sample Courtroom', 'Security Vestibules, Three Sample Schools', 'Wheelchair Ramp at Sample Annex', 'Vacant Unit Turns, Sample Apartments', 'New Classroom Wing', 'Sample Police Station', 'Air Conditioning Replacement at Sample Annex', 'Removal of Condemned Structures',
    'Roof Replacement, Sample Hall', 'Window and Door Replacement', 'Plumbing Repairs, Sample Dorm', 'Drywall Repair', 'New Sample Fire Station', 'ADA Restroom Remodel'];
  const no = ['Medical Office Supplies', 'Computer Lab Chairs', 'Food Service Equipment Repair', 'Fleet Shop Parts', 'Bus Air Conditioning Repair', 'Truck Repair', 'Bus Engine Repair', 'Insurance Broker Services', 'Training Room Tables', 'Classroom Projectors', 'Classroom Rugs', 'Police Station Janitorial Services', 'Jail Telephone Services', 'Jail Food Services', 'Animal Control Software', 'Window Cleaning, City Hall', 'Carpet Purchase',
    'Purchase of Windows for Office', 'Handyman Tools', 'Product Demo of Software', 'Food Bank Milk', 'Engineering Services for Classroom Wing', 'Grease Trap Pumping', 'Flood Insurance', 'Traffic Study', 'Milk and Bread', 'Purchase of Two Patrol Vehicles', 'Copier Lease'];
  ok('A1 building work comes in (' + yes.length + ' names)', yes.every(t => g(t) !== 'no'), yes.filter(t => g(t) === 'no'));
  ok('A2 goods, services, vehicles and consultants stay out (' + no.length + ' names)', no.every(t => g(t) === 'no'), no.filter(t => g(t) !== 'no')); }

/* ── the made-up world ── */
const EM = { o1: 'ann.owner@example.com', o2: 'ben.owner@example.com', pm: 'pat@example.com', est: 'eddie@example.com', off: 'olive@example.com' };
const USERS = [['Ann Owner', EM.o1, 'Admin', '9015552001'], ['Ben Owner', EM.o2, 'Admin', '9015552002'], ['Pat Miller', EM.pm, 'Project Manager', '9015552003'], ['Eddie Est', EM.est, 'Estimator', '9015552004'], ['Olive Office', EM.off, 'Office', '9015552005']].map((u, i) => ({ id: 'u' + i, name: u[0], email: u[1], role: u[2], cell: u[3], active: true, createdAt: '20' + (19 + i) + '-01-01T12:00:00Z' }));
const DB = {}, SMS = [], MAIL = [], PUSH = [], pages = {}; let N = 0;
const put = (k, v) => { DB[k] = { key: k, value: v, updated_at: new RD(RD.now() + (++N)).toISOString() }; }, val = k => { const v = (DB[k] || {}).value; return typeof v === 'string' ? JSON.parse(v) : v; };
const resp = (status, body, u, h) => ({ ok: status < 300, status, url: u, headers: { get: k => (h || {})[k.toLowerCase()] || null }, text: async () => body, json: async () => JSON.parse(body || 'null'), arrayBuffer: async () => new ArrayBuffer(0) });
globalThis.fetch = async (u, o) => {
  o = o || {}; u = String(u); const m = (o.method || 'GET').toUpperCase(), h = new URL(u);
  if (h.host === 'sb.test') { const js = v => resp(200, JSON.stringify(v), u), t = h.pathname.split('/').pop(), q = h.searchParams;
    if (t === 'gc_staff') return js(USERS.map(x => ({ email: x.email, role: x.role, name: x.name, active: true })));
    if (t !== 'gc_kv' && t !== 'gc_lead_inbox_kv') return js([]);
    const k = q.get('key') || '', one = k.replace(/^eq\./, '');
    if (m === 'GET') { if (k.startsWith('in.(')) return js(k.slice(4, -1).split(',').map(x => DB[x.replace(/"/g, '')]).filter(Boolean)); return js(DB[one] ? [DB[one]] : []); }
    if (m === 'POST') { [].concat(JSON.parse(o.body)).forEach(x => put(x.key, x.value)); return resp(201, '', u); }
    if (m === 'PATCH') { const at = (q.get('updated_at') || '').replace(/^eq\./, ''); if (!DB[one] || (at && DB[one].updated_at !== at)) return js([]); put(one, JSON.parse(o.body).value); return js([DB[one]]); }
    return js([]); }
  if (h.host === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(o.body))); return resp(201, '{"sid":"SM1"}', u); }
  if (h.host === 'api.resend.com') { MAIL.push(JSON.parse(o.body)); return resp(200, '{"id":"m1"}', u); }
  if (/push|fcm|notify/.test(h.host)) { PUSH.push(u); return resp(201, '', u); }
  const p = pages[u]; return p === undefined ? resp(404, '', u) : resp(200, p, u);
};
if (BI._test && BI._test.resetKvTable) BI._test.resetKvTable();
const src = id => BW.SOURCES.find(x => x.id === id), inbox = () => val('gc_lead_inbox') || [], alerted = () => (val('gc_lead_inbox_alerts') || {}).sent || [], day = () => BW.runAll({ pauseMs: 0, noFlush: true, by: 'schedule' });
const hub = l => l.map(b => `<a class="list-group-item" href='/DisplayJob.aspx?id=${b[0]}'>${b[1]}<br/>Bid Date: ${us(b[2])}</a>`).join('');
const tlm = l => '<main>' + l.map(b => `<h4 class="fusion-title-heading">${b[1]}</h4><p>Job No. ${b[0]} Bids Due: ${long(b[2])} at 2:00 p.m.</p>`).join('') + '</main>';
const civic = l => l.map(b => `<a href="/bids.aspx?bidID=${b[0]}">${b[1]}</a> Bid No. ${b[0]}-27 Status: Open Closes: ${us(b[2])} `).join('');
const PLACES = 'Alder Birch Cedar Dogwood Elmwood Fairview Garnet Hickory Ivory Juniper Kestrel Laurel Magnolia Nutmeg Orchard Poplar Quarry Redbud Sycamore Tulip Umber Violet Willow Yarrow Zinnia Amber Bluff Canyon Delta Ember'.split(' '), WORK = ['Gym Roof Replacement', 'Library Renovation', 'Clinic Flooring Replacement', 'Annex HVAC Replacement', 'Hall Interior Painting'];
const mk = (n, from, id) => Array.from({ length: n }, (_, i) => [id + i, 'Sample ' + PLACES[(from + i) % 30] + ' ' + WORK[(from + i) % 5], 10 + (i % 25)]);
const H = mk(18, 0, 700), TL = mk(12, 18, 26900), B = [[601, 'Sample Old Annex Roof Repair', 12], [602, 'Medical Clinic Interior Painting at Sample Plaza', 15], [603, 'Sample Depot Drywall Repair', 16], [604, 'Purchase of Patrol Vehicles', 16]], M = mk(8, 7, 800).map((b, i) => [b[0], 'Sample ' + ['North', 'South', 'East', 'West', 'Upper', 'Lower', 'Central', 'Harbor'][i] + ' Center ' + WORK[i % 5], b[2]]);

/* ── B. the first morning ── */
put('users', USERS); put('gc_bids', []); put('bids', []);
const old = (n, t, key, x) => Object.assign({ id: 'LI-' + n, title: t, status: 'new', source: 'Old list', origin: 'watch', bidRole: 'prime', type: 'government', watchKeys: [key], receivedAt: d(-6).toISOString(), updatedAt: d(-6).toISOString(), rev: 2 }, x);
put('gc_lead_inbox', [old('old1', 'Sample Old Annex Roof Repair', 'w:bartlett:bid601'), old('old2', 'Sample Depot Drywall Repair', 'w:bartlett:bid603', { status: 'dismissed' })]);
put('leads', [{ id: 'LEADIN-old1', inboxId: 'LI-old1', name: 'Sample Old Annex Roof Repair', stage: 'New Lead', createdAt: d(-6).toISOString() }]);
/* yesterday's look, by the version before this one: Bartlett was read, Millington never answered, the new places were never looked at */
put('gc_bid_watch_status', { sources: { bartlett: { at: d(-1).toISOString(), ok: true, http: 200, look: 'r2-00000000', parsed: 4, url: src('bartlett').url }, millington: { at: d(-1).toISOString(), ok: false, http: 403, why: 'did not answer' } } });
put('gc_bid_watch_seen', { bartlett: { bid601: iso(-6), bid602: iso(-6), bid603: iso(-6), bid604: iso(-6) } });
pages[src('hubcity-room').url] = hub(H); pages[src('tlm-bids').url] = tlm(TL.concat([[26990, H[0][1], H[0][2]], [26991, H[1][1], H[1][2]]]));
pages[src('bartlett').url] = civic(B); pages[src('millington').url] = civic(M);
const o1 = await day(), L1 = inbox(), fresh = L1.filter(i => !/^LI-old/.test(i.id)), names = fresh.map(i => i.title.toLowerCase());
console.log('  the first morning: ' + fresh.length + ' new leads');
ok('B1 every open building job of the four sites is a lead (39), the patrol cars are not', fresh.length === 39 && !names.some(t => /vehicle/.test(t)), [fresh.length, names]);
ok('B2 each project once, also when it is on two sites', new Set(names).size === names.length, names.filter((t, i) => names.indexOf(t) !== i));
ok('B3 a lead that was there stays as it was, a dismissed one stays dismissed, neither comes again', L1.filter(i => /Old Annex/.test(i.title)).length === 1 && L1.find(i => i.id === 'LI-old1').rev === 2 && L1.filter(i => /Depot Drywall/.test(i.title)).length === 1 && L1.find(i => i.id === 'LI-old2').status === 'dismissed', L1.filter(i => /Old Annex|Depot/.test(i.title)));
ok('B4 no text to anybody', SMS.length === 0, SMS.slice(0, 3)); ok('B5 no pile of e-mails (one summary at most)', MAIL.length <= 1, [MAIL.length, MAIL.map(m => m.subject)]); ok('B6 no phone notices, and none of them is handed to the alerts', PUSH.length === 0 && alerted().length === 0, [PUSH, alerted()]);
ok('B7 nobody is assigned by itself', fresh.every(i => !i.pm && !i.pmEmail && !i.estimator && !i.estimatorEmail && !(i.coAssignees || []).length), fresh.filter(i => i.pm || i.estimator).slice(0, 2));
ok('B8 no priority is set by the program', fresh.every(i => !i.priority && !(i.leadExtra || {}).priority), fresh.filter(i => i.priority).slice(0, 2));
ok('B9 nothing goes to the bid portal', fresh.every(i => !i.portal || !i.portal.jobId) && !Object.keys(DB).some(k => /portal/i.test(k) && /Sample /.test(JSON.stringify(DB[k].value))), Object.keys(DB));
ok('B10 every one says which site it is from and, where the site gives it, its bid date', fresh.every(i => i.source && i.bidDue), fresh.filter(i => !i.source || !i.bidDue).slice(0, 2));
ok('B11 no to-do is made for anybody', !(val('gc_office_tasks') || []).length, val('gc_office_tasks'));
/* the same morning once more (a second start): nothing twice */
await day(); ok('B12 a second look the same day adds nothing and tells nobody', inbox().length === L1.length && !SMS.length && MAIL.length <= 1, [inbox().length, SMS.length, MAIL.length]);

/* ── C. the next day ── */
T += 864e5;
pages[src('bartlett').url] = civic(B.concat([[605, 'Sample Riverside School Reroof', 20]])); await day();
const nu = inbox().filter(i => /Riverside/.test(i.title));
ok('C1 the next day the one new bid comes in and is the only one that is handed to the alerts', nu.length === 1 && inbox().length === L1.length + 1 && alerted().length === 1 && alerted()[0].id === nu[0].id, [nu.length, inbox().length, alerted()]);
ok('C2 a bid nobody has yet texts nobody (the text rules as they are today): it waits in Leads', SMS.length === 0 && !(val('gc_staff_bell') || []).length, [SMS, val('gc_staff_bell')]);
console.log(R.every(Boolean) ? 'ALL PASS ' + R.length + '/' + R.length : 'FAILED ' + R.filter(x => !x).length + '/' + R.length); process.exit(R.every(Boolean) ? 0 : 1);
