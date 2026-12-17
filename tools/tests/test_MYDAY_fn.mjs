/* test_MYDAY_fn.mjs [build-dir] — patch APPRTRUST part 1 / MYDAY (owner 12/16): the rules of "📋 My day", past-day backfill and 🗒 Daily notes
   (myday-core.js, the same file the page loads). Made-up people and jobs only; nothing leaves the machine.
   · backfilling 30 days (weekday gaps = "Not filled in", weekends / before the job start not counted, "No work" counts as filled)
   · editing a past day keeps a history line (who / when / what changed); nothing changes silently; a second save with no change is refused
   · who may edit: the author, the job's APM, the job's PM, an admin — a PM who is not on the job may not; who may see / fill
   · labor days (no pay amounts), schedule hints, the timeline filters, the once-a-day nudge, procedures per job type
   · the portals never read the daily logs (gc_sitebook) or this code; index.html carries the patch once */
import { createRequire } from 'module';
import path from 'path'; import fs from 'fs';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const M = require(path.join(ROOT, 'myday-core.js'));
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };

const SUPER = { name: 'Sam Super', email: 'sam.super@example.test' }, APM = { name: 'Ann Apm', email: 'ann.apm@example.test' }, PM = { name: 'Pat Pm', email: 'pat.pm@example.test' };
const PM2 = { name: 'Other Pm', email: 'other.pm@example.test' }, ADM = { name: 'Ada Admin', email: 'ada@example.test', admin: true }, OFF = { name: 'Olive Office', email: 'olive@example.test', office: true };
const NEWGUY = { name: 'Nate New', email: 'nate.new@example.test' };
const J1 = { id: 'J1', name: 'Demo Church Reno', type: 'Commercial Reno', status: 'Active', pm: 'Pat Pm', apm: 'Ann Apm', superintendent: 'Sam Super', startDate: '2026-10-01' };
const J2 = { id: 'J2', name: 'Demo Kitchen', type: 'Residential Reno', status: 'Active', pm: 'Other Pm', startDate: '2026-12-01' };
const J3 = { id: 'J3', name: 'Demo Lost Bid', status: 'Lost', superintendent: 'Sam Super' };
const J4 = { id: 'J4', name: 'Demo Warehouse', status: 'Active', pm: 'Pat Pm', superintendent: 'Nate New', startDate: '2026-11-01' };
const TODAY = '2026-12-16';   /* a Wednesday */

/* 1. whose jobs */
ok('1a. My day jobs: the super sees the jobs where they are superintendent (a lost job is not listed)', M.myJobs([J1, J2, J3, J4], SUPER, TODAY).map(j => j.id).join() === 'J1');
ok('1b. the APM sees the job they assist; a PM with no super / APM role sees none in My day', M.myJobs([J1, J2, J4], APM, TODAY).map(j => j.id).join() === 'J1' && M.myJobs([J1, J2, J4], PM, TODAY).length === 0);
ok('1c. role on the job: super / apm / pm / none; e-mail works as well as the name', M.roleOn(J1, SUPER) === 'super' && M.roleOn(J1, APM) === 'apm' && M.roleOn(J1, PM) === 'pm' && M.roleOn(J1, PM2) === '' && M.roleOn({ superEmail: 'sam.super@example.test' }, { email: 'SAM.SUPER@example.test' }) === 'super');
ok('1d. Daily notes are seen by the team, the office and admins — not by a PM who is not on the job', M.canSee(J1, SUPER) && M.canSee(J1, APM) && M.canSee(J1, PM) && M.canSee(J1, ADM) && M.canSee(J1, OFF) && !M.canSee(J1, PM2) && !M.canSee(J1, null));
ok('1e. a job with an APM or super has the team (tab shown); a plain job does not', M.hasTeam(J1) && M.hasTeam(J4) && !M.hasTeam(J2));

