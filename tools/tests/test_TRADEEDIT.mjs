// test_TRADEEDIT.mjs [worktree] — patch TRADEEDIT, offline, no browser, made-up data only.
//   The bid site job page's TRADE-SPECIFIC SCOPES card for staff: add (standard list / typed), edit scope, rename, remove (scope kept;
//   a trade with bids is closed for new bids, never removed), reopen, reorder — the rules in subportal-app/src/tradeEdit.js, the server
//   side (subs never get the removed scopes; a closed trade shows to subs as closed and no longer brings the job to new subs of it) and
//   the page wiring (staff only, inline confirms, no dialogs / timers), and the built bundle.
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const WT = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 600))); };
const TE = await import(pathToFileURL(path.join(WT, 'subportal-app/src/tradeEdit.js')).href);
const ctx = (bids) => ({ by: 'Demo Staff', at: '2026-12-11T15:00:00.000Z', bids: bids || [] });
const base = { id: 'J1', title: 'Demo Job', tradesSought: 'Framing, Demolition, Concrete, Roofing',
  tradeScopes: [{ id: 'a', trade: 'Framing', scope: '' }, { id: 'b', trade: 'Demolition', scope: 'Gut the interior.' }, { id: 'c', trade: 'Concrete', scope: '' }],
  log: [{ at: '2026-12-01T00:00:00Z', by: 'x', what: 'older' }] };

/* 1. rows */
const rows = TE.teRows(base);
ok('1a rows: the scope rows in order, then a row for a tradesSought trade with none (Roofing)', rows.map(r => r.trade).join() === 'Framing,Demolition,Concrete,Roofing' && rows[3].virtual === true);

/* 2. scope */
let r = TE.teApply(base, { kind: 'scope', id: 'a', scope: 'Walls and roof framing per S-201.' }, ctx());
ok('2a scope saved on the row, others untouched', r.job.tradeScopes[0].scope === 'Walls and roof framing per S-201.' && r.job.tradeScopes[1].scope === 'Gut the interior.');
ok('2b logged in the job log (kept, appended)', r.job.log.length === 2 && /Framing scope added/.test(r.job.log[1].what) && r.job.log[1].by === 'Demo Staff');
ok('2c a scope-only change does not touch tradesSought / tradesPicked', r.job.tradesSought === base.tradesSought && r.job.tradesPicked === undefined);
ok('2d the virtual row is saved as a real row (new id)', r.job.tradeScopes.length === 4 && r.job.tradeScopes[3].trade === 'Roofing' && /^ts_/.test(r.job.tradeScopes[3].id) && !('virtual' in r.job.tradeScopes[3]));
ok('2e the same text again is no change', TE.teApply(base, { kind: 'scope', id: 'b', scope: 'Gut the interior.' }, ctx()).err === '');
ok('2f the base job is not mutated', base.tradeScopes[0].scope === '' && base.log.length === 1);

/* 3. rename */
r = TE.teApply(base, { kind: 'rename', id: 'c', to: 'Concrete flatwork' }, ctx());
ok('3a renamed: row + tradesSought + tradesPicked, old name kept (aka)', r.job.tradeScopes[2].trade === 'Concrete flatwork' && r.job.tradesSought === 'Framing, Demolition, Concrete flatwork, Roofing' && r.job.tradesPicked === true && r.job.tradeScopes[2].aka[0] === 'Concrete');
ok('3b a name already on the job is refused', /already on this job/.test(TE.teApply(base, { kind: 'rename', id: 'c', to: 'framing' }, ctx()).err || ''));
ok('3c a bid under the old name still counts for the renamed trade', TE.teBidsFor([{ trade: 'Concrete' }], r.job.tradeScopes[2]).length === 1);

