// Owner 12/25: "I'm scanning a lot of sites I should be getting a lot more leads in". Every step from "page read" to "on the Leads list",
// on the real public bid pages as they were on 12/27/2026 (tools/tests/fixtures/leadscan: phone numbers, e-mails and names of people taken off).
// node tools/tests/test_LEADSTEP_fn.mjs <build-dir>   — in-memory database, clock set to that day, nothing leaves this computer.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), BUILD = path.resolve(process.argv[2] || '.'), FX = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/leadscan');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test', ANTHROPIC_API_KEY: '', PLANS_FETCH: '0', BID_PORTAL_DRAFTS: '0', LEAD_HOLD: '0', PLANROOM_AUTO: '0', URL: '', DEPLOY_PRIME_URL: '' });
const RealDate = Date; let SHIFT = RealDate.UTC(2026, 11, 27, 18, 0, 0) - RealDate.now();
globalThis.Date = class extends RealDate { constructor(...a){ if (a.length) super(...a); else super(RealDate.now() + SHIFT); } static now(){ return RealDate.now() + SHIFT; } };
const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
const BW = require(path.join(BUILD, 'netlify/functions/bid-watch.js'));
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 3000))); };
let DB = {}, n0 = 0; const put = (k, v) => { DB[k] = { key: k, value: JSON.parse(JSON.stringify(v)), updated_at: new Date(Date.now() + ++n0).toISOString() }; };
const resp = (status, body, u, h) => ({ ok: status < 300, status, url: u, headers: { get: k => (h || {})[k.toLowerCase()] || null }, text: async () => body, json: async () => JSON.parse(body || 'null'), arrayBuffer: async () => new ArrayBuffer(0) });
const fx = f => fs.readFileSync(path.join(FX, f), 'utf8'), pages = {}, asked = [], sent = [];
globalThis.fetch = async (u, o) => {
  o = o || {}; u = String(u); const m = (o.method || 'GET').toUpperCase(), mm = /^https:\/\/sb\.test\/rest\/v1\/([a-z_]+)(?:\?(.*))?$/.exec(u);
  if (mm) { const q = new URLSearchParams(mm[2] || ''), js = v => resp(200, JSON.stringify(v), u); if (mm[1] !== 'gc_lead_inbox_kv') return js([]);
    if (m === 'GET') { const r = DB[(q.get('key') || '').slice(3)]; return js(r ? [r] : []); }
    if (m === 'POST') { [].concat(JSON.parse(o.body)).forEach(x => put(x.key, x.value)); return resp(201, '', u); }
    if (m === 'PATCH') { const k = q.get('key').slice(3); if (!DB[k] || DB[k].updated_at !== (q.get('updated_at') || '').slice(3)) return js([]); put(k, JSON.parse(o.body).value); return js([DB[k]]); } return js([]); }
  if (m === 'POST' && /admin-ajax\.php\?action=get_wdtable&table_id=8$/.test(u)) { asked.push(u); return pages.TABLE === 'PAUSED' ? resp(503, '{"paused":true}', u, { 'x-gc-paused': '1' }) : pages.TABLE ? resp(200, pages.TABLE, u) : resp(500, '', u); }
  if (m !== 'GET' || /resend|twilio|webpush/.test(u)) { sent.push(u); return resp(200, '{}', u); }
  asked.push(u); const p = pages[u]; if (p === undefined) return resp(404, '', u);
  if (o.headers && p.etag && o.headers['If-None-Match'] === p.etag) return resp(304, '', u);
  return resp(p.status || 200, p.html, u, { etag: p.etag || '' }); };
const src = id => BW.SOURCES.find(x => x.id === id), kv = k => (DB[k] || {}).value, inbox = () => kv('gc_lead_inbox') || [], stat = id => kv('gc_bid_watch_status').sources[id] || {};
const NEXT = 'https://www.scsk12.org/procurement25/?PN=232&byyear=2027&bym=January&page=1';
const load = etag => { ['mscaa', 'tn-stream', 'a2h-planroom', 'mr-planroom', 'ms-bob', 'ar-dba', 'mt-juliet', 'cookeville', 'astate', 'mata', 'fayette-schools', 'fayette-county', 'jonesboro', 'gallatin', 'uofm', 'tn-cpo', 'arlington', 'collierville-schools', 'mscs'].forEach(id => { pages[src(id).url] = { html: fx(id + '.html'), etag }; });
  pages[src('desoto-county').url] = { html: '<rss><channel><item><title>Parks</title><link>https://www.desotocountyms.gov/101/Parks</link><description>County parks</description></item></channel></rss>', etag };   /* its feed lists web pages, so the Bids page is read (as live) */
  pages[src('desoto-county').html] = { html: fx('desoto-county.html'), etag }; pages[src('bartlett-schools').url] = { html: fx('bartlett-schools.html'), status: 403 }; pages[NEXT] = { html: fx('mscs.next.html') }; pages.TABLE = fx('ar-dba.table.json'); };
