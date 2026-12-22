/* 12/22: "Storm damage, ceiling dripping, need dry-out" was read as a dripping faucet and rang nobody. Owner's rule: only water, tree,
   tarp and fire are 24/7 emergencies; huge leaks and water damage are; a dripping faucet or a new AC unit is not. Made-up words only. */
import { createRequire } from 'module'; const E = createRequire(import.meta.url)('../../netlify/functions/_lib/emergency.js');
let bad = 0; for (const [t, w] of [['Storm damage, ceiling dripping, need dry-out', 'water'], ['Water dripping from the ceiling', 'water'], ['the ceiling is leaking in unit 4', 'water'], ['dripping through the light fixture', 'water'], ['huge leak in basement', 'water'], ['dry out the basement', 'water'],
  ['kitchen faucet dripping', ''], ['leaky faucet in the bathroom', ''], ['small leak under the sink', ''], ['toilet is running', ''], ['AC unit dripping', ''], ['need a new unit', ''], ['slow drip under sink', ''], ['ceiling fan broke', ''], ['ceiling needs paint', ''], ['tarp on the roof please', 'tarp'], ['tree on the house', 'tree']]) {
  const g = E.asapKind(t); if (g !== w) bad++; console.log((g === w ? '  ✓ ' : '  ✗ FAIL ') + JSON.stringify(t) + ' → ' + (g || 'not a 24/7 emergency')); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
