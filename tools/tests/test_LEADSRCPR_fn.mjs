// test_LEADSRCPR_fn.mjs <build-dir> — patch LEADSRCPR: a Lead Inbox lead from a plan room the prime / sub rule already recognizes
// (Memphis Reprographics → 'MR Plan Room', A2H → 'A2H Plan Room') gets that plan room as its source instead of "Other".
// No browser, made-up data only, nothing leaves this computer.
//   A. recordsFrom: an MR plan room e-mail the AI called "Other" → source 'MR Plan Room' (+ prime); A2H likewise; a PlanHub e-mail keeps
//      'PlanHub'; a plain GC e-mail stays 'Other'; a source the AI named (Government) is never replaced.
//   B. upsert: the new item's sources list carries the plan room; an older "Other" item from the MR plan room seen again gets the plan room
//      (its "Other" entry dropped, a new revision so the CRM lead picks it up); an older "Other" item from an unknown sender stays "Other";
//      a person's prime / sub choice does not hide the plan room.
//   C. the page: the Lead Inbox's Source filter lists 'MR Plan Room' and 'A2H Plan Room' (patch_LEADSRCPR.py, once).
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (m, c, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 400) : '')); } };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test' });
const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
const T = BI._test, L = BI._lib;

const due = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10);
const mail = (id, email, name, subject, text) => ({ id, messageId: id, from: { email, name, domain: email.split('@')[1] }, subject, text: text || subject + '. Bids due ' + due + ' 2:00 PM.', html: '', date: new Date().toISOString(), files: [], skipped: [], headers: {}, to: [], cc: [] });
const ai = (src, extra) => ({ ok: true, kind: 'public_bid', leads: [Object.assign({ source_board: src, project_name: 'Demo Town Trail Rehabilitation', owner: 'Town of Demoville', bid_due_date: due, bid_due_time: '14:00', city: 'Demoville', state: 'TN' }, extra || {})] });
const one = (m, a, links) => T.recordsFrom(m, a, links || T.linksOf(m), T.sourceHint(m, links || T.linksOf(m)), [], 'raw-1')[0];

console.log('A. the record an e-mail makes');
let r = one(mail('em-mr-1', 'publicprojects@memphisreprographics.com', 'Memphis Reprographics', 'Public projects out for bid: Demo Town Trail Rehabilitation'), ai('Other'));
ok('A1 MR plan room e-mail the AI called "Other" → source MR plan room', r && r.source === 'MR Plan Room', r && r.source);
const it1 = L.upsert([], r).items[0];
ok('A2 … stored as prime with the plan room in its sources (never "Other")', it1.bidRole === 'prime' && /Memphis Reprographics plan room/.test(it1.bidRoleWhy) && JSON.stringify(it1.sources.map(x => x.name)) === '["MR Plan Room"]', { role: it1.bidRole, src: it1.sources });
const mrLink = mail('em-mr-2', 'clerk@demoville.example', 'Demo Town Clerk', 'Invitation to bid: Demo Town Trail Rehabilitation', 'Plans are on https://www.mrplanroom.com/projects/12345/details/demo-trail . Bids due ' + due + '.');
r = one(mrLink, ai('Other'));
ok('A3 an e-mail whose plans are on mrplanroom.com → MR plan room', r.source === 'MR Plan Room', r.source);
r = one(mail('em-a2h-1', 'planroom@a2hplanroom.com', 'A2H Plan Room', 'New public project: Demo Park Pavilion'), ai('Other'));
ok('A4 A2H plan room e-mail the AI called "Other" → source A2H plan room', r.source === 'A2H Plan Room', r.source);
r = one(mail('em-ph-1', 'no-reply@planhub.com', 'PlanHub', 'Invitation to bid: Demo Clinic'), ai('PlanHub'));
ok('A5 a PlanHub e-mail stays PlanHub', r.source === 'PlanHub', r.source);
r = one(mail('em-gc-1', 'est@samplebuilders.example', 'Sample Builders LLC', 'Invitation to Bid: Demo Warehouse'), ai('Other', { gc_name: 'Sample Builders LLC' }));
ok('A6 a plain GC e-mail (no plan room) stays "Other"', r.source === 'Other', r.source);
r = one(mail('em-mr-3', 'publicprojects@memphisreprographics.com', 'Memphis Reprographics', 'Public projects out for bid'), ai('Government'));
ok('A7 a source the AI did name (Government) is not replaced', r.source === 'Government', r.source);

