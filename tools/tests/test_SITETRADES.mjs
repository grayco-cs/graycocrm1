// test_SITETRADES.mjs <build-dir> [shot-dir] — patch SITETRADES (owner 12/9, on the bid form's "Trades we need priced *" chips:
// "Shouldn't site work, civil, dirt work etc. be on here, not just landscaping — clearing trees etc.").
// Made-up companies and people only; nothing leaves this computer, nobody is contacted.
//   A. /trades-core.js (the ONE master list): the commercial / site trades are there, in six groups (Site & civil · Structure · Exterior ·
//      Interior · MEP · Specialty & restoration) + Suppliers, English + Spanish; labels carry no comma / slash
//   B. the aliases: what subs typed before maps on read ("dirt work", "excavating", "grading" → Sitework & earthwork; "tree service",
//      "land clearing" → Clearing & tree removal; "asphalt" → Paving & asphalt …); retired ids still read; the typed text is not changed
//   C. /invite-fit.js word match: the new names find the right subs and no wrong ones ("Site sealants" ≠ Sitework, "Metal roofing" ≠ steel)
//   D. the server (real subportal.js on the offline world): trade-list = the grouped list; a sub who typed "Dirt work" fits a
//      "Sitework & earthwork" job, a sub who typed "Tree service" fits "Clearing & tree removal"; the saved profile is untouched
//   E. the CRM page: 📢 Put on bid portal and ＋ New bid job — "Trades we need priced *" grouped from the master list (Site & civil first),
//      a job's own old trade ("Roofing") under "On this job"; no side scroll at phone width; no popup; the bid site bundle has the list
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const T = require(path.join(BUILD, 'trades-core.js'));
const IVF = require(path.join(BUILD, 'invite-fit.js'));
const ES = require(path.join(BUILD, 'bid-es.js'));

/* ── A. the master list ── */
const G = T.groups(null);
const SIX = ['site', 'structure', 'exterior', 'interior', 'mep', 'specialty'];
ok('A1 six groups in order (Site & civil · Structure · Exterior · Interior · MEP · Specialty & restoration) + Suppliers last', G.map(g => g.id).join() === SIX.concat(['supply']).join() && G[0].en === 'Site & civil' && G[5].en === 'Specialty & restoration', G.map(g => g.id));
const want = { site: ['Clearing & tree removal', 'Sitework & earthwork', 'Erosion control', 'Civil & underground utilities', 'Septic', 'Paving & asphalt', 'Fencing & decks', 'Landscaping', 'Demolition'],
  structure: ['Concrete', 'Structural steel & misc. metals', 'Framing (wood)'], exterior: ['Windows & doors', 'Glass & storefronts', 'Shingle roofing'],
  interior: ['Finish carpentry & millwork', 'Doors & hardware', 'Drywall', 'Paint'], mep: ['Electrical', 'Plumbing — general (service & repair)', 'Plumbing — new construction', 'HVAC',   /* patch TRADELIC: Plumbing split */ 'Fire protection', 'Low voltage & data', 'Elevators'],
  specialty: ['Specialties (toilet accessories & signage)', 'Mitigation', 'Abatement', 'Cleaning'] };
const miss = []; Object.keys(want).forEach(id => { const g = G.find(x => x.id === id) || { trades: [] }; want[id].forEach(n => { if (!g.trades.some(t => t.en === n)) miss.push(id + ':' + n); }); });
ok('A2 the commercial / site trades are on the list in their group (Sitework, Clearing, Civil, Paving, Fencing, Steel, Millwork, Glass, Doors & hardware, Specialties, Low voltage, Elevators, Fire protection)', !miss.length, miss);
const all = G.flatMap(g => g.trades), ids = all.map(t => t.id);
ok('A3 every trade once, with a Spanish name; no new label has a comma or a slash (a job\'s trades are saved as "A, B")', new Set(ids).size === ids.length && all.every(t => t.es && t.es.length > 2)
  && all.filter(t => t.id !== 'masonry').every(t => !/[,\/;|]/.test(t.en)), all.filter(t => /[,\/]/.test(t.en)).map(t => t.en));
ok('A4 the old sub-site ids are folded, not lost: no separate Excavating / Grading / Storm drain / Sewer chips', !all.some(t => /^(Excavating|Grading|Storm drain|Sewer & utilities)$/.test(t.en)) && T.RETIRED.grading === 'sitework' && T.RETIRED.storm === 'civil');
ok('A5 Spanish: groups and the new trades (Terreno y obra civil, Desmonte y remoción de árboles, Pavimentación y asfalto, Elevadores); bid-es reads them',
  G[0].es === 'Terreno y obra civil' && ES.trade('Clearing & tree removal') === 'Desmonte y remoción de árboles' && ES.trade('Paving & asphalt') === 'Pavimentación y asfalto' && ES.trade('Elevators') === 'Elevadores' && /Movimiento de tierras/.test(ES.trade('Dirt work')));
