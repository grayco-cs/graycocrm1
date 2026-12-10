// test_LEADSRCPR_fn.mjs <build-dir> — patch LEADSRCPR: a Lead Inbox lead from a plan room the prime / sub rule already recognizes
// (Memphis Reprographics → 'MR plan room', A2H → 'A2H plan room') gets that plan room as its source instead of "Other".
// No browser, made-up data only, nothing leaves this computer.
//   A. recordsFrom: an MR plan room e-mail the AI called "Other" → source 'MR plan room' (+ prime); A2H likewise; a PlanHub e-mail keeps
//      'PlanHub'; a plain GC e-mail stays 'Other'; a source the AI named (Government) is never replaced.
//   B. upsert: the new item's sources list carries the plan room; an older "Other" item from the MR plan room seen again gets the plan room
//      (its "Other" entry dropped, a new revision so the CRM lead picks it up); an older "Other" item from an unknown sender stays "Other";
//      a person's prime / sub choice does not hide the plan room.
//   C. the page: the Lead Inbox's Source filter lists 'MR plan room' and 'A2H plan room' (patch_LEADSRCPR.py, once).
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
ok('A1 MR plan room e-mail the AI called "Other" → source MR plan room', r && r.source === 'MR plan room', r && r.source);
const it1 = L.upsert([], r).items[0];
ok('A2 … stored as prime with the plan room in its sources (never "Other")', it1.bidRole === 'prime' && /Memphis Reprographics plan room/.test(it1.bidRoleWhy) && JSON.stringify(it1.sources.map(x => x.name)) === '["MR plan room"]', { role: it1.bidRole, src: it1.sources });
const mrLink = mail('em-mr-2', 'clerk@demoville.example', 'Demo Town Clerk', 'Invitation to bid: Demo Town Trail Rehabilitation', 'Plans are on https://www.mrplanroom.com/projects/12345/details/demo-trail . Bids due ' + due + '.');
r = one(mrLink, ai('Other'));
ok('A3 an e-mail whose plans are on mrplanroom.com → MR plan room', r.source === 'MR plan room', r.source);
r = one(mail('em-a2h-1', 'planroom@a2hplanroom.com', 'A2H Plan Room', 'New public project: Demo Park Pavilion'), ai('Other'));
ok('A4 A2H plan room e-mail the AI called "Other" → source A2H plan room', r.source === 'A2H plan room', r.source);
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
ok('B1 an older "Other" MR item seen again → MR plan room, "Other" off its sources, a new revision', it.source === 'MR plan room' && !it.sources.some(x => x.name === 'Other') && it.sources.some(x => x.name === 'MR plan room') && it.rev === 3 && !it.alsoOn.includes('MR plan room'), { src: it.source, sources: it.sources, rev: it.rev, alsoOn: it.alsoOn, action: o.action });
const manual = Object.assign(oldMr(), { bidRole: 'sub', bidRoleManual: true, bidRoleBy: 'office' });
o = L.upsert([manual], Object.assign({}, again, { id: 'LI-old-mr' }));
it = o.items.find(x => x.id === 'LI-old-mr');
ok('B2 a person\'s prime / sub choice stays and does not hide the plan room', it.source === 'MR plan room' && it.bidRole === 'sub' && it.bidRoleManual === true, { src: it.source, role: it.bidRole });
const oldGc = { id: 'LI-old-gc', title: 'Demo Warehouse', source: 'Other', origin: 'email', type: 'commercial', status: 'new', rev: 1, receivedAt: t0, updatedAt: t0, sources: [{ name: 'Other', at: t0, ref: '' }],
  emails: [{ id: 'em-gc-old', from: 'est@samplebuilders.example', fromName: 'Sample Builders LLC', subject: 'Invitation to Bid: Demo Warehouse', date: t0 }], emailIds: ['em-gc-old'], plansLinks: [], files: [] };
const gcAgain = one(mail('em-gc-2', 'est@samplebuilders.example', 'Sample Builders LLC', 'Invitation to Bid: Demo Warehouse'), ai('Other', { project_name: 'Demo Warehouse', gc_name: 'Sample Builders LLC' }));
o = L.upsert([Object.assign({}, oldGc)], Object.assign({}, gcAgain, { id: 'LI-old-gc' }));
it = o.items.find(x => x.id === 'LI-old-gc');
ok('B3 an older "Other" item from an unknown GC stays "Other"', it.source === 'Other' && it.sources.some(x => x.name === 'Other'), { src: it.source, sources: it.sources });
ok('B4 planRoomSource: MR / A2H by name, nothing for PlanHub or an empty lead', L.planRoomSource({ source: 'Memphis Reprographics', type: 'commercial' }) === 'MR plan room'
  && L.planRoomSource({ type: 'commercial', plansLinks: [{ url: 'https://www.a2hplanroom.com/projects/public' }] }) === 'A2H plan room'
  && L.planRoomSource({ source: 'PlanHub', type: 'commercial' }) === '' && L.planRoomSource({}) === '' && L.planRoomSource(null) === '');

console.log('C. the page');
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const sl = /var SRC_LIST = (\[[^\]]*\]);/.exec(html);
let list = []; try { list = JSON.parse(sl[1].replace(/'/g, '"')); } catch (e) {}
ok('C1 the Lead Inbox Source filter lists MR plan room and A2H plan room (before Other)', list.includes('MR plan room') && list.includes('A2H plan room') && list.indexOf('MR plan room') < list.indexOf('Other'), list);
ok('C2 patch_LEADSRCPR is in the page once', html.split('/* patch LEADSRCPR */').length === 2);

console.log((fail ? 'FAILED ' : 'OK ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
