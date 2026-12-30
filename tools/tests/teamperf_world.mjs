// teamperf_world.mjs: one made-up month of work for test_TEAMPERF_fn.mjs and test_TEAMPERF.mjs (patch TEAMPERF). No real people, no real jobs.
// Everything is counted back from "today" (Central). d(n) = n days ago; at(n, 'HH:MM') = that clock time in Memphis.
// THE RIGHT ANSWERS (EXPECT, at the end) were worked out by hand from the list below before the report was written.
const F = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
const parts = t => Object.fromEntries(F.formatToParts(new Date(t)).map(p => [p.type, p.value]));
export const dayIn = t => { const p = parts(t); return `${p.year}-${p.month}-${p.day}`; };
export function world(now, mail) {
  const TODAY = dayIn(now), e = Object.assign({}, { own: 'owner1@demo.test', own2: 'owner2@demo.test', off: 'office1@demo.test', pm: 'pm1@demo.test', pm2: 'pm2@demo.test', apm: 'apm1@demo.test', sup: 'super1@demo.test', est: 'est1@demo.test', mkt: 'mkt1@demo.test', nw: 'new1@demo.test', chg: 'chg1@demo.test', left: 'left1@demo.test' }, mail || {});
  const d = n => new Date(Date.parse(TODAY + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
  const at = (n, hm) => { const [h, m] = hm.split(':').map(Number), day = d(n); for (const off of [6, 5]) { const t = Date.parse(day + 'T00:00:00Z') + (h + off) * 36e5 + m * 6e4, p = parts(t); if (`${p.year}-${p.month}-${p.day}` === day && +p.hour === h && +p.minute === m) return new Date(t).toISOString(); } return day + 'T18:00:00.000Z'; };
  const asg = (n, name, by, hm) => ({ type: 'assign', text: '📐 Estimator: ' + name + ' — assigned', at: at(n, hm || '10:00'), by });
  const ED = 'Ed Estimator', O1 = 'Owner One';
  const users = [
    { id: 'U1', name: O1, email: e.own, role: 'Admin', payType: 'owner', active: true }, { id: 'U2', name: 'Owner Two', email: e.own2, role: 'Admin', payType: 'owner', active: true },
    { id: 'U3', name: 'Office Demo', email: e.off, role: 'Office Manager', active: true }, { id: 'U4', name: 'Demo PM', email: e.pm, role: 'Project Manager', active: true },
    { id: 'U5', name: 'Paula Second', email: e.pm2, role: 'Project Manager', active: true }, { id: 'U6', name: 'Andy Assist', email: e.apm, role: 'Assistant Project Manager', active: true },
    { id: 'U7', name: 'Stu Super', email: e.sup, role: 'Superintendent', active: true }, { id: 'U8', name: ED, email: e.est, role: 'Estimator', active: true },
    { id: 'U9', name: 'Mia Market', email: e.mkt, role: 'Marketing Manager', active: true }, { id: 'U10', name: 'Nora New', email: e.nw, role: 'Project Manager', active: true },   // empty: nothing recorded
    { id: 'U11', name: 'Carl Changed', email: e.chg, role: 'Project Manager', active: true },   // an estimator until 20 days ago
    { id: 'U12', name: 'Lee Left', email: e.left, role: 'Project Manager', active: false }];
  const C = (id, name, x) => Object.assign({ id, name, type: 'Commercial', stage: 'New Lead', address: id.slice(1) + ' Demo Way', updatedAt: at(1, '09:00') }, x);
  const est = (n, x) => Object.assign({ estimator: ED, estimatorEmail: e.est, activity: [asg(n, ED, O1)] }, x);
  const leads = [
    /* sent in time (two versions), won; the owner added the takeoff from the shared chat account */
    C('L1', 'Harbor Dental', est(19, { createdAt: at(20, '09:00'), bidDue: d(10) + 'T17:00', stage: 'Won', status: 'won', wonAt: at(3, '11:00'), estimateId: 'E1' })),
    /* marked Submitted by a click at 8 PM on the due day; the due date has no time: in time */
    C('L2', 'Maple Clinic', est(18, { createdAt: at(18, '08:00'), bidDue: d(8), bidStatus: 'Submitted', submittedAt: at(8, '20:00'), bidAmount: 45000 })),
    /* sent 90 minutes after the time it was due; lost */
    C('L3', 'Cedar School', est(16, { createdAt: at(16, '08:00'), bidDue: d(6) + 'T14:00', stage: 'Lost', status: 'lost', lostAt: at(1, '09:00') })),
    /* past due, only a draft */
    C('L4', 'Oak Bank', est(12, { createdAt: at(12, '08:00'), bidDue: d(2) + 'T10:00' })),
    /* no due date, nothing started */
    C('L5', 'Pine Gym', est(9, { createdAt: at(9, '08:00') })),
    /* TRAP: taken from Ed 10 days ago; Ed's name is still on the estimate */
    C('L6', 'Elm Office', { createdAt: at(14, '08:00'), bidDue: d(4), estimator: O1, estimatorEmail: e.own, activity: [asg(14, ED, 'Office Demo'), asg(10, O1, 'Office Demo')] }),
    /* TRAP: nobody is assigned, Ed made and sent it */
    C('L7', 'Birch Hotel', { createdAt: at(13, '08:00'), bidDue: d(3) }),
    /* TRAP: a homeowner's Google lead the old automatic rule put on the estimator */
    { id: 'L8', name: 'Demo Homeowner', type: 'Residential', source: 'Google LSA', stage: 'New Lead', createdAt: at(25, '08:00'), estimator: ED, estimatorEmail: e.est, assignedAt: at(25, '08:00'), assignedBy: 'Auto · Lead Estimator', updatedAt: at(1, '09:00') },
    /* commercial, on Ed by the system, no person's line */
    C('L9', 'Willow Depot', { createdAt: at(27, '08:00'), bidDue: d(13), estimator: ED, estimatorEmail: e.est, assignedAt: at(27, '08:00'), assignedBy: 'Auto · Lead Estimator', stage: 'Estimate Sent', bidAmount: 30000, stageHistory: [{ from: 'New Lead', to: 'Estimate Sent', at: at(14, '16:00'), by: ED }] }),
    /* the 48-hour rule gave it: counts; due in 2 days */
    C('L10', 'Spruce Mall', { createdAt: at(7, '08:00'), bidDue: d(-2) + 'T14:00', estimator: ED, estimatorEmail: e.est, assignedAt: at(5, '08:00'), assignedBy: '48-hour rule (nobody took it)', activity: [asg(5, ED, '48-hour rule', '08:00')] }),
    /* the period before: sent late, lost inside these dates */
    C('L11', 'Aspen Labs', est(44, { createdAt: at(45, '08:00'), bidDue: d(35), stage: 'Lost', status: 'lost', lostAt: at(28, '09:00') })),
    /* the edge: given at 11:59 PM the day before the period starts; then not bidding */
    C('L12', 'Cherry Plaza', { createdAt: at(30, '08:00'), estimator: ED, estimatorEmail: e.est, activity: [asg(30, ED, O1, '23:59')], notBidding: true, notBiddingBy: ED, notBiddingAt: at(20, '10:00') }),
    /* the edge: given at 12:01 AM on the first day; mailed at 11:30 PM on the due day (already the next day in London); no amount */
    C('L13', 'Laurel Church', { createdAt: at(29, '00:00'), bidDue: d(20), estimator: ED, estimatorEmail: e.est, stage: 'Estimate Sent', activity: [asg(29, ED, O1, '00:01'), { type: 'email', text: '📤 Bid sent to Demo GC', at: at(20, '23:30'), by: ED }] }),
    /* TRAP: Ed sent it 38 days ago while it was his; it was given to the owner a week later: still Ed's sent bid, no longer his to do */
    C('L16', 'Poplar Court', { createdAt: at(50, '08:00'), bidDue: d(36), estimator: O1, estimatorEmail: e.own, activity: [asg(49, ED, 'Office Demo'), asg(31, O1, 'Office Demo')] }),
    /* the same bid from a second GC, joined with L1 */
    C('L14', 'Harbor Dental', est(19, { createdAt: at(20, '09:30'), mergedInto: 'L1' })),
    /* Carl, when he was an estimator */
    C('L15', 'Holly Diner', { createdAt: at(26, '08:00'), bidDue: d(23), estimator: 'Carl Changed', estimatorEmail: e.chg, activity: [asg(26, 'Carl Changed', O1)] })];
  const pdf = (id, n, hm, v) => ({ id, version: v || 1, sentAt: at(n, hm), sentBy: ED, status: 'sent' });
  const E = (id, x) => Object.assign({ id, name: 'Estimate ' + id, estimator: ED, savedBy: ED, createdBy: ED, status: 'Sent', _isDraft: false, versions: [], savedAt: at(5, '09:00') }, x);
  const estimates = [
    E('E1', { leadId: 'L1', totalCharge: 120000, firstSavedAt: at(16, '09:00'), sentPdfs: [pdf('s1', 11, '15:00'), pdf('s2', 9, '10:00', 2)], versions: [{ id: 'E1', versionNo: 1, totalCharge: 118000, versionSavedAt: at(10, '10:00') }] }),
    E('E1b', { leadId: 'L1', totalCharge: 118000, _supersededBy: 'E1', firstSavedAt: at(16, '09:00') }),
    E('E3', { leadId: 'L3', totalCharge: 80000, firstSavedAt: at(9, '09:00'), sentPdfs: [pdf('s3', 6, '15:30')] }),
    E('E4', { leadId: 'L4', totalCharge: 51000, status: 'Draft', _isDraft: true, firstSavedAt: at(5, '09:00') }),
    E('E6', { leadId: 'L6', totalCharge: 70000, firstSavedAt: at(8, '09:00'), sentPdfs: [pdf('s6', 5, '10:00')] }),
    E('E7', { leadId: 'L7', totalCharge: 90000, firstSavedAt: at(7, '09:00'), sentPdfs: [pdf('s7', 4, '10:00')] }),
    E('E11', { leadId: 'L11', totalCharge: 60000, firstSavedAt: at(36, '09:00'), sentPdfs: [pdf('s11', 33, '10:00')] }),
    E('E16', { leadId: 'L16', totalCharge: 20000, firstSavedAt: at(40, '09:00'), sentPdfs: [pdf('s16', 38, '10:00')] }),
    E('E15', { leadId: 'L15', totalCharge: 15000, estimator: 'Carl Changed', firstSavedAt: at(25, '09:00'), sentPdfs: [pdf('s15', 24, '10:00')] }),
    E('E20', { totalCharge: 5000, firstSavedAt: at(6, '09:00'), status: 'Draft', _isDraft: true })];   // no lead, no job
  const J = (id, name, pm, email, x) => Object.assign({ id, name, client: 'Demo Client', address: id + ' Demo St', type: 'Residential', pm, pmEmail: email, status: 'Active', updatedAt: at(1, '09:00'), createdAt: at(60, '09:00') }, x);
  const projects = [
    J('P1', 'Demo Roof', 'Demo PM', e.pm, { apm: 'Andy Assist', superintendent: 'Stu Super', contract: 40000, startDate: d(40), endDate: d(-10), pct: 40, statusHistory: [{ from: 'Approved', to: 'Active', at: at(12, '09:00'), by: 'Demo PM' }] }),
    J('P2', 'Demo Fence', 'Demo PM', e.pm, { statusHistory: [{ from: 'Approved', to: 'Active', at: at(5, '09:00'), by: 'auto (first photo)' }] }),
    J('P3', 'Demo Kitchen', 'Demo PM', e.pm, { status: 'Completed', completedAt: at(4, '15:00'), pct: 100, statusHistory: [{ from: 'Active', to: 'Completed', at: at(4, '15:00'), by: 'Demo PM' }] }),
    J('P4', 'Demo Deck', 'Paula Second', e.pm2, { assignLog: [{ id: 'a1', field: 'pm', from: 'Demo PM', to: 'Paula Second', at: at(8, '09:00'), by: O1 }], updates: [{ text: 'Rails are in', at: at(2, '15:00'), by: 'Paula Second' }] }),
    J('P5', 'Demo Bath', 'Lee Left', e.left, { status: 'Completed', completedAt: at(6, '15:00') }),
    J('P6', 'Demo Porch', '', '', {})];
  const daily = [
    { id: 'G1', pid: 'P1', at: at(3, '16:00'), by: 'Demo PM', text: 'a' }, { id: 'G2', pid: 'P1', at: at(3, '17:00'), by: 'Demo PM', text: 'b' }, { id: 'G3', pid: 'P1', at: at(10, '16:00'), by: 'Demo PM', text: 'c' },
    { id: 'G4', pid: 'P1', at: at(6, '16:00'), text: 'nobody signed it' }, { id: 'G5', pid: 'P1', at: at(5, '16:00'), by: 'Andy Assist', text: 'd' },
    { id: 'G6', pid: 'P1', at: at(9, '16:00'), by: 'Stu Super', text: 'e' }, { id: 'G7', pid: 'P1', at: at(9, '18:30'), by: 'Stu Super', text: 'f' }, { id: 'G8', pid: 'P1', at: at(2, '16:00'), by: 'Stu Super', text: 'g' }];
  const invs = [
    { id: 'I1', pid: 'P1', type: 'client', invNum: '101', amt: 10000, status: 'partial', sentDate: d(9), sentBy: 'Office Demo', payments: [{ id: 'y1', amount: 4000, date: d(2) }], amountPaid: 4000 },
    { id: 'I2', pid: 'P1', type: 'client', invNum: '102', amt: 5000, status: 'sent', sentDate: d(45), sentBy: 'Demo PM' },
    { id: 'I3', pid: 'P4', type: 'client', invNum: '103', amt: 3000, status: 'paid', paid: true, sentDate: d(15), sentBy: 'Demo PM', paidDate: d(7), payments: [{ id: 'y3', amount: 3000, date: d(7) }] },
    { id: 'I4', pid: 'P4', type: 'client', invNum: '104', amt: 2000, status: 'sent', sentDate: d(5), sentBy: 'auto (progress)' },
    { id: 'I5', pid: 'P5', type: 'client', invNum: '105', amt: 700, status: 'sent', sentDate: d(6), sentBy: 'Lee Left' },
    { id: 'I6', pid: 'P1', type: 'client', invNum: '106', amt: 800, status: 'draft' },
    { id: 'I7', pid: 'P1', type: 'client', invNum: '107', amt: 99999, status: 'sent', sentDate: d(12), importedHistory: true },
    { id: 'I8', pid: 'P1', type: 'sub', sub: 'Demo Sub', amt: 1200, status: 'approved', sentDate: d(7) }];
  const cos = [{ id: 'C1', pid: 'P1', amt: 1500, desc: 'Extra vents', status: 'approved', created: d(10), by: 'Demo PM', customerSigned: true, signedAt: at(8, '12:00') }, { id: 'C2', pid: 'P1', amt: 500, desc: 'Gutter', status: 'pending', created: d(2), by: 'Demo PM' }];
  const subApprovals = [{ invId: 'I8', pid: 'P1', sub: 'Demo Sub', amt: 1200, status: 'pm_approved', pmDecidedBy: 'Demo PM', pmDecidedAt: Date.parse(at(6, '09:00')) }];
  const photo = (id, jobId, who, mail2, n, x) => Object.assign({ id, jobId, by: who, byKey: mail2, at: at(n, '12:00'), addedAt: at(n, '12:05'), source: 'phone' }, x);
  const photos = [photo('F1', 'P1', 'Demo PM', e.pm, 3), photo('F2', 'P1', 'Demo PM', e.pm, 3), photo('F3', 'P1', 'Demo PM', e.pm, 3, { deleted: true }), photo('F4', 'P1', 'Demo PM', e.pm, 3, { source: 'ccflag' }), photo('F5', 'P1', 'Demo Sub', 'sub:demo', 3, { source: 'sub' }),
    photo('F6', 'P2', 'Stu Super', e.sup, 20), photo('F7', 'P1', 'Stu Super', e.sup, 9), photo('F8', 'P1', 'Stu Super', e.sup, 9)];
  const timesheets = [{ id: 'W1', user: 'Stu Super', date: d(9), clockIn: '07:00', clockOut: '15:30' }, { id: 'W2', user: 'Stu Super', date: d(2), clockIn: '07:00', clockOut: '15:00' }, { id: 'W3', user: 'Stu Super', date: d(30), clockIn: '07:00', clockOut: '09:00' }];
  const punch = [{ id: 'N1', pid: 'P1', item: 'Touch up paint', status: 'closed', closedBy: 'Stu Super', closedAt: at(4, '14:00'), createdAt: at(12, '09:00') }, { id: 'N2', pid: 'P1', item: 'Clean gutters', status: 'open', createdAt: at(12, '09:00') }];
  const task = (id, x) => Object.assign({ id, label: 'To-do ' + id, addedBy: O1, addedAt: at(15, '09:00'), assignees: [e.off], assignee: 'Office Demo', done: false }, x);
  const officeTasks = [task('T1', { done: true, doneBy: 'Office Demo', doneAt: at(3, '10:00') }), task('T2', { done: true, deleted: true, doneBy: 'Office Demo', doneAt: at(3, '11:00') }), task('T3', { done: true, archived: true, notNeeded: { by: 'Office Demo', at: at(3, '12:00') }, doneBy: 'Office Demo (not needed)', doneAt: at(3, '12:00') }),
    task('T4', { due: d(2) }), task('T5', { done: true, doneBy: 'Auto: paid', doneAt: at(4, '10:00') })];
  const appr = (id, who, mail2, n, w) => ({ id, key: 'demo:' + id, title: 'Demo paper ' + id, decision: 'approved', by: who, email: mail2, at: at(n, '10:00'), waitedMin: w });
  const approvals = [appr('A1', 'Office Demo', e.off, 3, 60), appr('A2', 'Office Demo', e.off, 4, 180), appr('A3', 'Demo PM', e.pm, 4, 30)];
  const expenses = [{ id: 'X1', pid: 'P1', vendor: 'Demo Supply', amt: 50, matchedBy: 'Office Demo', matchedAt: at(5, '10:00') }, { id: 'X2', pid: 'P1', vendor: 'Demo Supply', amt: 60, matchedBy: 'address', matchedAt: at(5, '10:00'), autoLinked: true }];
  const posts = { p1: { id: 'p1', caption: 'Demo post one', status: 'posted', postedAt: at(3, '10:00'), createdBy: 'Mia Market', at: at(3, '10:00') }, p2: { id: 'p2', caption: 'Demo post two', status: 'posted', postedAt: at(5, '10:00'), createdBy: 'Autopilot', approvedBy: 'Mia Market', at: at(5, '10:00') }, p3: { id: 'p3', caption: 'Demo post three', status: 'waiting', createdBy: 'Mia Market', at: at(1, '10:00') } };
  const act = (mail2, name, n, devs) => ({ key: 'gc_activity_' + d(n) + '__' + mail2.replace(/[^a-z0-9]+/g, '-'), value: { email: mail2, name, day: d(n), d: devs } });
  const activity = [act(e.est, ED, 3, { a: { k: 'pc', m: '540-549,562', sv: 2, ev: [] }, b: { k: 'phone', m: '545-554', sv: 0, ev: [] } }), act(e.est, ED, 1, { a: { k: 'pc', m: '600-604', sv: 1, ev: [] } }), act(e.pm, 'Demo PM', 3, { a: { k: 'phone', m: '700-719', sv: 1, ev: [] } }), act(e.est, ED, 31, { a: { k: 'pc', m: '600-601', sv: 0, ev: [] } })];
  const by = { id: 'U1', name: O1, email: e.own }, ai = (id, leadId, n, x) => ({ key: 'gc_aiwork_' + id, value: Object.assign({ v: 1, id, kind: 'takeoff', tool: 'other', source: 'file', title: '', day: d(n), savedAt: at(n, '13:00'), addedAt: at(n, '13:00'), late: false, leadId, pid: '', leadName: '', of: '', files: [], link: '', chat: null, by, person: { id: 'U8', name: ED, email: e.est }, credit: { name: '', at: at(n, '13:00') }, archivedAt: '', archivedBy: '' }, x) });
  const aiwork = [ai('demo_ai_l1_01', 'L1', 15), ai('demo_ai_l1_02', 'L1', 15, { source: 'chat', title: 'Harbor takeoff', chat: { first: d(15), last: d(15), messages: 40 } }), ai('demo_ai_l1_03', 'L1', 14, { of: 'demo_ai_l1_01' }),
    ai('demo_ai_l3_01', 'L3', 7, { late: true, savedAt: at(1, '13:00'), addedAt: at(1, '13:00') }), ai('demo_ai_l2_01', 'L2', 9, { kind: 'scope' }), ai('demo_ai_l6_01', 'L6', 7), ai('demo_ai_l7_01', 'L7', 6), ai('demo_ai_l8_01', 'L8', 6)];
  return { TODAY, now, d, at, mail: e, users, leads, estimates, projects, daily, invs, cos, subApprovals, photos, timesheets, punch, officeTasks, approvals, expenses, posts, activity, aiwork };
}
/* BY HAND, for the last 30 days (today back to 29 days ago) and the 30 days before */
export const EXPECT = {
  'Ed Estimator': {
    /* L1 L2 L3 L4 L5 L9 L10 L13. Not L6 (taken away), L7 (nobody), L8 (homeowner), L12 (a minute too early), L14 (joined) */
    assigned: [8, 2], sent: [5, 2] /* L1 L2 L3 L9 L13; before: L11 L16 */, value: [275000, 80000] /* 120 + 45 + 80 + 30 thousand; L13 has no amount */,
    ontime: ['4 of 5', '1 of 2'] /* only L3 is late; before: L11 late, L16 in time */, days: [10, 12] /* 9 9 10 10 13 → the middle */, won: [1, 0], lost: [2, 0] /* L3, L11 */, waiting: [3, 1] /* L2 L9 L13; before L16 */,
    takeoffs: [2, 0] /* leads L1 and L3, not files */, tobid: ['2 of 2', '0 of 0'], tdays: [7, null] /* 5 and 9 */, passed: [1, 0], drafts: [1, null] /* L4, today only */,
    act: [21, 2] /* 9:00–9:14 on two devices = 15, 9:22 = 1, five more = 21; before: 2 */, actdays: [2, 1], attention: 6 /* L2 L4 L5 L9 L10 L13 */ },
  'Carl Changed': { assigned: [1, 0], sent: [1, 0], value: [15000, 0] },
  'Demo PM': { active: 2 /* P1 P2 */, moved: [2, 0] /* P1, P3; P2 was automatic */, invoiced: [13000, 5000] /* I1 + I3; before I2 */, invn: [2, 1], collected: [4000, 0], comade: [2, 0], cosigned: [1, 0], logs: [2, 0] /* two job-days */, joblog: '1 of 2', photos: [2, 0], bills: [1, 0], attention: 3 /* P2 quiet, P3 not invoiced, I2 overdue */ },
  'Paula Second': { active: 1, invoiced: [2000, 0] /* I4 */, collected: [3000, 0] /* paid the day after the job became hers */, logs: [1, 0] },
  'Andy Assist': { active: 1, logs: [1, 0] }, 'Stu Super': { logs: [2, 0], photos: [3, 0], clockdays: [2, 1], clockh: [16.5, 2], punch: [1, 0] },
  'Office Demo': { todos: [1, 0], overdue: 1, appr: [2, 0], wait: 120, invsent: [1, 0], matched: [1, 0] }, 'Mia Market': { posted: [2, 0], postwait: 1 },
  /* the team page */
  /* L7 (nobody assigned), the draft E20 with no lead or job, the takeoff on L6 said to be Ed's */
  unassigned: 3, oldauto: ['L8'], bysystem: ['L9'], noname: 1 /* the log nobody signed */, nopm: 1 /* P6 */, left: ['Lee Left'] };
