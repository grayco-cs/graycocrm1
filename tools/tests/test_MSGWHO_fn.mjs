// test_MSGWHO_fn.mjs <build-dir> — patch BIDPATH MSGWHO (owner 12/16: "we get notifications in our messages when we are on or estimator in a job
// and we get questions"). Offline: the REAL subportal.js on qaa_world's in-memory Supabase + CRM lists. Made-up people, jobs and words only.
//   M1 a bid job (bidding): a sub's question → the estimator (and the PM) are named in the CRM 💬 post; never the office
//   M2 an active job (CRM project with a PM, an APM and an estimator): a sub's message → PM, APM and estimator all named
//   M3 nobody assigned → the office gets it (nothing lost)
//   M4 the bid site tells the sender who will answer ("Sent — … will answer")
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, putRow } = W;
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
W.install(); W.fns(BUILD);
const EST = 'erin.est@grayco-cs.com', PM = 'pat.pm@grayco-cs.com', APM = 'alex.apm@grayco-cs.com';
W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('schedule', []);
W.H.cset('users', [{ id: 'u-est', name: 'Erin Est', email: EST, role: 'Estimator', active: true }, { id: 'u-pm', name: 'Pat PM', email: PM, role: 'Project Manager', active: true }, { id: 'u-apm', name: 'Alex Apm', email: APM, role: 'Assistant Project Manager', active: true }]);
W.H.cset('projects', [{ id: 'p_demo', name: 'Demo Lofts', pm: 'Pat PM', pmEmail: PM, apm: 'Alex Apm', estimator: 'Erin Est', status: 'Active' }]);
DB.gc_staff.push({ email: EST, name: 'Erin Est', role: 'staff', profile: 'estimator', active: true }, { email: PM, name: 'Pat PM', role: 'staff', profile: 'pm', active: true }, { email: APM, name: 'Alex Apm', role: 'staff', profile: 'apm', active: true });
const SP = require(path.join(FN, 'subportal.js'));
const T = SP._msgwho;
try {
  ok('M0 the routing helpers are exported for tests', !!(T && T.planReqContacts && T.nrJob));
  const bidJob = { id: 'j_bid', title: 'Demo Clinic', estimatorId: 'st_est', estimatorName: 'Erin Est', pmEmail: PM, pmName: 'Pat PM', status: 'open' };
  putRow('users', 'st_est', { id: 'st_est', email: EST, name: 'Erin Est', role: 'admin' }, { user_id: 'st_est', email: EST });
  const c1 = await T.planReqContacts(bidJob), to1 = T.nrJob(c1);
  ok('M1 bidding: the estimator (and the PM) hear about a sub question — not the office', to1.indexOf(EST) > -1 && to1.indexOf(PM) > -1 && !to1.some(e => /office|bids@/.test(e)), c1);
  const actJob = { id: 'j_act', title: 'Demo Lofts', crmProjectId: 'p_demo', status: 'awarded' };
  const c2 = await T.planReqContacts(actJob), to2 = T.nrJob(c2);
  ok('M2 an active job: PM, APM and estimator all get the sub\'s message', [PM, APM, EST].every(e => to2.indexOf(e) > -1), c2);
  const c3 = await T.planReqContacts({ id: 'j_none', title: 'Demo Shed', postedBy: 'auto' }), r3 = await T.route('sub_question', c3);
  ok('M3 nobody assigned → the office gets it (nothing lost)', r3.to.length > 0 && c3.some(c => c.roles.indexOf('Office') > -1), { c3, r3 });
  const app = fs.readFileSync(path.join(BUILD, 'subportal-app/src/App.jsx'), 'utf8');
  ok('M4 the bid site confirms who answers: questions and messages → "Sent — <estimator> will answer" (else GrayCo\'s office)', /function sentWho\(/.test(app) && /' will answer\.'/.test(app) && (app.match(/sentWho\(job, users, t === T\.es\)/g) || []).length >= 2);
  const js = fs.readdirSync(path.join(BUILD, 'subportal/assets')).filter(f => f === (fs.readFileSync(path.join(BUILD, 'subportal/index.html'), 'utf8').match(/assets\/(index-[^"]+\.js)/) || [])[1]);
  ok('M4 …and it is in the live bundle the bid site loads', js.length === 1 && /will answer\./.test(fs.readFileSync(path.join(BUILD, 'subportal/assets', js[0]), 'utf8')), js);
} catch (e) { ok('run', false, String(e && e.stack || e).slice(0, 1200)); }
const n = R.filter(Boolean).length; console.log('\nMSGWHO_fn ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
