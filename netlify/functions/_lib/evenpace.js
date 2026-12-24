/* _lib/evenpace.js — patch EVENTIME (12/24): a public page that sends a code or a link ("Forgot password", "Resend link", the job address)
   says the same words to everybody, but finding and mailing a person on file takes a second or two longer, and that told a stranger who is on
   file. Every such answer now comes after the same FLOOR; one that takes longer still (a slow database) waits for the next full STEP. */
const FLOOR = 3500, STEP = 1500;
const cfg = { on: true };   /* tests of something else may turn the wait off */
function left(ms){ return ms <= FLOOR ? FLOOR - ms : STEP - ((ms - FLOOR) % STEP); }
async function pace(t0){ if (!cfg.on) return; const w = left(Date.now() - t0) + Math.floor(Math.random() * 120); await new Promise(function(r){ setTimeout(r, w); }); }
/* run fn, answer (or fail) at the even time */
async function even(fn){ const t0 = Date.now(); try { return await fn(); } finally { await pace(t0); } }
module.exports = { FLOOR, STEP, cfg, left, pace, even };