console.log('B. an item already in the Lead Inbox');
const t0 = '2026-12-08T15:00:00Z';
const oldMr = () => ({ id: 'LI-old-mr', title: 'Demo Town Trail Rehabilitation', source: 'Other', origin: 'email', type: 'government', status: 'new', rev: 2, receivedAt: t0, updatedAt: t0,
  sources: [{ name: 'Other', at: t0, ref: 'Public projects out for bid' }], bidRole: 'prime', bidRoleWhy: 'Memphis Reprographics plan room — public projects, bid as the prime',
  emails: [{ id: 'em-old', from: 'publicprojects@memphisreprographics.com', fromName: 'Memphis Reprographics', subject: 'Public projects out for bid', date: t0 }], emailIds: ['em-old'], plansLinks: [], files: [] });
const again = one(mail('em-mr-4', 'publicprojects@memphisreprographics.com', 'Memphis Reprographics', 'Public projects out for bid: Demo Town Trail Rehabilitation'), ai('Other'));
let o = L.upsert([oldMr()], Object.assign({}, again, { id: 'LI-old-mr' }));
let it = o.items.find(x => x.id === 'LI-old-mr');
ok('B1 an older "Other" MR item seen again → MR plan room, "Other" off its sources, a new revision', it.source === 'MR Plan Room' && !it.sources.some(x => x.name === 'Other') && it.sources.some(x => x.name === 'MR Plan Room') && it.rev === 3 && !it.alsoOn.includes('MR Plan Room'), { src: it.source, sources: it.sources, rev: it.rev, alsoOn: it.alsoOn, action: o.action });
const manual = Object.assign(oldMr(), { bidRole: 'sub', bidRoleManual: true, bidRoleBy: 'office' });
o = L.upsert([manual], Object.assign({}, again, { id: 'LI-old-mr' }));
it = o.items.find(x => x.id === 'LI-old-mr');
ok('B2 a person\'s prime / sub choice stays and does not hide the plan room', it.source === 'MR Plan Room' && it.bidRole === 'sub' && it.bidRoleManual === true, { src: it.source, role: it.bidRole });
const oldGc = { id: 'LI-old-gc', title: 'Demo Warehouse', source: 'Other', origin: 'email', type: 'commercial', status: 'new', rev: 1, receivedAt: t0, updatedAt: t0, sources: [{ name: 'Other', at: t0, ref: '' }],
  emails: [{ id: 'em-gc-old', from: 'est@samplebuilders.example', fromName: 'Sample Builders LLC', subject: 'Invitation to Bid: Demo Warehouse', date: t0 }], emailIds: ['em-gc-old'], plansLinks: [], files: [] };
const gcAgain = one(mail('em-gc-2', 'est@samplebuilders.example', 'Sample Builders LLC', 'Invitation to Bid: Demo Warehouse'), ai('Other', { project_name: 'Demo Warehouse', gc_name: 'Sample Builders LLC' }));
o = L.upsert([Object.assign({}, oldGc)], Object.assign({}, gcAgain, { id: 'LI-old-gc' }));
it = o.items.find(x => x.id === 'LI-old-gc');
ok('B3 an older "Other" item from an unknown GC stays "Other"', it.source === 'Other' && it.sources.some(x => x.name === 'Other'), { src: it.source, sources: it.sources });
ok('B4 planRoomSource: MR / A2H by name, nothing for PlanHub or an empty lead', L.planRoomSource({ source: 'Memphis Reprographics', type: 'commercial' }) === 'MR Plan Room'
  && L.planRoomSource({ type: 'commercial', plansLinks: [{ url: 'https://www.a2hplanroom.com/projects/public' }] }) === 'A2H Plan Room'
  && L.planRoomSource({ source: 'PlanHub', type: 'commercial' }) === '' && L.planRoomSource({}) === '' && L.planRoomSource(null) === '');