const src = fs.readFileSync(path.join(BUILD, 'trades-core.js'), 'utf8');
ok('A6 no prices in the list (no $ amounts)', !/\$\s?\d/.test(src));

/* ── B. aliases ── */
const ID = v => T.canonOne(v).ids.join('+');
const MAP = [['dirt work', 'sitework'], ['Dirt Work', 'sitework'], ['Excavating', 'sitework'], ['excavation', 'sitework'], ['Grading', 'sitework'], ['site work', 'sitework'], ['Earthwork', 'sitework'], ['Excavating contractor', 'sitework'],
  ['tree service', 'clearing'], ['Tree Services', 'clearing'], ['land clearing', 'clearing'], ['Lot clearing', 'clearing'], ['stump grinding', 'clearing'],
  ['asphalt', 'paving'], ['Asphalt paving', 'paving'], ['sealcoating', 'paving'], ['Paving', 'paving'],
  ['Storm Drain', 'civil'], ['water and sewer', 'civil'], ['Underground utilities', 'civil'], ['Sewer', 'civil'], ['civil', 'civil'],
  ['Fence', 'fencing'], ['chain link', 'fencing'], ['Structural steel', 'steel'], ['misc metals', 'steel'], ['Welding', 'steel'],
  ['Millwork', 'millwork+cabinets'], ['Carpentry', 'framing+millwork'], ['Storefront', 'glass+windows-doors'], ['curtain wall', 'glass'], ['Hollow metal', 'doors-hardware'], ['door hardware', 'doors-hardware'],
  ['Toilet accessories', 'specialties'], ['signage', 'specialties'], ['low voltage', 'low-voltage+electrical'], ['data cabling', 'low-voltage'], ['Fire sprinklers', 'fire-protection'], ['Elevator', 'elevators'],
  ['excavtion', 'sitework'], ['asphault', 'paving']];
const bad = MAP.filter(m => ID(m[0]) !== m[1]).map(m => m[0] + '→' + ID(m[0]));
ok('B1 typed trades map on read (dirt work / excavating / grading → Sitework & earthwork; tree service / land clearing → Clearing & tree removal; asphalt → Paving & asphalt; …)', !bad.length, bad);
ok('B2 the new trades are known by name (status master) and every alias target is a real trade', ['Sitework & earthwork', 'Clearing & tree removal', 'Paving & asphalt', 'Elevators'].every(n => T.canonOne(n).status === 'master')
  && T.reportRows().every(r => r.to.every(Boolean)));
const V = { added: [{ id: 'stucco', en: 'Stucco', group: 'waterproofing' }, { id: 'lab2', en: 'Day labor', group: 'labor' }], aliases: { 'dozer work': { ids: ['grading'] }, 'storm line': ['storm'] }, ignored: {} };
ok('B3 the office\'s earlier decisions still read: a mapping to a retired id (grading / storm) → the new trade; a trade added under an old group sits in its new group',
  T.canonOne('dozer work', V).ids.join() === 'sitework' && T.canonOne('storm line', V).ids.join() === 'civil'
  && T.groups(V).find(g => g.id === 'exterior').trades.some(t => t.id === 'stucco') && T.groups(V).find(g => g.id === 'specialty').trades.some(t => t.id === 'lab2'));
const typed = ['Dirt work', 'Tree service'], copy = JSON.stringify(typed); T.canon(typed);
ok('B4 the typed text is never rewritten (canon reads it)', JSON.stringify(typed) === copy && T.canon(typed).items.map(i => i.typed).join() === 'Dirt work,Tree service');
ok('B5 a job saved with the old CRM names still maps (Roofing → review, Windows & Doors, Fire protection, Ceilings)', T.canonOne('Roofing').review && ID('Windows & Doors') === 'windows-doors' && ID('Fire protection') === 'fire-protection' && ID('Ceilings') === 'ceilings');