/* 2. backfill 30 days */
const rec = { id: 'J4', logs: [] };
let list = M.pastList(J4, rec, TODAY);
ok('2a. the past-days list is the last 30 days, newest first (yesterday … Nov 16)', list.length === 30 && list[0].day === '2026-12-15' && list[29].day === '2026-11-16', [list[0], list[29]]);
const wkdays = list.filter(x => !x.weekend).length;
ok('2b. every weekday with no log is "missing"; weekends are not counted', list.filter(x => x.state === 'missing').length === wkdays && list.filter(x => x.state === 'weekend').length === 30 - wkdays && wkdays === 22, { wkdays });
ok('2c. labels read like "Tue Dec 15"', list[0].label === 'Tue Dec 15', list[0].label);
const J4late = Object.assign({}, J4, { startDate: '2026-12-07' });
ok('2d. days before the job started are "before the job", not missing', M.pastList(J4late, rec, TODAY).filter(x => x.state === 'missing').length === 7, M.pastList(J4late, rec, TODAY).filter(x => x.state === 'missing').map(x => x.day));
/* the new guy fills all 22 weekdays */
let at = Date.parse('2026-12-16T15:00:00Z');
const iso = () => new Date(at += 60000).toISOString();
for (const d of list.filter(x => !x.weekend).map(x => x.day)) {
  const old = M.logOf(rec, d);
  const r = M.applyEdit(J4, old, d === '2026-11-26' ? { noWork: true, notes: 'Thanksgiving' } : { crew: [{ name: 'Nate New', kind: 'staff', hours: 8 }, { name: 'Demo Framing LLC', kind: 'sub', hours: '' }], work: 'Framing day ' + d, weather: 'Clear' }, NEWGUY, iso(), d);
  if (r.log) { r.log.id = 'LOG' + d.replace(/-/g, ''); rec.logs.push(r.log); }
}
list = M.pastList(J4, rec, TODAY);
ok('2e. after backfilling every weekday: nothing missing; Thanksgiving is "No work"', list.filter(x => x.state === 'missing').length === 0 && list.find(x => x.day === '2026-11-26').state === 'nowork' && list.filter(x => x.state === 'filled').length === 21);
ok('2f. each backfilled log names its author and keeps a "created" history line', rec.logs.every(l => l.by === 'Nate New' && l.history.length === 1 && l.history[0].what === 'created' && l.history[0].email === 'nate.new@example.test'));
ok('2g. who worked → the Site Book manpower rows too (GrayCo crew + the sub company)', JSON.stringify(rec.logs[0].manpower.map(m => [m.company, m.headcount])) === JSON.stringify([['GrayCo', 1], ['Demo Framing LLC', 1]]), rec.logs[0].manpower);
ok('2h. the missing count over several jobs', M.missingCount([J1, J4], { J4: rec, J1: { logs: [] } }, TODAY) === 22, M.missingCount([J1, J4], { J4: rec, J1: { logs: [] } }, TODAY));
ok('2i. a log with only the weather is not "filled"', !M.filled({ date: '2026-12-01', weather: 'Rain' }) && M.filled({ date: '2026-12-01', work: 'x' }) && M.filled({ date: '2026-12-01', noWork: true }));

/* 3. editing a past day */
const d0 = '2026-12-01', L0 = M.logOf(rec, d0);
let r = M.applyEdit(J4, L0, { work: 'Framing + sheathing', crew: [{ name: 'Nate New', kind: 'staff', hours: 9 }, { name: 'Demo Framing LLC', kind: 'sub' }] }, PM, iso(), d0);
ok('3a. the job\'s PM edits the new guy\'s past day: allowed, both changes recorded (from → to)', r.log && r.changes.work && r.changes.work.from === 'Framing day 2026-12-01' && r.changes.work.to === 'Framing + sheathing' && r.changes.crew && /9 h/.test(r.changes.crew.to), r.changes);
ok('3b. the history keeps the first line and adds the edit (who / when / what)', r.log.history.length === 2 && r.log.history[1].by === 'Pat Pm' && r.log.history[1].what === 'edited' && Object.keys(r.log.history[1].changes).sort().join() === 'crew,work' && r.log.by === 'Nate New' && r.log.editedBy === 'Pat Pm');
const r2 = M.applyEdit(J4, r.log, { work: 'Framing + sheathing' }, PM, iso(), d0);
ok('3c. saving with nothing changed is refused (no silent rewrite, no empty history line)', /Nothing changed/.test(r2.error || '') && r.log.history.length === 2, r2);
ok('3d. a PM who is not on the job cannot edit it', /Only the person/.test(M.applyEdit(J4, r.log, { work: 'hack' }, PM2, iso(), d0).error || ''));
ok('3e. the office (sees it) cannot edit someone else\'s log; an admin can', !M.canEdit(J4, r.log, OFF) && M.canEdit(J4, r.log, ADM));
ok('3f. the author can edit their own log; the job\'s APM can (J1); another super on another job cannot', M.canEdit(J4, r.log, NEWGUY) && M.canEdit(J1, { by: 'Sam Super' }, APM) && !M.canEdit(J4, r.log, SUPER));
ok('3g. a day with no log yet: the team may fill it, a stranger may not', M.canEdit(J4, null, NEWGUY) && M.canEdit(J4, null, PM) && !M.canEdit(J4, null, PM2) && !M.canEdit(J1, null, NEWGUY));
const signed = Object.assign({}, r.log, { signedAt: '2026-12-02T00:00:00Z' });
const r3 = M.applyEdit(J4, signed, { notes: 'Inspector came late' }, NEWGUY, iso(), d0);
ok('3h. a signed log can still be corrected by its author — marked "edited after signing", history kept', r3.log && r3.log.editedAfterSign === true && r3.log.history.length === 3 && r3.log.signedAt === signed.signedAt);
rec.logs = rec.logs.map(l => l.date === d0 ? r3.log : l);

