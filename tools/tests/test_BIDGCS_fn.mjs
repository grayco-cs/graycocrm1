/* patch BIDGCS tests: node tools/tests/test_BIDGCS_fn.mjs [repo dir]
   Owner (12/1, a PlanHub bid lead): "SAYS 4 GCS BUT 3 ARE website or architects, Linkous is a GC, so I need the links to where these
   bids come from so our estimator can click whoever it is we have to bid for."
     1. the rule (_lib/bid-gcs.js kindOf): plan rooms / platforms / websites, architects / engineers / design firms, owners / agencies are
        never GCs; a contractor's name, "X invites you to bid", the e-mail from X, X's estimator signature, the RFP's owner on
        BuildingConnected make a sure GC; "Standard Builders, Inc." with no evidence is NOT sure ("?"); a remembered answer wins, for
        every spelling of that company;
     2. the stored PlanHub lead (as it is today): 1 GC (Linkous), "?" for Standard Builders, PlanHub / BuildingConnected as platforms,
        4FDesign the architect, the owner; its 16 links grouped by whose: Linkous's Send Bid / View this RFP / Bidding once each and
        its "Bid for → Send Bid", the plan room + addenda 1 · 2 · 3 sorted, Project on PlanHub, junk hidden and counted;
     3. the server (bid-inbox.js recordsFrom → upsert): two BuildingConnected invitations from two GCs for one project → one item,
        two GC rows stamped kind 'gc' (sure), links cleaned (no unsubscribe / tracker / homepage) and stamped with whose; read back:
        each GC its own View this RFP / Send Bid / Bidding and its own Send Bid button;
     4. an MR plan room solicitation with addenda: the due-to (the owner) is the owner, the architect read from the e-mail, the
        preferences link dropped, the addenda sorted; click trackers resolved only when the target is in the link, else hidden. */
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const FN = path.join(ROOT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test', RESEND_API_KEY: 're_test', ANTHROPIC_API_KEY: 'sk-test', PLANS_FETCH: '0', BID_PORTAL_DRAFTS: '0', ONCALL_OFF: '1', EMERG_OFF: '1' });
const BG = require(FN + '/_lib/bid-gcs.js');
const W = await import(pathToFileURL(path.join(HERE, 'bidgcs_world.mjs')).href);
let passed = 0, failed = 0;
function ok(c, m, info){ if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1500) : '')); } }
const K = (n, ev) => { const v = BG.kindOf(n, ev || {}); return v.kind + (v.sure ? '' : '?'); };

