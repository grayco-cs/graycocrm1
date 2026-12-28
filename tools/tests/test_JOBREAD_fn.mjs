/* test_JOBREAD_fn.mjs [build-dir] : patch JOBREAD (12/28), the checker's shuffled day 16072 as it was (shuffle.mjs), the page's real saving code, no browser, made-up data only.
   What the people did: the phone put a note on a job; in the same second the office computer, on a weak signal, sent its own note for that job: reading the office's copy failed, sending went through. The phone's note was
   gone from the office, and the phone took it for removed by somebody. Every note, photo, receipt, bill, word and payment of the day is there once, everywhere. */
import { execFileSync } from 'child_process'; import path from 'path';
const build = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname); let out = '';
try { out = String(execFileSync(process.execPath, [path.join(here, 'shuffle.mjs'), build, '16072', '1', 'weak,slow,reads,close'], { timeout: 100000 })); } catch (e) { out = String(e.stdout || '') + e.message; }
const good = /: 0 wrong, 2\d saves, 1\d\d broken/.test(out); console.log((good ? '  ok   ' : '  FAIL ') + 'the reading fails, the sending works: nothing of that day is lost' + (good ? '' : '  ' + out.slice(0, 300))); console.log('JOBREAD_fn: ' + (good ? '1 passed, 0 failed' : '0 passed, 1 failed')); process.exit(good ? 0 : 1);