const run = () => { BI._test.resetKvTable(); return BW.runAll({ pauseMs: 0, noFlush: true, by: 'schedule' }); };
const staff = async () => { const f = BI._test.liteList || BI._lib.liteList; return f(inbox()).items; };   /* what the CRM's Leads page is given (?leads=1) */
/* who is told: the alert step itself is replaced by a counter (nothing is sent from a test) */
const told = [];
{ const L = BI._lib, real = L.afterStore; L.afterStore = async (res, items, opt) => { const n = (res || []).filter(r => r.action === 'added').length; if (n && !(opt && opt.quiet)) told.push({ n, group: !!(opt && opt.group) }); return real(res, items, Object.assign({}, opt, { quiet: true })); }; }

/* 1. an ordinary morning: what the real pages hold, and what of it is on the Leads list */
load(''); const o1 = await run(), L1 = await staff(), T1 = L1.map(i => i.title).join(' | '), S = o1.steps || {};
console.log('  steps:', JSON.stringify(S), ' on the Leads list:', L1.length);
ok('1a the open construction bids of the real pages are on the Leads list (33 projects or more)', L1.length >= 33, [L1.length, T1]);
ok('1b Arkansas: the open ones of its table, not only the ten oldest lines (Jacksonport, AREC)', /Jacksonport SP Maintenance/.test(T1) && /AREC Building Upgrades/.test(T1) && !/Highway 96|1734/.test(T1), T1);
{ const j = L1.find(i => /Jacksonport/.test(i.title)) || {}; ok('1c with its date, number and ad, and no made-up town', /^2027-01-14/.test(j.bidDue) && j.bidNumber === '9002719' && /9002719/.test((j.plansLinks || [{}])[0].url || '') && !j.city, j); }
{ const f = inbox().find(i => /Fall Creek Falls/.test(i.title)) || {}; ok('1d Tennessee: a bid whose year was typed wrong comes in, without a date, and says so', f.id && !f.bidDue && (f.notes || []).some(x => /01\/07\/2026.*Check the year/.test(x)), f); }
ok('1e Memphis-Shelby County Schools: next month\'s list is read too', asked.includes(NEXT) && stat('mscs').parsed >= 6, [stat('mscs')]);
ok('1f old, closed and awarded ones, vehicles, supplies and services stay out', !/Tabulation|Tanker|Sheriff Vehicles|Janitorial|Legal|Insurance|Uniform|Awarded/i.test(T1), T1);
ok('1g one project on two plan rooms / two pages = one lead', ['Overton Park Conservancy', 'National Guard Armory', 'Boswell Regional', 'Boiler Repair'].every(x => L1.filter(i => i.title.indexOf(x) >= 0).length === 1), T1);
ok('1h the steps add up: found = over + filtered + too far + known + set aside + joined + added', S.found > 60 && S.found === S.over + S.filtered + S.tooFar + S.known + S.aside + S.joined + S.added, S);

const FIRST = ['bartlett-schools', 'arlington', 'collierville-schools'].map(stat);

/* 2. the day after: nothing twice, nobody told again */
{ const n = inbox().length, t = told.length; await run(); ok('2 the next morning the same pages add nothing and tell nobody', inbox().length === n && told.length === t, [n, inbox().length, told]); }

/* 3. "seen" by a run that was cut off before it saved: every bid marked seen, no lead, the pages have not changed since */
const allSeen = JSON.parse(JSON.stringify(kv('gc_bid_watch_seen'))), full = inbox().length, status = JSON.parse(JSON.stringify(kv('gc_bid_watch_status')));
const lost = async (look, extra) => { DB = {}; load('"same"'); const st = JSON.parse(JSON.stringify(status)); Object.keys(st.sources).forEach(k => { const x = st.sources[k]; if (look) x.look = look; x.etag = '"same"'; }); put('gc_bid_watch_seen', allSeen); put('gc_bid_watch_status', st); if (extra) put('gc_lead_inbox', extra); told.length = 0; return run(); };
{ const o = await lost('r1-' + String(stat('mt-juliet').look || '').split('-').pop()); const L = await staff(); const n = inbox().length;
  ok('3a the next look brings every one of them in', n === full, [n, full, o.steps]); ok('3b quietly: nobody gets a text or an e-mail for them', told.length === 0, told);
  await run(); ok('3c once: the look after that adds nothing', inbox().length === n && told.length === 0, [n, inbox().length, told]); ok('3d they are on the Leads list', L.length === full, L.length); }