/* 4. remove — no bids */
r = TE.teApply(base, { kind: 'remove', id: 'b' }, ctx([{ trade: 'Framing' }]));
ok('4a removed from the rows and from tradesSought', !r.job.tradeScopes.some(x => x.trade === 'Demolition') && r.job.tradesSought === 'Framing, Concrete, Roofing' && r.job.tradesPicked === true);
ok('4b its scope is kept (tradeScopesRemoved + the log line)', r.job.tradeScopesRemoved[0].scope === 'Gut the interior.' && r.job.tradeScopesRemoved[0].removedBy === 'Demo Staff' && /Gut the interior/.test(r.job.log[1].what));
const back = TE.teApply(r.job, { kind: 'add', trade: 'Demolition', scope: '' }, ctx());
ok('4c added back with no scope typed → its old scope comes back', back.job.tradeScopes.find(x => x.trade === 'Demolition').scope === 'Gut the interior.');

/* 5. remove — the trade has bids */
const bids = [{ id: 'b1', trade: 'Concrete', amount: 1000 }, { id: 'b2', trade: 'concrete', amount: 1200 }, { id: 'b3', trade: 'Concrete', withdrawn: true }];
const before = JSON.stringify(bids);
r = TE.teApply(base, { kind: 'remove', id: 'c' }, ctx(bids));
const cc = r.job.tradeScopes.find(x => x.trade === 'Concrete');
ok('5a a trade with bids stays, closed for new bids (withdrawn bids do not count)', cc && cc.closed === true && /closed for new bids \(2 bids kept\)/.test(r.job.log[1].what), r.job.log[1]);
ok('5b closed → out of tradesSought (no new subs), bids untouched', r.job.tradesSought === 'Framing, Demolition, Roofing' && JSON.stringify(bids) === before && !r.job.tradeScopesRemoved);
const ro = TE.teApply(r.job, { kind: 'reopen', id: cc.id }, ctx(bids));
ok('5c reopen → open again, back in tradesSought', !ro.job.tradeScopes.find(x => x.trade === 'Concrete').closed && /Concrete/.test(ro.job.tradesSought) && /open for bids again/.test(ro.job.log[2].what));

/* 6. add */
r = TE.teApply(base, { kind: 'add', trade: 'Electrical', scope: 'Service upgrade.' }, ctx());
ok('6a added at the bottom with its scope; tradesSought + tradesPicked', r.job.tradeScopes[4].trade === 'Electrical' && r.job.tradeScopes[4].scope === 'Service upgrade.' && /Electrical$/.test(r.job.tradesSought) && r.job.tradesPicked === true && /Trade added: Electrical/.test(r.job.log[1].what));
ok('6b a trade already on the job (any case) is refused; an empty one too', /already/.test(TE.teApply(base, { kind: 'add', trade: 'roofing' }, ctx()).err) && !!TE.teApply(base, { kind: 'add', trade: '  ' }, ctx()).err);

/* 7. move */
r = TE.teApply(base, { kind: 'move', id: 'c', to: 0 }, ctx());
ok('7a reorder: rows and tradesSought follow', r.job.tradeScopes.map(x => x.trade).join() === 'Concrete,Framing,Demolition,Roofing' && r.job.tradesSought === 'Concrete, Framing, Demolition, Roofing' && /reordered/.test(r.job.log[1].what));
ok('7b a move to the same place is no change', TE.teApply(base, { kind: 'move', id: 'a', to: 0 }, ctx()).err === '');

/* 8. the type-ahead */
const groups = [{ id: 'g1', trades: [{ id: 't1', en: 'Framing', es: 'Estructura' }, { id: 't2', en: 'Electrical', es: 'Eléctrico' }, { id: 't3', en: 'Low voltage / data', es: 'Bajo voltaje' }, { id: 't4', en: 'Roofing', es: 'Techos' }] }];
const sg = TE.teSuggest(groups, 'el', base, 'en');
ok('8a matches the standard list, without the job\'s own trades', sg.map(x => x.en).join() === 'Electrical' && !TE.teSuggest(groups, '', base, 'en').some(x => x.en === 'Framing' || x.en === 'Roofing'));
ok('8b Spanish names match too', TE.teSuggest(groups, 'bajo', base, 'es')[0].en === 'Low voltage / data');

