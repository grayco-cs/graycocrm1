// test_NOTAKEOFF_fn.mjs [worktree] — patch NOTAKEOFF (owner 12/15: "All takeoff data from our plan builder or auto estimate builder is internal").
// The sub's copy of a bid job (subportal subJobView / supplierJobView): CRM-made scopes lose GrayCo's quantities; a typed scope stays as written.
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs';
const require = createRequire(import.meta.url);
const WT = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test' });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const N = require(path.join(WT, 'netlify/functions/_lib/notakeoff.js'));
ok(N.strip('• Install LVP flooring — 1,200 SF') === '• Install LVP flooring', 'an estimate line loses " — 1,200 SF"');
ok(N.strip('• Hang 5/8" type X drywall (640 sf)') === '• Hang 5/8" type X drywall', '"(640 sf)" goes, the spec 5/8" type X stays');
ok(N.strip('• 2x4 framing, R-13 insulation, 48 inch vanity') === '• 2x4 framing, R-13 insulation, 48 inch vanity', 'material specs (2x4, R-13, 48 inch) stay');
ok(N.strip('Paint walls Qty: 12 ea') === 'Paint walls', '"Qty: 12 ea" goes');
const SP = require(path.join(WT, 'netlify/functions/subportal.js'));
const V = (SP._hub && SP._hub.subJobView) || (SP._test && SP._test.subJobView);
ok(typeof V === 'function', 'the sub job view is reachable');
const job = { id: 'j1', title: 'Demo Job', scope: 'Bid items: Flooring, Paint. See each trade\'s scope.', scopeFromBidItems: true,
  tradeScopes: [ { id: 't1', trade: 'Flooring', mode: 'estimate', scope: '• Install LVP flooring — 1,200 SF\n• Transition strips — 6 EA' },
                 { id: 't2', trade: 'Paint', mode: 'manual', scope: 'Paint 3 bedrooms, 2 coats. About 1,800 sf of wall.' },
                 { id: 't3', trade: 'Drywall', scope: '• Hang and finish drywall — 640 SF' } ],
  bidItemsPosted: [ { trade: 'Drywall', lines: 2, estId: 'e1', at: '2026-12-15', by: 'est@grayco-cs.com' } ] };
const v = V(JSON.parse(JSON.stringify(job)), ['Flooring', 'Paint', 'Drywall'], []);
const ts = id => (v.tradeScopes || []).find(x => x.id === id) || {};
ok(ts('t1').scope === '• Install LVP flooring\n• Transition strips', 'an estimate-made trade scope: the work and materials, no quantities', ts('t1'));
ok(ts('t3').scope === '• Hang and finish drywall', 'a bid-item trade (posted from the estimate) with no mode: no quantities', ts('t3'));
ok(ts('t2').scope === job.tradeScopes[1].scope, 'a scope a person typed stays exactly as written', ts('t2'));
ok(!('bidItemsPosted' in v) && !('scopeFromBidItems' in v), 'the staff record of what was posted (estimate id, lines, who) is not in the sub\'s copy');
ok(!/\b\d[\d,]*\s*(SF|EA|LF)\b/.test(JSON.stringify((v.tradeScopes || []).filter(x => x.id !== 't2'))), 'no takeoff quantity anywhere in the CRM-made scopes');
const IX = fs.readFileSync(path.join(WT, 'index.html'), 'utf8');
ok(/patch NOTAKEOFF: the work and materials only/.test(IX) && !/q \? ' — ' \+ q\.toLocaleString/.test(IX), 'the CRM\'s 📢 bid-item scope is made without quantities');
console.log('\n' + (fail ? 'FAIL' : 'PASS') + ' NOTAKEOFF ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
