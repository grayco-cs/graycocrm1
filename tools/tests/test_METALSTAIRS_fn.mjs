// test_METALSTAIRS_fn.mjs [build-dir] — patch METALSTAIRS (owner 12/17): "Metal stairs" is a trade everywhere trades are listed,
// and a bid with a metal-stairs scope invites the Metal stairs sub — never a Paint-only sub. Offline; made-up data only.
import path from 'path'; import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const TC = require(path.join(BUILD, 'trades-core.js'));
const IF = require(path.join(BUILD, 'invite-fit.js'));
const SI = require(path.join(BUILD, 'netlify/functions/_lib/suggestinv.js'));
const TG = require(path.join(BUILD, 'netlify/functions/_lib/tradeguess.js'));

/* 1. the master list (sign-up / My Profile / CRM Subs filter all read it) */
const subChips = TC.chips(null, 'sub');
ok('1 "Metal stairs" is a master trade (Structure group), Spanish "Escaleras metálicas"; the sign-up / profile / CRM chips list it', subChips.includes('Metal stairs') && TC.label('metal-stairs', 'es') === 'Escaleras metálicas' && TC.groups(null, 'sub').find(g => g.id === 'structure').trades.some(t => t.id === 'metal-stairs'), subChips.filter(x => /stair|steel/i.test(x)));
const c = w => TC.canon([w]).ids;
ok('1 typed words find it: "Stairs", "stair stringers", "Steel stairs", "Metal pan stairs" → Metal stairs; "Handrails" → Steel + Metal stairs', ['Stairs', 'stair stringers', 'Steel stairs', 'Metal pan stairs'].every(w => c(w).join() === 'metal-stairs') && c('Handrails').includes('metal-stairs') && c('Handrails').includes('steel'), ['Stairs', 'stair stringers', 'Handrails'].map(c));
/* 2. the other lists stay in sync */
const src = f => fs.readFileSync(path.join(BUILD, f), 'utf8');
ok('2 the older lists name it too: bid-site sign-up (App.jsx), portal sign-up (portal-app.js), subportal.js BASE_TRADES, bidparts, plan room, schedule words, Spanish',
  /SU_TRADES = \[[^\]]*'Metal stairs'\]/.test(src('subportal-app/src/App.jsx')) && /SU_TRADES = \[[^\]]*'Metal stairs'\]/.test(src('portal-app.js')) && /BASE_TRADES = \[[^\]]*'Metal stairs'/.test(src('netlify/functions/subportal.js'))
  && /'Metal stairs'/.test(src('netlify/functions/_lib/bidparts.js')) && /\['Metal stairs', \//.test(src('netlify/functions/_lib/planroom.js')) && /'stairs'/.test(src('netlify/functions/_lib/docpost.js')) && /'metal stairs': 'Escaleras metálicas'/.test(src('bid-es.js')));
/* 3. plan-scope trade words */
const g = TG.tradesIn('SECTION 05 51 00 — METAL PAN STAIRS. Stair stringers, landings and handrails at stair 2. Field paint by others.');
ok('3 plan / scope words: "metal pan stairs", "stair stringers" → Metal stairs (and the paint line still → Paint)', g.includes('Metal stairs') && g.includes('Paint'), g);
ok('3 a plan with no stairs does not get the trade', !TG.tradesIn('Interior drywall, level 4 finish; paint two coats.').includes('Metal stairs'));
/* 4. matching and invites */
ok('4 strict match: a Metal stairs sub fits a "Metal stairs" scope; Paint-only does not; Metal roofing does not', IF.strictHit(['Metal stairs'], ['Metal stairs']) && !IF.strictHit(['Paint'], ['Metal stairs']) && !IF.strictHit(['Metal roofing'], ['Metal stairs']) && IF.strictHit(['Stairs and railings'], ['Metal stairs']));
const job = { id: 'BJ1', title: 'Sample Clinic', city: 'Memphis', state: 'TN', tradesSought: 'Metal stairs', tradeScopes: [{ trade: 'Metal stairs', scope: 'Egress stairs 1 and 2, pan stairs, stringers, handrails' }] };
const pool = [
  { email: 'ops@stairco.test', company: 'Sample Stair Co', name: 'Sample Stair Co', trades: ['Metal stairs'], coId: 'C1' },
  { email: 'hi@paintco.test', company: 'Sample Paint Co', name: 'Sample Paint Co', trades: ['Paint'], coId: 'C2' },
  { email: 'roof@metalroof.test', company: 'Sample Metal Roofing', name: 'Sample Metal Roofing', trades: ['Metal roofing'], coId: 'C3' },
  { email: 'iron@steel.test', company: 'Sample Iron Works', name: 'Sample Iron Works', trades: ['Stairs and railings'], coId: 'C4' }];
const b = SI.build(job, pool, {});
const who = b.rows.map(r => r.email);
ok('4 suggested invites for a metal-stairs bid: the Metal stairs sub (and the stairs-and-railings iron shop) — never the Paint-only sub or the metal roofer', who.includes('ops@stairco.test') && who.includes('iron@steel.test') && !who.includes('hi@paintco.test') && !who.includes('roof@metalroof.test'), { who, counts: b.counts });
const b2 = SI.build(Object.assign({}, job, { tradesSought: 'Paint', tradeScopes: [] }), pool, {});
ok('4 … and a Paint bid invites the painter, not the stair shop', b2.rows.map(r => r.email).join() === 'hi@paintco.test', b2.rows.map(r => r.email));
const bad = R.filter(x => !x).length;
console.log(`\nMETALSTAIRS_fn ${R.length - bad}/${R.length}`);
process.exit(bad ? 1 : 0);
