/* test_GOODBAD_fn.mjs — owner 12/28: "Have to find a way for the PM or whoever calls to follow up with good lead or bad lead so we can qualify it".
   The rules alone (leadflow.js). Made-up data only.   TZ=America/Chicago node tools/tests/test_GOODBAD_fn.mjs [repo folder] */
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url'; import fs from 'fs';
const require = createRequire(import.meta.url), REPO = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 600))); };
if (!fs.existsSync(path.join(REPO, 'leadflow.js'))) { console.log('  ✗ FAIL no rule on this version: only Google leads can be answered'); console.log('GOODBAD_fn 0/1'); process.exit(1); }
const C = require(path.join(REPO, 'leadflow.js')), LW = require(path.join(REPO, 'netlify/functions/_lib/lead-watch.js')), T = v => Date.parse(v), me = { name: 'Demo PM', email: 'pm@example.com' };
const L = o => Object.assign({ id: 'L1', name: 'Porch', contactName: 'Pat Sample', phone: '901-555-0101', source: 'Website', stage: 'New Lead', pm: 'Demo PM', assignedAt: '2026-12-28T20:00:00Z', createdAt: '2026-12-28T19:00:00Z' }, o);
ok(C.answerOf(L()) === '' && C.answerOf(L({ stage: 'Contacted' })) === '' && C.answerOf(L({ lwGood: { at: 'x', how: 'assigned' } })) === '', 'new, called, or only given to somebody: nobody answered yet');
ok(C.answerOf(L({ lsaCheck: 'good' })) === 'good' && C.answerOf(L({ lsaCheck: 'pm_bad' })) === 'bad' && C.answerOf(L({ lsaCheck: 'no_answer' })) === '', 'the Google answers count');
ok(C.answerOf(L({ lwGood: { at: '2026-12-28T20:30:00Z', by: 'Demo PM', how: 'text' } })) === 'good' && C.answerOf(L({ archived: true, lwNot: { at: '2026-12-28T20:30:00Z', by: 'Demo PM' } })) === 'bad', 'a text reply GOOD / BAD counts');
ok(C.answerOf(L({ apptDate: '2026-12-30' })) === 'good' && C.answerOf(L({ stage: 'Won' })) === 'good', 'an appointment or a won lead is a good lead: not asked again');
let x = L(); C.setGood(x, me, '2026-12-28T21:00:00.000Z'); ok(C.answerOf(x) === 'good' && x.lwAns.by === 'Demo PM' && x._fe.lwAns && /Good lead/.test(x.activity[0].text), 'Good: who and when, kept against older copies, a line in the history', x);
x = L(); Object.assign(x, LW.notLeadFields(x, 'Outside our area', me, T('2026-12-28T21:00:00Z'))); ok(C.answerOf(x) === 'bad' && x.archived === true && !x.deleted && /Outside our area/.test(x.archivedWhy), 'Bad: archived with who, when and why, not deleted');
x = L(); C.setNo(x, me, '2026-12-28T21:00:00.000Z'); C.setNo(x, me, '2026-12-29T16:00:00.000Z'); C.setNo(x, me, '2026-12-30T16:00:00.000Z'); ok(C.answerOf(x) === '' && C.tries(x) === 3 && x.activity.length === 3 && !x.archived, 'No answer: the lead stays, every try is noted', [C.tries(x), x.activity.length]);
/* 9 AM the next working day, Memphis time */
ok(new Date(C.nextMorning(T('2026-12-28T20:00:00Z'))).toISOString() === '2026-12-29T15:00:00.000Z', 'given Monday: asked Tuesday 9 AM');
ok(new Date(C.nextMorning(T('2026-12-25T20:00:00Z'))).toISOString() === '2026-12-28T15:00:00.000Z' && new Date(C.nextMorning(T('2026-12-26T20:00:00Z'))).toISOString() === '2026-12-28T15:00:00.000Z', 'given Friday or Saturday: asked Monday 9 AM');
ok(new Date(C.nextMorning(T('2026-07-06T20:00:00Z'))).toISOString() === '2026-07-07T14:00:00.000Z', 'summer time too');
const S = { since: T('2026-12-28T00:00:00Z') };
ok(!C.asks(L(), T('2026-12-28T23:00:00Z'), S) && !C.asks(L(), T('2026-12-29T14:59:00Z'), S) && C.asks(L(), T('2026-12-29T15:01:00Z'), S), 'on the To-Do from 9 AM the next working day, not before');
ok(!C.asks(L({ lsaCheck: 'good' }), T('2026-12-30T15:01:00Z'), S), 'answered: gone from the To-Do');
x = L(); C.setNo(x, me, '2026-12-29T16:00:00.000Z'); ok(!C.asks(x, T('2026-12-29T22:00:00Z'), S) && C.asks(x, T('2026-12-30T15:01:00Z'), S), 'no answer: asked again the next working day');
ok(!C.asks(L({ createdAt: '2026-12-01T12:00:00Z', assignedAt: '2026-12-01T13:00:00Z' }), T('2026-12-29T16:00:00Z'), S) && C.asks(L({ createdAt: '2026-12-20T12:00:00Z', assignedAt: '2026-12-20T13:00:00Z' }), T('2026-12-29T16:00:00Z'), S), 'from before this version: older than 14 days is not pushed, newer is');
console.log('GOODBAD_fn ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
