/* test_JOBSLOW_fn.mjs [build-dir] : patch JOBSLOW (12/28), the checker's shuffled day 24005 as it was (shuffle.mjs), the page's real saving code, no browser, made-up data only.
   What the people did: the phone put a note on a job. The office computer had begun to save the job list half a minute before, and reading the office's copy took over 12 seconds: its older list then went up whole and
   the note was gone everywhere but on that phone. Every note, photo, receipt, bill, word and payment of the day is there once, everywhere. */
import { execFileSync } from 'child_process'; import path from 'path';
const build = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname); let out = '';
try { out = String(execFileSync(process.execPath, [path.join(here, 'shuffle.mjs'), build, '24005', '1', 'weak,slow,skew,fault,reads'], { timeout: 100000 })); } catch (e) { out = String(e.stdout || '') + e.message; }
const good = /: 0 wrong, \d\d saves, \d\d broken/.test(out); console.log((good ? '  ok   ' : '  FAIL ') + 'the reading takes over 12 seconds, the sending works: nothing of that day is lost' + (good ? '' : '  ' + out.slice(0, 300))); console.log('JOBSLOW_fn: ' + (good ? '1 passed, 0 failed' : '0 passed, 1 failed')); process.exit(good ? 0 : 1);
