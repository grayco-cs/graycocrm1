// test_WRONGLEAD_fn.mjs — patch WRONGLEAD, node only (no browser, made-up data): the patch is idempotent; the rules in wronglead.js —
// which leads came from a bid invite, which LEADKEEP values a lead may take back, the archived note move, the archived bid unlink,
// the Lost reason archived on an open stage, admin / office only.
import fs from 'fs'; import path from 'path'; import os from 'os'; import vm from 'vm'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..', '..');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 300) : '')); };
/* 1. the patch on a copy: already patched */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wl-')); const cp = path.join(tmp, 'index.html'); fs.copyFileSync(path.join(ROOT, 'index.html'), cp);
const out = execFileSync('python3', [path.join(ROOT, 'tools', 'patch_WRONGLEAD.py'), cp]).toString().trim();
ok('1 patch_WRONGLEAD.py on index.html says "already patched"', /already patched/.test(out), out);
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
ok('2 index.html loads wronglead.js; "Lost because" only on a Lost lead (both layouts); ✕ before the lead lookup', html.includes('<script src="wronglead.js" id="gc-patch-wronglead">') && (html.match(/l\.lostReason && stageOf\(l\) === 'Lost' \? '<div class="note">Lost because/g) || []).length === 2 && !/\(l\.lostReason \? '<div class="note">Lost because/.test(html) && html.includes("var k = t.getAttribute('data-d'); XDOWN = false; if (k === 'x') return closeDrawer();"));
/* 2. the module in a sandbox */
const mk = (auth) => { const W = { __GC_AUTH__: { isAdmin: () => auth === 'admin' }, _gcIsOfficeFull: () => auth === 'office', _gcMeNow: { role: auth === 'staff' ? 'Estimator' : auth }, localStorage: { getItem: () => '' } }; W.window = W; vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'wronglead.js'), 'utf8'), { window: W, globalThis: W }); return W._gcWrongLead; };
const WL = mk('office');
const casey = { id: 'LCC_casey1', name: 'Casey Example', source: 'CompanyCam', leadKind: 'Residential', notes: '' };
const stoa = { id: 'LEADIN-stoa1', inboxId: 'LI-stoa1', name: 'Stoa Example Apartments', gc: 'Stoa Example Builders', source: 'BuildingConnected', leadKind: 'Commercial' };
const typed = { id: 'L123', name: 'Typed Bid', gc: 'Demo GC', leadKind: 'Commercial', source: 'BuildingConnected' };
ok('3 kinds: CompanyCam / residential / website / phone = own; a Lead Inbox bid and a typed-in bid = bid', WL.fam(casey) === 'own' && WL.fam({ id: 'x1', source: 'Website' }) === 'own' && WL.fam({ id: 'x2', source: 'Phone call' }) === 'own' && WL.fam({ id: 'x3', leadKind: 'Residential' }) === 'own' && WL.fam(stoa) === 'bid' && WL.fam(typed) === 'bid' && WL.fam({ id: 'LEADIN-r1', leadKind: 'Residential' }) === 'bid');
const bidFact = { v: 'Message from GC …', at: '2026-11-01T00:00:00Z', from: 'LEADIN-stoa1', fam: 'bid' };
ok('4 LEADKEEP values: the homeowner lead takes none of the bid\'s (stamped or older unstamped), only its own', !WL.okFact(casey, bidFact) && !WL.okFact(casey, { v: 10, at: 'x' }) && WL.okFact(casey, { v: 10, at: 'x', from: 'LCC_casey1', fam: 'own' }));
ok('5 …a bid lead takes a bid\'s (a re-import with a new id) and older unstamped ones, never a homeowner\'s', WL.okFact(stoa, { v: 8, from: 'LEADIN-old', fam: 'bid' }) && WL.okFact(stoa, { v: 8 }) && !WL.okFact(stoa, { v: 8, from: 'LCC_casey1', fam: 'own' }));
const bidText = '312-unit multifamily development. Drywall Labor bid package.\nTrades: drywall labor, drywall\nGC: Stoa Example Builders\nMessage from GC Morgan Example (Preconstruction PM, Stoa Example Builders): confirm Type C.\nHomeowner wants the hall bath redone';
ok('6 bidLines(): the invite / GC message lines, not the homeowner\'s line', WL.bidLines(bidText).length === 4 && !WL.bidLines(bidText).some(x => /hall bath/.test(x)), WL.bidLines(bidText));
const src = { id: 'LCC_casey2', name: 'Casey Example', notes: bidText, lastNote: { text: 'Homeowner wants the hall bath redone' }, activity: [] }, dst = { id: 'LEADIN-stoa1', name: 'Stoa Example', notes: 'Bid notes' };
const mv = WL.moveNote(src, dst, WL.bidLines(bidText), 'Office Demo', '2026-12-16T15:00:00Z', 'Stoa Example');
ok('7 moveNote: the bid lines leave, the own line stays; a copy in notesArchive (who, when, where to)', mv && src.notes === 'Homeowner wants the hall bath redone' && src.notesArchive.length === 1 && /Type C/.test(src.notesArchive[0].text) && src.notesArchive[0].movedTo === 'LEADIN-stoa1' && src.notesArchive[0].by === 'Office Demo', src);
ok('8 …on the target with "moved from"; moving the same text again does not duplicate it', /moved from "Casey Example"/.test(dst.notes) && /Type C/.test(dst.notes) && (WL.moveNote({ id: 'a', notes: 'Message from GC Morgan Example (Preconstruction PM, Stoa Example Builders): confirm Type C.' }, dst, ['Message from GC Morgan Example (Preconstruction PM, Stoa Example Builders): confirm Type C.'], 'x', '2026-12-16T16:00:00Z'), (dst.notes.match(/confirm Type C/g) || []).length === 1));
const ul = { id: 'LCC_casey2', inboxId: 'LI-stoa1', bidPortalJob: 'BJ-1', subPortal: { jobId: 'BJ-1' }, gc: 'Stoa Example Builders', trades: ['drywall'], activity: [] };
const was = WL.unlink(ul, 'Office Demo', '2026-12-16T15:00:00Z');
ok('9 unlink: links off, kept in unlinkedBids; a lead with no bid link is left alone', was && !ul.inboxId && !ul.bidPortalJob && !ul.subPortal && ul.trades.length === 0 && ul.unlinkedBids[0].was.inboxId === 'LI-stoa1' && ul.unlinkedBids[0].was.subPortal.jobId === 'BJ-1' && WL.unlink({ id: 'z' }, 'x') === null, ul);
const lo = { id: 'L9', stage: 'Estimating', lostReason: 'Not bidding (bid job deleted)', lostAt: '2026-11-12T14:04:58Z' };
ok('10 clearLost on an open stage: reason off the card, kept in lostReasonHistory; a Lost lead keeps it', WL.clearLost(lo, 'Office Demo', '2026-12-16T15:00:00Z') && !lo.lostReason && lo.lostReasonHistory[0].reason === 'Not bidding (bid job deleted)' && !WL.clearLost({ stage: 'Lost', lostReason: 'x' }, 'y'));
ok('11 admin and office only', mk('admin').canFix() && mk('office').canFix() && !mk('staff').canFix() && mk('staff').drawerBtns({ id: 'a', notes: 'x', inboxId: 'LI-1', source: 'CompanyCam' }) === '');
ok('12 office drawer buttons: "↪ Not this lead → move to…" + "⛓ Unlink bid" on a CompanyCam lead with a bid link', /Not this lead/.test(WL.drawerBtns({ id: 'a', notes: 'x', inboxId: 'LI-1', source: 'CompanyCam' })) && /Unlink bid/.test(WL.drawerBtns({ id: 'a', notes: 'x', inboxId: 'LI-1', source: 'CompanyCam' })) && !/Unlink bid/.test(WL.drawerBtns(Object.assign({ notes: 'x' }, stoa))));
const js = fs.readFileSync(path.join(ROOT, 'wronglead.js'), 'utf8');
ok('13 no alert / confirm / prompt in wronglead.js', !/\b(alert|confirm|prompt)\s*\(/.test(js.replace(/\/\*[\s\S]*?\*\//g, '')));
console.log('\n' + R.filter(Boolean).length + ' passed, ' + R.filter(x => !x).length + ' failed');
process.exit(R.every(Boolean) ? 0 : 1);
