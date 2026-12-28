/* test_SENTONLY_fn.mjs [build-dir] : patch SENTONLY (12/28), the checker's shuffled day 27041 as it was (shuffle.mjs), the page's real saving code, no browser, made-up data only.
   What the people did: a receipt was saved on the office computer and the page was closed two seconds later, on a weak signal. After it was opened again the receipts went up and the office answered "busy" (503): the
   page took them for sent and the receipt never came to the office. Every receipt, note, photo, bill, word and payment of the day is there once, everywhere. */
import { execFileSync } from 'child_process'; import path from 'path';
const build = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname); let out = '';
try { out = String(execFileSync(process.execPath, [path.join(here, 'shuffle.mjs'), build, '27041', '1', 'weak,slow,fault,reads,close'], { timeout: 100000 })); } catch (e) { out = String(e.stdout || '') + e.message; }
const good = /: 0 wrong, \d+ saves, \d\d broken/.test(out); console.log((good ? '  ok   ' : '  FAIL ') + 'the office answers busy after the page was opened again: nothing of that day is lost' + (good ? '' : '  ' + out.slice(0, 300))); console.log('SENTONLY_fn: ' + (good ? '1 passed, 0 failed' : '0 passed, 1 failed')); process.exit(good ? 0 : 1);