/* ── C. invite-fit word match ── */
const H = (a, b) => IVF.tradeHit(a, b);
ok('C1 the new names find the right subs: dirt work → Sitework, Tree service → Clearing, asphalt → Paving, Welding → steel, Glazing → Windows & doors, Millwork → Cabinets, low voltage → Low voltage & data',
  H(['dirt work'], ['Sitework & earthwork']) && H(['Tree service'], ['Clearing & tree removal']) && H(['asphalt'], ['Paving & asphalt']) && H(['Welding'], ['Structural steel & misc. metals'])
  && H(['Glazing'], ['Windows & doors']) && H(['Millwork'], ['Cabinets']) && H(['low voltage'], ['Low voltage & data']) && H(['Excavating'], ['Sitework & earthwork']) && H(['Storm drain'], ['Civil & underground utilities']));
ok('C2 and no wrong ones: Site sealants ≠ Sitework, Metal roofing ≠ steel, Debris removal ≠ Clearing, Water mitigation ≠ Civil, Plumbing ≠ Civil, Windows ≠ Glass, Framing ≠ Finish carpentry',
  !H(['Site sealants'], ['Sitework & earthwork']) && !H(['Metal roofing'], ['Structural steel & misc. metals']) && !H(['Debris removal'], ['Clearing & tree removal']) && !H(['Water mitigation'], ['Civil & underground utilities'])
  && !H(['Plumbing'], ['Civil & underground utilities']) && !H(['Windows'], ['Glass & storefronts']) && !H(['Framing'], ['Finish carpentry & millwork']));

/* ── D. the server ── */
const W = await import('./qaa_world.mjs');
const { TOK, putRow, rowData } = W;
W.install();
const F = W.fns(BUILD);
let ipN = 0;
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://bids.test', 'x-nf-client-connection-ip': '10.9.' + (++ipN % 200) + '.' + (ipN % 250) }, tok ? { authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
W.H.resetCloud();
const tl = await call(null, { action: 'trade-list', kind: 'sub' });
ok('D1 the bid site\'s trade-list (sign-up / My Profile / filters): the six groups, Site & civil first, with Sitework, Clearing, Civil, Paving', tl.code === 200 && tl.j.groups.map(g => g.id).join() === SIX.join()
  && ['Sitework & earthwork', 'Clearing & tree removal', 'Civil & underground utilities', 'Paving & asphalt'].every(n => tl.j.trades.includes(n)), tl.j.groups && tl.j.groups.map(g => g.id));
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const sub = { id: 'u_dirt', role: 'sub', approved: true, email: 'dirt@demo.test', name: 'Demo Dirt', company: 'Demo Dirt Work LLC', trades: ['Dirt work', 'Tree service'], description: 'Demo dirt work and clearing crew.', serviceArea: 'Shelby county', emailVerifiedAt: ago(500), createdAt: ago(900) };
putRow('users', 'u_dirt', sub, { user_id: 'u_dirt', email: sub.email });
const fit = F.sp._hub.tradeFit;
ok('D2 a sub who typed "Dirt work, Tree service" fits a "Sitework & earthwork" job and a "Clearing & tree removal" job — not a Drywall job', fit({ tradesSought: 'Sitework & earthwork' }, sub) && fit({ tradesSought: 'Clearing & tree removal, Paving & asphalt' }, sub) && !fit({ tradesSought: 'Drywall' }, sub));
ok('D3 the sub\'s saved trades are untouched (mapping is on read)', JSON.stringify((rowData('users/u_dirt') || {}).trades) === JSON.stringify(['Dirt work', 'Tree service']));

/* ── the bid site bundle ── */
const idx = fs.readFileSync(path.join(BUILD, 'subportal/index.html'), 'utf8'), bm = /assets\/(index-[^"]+\.js)/.exec(idx);
const bundle = bm ? fs.readFileSync(path.join(BUILD, 'subportal/assets', bm[1]), 'utf8') : '';
ok('D4 the built bid site carries the list (Sitework & earthwork, Terreno y obra civil) and the grouped invite filter', /Sitework & earthwork/.test(bundle) && /Terreno y obra civil/.test(bundle) && /data-ig-tgroup/.test(bundle));

/* ── E. the CRM page ── */
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS } = await import(process.env.GC_HARNESS || W.HARNESS);
const ADM = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'admin');
const at = ago(48), due = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
resetCloud();
cset('users', [{ id: 'u1', name: 'Owner Demo', email: ADM, role: 'Admin', payType: 'owner', active: true }]);
cset('leads', [{ id: 'L1', name: 'Sample Warehouse Bid', title: 'Sample Warehouse Bid', type: 'Commercial', stage: 'New Lead', address: '100 Sample St', city: 'Memphis', state: 'TN', bidDue: due + 'T14:00', createdAt: at, updatedAt: at },
  { id: 'L2', name: 'Sample Depot Bid', title: 'Sample Depot Bid', type: 'Commercial', stage: 'New Lead', address: '7 Sample Rd', city: 'Memphis', state: 'TN', createdAt: at, updatedAt: at }]);