/* 4. the same state, but some are leads already or were set aside by the office */
{ const mk = (id, title, x) => Object.assign({ id, title, status: 'imported', origin: 'email', source: 'RKA Planroom', receivedAt: '2026-12-20T15:00:00.000Z', updatedAt: '2026-12-20T15:00:00.000Z', rev: 4, leadId: 'LEADIN-' + id, watchKeys: [], sources: [{ name: 'RKA Planroom' }] }, x);
  await lost('r1-x', [mk('LI-a', 'P-490 - Fire Station 1 Renovation', { city: 'Mt. Juliet', state: 'TN', bidDue: '2027-01-06', pm: 'Sample PM' }), mk('LI-b', '39 Depot Street Phase One Parking Lot Addition', { city: 'Cookeville', state: 'TN', bidDue: '2027-01-14T10:00', status: 'dismissed', reason: 'Not interested' })]);
  const L = inbox(); ok('4a a lead we have (from an e-mail) is not doubled and keeps its person', L.filter(i => /Fire Station 1 Renovation/.test(i.title)).length === 1 && L.find(i => i.id === 'LI-a').pm === 'Sample PM', L.filter(i => /Fire Station/.test(i.title)).map(i => i.id));
  ok('4b one the office set aside stays set aside', L.filter(i => /39 Depot/.test(i.title)).length === 1 && L.find(i => i.id === 'LI-b').status === 'dismissed'); ok('4c everything else came in', L.length === full, [L.length, full]); }
/* 5. one lost bid on an unchanged site list, later on (no second look planned): it still comes back when its page changes */
{ put('gc_lead_inbox', inbox().filter(i => !/BAY DOORS/i.test(i.title))); pages[src('mt-juliet').url].etag = '"new"'; told.length = 0; await run();
  ok('5a a bid that is on the page and in no lead comes in, seen before or not', inbox().filter(i => /BAY DOORS/i.test(i.title)).length === 1, stat('mt-juliet')); ok('5b quietly', told.length === 0, told); }
/* 6. a really new bid still tells people as always */
{ const u = src('cookeville').url; pages[u] = { etag: '"n2"', html: fx('cookeville.html').replace(/<\/body>/i, '<a href="bids.aspx?bidID=999">Sample City Hall Roof Replacement</a> Bid No. 26-999 Status: Open Closes: 1/20/2027 2:00 PM</body>') }; told.length = 0; await run();
  ok('6 a new bid: one lead, the normal alert', inbox().filter(i => /Sample City Hall Roof/.test(i.title)).length === 1 && told.length === 1 && told[0].n === 1, told); }
/* 7. sites that can not be read say what to do */
{ const [s1, s2, s3] = FIRST;
  ok('7a a site that refuses robots: "needs an e-mail sign-up" and how', /needs an e-mail sign-up/.test(s1.why) && /leads@/.test(s1.why) && !s1.ok && s1.need === 'signup', s1); ok('7b a "prove you are a person" page is not "the page changed"', /needs an e-mail sign-up/.test(s2.why) && !s2.ok, s2);
  ok('7c a page with no bids on it today is fine', /no open bids/.test(s3.why) && s3.ok && !s3.badSince, s3);
  ok('7d the wrong Lakeland (New York) is not read any more, Williamson County is by e-mail now', !src('lakeland-schools').auto && !src('williamson-county-tn').auto && !asked.some(u => /lakelandschools\.org|williamsoncounty/.test(u)));
  const u = src('mt-juliet').url, was = pages[u]; pages[u] = { status: 403, html: 'no' }; await run(); ok('7e one bad morning on a good site: "tried again tomorrow", no sign-up talk', /tried again tomorrow/.test(stat('mt-juliet').why) && !stat('mt-juliet').need, stat('mt-juliet')); pages[u] = was;
  pages.TABLE = 'PAUSED'; const n = inbox().length; await run(); ok('7f Arkansas while data-entry mode holds the call: nothing lost, and it says so', /data-entry mode/.test(stat('ar-dba').why) && inbox().length === n, stat('ar-dba')); pages.TABLE = fx('ar-dba.table.json'); }
/* 8. the morning check: steps only */
{ const LS = require(path.join(BUILD, 'netlify/functions/localsafe.js')), r = await LS.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { digest: '1' } }), l = JSON.parse(r.body || '{}').leads || {};
  const words = ['0', '1–5', '6–50', 'more than 50']; ok('8a found / over / filtered / too far / known / set aside / joined / added, in steps', l.lastLook && Object.keys(l.lastLook).length === 9 && Object.values(l.lastLook).every(v => words.includes(v)) && l.siteLeadsNow && Object.values(l.siteLeadsNow).every(v => words.includes(v)), l);
  ok('8b no site, no bid, no name in it', !/Memphis|Juliet|Roof|County|example|leads@/i.test(JSON.stringify(l)), l); }
/* 9. the CRM's own list of sites is the scanner's */
{ const h = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8'), i = h.indexOf('window.__GC_LDI_SOURCES__ = ['), w = {}; new Function('window', h.slice(i, h.indexOf('\n];', i) + 3))(w); const l = w.__GC_LDI_SOURCES__, by = {}; l.forEach(x => { by[x.id] = x; });
  const bad = BW.SOURCES.filter(x => x.auto).filter(x => !by[x.id] || !by[x.id].auto || by[x.id].url !== (x.html || x.url)).map(x => x.id), extra = l.filter(x => x.auto && !(src(x.id) || {}).auto).map(x => x.id);
  ok('9 same sites, same addresses, nothing that is not read', !bad.length && !extra.length, [bad, extra]); }
console.log(R.every(Boolean) ? 'ALL PASS ' + R.length + '/' + R.length : R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