console.log('1. who is who');
const kinds = {
  'PlanHub': 'platform', 'BuildingConnected': 'platform', 'iSqFt': 'platform', 'ConstructConnect': 'platform', 'Dodge Construction Network': 'platform', 'BidClerk': 'platform', 'SmartBid': 'platform',
  'Procore': 'platform', 'PlanGrid': 'platform', 'Bluebeam Studio Prime': 'platform', 'MR Plan Room': 'platform', 'Memphis Reprographics': 'platform', 'BidNet Direct': 'platform', 'DemandStar': 'platform',
  'url3665.planhubprojects.com': 'platform', 'www.buildingconnected.com': 'platform', 'example-bids.com': 'platform',
  '4FDesign': 'architect', 'Fieldstone Studio Architects': 'architect', 'Smith Architecture, PLLC': 'architect', 'Brick & Beam Design Group': 'architect', 'Delta Engineering, Inc.': 'architect', 'Rowe Associates, AIA': 'architect', 'Bluff City Consulting Engineers': 'architect',
  'Town of Crossroads': 'owner', 'Shelby Demo County Schools': 'owner', 'Crossroads Housing Authority': 'owner',
  'Linkous Construction Company, Inc.': 'gc', 'Harbor Ridge Constructors': 'gc', 'Delta General Contractors LLC': 'gc', 'Allied Contracting Co.': 'gc', 'Riverbend Design-Build, LLC': 'gc',
  'Standard Builders, Inc.': 'gc?', 'Acme Group LLC': 'gc?'
};
const bad = Object.keys(kinds).filter(n => K(n) !== kinds[n]).map(n => [n, K(n), kinds[n]]);
ok(!bad.length, 'names: ' + Object.keys(kinds).length + ' plan rooms / platforms / websites, architects / engineers, owners, GCs and unsure ones classified', bad);
ok(K('Standard Builders, Inc.') === 'gc?' && /Builders/.test(BG.kindOf('Standard Builders, Inc.').why), '"Standard Builders, Inc." with no evidence: not sure ("?"), never a silent guess', BG.kindOf('Standard Builders, Inc.'));
ok(K('Standard Builders, Inc.', { text: 'Standard Builders, Inc. invites you to bid on Delta Storage Warehouse Roof.' }) === 'gc', '"… invites you to bid" → a sure GC');
ok(K('Standard Builders, Inc.', { text: 'Invitation to bid from Standard Builders: roofing package.' }) === 'gc', '"Invitation to bid from …" → a sure GC');
ok(K('Standard Builders, Inc.', { text: 'Please send pricing by Friday.\nThanks,\nLee Sample, Chief Estimator\nStandard Builders, Inc.' }) === 'gc', 'its estimator\'s signature → a sure GC');
ok(K('Standard Builders, Inc.', { mails: [{ fromName: 'Standard Builders, Inc. via BuildingConnected', subject: 'Invitation to Bid: Delta Storage' }] }) === 'gc', 'the invitation came from it → a sure GC');
ok(K('Standard Builders, Inc.', { rows: [{ name: 'Standard Builders, Inc.', link: 'https://app.buildingconnected.com/opportunities/' + W.BC.B + '/info' }] }) === 'gc', 'the RFP\'s owner on BuildingConnected → a sure GC');
ok(K('Standard Builders, Inc.', { text: 'Architect: Standard Builders, Inc.\nOwner: Town of Crossroads' }) === 'architect' && K('Standard Builders, Inc.', { text: 'Owner: Standard Builders, Inc.' }) === 'owner', '"Architect: X" / "Owner: X" in the e-mail → not a GC');
ok(K('Acme Group LLC', { owner: 'Acme Group, LLC' }) === 'owner', 'the lead\'s own owner is the owner');
const MEM = { 'standard builders': { kind: 'not', name: 'Standard Builders, Inc.', by: 'Demo Estimator', at: '2026-12-01T15:00:00Z' }, 'acme group': { kind: 'gc', name: 'Acme Group LLC', by: 'Demo Estimator', at: '2026-12-01T15:01:00Z' } };
ok(K('Standard Builders, Inc.', { memory: MEM }) === 'not' && K('STANDARD BUILDERS INC', { memory: MEM }) === 'not' && K('Standard Builders', { memory: MEM, text: 'Standard Builders invites you to bid' }) === 'not', 'a remembered "Not a GC" wins (every spelling, over the e-mail too)');
ok(K('Acme Group LLC', { memory: MEM }) === 'gc' && K('Acme Group, L.L.C.', { memory: MEM }) === 'gc' && /set by Demo Estimator/.test(BG.kindOf('Acme Group, L.L.C.', { memory: MEM }).why), 'a remembered "GC" makes it a sure GC (any spelling), saying who set it', BG.kindOf('Acme Group, L.L.C.', { memory: MEM }));
ok(BG.keyOf('Standard Builders, Inc.') === 'standard builders' && BG.keyOf('STANDARD BUILDERS INC') === 'standard builders', 'the remembered key is the name without Inc / LLC / punctuation');