cset('projects', []);
const JOBS = [{ id: 'J2', title: 'Sample Depot Bid', status: 'open', visibility: 'private', invited: 0, bids: 0, plans: 0, crmLeadId: 'L2', postedBy: ADM, trades: 'Roofing, Sitework & earthwork' }];
const route = c => c.ctx.route('**/.netlify/functions/bid-hub*', async rt => {
  const u = new URL(rt.request().url()), q = u.searchParams, J = (b, code) => rt.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(b) });
  if (rt.request().method() === 'POST') return J({ ok: true });
  if (q.get('jobs')) return J({ ok: true, jobs: JOBS, me: { email: ADM, admin: true, canInvite: true, canPublic: true } });
  if (q.get('posted')) { const jj = JOBS.find(x => x.id === q.get('posted')); return jj ? J({ ok: true, job: Object.assign({}, jj, { trades: ['Roofing', 'Sitework & earthwork'], links: [], crmFileRefs: [], files: [] }) }) : J({ ok: false }, 404); }
  if (q.get('manage')) return J({ ok: true, job: Object.assign({ trades: [], links: [] }, JOBS[0]), invites: [], subs: [], bids: [], updates: [], addenda: [], plans: [], questions: [] });
  return J({ ok: true, subs: [], bids: [] });
});
const wait = async (c, f, arg, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await c.ev(f, arg).catch(() => null); if (v) return v; await sleep(300); } return v; };
const A = await computer(ADM, { build: BUILD, viewport: { width: 1280, height: 900 } });
const errs = []; A.page().on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
let dialogs = 0; A.page().on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
await route(A); await A.ctx.route('**/.netlify/functions/bid-inbox*', rt => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, items: [], sent: false }) }));
await signIn(A, ADM, 15000); await wait(A, () => !!window._gcBidPost && !!window._gcTrades, null, 90000); await sleep(1500);
ok('E0 the CRM loads the master list (window._gcTrades) and _gcBidPost.trades() is it', await A.ev(() => { const l = window._gcBidPost.trades(); return l.includes('Sitework & earthwork') && l.includes('Clearing & tree removal') && l.length === window._gcTrades.chips(null, 'sub').length; }));
await A.ev(() => window._gcBidPost.open({ leadId: 'L1' }));
const bp = await wait(A, () => { const w = document.querySelector('#gcbp-modal [data-bp-trades]'); if (!w || !w.querySelector('[data-trade-group]')) return null;
  return { groups: [...w.querySelectorAll('[data-trade-group]')].map(g => g.getAttribute('data-trade-group') + '|' + (g.querySelector('.gctg-h') || {}).textContent), site: [...w.querySelectorAll('[data-trade-group="site"] [data-bp="trade"]')].map(b => b.getAttribute('data-t')),
    label: !!document.querySelector('#gcbp-modal').textContent.match(/Trades we need priced/), other: !!w.parentNode.querySelector('#gcbp-trade') }; });
ok('E1 📢 Put on bid portal: "Trades we need priced *" grouped — Site & civil (Clearing & tree removal, Sitework & earthwork, Civil, Paving …) · Structure · Exterior · Interior · MEP · Specialty & restoration; "Another trade" box kept',
  !!bp && bp.groups.map(x => x.split('|')[0]).join() === SIX.join() && /Site & civil/i.test(bp.groups[0]) && bp.site.join() === want.site.join() && bp.label && bp.other, bp);
