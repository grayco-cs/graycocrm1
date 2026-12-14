// ============================================================================================================================
// patch ESTFIX6 — THE STANDING ACCURACY BENCH for the CRM's plans → scopes reading.   node tools/tests/test_ESTBENCH.mjs
//
// RELEASE CHECK (owner 12/14: "keeps passing"): run this before every release / merge to main — `npm run bench` does the same.
//   • It must print "0 failed". A fixture below its saved floor (tools/tests/bench/thresholds.json) fails the release.
//   • Never lower a floor to make a release pass; raise a floor when a change makes a fixture better.
//   • New kind of plans that went wrong in real life → add a SYNTHETIC fixture to tools/tests/bench/fixtures.mjs (made-up words only,
//     never a customer document), with its expected scope lines + stated quantities, and a floor.
// What it scores (the same scoring as the CRM's admin 🧪 Accuracy check — /estfix6-core.js scoreBench): scope match %, stated-quantity
// hits, false extra scope lines (target ≥ 90 % scope, 0 false extras), every kept line cites its sheet / section, a scan is flagged
// "unreadable" (never a silent 0). No prices anywhere. Offline: the rule pass only (no AI call, no network, no live data).
// Fixture kinds: wood-frame residential · commercial TI / renovation · metal building + CMU · site / civil paving · EIFS repair RFP
// (scanned) · roofing reroof · MEP-heavy · demo-only.
// ============================================================================================================================
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const { runBench } = await import(HERE + '/bench/run.mjs');
const FLOOR = JSON.parse(fs.readFileSync(HERE + '/bench/thresholds.json', 'utf8'));
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x).slice(0, 400)); } };
const res = await runBench();
console.log('fixture'.padEnd(26), 'scope'.padStart(6), 'qty'.padStart(6), ' extras  missing');
for (const r of res) {
  console.log(r.id.padEnd(26), (r.scopePct + '%').padStart(6), (r.qtyHits + '/' + r.qtyTotal).padStart(6), ' ' + String(r.falseExtras.length).padEnd(7), r.missing.join(', ') || '—', r.questions.length ? ' · ⚠ questions: ' + r.questions.join(', ') : '');
  const f = FLOOR[r.id]; ok(!!f, r.id + ': has a saved floor'); if (!f) continue;
  ok(r.scopePct >= f.scopePct, r.id + ': scope ' + r.scopePct + '% ≥ floor ' + f.scopePct + '%', r.missing);
  ok(r.qtyHits >= f.qtyHits, r.id + ': quantity hits ' + r.qtyHits + ' ≥ floor ' + f.qtyHits);
  ok(r.falseExtras.length <= f.maxFalseExtras, r.id + ': false extras ' + r.falseExtras.length + ' ≤ ' + f.maxFalseExtras, r.falseExtras);
  ok(r.unreadableOk, r.id + (f.unreadable ? ': the scan is flagged unreadable' : ': the set reads'));
  ok(r.cited, r.id + ': every kept scope line cites its sheet / section');
}
ok(Object.keys(FLOOR).filter(k => k[0] !== '_').every(k => res.some(r => r.id === k)), 'every saved floor has its fixture');
const avg = Math.round(res.reduce((a, r) => a + r.scopePct, 0) / res.length), extras = res.reduce((a, r) => a + r.falseExtras.length, 0);
console.log(`\nbench: average scope ${avg}% · false extras ${extras} · ${res.length} fixtures`);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