console.log('C. the page');
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const sl = /var SRC_LIST = (\[[^\]]*\]);/.exec(html);
let list = []; try { list = JSON.parse(sl[1].replace(/'/g, '"')); } catch (e) {}
ok('C1 the Lead Inbox Source filter lists MR plan room and A2H plan room (before Other)', list.includes('MR Plan Room') && list.includes('A2H Plan Room') && list.indexOf('MR Plan Room') < list.indexOf('Other'), list);
ok('C2 patch_LEADSRCPR is in the page once', html.split('/* patch LEADSRCPR */').length === 2);

console.log('D. a plan-room digest listing several projects');
const DL = require(path.join(BUILD, 'netlify/functions/_lib/digestlinks.js'));
const PRL = require(path.join(BUILD, 'netlify/functions/_lib/planroom.js'));
const PPL = require(path.join(BUILD, 'netlify/functions/_lib/planpick.js'));
const MR = 'https://www.mrplanroom.com/projects/';
const card = (title, href, more) => '<tr><td><h3>' + title + '</h3><p>Bids due ' + due + '. Demo County, TN.</p><a href="' + href + '">View Project</a>' + (more || '') + '</td></tr>';
const digestHtml = '<html><body><h1>Discover Latest Bidding Opportunities</h1><table>'
  + card('Demo Town Trail Rehabilitation', MR + '20001/details/demo-town-trail-rehabilitation')
  + card('Demo County Jail Roof Replacement', 'https://click.example-mailer.test/ls/click?upn=' + encodeURIComponent(MR + '20002/details/demo-county-jail-roof-replacement') + '&amp;x=1')
  + card('Demo Elementary School HVAC Upgrades', 'https://t.example-tracker.test/r/AbCdEf0123456789')
  + '</table><a href="https://www.mrplanroom.com/unsubscribe">Unsubscribe</a><a href="https://www.facebook.com/demo">f</a></body></html>';
const digest = Object.assign(mail('em-mr-dig-1', 'info@memphisreprographics.com', 'Memphis Reprographics', 'Discover Latest Bidding Opportunities', 'Discover Latest Bidding Opportunities'), { html: digestHtml });
const hops = [];
const fakeFetch = async (u, o) => { hops.push({ u, redirect: o && o.redirect }); const loc = /example-tracker\.test\/r\/AbCdEf/.test(u) ? MR + '20003/details/demo-elementary-school-hvac-upgrades' : '';
  return { status: loc ? 302 : 200, headers: { get: k => (k.toLowerCase() === 'location' ? loc : null) }, body: null }; };
const pj = await DL.projectLinks(digest, { fetch: fakeFetch, budgetMs: 3000 });
ok('D1 all three project pages found: a direct link, one inside a click tracker, one behind a redirect (followed, not downloaded)', pj.map(x => x.id).join(',') === '20001,20002,20003' && hops.length === 1 && hops[0].redirect === 'manual', { ids: pj.map(x => x.id), hops });
const noFollow = await DL.projectLinks(Object.assign({}, digest, { from: { email: 'est@samplebuilders.example', name: 'Sample Builders LLC', domain: 'samplebuilders.example' } }), { fetch: fakeFetch, budgetMs: 3000 });
ok('D2 a tracker in an e-mail NOT from a plan room is never followed', noFollow.map(x => x.id).join(',') === '20001,20002' && hops.length === 1, { ids: noFollow.map(x => x.id), hops: hops.length });
const aiDig = { ok: true, kind: 'planroom_notice', leads: [
  { source_board: 'Other', project_name: 'Demo Town Trail Rehabilitation', owner: 'Town of Demoville', bid_due_date: due, city: 'Demoville', state: 'TN' },
  { source_board: 'Other', project_name: 'Demo County Jail - Roof Replacement', owner: 'Demo County', bid_due_date: due, state: 'TN' },
  { source_board: 'Other', project_name: 'Demo Elementary School HVAC Upgrades', owner: 'Demo County Schools', bid_due_date: due, state: 'TN' },
  { source_board: 'Other', project_name: 'Demo Library Parking Lot Paving', owner: 'Demo City', bid_due_date: due, state: 'TN' }] };
const dl = T.linksOf(digest), recs = T.recordsFrom(digest, aiDig, dl, T.sourceHint(digest, dl), [], 'raw-dig', pj);
const roomOf = rec => (rec.plansLinks.find(l => PRL.classify(l.url).kind === 'repro') || {}).url || '';
ok('D3 each lead gets ITS OWN plan-room page (by the project name)', roomOf(recs[0]).includes('/20001/') && roomOf(recs[1]).includes('/20002/') && roomOf(recs[2]).includes('/20003/'), recs.map(roomOf));
ok('D4 a project with no link of its own in the digest gets none (never another project\'s)', roomOf(recs[3]) === '', roomOf(recs[3]));
ok('D5 … and every one is from the MR Plan Room (source), prime', recs.every(r => r.source === 'MR Plan Room'), recs.map(r => r.source));
const it3 = L.upsert([], recs[0]).items[0];
ok('D6 the 📐 Plan room details link is there (the automatic read and the plan pickup take it: autoUrl / the MR login site)', PRL.autoUrl(it3) === MR + '20001/details/demo-town-trail-rehabilitation' && !!PPL.siteFor(PRL.autoUrl(it3), {}) && PPL.siteFor(PRL.autoUrl(it3), {}).key === 'MR', PRL.autoUrl(it3));
ok('D7 the stored e-mail text keeps the project links (for a later look)', /Plan room project links[\s\S]*\/20003\/details\/demo-elementary-school-hvac-upgrades/.test(T.rawText ? T.rawText(digest, pj) : BI._lib.rawText(digest, pj)));
const twoAlike = [{ url: MR + '1/details/demo-roof', id: '1', slug: 'demo-roof-north', words: ['demo', 'roof', 'north'] }, { url: MR + '2/details/demo-roof', id: '2', slug: 'demo-roof-south', words: ['demo', 'roof', 'south'] }];
ok('D8 two projects that fit as well → no link (no guess); one project e-mail with one link → that link', DL.pickFor('Demo Roof', twoAlike) === null && DL.pickFor('Anything', [twoAlike[0]], { single: true }) === twoAlike[0]);
/* an older lead (no link) from the same project, seen again in the next digest → the link joins it, flagged for the 📐 read */
const oldNoLink = { id: 'LI-old-dig', title: 'Demo Town Trail Rehabilitation', source: 'Other', origin: 'email', type: 'government', status: 'new', rev: 1, receivedAt: t0, updatedAt: t0, sources: [{ name: 'Other', at: t0, ref: '' }],
  emails: [{ id: 'em-dig-old', from: 'info@memphisreprographics.com', fromName: 'Memphis Reprographics', subject: 'Discover Latest Bidding Opportunities', date: t0 }], emailIds: ['em-dig-old'], plansLinks: [], files: [] };
o = L.upsert([oldNoLink], Object.assign({}, recs[0], { id: 'LI-old-dig' }));
it = o.items.find(x => x.id === 'LI-old-dig');
ok('D9 an older lead without a link gets it when the project comes again (prNew → the 📐 read and plan pickup run for it)', o.prNew === true && PRL.autoUrl(it) && it.source === 'MR Plan Room', { prNew: o.prNew, url: PRL.autoUrl(it), action: o.action });
o = L.upsert(o.items, Object.assign({}, recs[0], { id: 'LI-old-dig', emails: [{ id: 'em-dig-3', from: 'info@memphisreprographics.com', subject: 'x', date: t0 }], emailIds: ['em-dig-3'] }));
ok('D10 … only once (the next time it already has its link)', !o.prNew, o.prNew);
const src = fs.readFileSync(path.join(BUILD, 'netlify/functions/bid-inbox.js'), 'utf8');
ok('D11 afterStore hands a lead whose plan-room page just arrived to the automatic read (+ plan pickup)', /planRoomAuto\(touched\.filter\(t => t\.action === 'added' \|\| t\.prNew\)/.test(src) && /prNew: o\.prNew/.test(src));

console.log((fail ? 'FAILED ' : 'OK ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