/* 4. Daily notes: timeline, filters, labor days, hints */
const tl = M.timeline(rec, {});
ok('4a. the timeline is newest first', tl[0].date === '2026-12-15' && tl[tl.length - 1].date === '2026-11-16');
ok('4b. filter by date range', M.timeline(rec, { from: '2026-12-01', to: '2026-12-04' }).map(l => l.date).join() === '2026-12-04,2026-12-03,2026-12-02,2026-12-01');
ok('4c. filter by person (crew or author)', M.timeline(rec, { person: 'Demo Framing LLC' }).length === 21 && M.timeline(rec, { person: 'Pat Pm' }).length === 1 && M.timeline(rec, { person: 'Nobody' }).length === 0);
const lab = M.laborDays(rec);
ok('4d. labor days from who worked (no-work day not counted); hours only where known', lab[0].days === 21 && lab.find(x => x.name === 'Nate New').hours === 20 * 8 + 9 && lab.find(x => x.name === 'Demo Framing LLC').hours === 0, lab);
ok('4e. labor days carry no pay amounts', lab.every(x => !('pay' in x) && !('rate' in x) && !('cost' in x) && !('amount' in x)));
const sched = [{ pid: 'J4', date: '2026-12-14' }, { pid: 'J4', date: '2026-12-15' }, { pid: 'J4', date: '2026-12-12' }];
const hs = M.hints(J4, rec, sched, TODAY);
ok('4f. schedule hints (read only): logged work days not on the schedule, a scheduled Saturday with no log', hs.find(h => h.kind === 'unscheduled').n === 19 && hs.find(h => h.kind === 'nolog').n === 1, hs);
ok('4g. people for the filter', M.people(rec).indexOf('Nate New') >= 0 && M.people(rec).indexOf('Demo Framing LLC') >= 0);

/* 5. the nudge and the procedures */
ok('5a. the nudge: once a day, only when something is missing', M.nudgeDue('', TODAY, 3) && !M.nudgeDue(TODAY, TODAY, 3) && M.nudgeDue('2026-12-15', TODAY, 1) && !M.nudgeDue('', TODAY, 0));
ok('5b. the words', M.nudgeText(3) === 'You have 3 past days to fill in' && M.nudgeText(1) === 'You have 1 past day to fill in');
const T = { default: ['Site walk', 'Clean up'], Commercial: ['Badge in at the front desk', 'Site walk'] };
ok('5c. procedures by job type (Commercial Reno → Commercial), else default', M.procFor(T, J1).map(x => x.text).join('|') === 'Badge in at the front desk|Site walk' && M.procFor(T, J2).map(x => x.text).join('|') === 'Site walk|Clean up' && M.procFor({}, J2).length === 0 && M.procFor(M.PROC_DEFAULT, J2).length >= 5);

/* 6. never on a portal; the page carries it */
const portalFiles = ['portal.html', 'portal-app.js', 'netlify/functions/portal.js', 'netlify/functions/portal-access.js', 'netlify/functions/portal-plus.js', 'netlify/functions/bid-portal.js'].concat(fs.readdirSync(path.join(ROOT, 'subportal/assets')).filter(f => /\.js$/.test(f)).map(f => 'subportal/assets/' + f));
const leaks = portalFiles.filter(f => fs.existsSync(path.join(ROOT, f)) && /gc_sitebook|GCMyDay|myday-core|dailynotes|Daily notes/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
ok('6a. no portal (customer or sub) reads the daily logs or this code', leaks.length === 0, leaks);
const portalHtml = fs.readFileSync(path.join(ROOT, 'portal.html'), 'utf8');
ok('6b. portal.html does not load myday-core.js', !/myday-core/.test(portalHtml));
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
ok('6c. index.html loads myday-core.js once and carries the block once, word for word', html.split('<script src="myday-core.js">').length === 2 && html.split('if (window.__GC_PATCH_MYDAY__) return;').length === 2 && html.indexOf(fs.readFileSync(path.join(ROOT, 'tools/myday_block.js'), 'utf8').trim()) >= 0);
ok('6d. the job page has the 🗒 Daily notes tab and the Site Book has logPut', /Ar\.push\(\{id:"dailynotes"/.test(html) && /H==="dailynotes"&&/.test(html) && /logPut: function\(pid, d, fn\)/.test(html));
ok('6e. no alert / confirm / prompt and no cloud timer in the block', !/\b(alert|confirm|prompt)\(/.test(fs.readFileSync(path.join(ROOT, 'tools/myday_block.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')) && !/setInterval\([^)]*fetch/.test(fs.readFileSync(path.join(ROOT, 'tools/myday_block.js'), 'utf8')));

const f = R.filter(x => !x).length;
console.log(`\n${R.length - f}/${R.length} passed`);
process.exit(f ? 1 : 0);