console.log('2. the stored PlanHub lead');
const PH = W.phLead(), P = BG.parties(PH);
ok(P.gcs.length === 1 && P.gcs[0].name === 'Linkous Construction Company, Inc.', 'GC count 1: Linkous Construction Company, Inc. (was "4 GCs")', P.gcs.map(g => g.name));
ok(P.unsure.length === 1 && P.unsure[0].name === 'Standard Builders, Inc.', '"?" for Standard Builders, Inc.', P.unsure.map(g => [g.name, g.why]));
ok(JSON.stringify(P.platforms) === JSON.stringify(['PlanHub', 'BuildingConnected']) && JSON.stringify(P.architects) === JSON.stringify(['4FDesign']) && JSON.stringify(P.owners) === JSON.stringify(['Town of Crossroads']), 'PlanHub / BuildingConnected are platforms, 4FDesign the architect, Town of Crossroads the owner', P);
const P2 = BG.parties(PH, { memory: MEM });
ok(P2.gcs.length === 1 && !P2.unsure.length && P2.not.indexOf('Standard Builders, Inc.') >= 0, 'with the remembered answer: no "?", Standard Builders listed as not a GC', P2);
const L = BG.links(PH, { parties: P }), lk = L.gcs.find(g => g.name === 'Linkous Construction Company, Inc.');
ok(lk && JSON.stringify(lk.links.map(o => o.icon + ' ' + o.text)) === JSON.stringify(['📤 Send Bid', '🔗 View this RFP', '✋ Bidding']), 'Linkous: 📤 Send Bid · 🔗 View this RFP · ✋ Bidding — each once (the BuildingConnected links tied to it by the e-mail "Linkous … via BuildingConnected")', lk && lk.links.map(o => o.text + ' ' + o.url));
ok(lk && lk.primary && lk.primary.text === 'Send Bid' && /\/opportunities\/6551a0c2e4b0d1002f3a9b71\/submit$/.test(lk.primary.url) && lk.links.every(o => o.whose === lk.name && o.board === 'BuildingConnected'), 'its "Bid for → Send Bid" is its own Send Bid link; each link says whose and where', lk && lk.primary);
ok(!L.noGc.length && !L.other.length, 'no link left without an owner / unlabeled', { noGc: L.noGc, other: L.other });
ok(JSON.stringify(L.docs.map(o => o.what + ':' + o.text)) === JSON.stringify(['plans:Solicitation & documents (MR plan room)', 'plans:Plan holders list (MR plan room)', 'addendum:Addendum 1 — Nov 10, 2026', 'addendum:Addendum 2 — Nov 18, 2026', 'addendum:Addendum 3 — Nov 25, 2026']), 'Plans & documents: the plan room first, then addenda sorted by number + date', L.docs.map(o => o.text));
ok(L.docs[1].url === 'https://www.mrplanroom.com/jobs/26-1184/planholders' && L.docs[1].via === 'email.mg.mrplanroom.com', 'a Mailgun click tracker whose target is in the link → resolved to the plan room page');
ok(JSON.stringify(L.platforms.map(o => o.text)) === JSON.stringify(['Project on PlanHub']), 'Platforms: Project on PlanHub', L.platforms);
ok(JSON.stringify(L.hidden) === JSON.stringify({ unsubscribe: 1, tracker: 2, homepage: 1, duplicate: 3 }), 'junk dropped and counted: unsubscribe, 2 trackers (url3665.planhubprojects.com, sendgrid), the bare www.buildingconnected.com, 3 duplicates', L.hidden);
const allShown = L.gcs.flatMap(g => g.links).concat(L.docs, L.platforms).map(o => o.url).join(' ');
ok(!/unsubscribe|url3665|sendgrid|^https:\/\/www\.buildingconnected\.com\/?$/.test(allShown), 'none of the junk is shown');

console.log('3. the server: two BuildingConnected invitations from two GCs');
const IB = require(FN + '/bid-inbox.js'), T = IB._test;
const recA = T.recordsFrom(W.bcMail('A'), W.bcAi('A'), T.linksOf(W.bcMail('A')), 'BuildingConnected', [], 'raw/a')[0];
const recB = T.recordsFrom(W.bcMail('B'), W.bcAi('B'), T.linksOf(W.bcMail('B')), 'BuildingConnected', [], 'raw/b')[0];
ok(recA.gcKind && recA.gcKind.kind === 'gc' && recA.gcKind.sure && recB.gcKind && recB.gcKind.kind === 'gc' && recB.gcKind.sure && /invites you to bid/.test(recB.gcKind.why), 'each e-mail\'s GC read on arrival: Harbor Ridge Constructors (the name), Delta Mill Builders, LLC ("invites you to bid")', [recA.gcKind, recB.gcKind]);
const lA = recA.plansLinks.map(l => l.url).join(' ');
ok(!/unsubscribe|url3665|^https:\/\/www\.buildingconnected\.com$/.test(lA) && !recA.plansLinks.some(l => /unsubscribe|url3665/.test(l.url) || l.url === 'https://www.buildingconnected.com'), 'on arrival: the AI\'s unsubscribe link, the tracker and the bare homepage are dropped', recA.plansLinks);
ok(recA.plansLinks.filter(l => /buildingconnected\.com\/opportunities/.test(l.url)).length === 3 && recA.plansLinks.filter(l => /opportunities/.test(l.url)).every(l => l.gc === 'Harbor Ridge Constructors' && /^(rfp|send|bidding)$/.test(l.what)), 'its View this RFP / Send Bid / Bidding stamped with whose (gc) and what', recA.plansLinks);
let items = []; items = T.upsert(items, recA).items; const up = T.upsert(items, recB); items = up.items;
ok(items.length === 1 && up.action === 'merged' && items[0].gcs.length === 2, 'one project → one inbox item, two GC rows', { n: items.length, act: up.action, gcs: (items[0] || {}).gcs });
const it = items[0];
ok(it.gcs.every(g => g.kind === 'gc' && g.kindSure === true), 'both GC rows stamped kind gc (sure)', it.gcs.map(g => [g.name, g.kind, g.kindSure, g.kindWhy]));
const lead = { id: 'L-bc', name: it.title, gcs: it.gcs, plansLinks: it.plansLinks.map(x => ({ url: x.url, label: x.label, board: x.board, gc: x.gc, what: x.what })), source: 'BuildingConnected' };
const L2 = BG.links(lead, { item: it });
const gA = L2.gcs.find(g => g.name === 'Harbor Ridge Constructors'), gB = L2.gcs.find(g => g.name === 'Delta Mill Builders, LLC');
ok(L2.parties.gcs.length === 2 && !L2.parties.unsure.length, 'Bid to: 2 GCs, no "?"', L2.parties.gcs.map(g => g.name));
ok(gA && gB && JSON.stringify(gA.links.map(o => o.text)) === JSON.stringify(['Send Bid', 'View this RFP', 'Bidding']) && JSON.stringify(gB.links.map(o => o.text)) === JSON.stringify(['Send Bid', 'View this RFP', 'Bidding']), 'each GC its own Send Bid · View this RFP · Bidding', [gA && gA.links.map(o => o.url), gB && gB.links.map(o => o.url)]);
ok(gA.links.every(o => o.url.indexOf(W.BC.A) >= 0) && gB.links.every(o => o.url.indexOf(W.BC.B) >= 0) && gA.primary.url.endsWith(W.BC.A + '/submit') && gB.primary.url.endsWith(W.BC.B + '/submit'), 'the RFP id → the GC that sent it: no link under the wrong GC; each "Bid for → Send Bid" is its own', [gA.primary, gB.primary]);
const leadNoStamp = Object.assign({}, lead, { plansLinks: lead.plansLinks.map(x => ({ url: x.url, label: x.label, board: x.board })) });
const L3 = BG.links(leadNoStamp, {});
ok(JSON.stringify(L3.gcs.map(g => g.links.map(o => o.url))) === JSON.stringify(L2.gcs.map(g => g.links.map(o => o.url))), 'read time on an older lead (no stamps): the same grouping from the GC rows\' own RFP links');
ok(BG.parties(lead, { item: it }).architects.indexOf('Fieldstone Studio Architects') >= 0, 'the architect named in the e-mail ("Architect: Fieldstone Studio Architects") is shown as the architect', BG.parties(lead, { item: it }).architects);