await A.ev(() => { ['Sitework & earthwork', 'Clearing & tree removal'].forEach(t => document.querySelector('#gcbp-modal [data-bp="trade"][data-t="' + t + '"]').click()); });
const on = await A.ev(() => [...document.querySelectorAll('#gcbp-modal [data-bp="trade"].on')].map(b => b.getAttribute('data-t')));
ok('E2 tapping a chip selects it (Sitework & earthwork, Clearing & tree removal)', on.join() === 'Clearing & tree removal,Sitework & earthwork' || on.join() === 'Sitework & earthwork,Clearing & tree removal', on);
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/sitetrades_01_bidpost_grouped.png', fullPage: false });
await A.ev(() => { const x = document.querySelector('#gcbp-modal [data-bp="close"]'); if (x) x.click(); }); await sleep(500);
await A.ev(() => window._gcBidPost.open({ leadId: 'L2' }));
const bp2 = await wait(A, () => { const w = document.querySelector('#gcbp-modal [data-bp-trades]'); const j = w && w.querySelector('[data-trade-group="job"]'); return j ? { job: [...j.querySelectorAll('[data-bp="trade"]')].map(b => b.getAttribute('data-t') + (b.classList.contains('on') ? '*' : '')), sw: (w.querySelector('[data-bp="trade"][data-t="Sitework & earthwork"]') || {}).className } : null; }, null, 15000);
ok('E3 a job posted earlier with the old name "Roofing": its chip shows under "On this job", selected; its master trades stay in their groups', !!bp2 && bp2.job.join() === 'Roofing*' && /\bon\b/.test(bp2.sw || ''), bp2);
await A.ev(() => { const x = document.querySelector('#gcbp-modal [data-bp="close"]'); if (x) x.click(); }); await sleep(500);
/* ＋ New bid job */
await A.ev(e => { try { localStorage.setItem('gc_bp_mode:' + e, 'crm'); } catch (x) {} window._setView('bidportal'); }, ADM);
await wait(A, () => document.querySelector('#gc-sys-bp [data-nb-open]'));
await A.ev(() => document.querySelector('#gc-sys-bp [data-nb-open]').click());
const nb = await wait(A, () => { const w = document.querySelector('#gcnb [data-nb-trades]'); return w && w.querySelector('[data-trade-group]') ? { groups: [...w.querySelectorAll('[data-trade-group]')].map(g => g.getAttribute('data-trade-group')), n: w.querySelectorAll('[data-nb-a="trade"]').length } : null; });
ok('E4 ＋ New bid job: the same grouped list', !!nb && nb.groups.join() === SIX.join() && nb.n === (await A.ev(() => window._gcBidPost.trades().length)), nb);
await A.ev(() => { const i = document.querySelector('#gcnb [data-nb="trade"]'); i.value = 'Pile driving'; document.querySelector('#gcnb [data-nb-a="addtrade"]').click(); });
const nb2 = await wait(A, () => { const j = document.querySelector('#gcnb [data-trade-group="job"]'); return j ? [...j.querySelectorAll('[data-nb-a="trade"]')].map(b => b.getAttribute('data-t') + (b.classList.contains('on') ? '*' : '')) : null; }, null, 6000);
ok('E5 "Another trade" still works: a typed trade is added under "On this job", selected', !!nb2 && nb2.join() === 'Pile driving*', nb2);
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/sitetrades_02_newbid_grouped.png', fullPage: false });
const css = await A.ev(() => [...document.querySelectorAll('style')].filter(s => /gctg/.test(s.textContent)).map(s => s.textContent.match(/[^}]*gctg[^}]*}/g).join('')).join(''));
ok('E6 the group styles add no navy (the headings are gray)', !!css && !/#(241968|140665|1b1640|0b1f4b|000080)/i.test(css), css);
/* phone width */
await A.page().setViewportSize({ width: 390, height: 844 }); await sleep(600);
await A.ev(() => window._gcBidPost.open({ leadId: 'L1' })); await wait(A, () => document.querySelector('#gcbp-modal [data-trade-group]')); await sleep(400);
const ph = await A.ev(() => { const m = document.querySelector('#gcbp-modal .box'), r = m.getBoundingClientRect(); const out = [...m.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > r.right + 1).slice(0, 6).map(e => e.tagName + '.' + e.className + '[' + (e.getAttribute('data-trade-group') || e.getAttribute('data-t') || e.id || '') + ']' + Math.round(e.getBoundingClientRect().right));
  return { sw: m.scrollWidth, cw: m.clientWidth, doc: document.documentElement.scrollWidth, vw: window.innerWidth, out, trades: [...m.querySelectorAll('[data-bp-trades] *')].filter(e => e.getBoundingClientRect().right > r.right + 1).length }; });
ok('E7 phone width: the grouped chips wrap — none sticks out of the sheet, the page has no side scroll', ph.trades === 0 && ph.doc <= ph.vw + 1, ph);
if (SHOTS) { await A.ev(() => document.querySelector('#gcbp-modal [data-bp-trades]').scrollIntoView()); await A.page().screenshot({ path: SHOTS + '/sitetrades_03_phone.png', fullPage: false }); }
ok('E8 no page errors, no popups', !errs.length && !dialogs, { errs, dialogs });
await A.close();

const fails = R.filter(x => !x).length;
console.log(`\n${R.length - fails}/${R.length} passed`);
process.exit(fails ? 1 : 0);
