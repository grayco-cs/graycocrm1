// test_PITCH3.mjs [functionsDir] — owner 12/4: a "I reviewed your website … more traffic / conversions" pitch never reaches us; real customers still do.
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url);
/* the argument may be the functions folder, the repo folder (.) or its index.html — like the other tests */
import fs from 'fs';
const arg = path.resolve(process.argv[2] || 'netlify/functions'), base = /\.html$/.test(arg) ? path.dirname(arg) : arg;
const G = require([path.join(base, '_lib/salesguard.js'), path.join(base, 'netlify/functions/_lib/salesguard.js')].find(f => fs.existsSync(f)));
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + ' ' + JSON.stringify(i)); } };
const pitch = 'I will be direct! I reviewed your website and see some serious potential to present your brand in a better light, generate more traffic, and get more conversions! Would love to set up some time to share my findings with you. Please call or email, and I would love to show you how I can help. I have a strong feeling we could turn things around very quickly and get you results that will be very meaningful for your business! Project location: Orlando';
ok(G.classify(pitch, { email: 'someone@gmail.com' }).kind === 'sales', 'the website / traffic pitch is held as sales', G.classify(pitch, {}));
for (const c of ['My roof is leaking after the storm, can you come look? I checked out your website and saw your reviews.', 'We need a bid on a 20,000 sq ft office renovation; I looked at your website and your project photos. Please send an estimate.', 'I would like to increase the size of my deck and add a covered patio.', 'Can you help me grow my kitchen into the dining room? Looking for a remodel estimate.'])
  ok(!G.classify(c, { email: 'a@gmail.com' }).kind, 'a real customer is not held: ' + c.slice(0, 40), G.classify(c, {}));
console.log((fail ? 'FAILED ' : '') + 'PITCH3 ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
