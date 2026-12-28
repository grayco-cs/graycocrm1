/* test_JOBAHEAD_fn.mjs [build-dir] : patch JOBAHEAD (12/28), the checker's shuffled day 17053 as it was (shuffle.mjs), the page's real saving code, no browser, made-up data only.
   What the people did: a photo was put on a job on the phone while the job list was just going up; then no signal for some seconds. A colleague put a note on the same job. The signal came back and the phone was put away.
   The photo stayed on that phone only, for good. Every note, photo, receipt, bill, word and payment of the day is there once, everywhere. */
import { execFileSync } from 'child_process'; import path from 'path';
const build = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname); let out = '';
try { out = String(execFileSync(process.execPath, [path.join(here, 'shuffle.mjs'), build, '17053', '1', 'plain,skew,close,offline'], { timeout: 100000 })); } catch (e) { out = String(e.stdout || '') + e.message; }
const good = /: 0 wrong, 13 saves/.test(out); console.log((good ? '  ok   ' : '  FAIL ') + 'a photo made while the job list goes up, then no signal: it reaches the office' + (good ? '' : '  ' + out.slice(0, 300))); console.log('JOBAHEAD_fn: ' + (good ? '1 passed, 0 failed' : '0 passed, 1 failed')); process.exit(good ? 0 : 1);