/* 9. the server */
const sp = fs.readFileSync(path.join(WT, 'netlify/functions/subportal.js'), 'utf8');
ok('9a subs never get the removed trades\' scopes', /function subJobView[\s\S]{0,200}delete v\.tradeScopesRemoved/.test(sp));
ok('9b subs get the closed mark on a trade they can see', sp.includes("pick(ts, ['id', 'trade', 'scope', 'files', 'closed'])"));
let jt = null; try { process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || 'x'; jt = require(path.join(WT, 'netlify/functions/subportal.js'))._hub.jobTrades; } catch (e) { console.log('  (subportal.js not loaded: ' + e.message + ')'); }
ok('9c a closed trade no longer brings the job to new subs of that trade', jt && jt({ tradesSought: 'Framing', tradeScopes: [{ trade: 'Framing' }, { trade: 'Concrete', closed: true }] }).join() === 'framing,framing');
const hub = fs.readFileSync(path.join(WT, 'netlify/functions/bid-hub.js'), 'utf8');
ok('9d 📂 Manage\'s trade picker keeps a closed trade (its bids stay with it)', hub.includes('|| x.closed === true)));   /* patch TRADEEDIT'));

/* 10. the page */
const app = fs.readFileSync(path.join(WT, 'subportal-app/src/App.jsx'), 'utf8');
const comp = (/function TradeScopesStaff\([\s\S]*?\n}\n/.exec(app) || [''])[0];
ok('10a the staff card is gated by role (isAdmin — the ✎ Edit Job Details people), subs keep the old card', app.includes('{isAdmin && <TradeScopesStaff ') && app.includes('{!isAdmin && job.tradeScopes && job.tradeScopes.length > 0 && ('));
ok('10b saves go through the job save (setJobs), never alert / confirm / prompt / timers that call out', comp.length > 2000 && comp.includes('setJobs(list => list.map(j => j.id === job.id ? r.job : j))') && !/\b(alert|confirm|prompt)\(|setInterval|fetch\(|api\(/.test(comp));
ok('10c inline remove ask, Ctrl/Cmd+Enter, placeholder, add, reorder are there', comp.includes('data-ts-ask') && comp.includes("e.key === 'Enter' && (e.ctrlKey || e.metaKey)") && comp.includes('Add scope for subs…') && comp.includes('Add a trade') && comp.includes('data-ts-handle') && comp.includes('data-ts-up'));
ok('10d no names in the role gate', !/user\.(name|email)\s*===/.test(comp));
ok('10e the invite chips skip closed trades', app.includes('mbJobTrades(job, true)'));

/* 11. the built bundle */
const idx = fs.readFileSync(path.join(WT, 'subportal/index.html'), 'utf8'), bm = /assets\/(index-[^"]+\.js)/.exec(idx);
const bundle = bm && fs.existsSync(path.join(WT, 'subportal/assets', bm[1])) ? fs.readFileSync(path.join(WT, 'subportal/assets', bm[1]), 'utf8') : '';
ok('11a subportal/index.html loads a bundle that has the card', bundle.includes('Add scope for subs') && bundle.includes('data-ts-add-trade'), bm && bm[1]);

/* 12. commas inside ( ) — "Masonry (CMU, brick)" is one trade (coordinator 12/11: the "We are bidding:" chips split it in two) */
const M = 'Framing, Masonry (CMU, brick); Concrete';
ok('12a app split: commas inside ( ) kept, , and ; split', TE.teSplitTop(M).join('|') === 'Framing|Masonry (CMU, brick)|Concrete' && TE.teSplit(M).length === 3);
ok('12b the "We are bidding" chips (tradeList) keep it one chip', app.includes("function tradeList(v){ return teSplitTop(v, ',;/\\n'); }") && TE.teSplitTop('Masonry (CMU / brick), Framing', ',;/\n').join('|') === 'Masonry (CMU / brick)|Framing');
let bhs = null; try { bhs = require(path.join(WT, 'netlify/functions/bid-hub.js'))._test.tradeSplit; } catch (e) { console.log('  (bid-hub.js not loaded: ' + e.message + ')'); }
ok('12c server bid-hub tradeSplit agrees', bhs && bhs(M).join('|') === 'Framing|Masonry (CMU, brick)|Concrete', bhs && bhs(M));
ok('12d server subportal jobTrades: one trade, not "masonry cmu" + "brick"', jt && jt({ tradesSought: 'Masonry (CMU, brick)' }).join('|') === 'masonry cmu brick');
ok('12e no tradesSought split left that ignores ( )', !/tradesSought\)?\.split\(|tradesSought \|\| ''\)\.(toLowerCase\(\)\.)?split\(/.test(app + sp + hub) && !/function tradeSplit\(v\)\{[^\n]*\.split\(/.test(hub));
const mz = TE.teApply({ tradesSought: 'Framing', tradeScopes: [] }, { kind: 'add', trade: 'Masonry (CMU, brick)', scope: '' }, ctx());
ok('12f the editor saves it and reads it back as one trade', mz.job.tradesSought === 'Framing, Masonry (CMU, brick)' && TE.teRows(mz.job).map(r => r.trade).join('|') === 'Framing|Masonry (CMU, brick)');
const mr = TE.teApply(mz.job, { kind: 'rename', id: mz.job.tradeScopes[1].id, to: 'Masonry (CMU, brick, stone)' }, ctx());
ok('12g rename keeps it whole; a comma outside ( ) is refused with how to write it', TE.teSplit(mr.job.tradesSought).join('|') === 'Framing|Masonry (CMU, brick, stone)' && /inside \( \)/.test(TE.teApply(base, { kind: 'add', trade: 'Doors, frames' }, ctx()).err));

/* 13. plans coming soon (owner 12/11) */
const PS = await import(pathToFileURL(path.join(WT, 'subportal-app/src/plansSoon.js')).href);
ok('13a no plan files and no plan links → coming soon; either one → not', PS.psNoPlans({}) && PS.psNoPlans({ plans: [], plansLinks: [] }) && !PS.psNoPlans({ plans: [{ name: 'A1.pdf' }] }) && !PS.psNoPlans({ plansLinks: [{ url: 'https://drive.google.com/x' }] }));
const users = [{ id: 'st_e', email: 'est@demo.test' }, { id: 'st_p', email: 'pm@demo.test' }];
ok('13b ✉️ goes to the estimator (planContact, job, contacts, staff list)', PS.psContact({ planContact: { role: 'estimator', email: 'pc@demo.test' } }).email === 'pc@demo.test' && PS.psContact({ estimatorId: 'st_e' }, users).email === 'est@demo.test' && PS.psContact({ contacts: { estEmail: 'c@demo.test' } }).email === 'c@demo.test');
ok('13c … else the PM, else bids@grayco-cs.com (the office plan contact is not the estimator)', PS.psContact({ pmId: 'st_p', planContact: { role: 'office', email: 'office@grayco-cs.com' } }, users).email === 'pm@demo.test' && PS.psContact({}).email === 'bids@grayco-cs.com');
ok('13d subject "Interested: <job title>"', PS.psMailto({ title: 'Demo Clinic & Lab', estimatorId: 'st_e' }, users) === 'mailto:est@demo.test?subject=' + encodeURIComponent('Interested: Demo Clinic & Lab'));
ok('13e the sub page box + the job card line, English and Spanish', app.includes(`Ls("Plans coming soon — if you're interested, e-mail the estimator", 'Planos próximamente — si le interesa, escriba al estimador')`) && app.includes("<PlansSoonMail job={job} users={users} compact />") && app.includes('{!mineOpen && <PlansSoonMail job={job} users={users} />}'));
ok('13f staff: only a grey "Subs see: Plans coming soon" (job page + card)', app.includes('{psNoPlans(job) && <PlansSoonStaffNote />}') && app.includes('data-plans-soon-staff="card"') && app.includes("user.role !== 'admin' && psNoPlans(job) ?"));
ok('13g in the built bundle', bundle.includes('Plans coming soon — e-mail the estimator') && bundle.includes('Interested: ') && bundle.includes('data-plans-soon-staff'));
const bad = R.filter(x => !x).length; console.log(`\n${R.length - bad}/${R.length} passed`); process.exit(bad ? 1 : 0);