console.log('4. an MR plan room solicitation with addenda');
const recM = T.recordsFrom(W.mrMail(), W.mrAi(), T.linksOf(W.mrMail()), 'Other', [], 'raw/m')[0];
ok(recM.gcKind && recM.gcKind.kind === 'owner', 'the due-to company (Town of Crossroads) is the owner, not a GC', recM.gcKind);
ok(!recM.plansLinks.some(l => /preferences/.test(l.url)), 'the e-mail-preferences link is dropped', recM.plansLinks.map(l => l.url));
const PM = BG.parties(recM, { item: recM }), LM = BG.links(recM, { item: recM, parties: PM });
ok(!PM.gcs.length && !PM.unsure.length && PM.owners[0] === 'Town of Crossroads' && PM.architects.indexOf('4FDesign') >= 0, 'no GC (a prime bid to the owner); Owner: Town of Crossroads; Architect: 4FDesign', PM);
ok(JSON.stringify(LM.docs.map(o => o.text)) === JSON.stringify(['Solicitation & documents (MR plan room)', 'Addendum 1 — Nov 10, 2026', 'Addendum 2 — Nov 18, 2026', 'Addendum 3 — Nov 25, 2026']), 'the solicitation, then addenda 1 · 2 · 3 (they came 3 · 1 · 2)', LM.docs.map(o => o.text));
const tr1 = BG.linkInfo({ url: 'https://u99.ct.sendgrid.net/ls/click?upn=abc', label: 'View Project' }), tr2 = BG.linkInfo({ url: 'https://click.mailgun.example.com/c/xyz?url=https%3A%2F%2Fapp.buildingconnected.com%2Fopportunities%2F' + W.BC.A + '%2Fsubmit', label: 'Send Bid' });
ok(tr1.junk === 'tracker' && !tr2.junk && tr2.what === 'send' && tr2.rfp === W.BC.A.toLowerCase(), 'click trackers: hidden unless the target is in the link (then resolved: Send Bid on the GC\'s RFP)', [tr1, tr2]);
ok(BG.linkInfo({ url: 'https://www.mrplanroom.com/', label: 'MR Plan Room' }).junk === 'homepage' && BG.linkInfo({ url: 'https://app.planhub.com/notifications/manage-subscriptions', label: 'Manage notifications' }).junk === 'unsubscribe', 'bare homepages and "manage notifications" are junk');

console.log(passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
