// test_SUBFILTER_fn.mjs <build-dir> — patch SUBFILTER: the ONE shared rule for staff sub pickers / matchers / send lists
//   (window._gcSubOk, in <head>), made-up data only:
//   · approved subs pass; blocked (⛔ SUBBLOCK subBlocked / ⛔ Do not use / the server's block list), not approved (portalHold,
//     portal.status pending / denied / suspended, status Pending), archived, deleted, merged and inactive ones never do
//   · an unblocked sub passes again; hiddenName() says a spoken / typed name belongs only to a hidden sub
//   · every call site listed in tools/patch_SUBFILTER.py goes through it; the patch is idempotent
// Usage: node test_SUBFILTER_fn.mjs <dir with index.html>
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { execFileSync } from 'child_process'; import os from 'os';
const build = process.argv[2];
if (!build) { console.error('usage: node test_SUBFILTER_fn.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 500) : '')); } };
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const m = /<script id="gc-patch-subfilter">([\s\S]*?)<\/script>/.exec(html);
ok(!!m, 'the SUBFILTER script is in index.html');
ok(m && html.indexOf('<script id="gc-patch-subfilter">') < html.indexOf('</head>'), 'it is in <head> (before every picker)');
function load(extra){ const win = Object.assign({ _crm: { subs: [], vendors: [] } }, extra || {}); win.window = win; vm.runInNewContext(m[1], { window: win }); return win; }

console.log('A. the rule');
const W = load();
const OK = W._gcSubOk, why = OK.why;
const good = { id: 'S1', name: 'Sample Tile Co', trade: 'Tile', isSub: true, status: 'Active' };
ok(OK(good) && why(good) === '', 'an approved sub passes');
ok(OK({ id: 'S2', name: 'Plain Paint LLC', isSub: true }), 'a sub with no status fields passes');
ok(OK({ id: 'S3', name: 'Portal Ok', portal: { status: 'approved' }, source: 'portal' }), 'an approved portal sign-up passes');
const cases = [
  [{ id: 'B1', name: 'Knockout Interiors (made-up)', subBlocked: { id: 'blk1', at: '2026-12-10' }, subFlag: 'dnu' }, 'blocked', '⛔ blocked (SUBBLOCK)'],
  [{ id: 'B2', name: 'Flag Only', subFlag: 'dnu' }, 'blocked', '⛔ Do not use'],
  [{ id: 'P1', name: 'Pending Floors', portalHold: true, portal: { status: 'pending' } }, 'not approved', 'a pending portal sign-up (portalHold)'],
  [{ id: 'P2', name: 'Denied Demo', portal: { status: 'denied' } }, 'not approved', 'a denied sign-up'],
  [{ id: 'P3', name: 'Suspended Sub', portal: { status: 'suspended' } }, 'not approved', 'a suspended account'],
  [{ id: 'P4', name: 'Waiting Sub', status: 'Pending approval' }, 'not approved', 'status: Pending approval'],
  [{ id: 'P5', name: 'Never Ok', approved: false }, 'not approved', 'approved: false'],
  [{ id: 'A1', name: 'Old Sub', archived: true }, 'archived', 'archived'],
  [{ id: 'A2', name: 'Old Sub 2', status: 'Archived' }, 'archived', 'status Archived'],
  [{ id: 'I1', name: 'Gone Sub', active: false }, 'inactive', 'inactive'],
  [{ id: 'D1', name: 'Deleted Sub', deleted: true }, 'deleted', 'deleted'],
  [{ id: 'M1', name: 'Merged Sub', mergedInto: 'S1' }, 'deleted', 'merged into another record'],
  [null, 'deleted', 'nothing']
];
cases.forEach(([r, w, label]) => ok(!OK(r) && why(r) === w, label + ' → hidden (' + w + ')', [why(r)]));
ok(OK({ id: 'U1', name: 'Unblocked Sub', subBlocked: { id: 'blk2', unblockedAt: '2026-12-12' } }), 'an unblocked sub passes again');
const W2 = load({ _gcSubBlock: { recHit: r => (r && r.email === 'blocked@demo.test') ? { id: 'b' } : null } });
ok(!W2._gcSubOk({ id: 'E1', name: 'Mail Blocked', email: 'blocked@demo.test' }) && W2._gcSubOk.why({ email: 'blocked@demo.test' }) === 'blocked', 'the server block list (SUBBLOCK recHit) hides a record not marked yet');
const list = [good].concat(cases.map(c => c[0]));
ok(JSON.stringify(W._gcSubsOk(list).map(r => r.id)) === '["S1"]', '_gcSubsOk(list) keeps only the usable ones', W._gcSubsOk(list).map(r => r && r.id));
W._crm.subs = [{ id: 'B1', name: 'Knockout Interiors', contact: 'Dustin Sample', subFlag: 'dnu', subBlocked: { id: 'x' } }, { id: 'S1', name: 'Sample Tile Co' }];
ok(OK.hiddenName('Knockout') && OK.hiddenName('knockout interiors') && OK.hiddenName('Dustin Sample'), 'hiddenName: the blocked sub\'s name, a word of it, its contact');
ok(!OK.hiddenName('Sample Tile Co') && !OK.hiddenName('Marco') && !OK.hiddenName(''), 'hiddenName: an approved sub, an unknown name, nothing → false');

console.log('B. the call sites');
const sites = [
  ['voice note matcher (vsSubs)', /function vsSubs\(\)\{ return \(window\._gcSubsOk/],
  ['Find a Sub', /var subs=\(window\._gcSubsOk \|\| function\(l\)\{ return l; \}\)\(\(crm\.subs\|\|\[\]\)\.slice\(\)\)/],
  ['Schedule work sub picker (APPTSCHED)', /function subsAll\(\)\{ var seen = \{\}, out = \[\]; \(window\._gcSubsOk/],
  ['SCHEDPICK names', /function subs\(\)\{ var o = \{\}; \(window\._gcSubsOk/],
  ['PORTALDOCS2 search', /: \(window\._gcSubsOk \|\| function\(l\)\{ return l; \}\)\(subsAll\(\)\)\.filter/],
  ['PORTALDOCS2 make a document', /var subOpts = \(window\._gcSubsOk/],
  ['SCOPESEND subsList', /\(window\._gcSubsOk \|\| function\(l\)\{ return l; \}\)\(arr\(crm\(\)\.subs\)\.concat\(arr\(crm\(\)\.vendors\)\)\)\.forEach\(function\(r\)\{ if \(!r \|\| typeof r !== 'object'/],
  ['bid portal invite list (rows)', /if \(r && W\._gcSubOk && !W\._gcSubOk\(r\)\) return;/],
  ['bid portal CRM-only rows', /low\(v\.subFlag\) === 'dnu' \|\| \(W\._gcSubOk && !W\._gcSubOk\(v\)\)\) return;/],
  ['GIVESUB list', /function onSub\(sb\)\{ var on = \(window\._gcSubsOk/],
  ['SUBJOBS nearSubs', /return oneEach\(\(window\._gcSubsOk \|\| function\(l\)\{ return l; \}\)\(subs\(\)\)\.filter/],
  ['voice schedule save guard', /W\._gcSubOk\.hiddenName\(vendor\)/]
];
sites.forEach(([n, rx]) => ok(rx.test(html), n + ' uses the shared filter'));

console.log('C. idempotent');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'subfilter-'));
fs.mkdirSync(path.join(tmp, 'tools'));
fs.copyFileSync(path.join(build, 'index.html'), path.join(tmp, 'index.html'));
fs.copyFileSync(path.join(build, 'tools/subfilter_early.js'), path.join(tmp, 'tools/subfilter_early.js'));
const out = execFileSync('python3', [path.join(build, 'tools/patch_SUBFILTER.py'), tmp]).toString();
ok(/already patched/.test(out) && fs.readFileSync(path.join(tmp, 'index.html'), 'utf8') === html, 'running the patch again changes nothing', out.trim());
fs.rmSync(tmp, { recursive: true, force: true });

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
