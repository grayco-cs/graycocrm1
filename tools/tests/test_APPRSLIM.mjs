// test_APPRSLIM.mjs <repo> — patch APPRSLIM (owner 12/21: "I have 162 approvals myself … some things can be auto approved or they are
// someone else's responsibility" + "only-you first, shared second, sections for each type"). Made-up cards only; nothing is sent.
//   A. the rules (apprslim.js): the owner's list shrinks; routed cards land in the right role's list; a routed card overdue 3 business
//      days is ONE line for the owner; duplicates collapse; done things clear; nothing is deleted; groups by type, newest first;
//      the proposed auto-approve kinds are all OFF until an admin switch is on, and never a money / customer / sign-in kind.
//   B. the server sweep (apprinbox.slimSweep): duplicate / closed-job generic cards are archived with a reason, never removed.
//   C. the page: the block and the core are in index.html word for word; run in a stub window, the owner's badge set shrinks, carries
//      one overdue line, and the tab draws "Only you" before "Shared" with a header per type.
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const SL = require(path.join(ROOT, 'netlify/functions/_lib/apprslim.js'));
const DAY = 864e5, NOW = Date.parse('2026-12-21T16:00:00Z');   /* a Monday */
const users = [
  { name: 'Demo Owner', email: 'owner@example.com', role: 'Admin', payType: 'owner' },
  { name: 'Demo PM', email: 'pm@example.com', role: 'Project Manager' },
  { name: 'Office Demo', email: 'office@example.com', role: 'Office Admin' },
  { name: 'Demo Marketer', email: 'mm@example.com', role: 'Marketing Manager' }];
const projects = [{ id: 'J1', name: 'Sample Roof', pm: 'Demo PM', status: 'Active' }, { id: 'J2', name: 'Old Job', pm: 'Demo PM', status: 'Closed' }, { id: 'J3', name: 'No PM job', pm: '', status: 'Active' }];
const ctx = { users, projects, leads: [] };
const OWNER = { name: 'Demo Owner', email: 'owner@example.com', role: 'admin' }, PM = { name: 'Demo PM', email: 'pm@example.com', role: 'pm' }, OFFICE = { name: 'Office Demo', email: 'office@example.com', role: 'office' };
const c = (key, kind, title, pid, ago, extra) => Object.assign({ key, kind, title, pid, since: NOW - ago }, extra || {});
const cards = [
  c('sub:S1', 'sub_invoice', 'Sample Sub LLC bill', 'J1', 1 * 36e5, { to: 'S1' }),            // PM's — fresh → leaves the owner's list
  c('exp:E1', 'expense', 'Sample Supply lumber', 'J1', 8 * DAY, { to: 'E1' }),              // PM's — 8 days → overdue line
  c('inv:I1', 'invoice_signoff', 'Sample Roof', 'J1', 2 * 36e5, { to: 'I1' }),              // PM's — fresh
  c('td:hot1:asg:L1', 'lead_assign', 'Assign this lead', '', 2 * 36e5),                      // office's — fresh
  c('td:pay:R1', '', 'Payroll run to approve', '', 2 * 36e5),                                 // owner only
  c('td:chk1', '', '2 check(s) to sign', 'J1', 5 * 36e5),                                     // owner only
  c('ap2:W1', 'customer_welcome', 'Welcome text to Sample Customer', 'J1', 3 * 36e5, { meta: { welcomeAppr: true }, noRoute: true }),   // admins + office → shared
  c('ap2:Q1', 'progress_update', 'Progress update — Sample Roof', 'J1', 4 * 36e5, { noRoute: true, to: 'cust@example.com' }),
  c('ap2:Q2', 'progress_update', 'Progress update — Sample Roof', 'J1', 1 * 36e5, { noRoute: true, to: 'cust@example.com' }),           // duplicate of Q1 (newer)
  c('sub:S9', 'sub_invoice', 'Closed-job bill', 'J2', 2 * DAY, { to: 'S9' }),                  // job closed → clears
  c('sub:S3', 'sub_invoice', 'No-PM bill', 'J3', 2 * DAY, { to: 'S3' })];                      // nobody to route to → stays with the owner
console.log('A. the rules');
const o = SL.slim(cards, OWNER, ctx, NOW);
const keys = l => l.map(x => x.key).sort();
const ownerN = o.only.length + o.shared.length + (o.overdue.length ? 1 : 0);
ok(ownerN < cards.length && ownerN === 6, 'the owner’s list shrinks (11 made-up cards → 6 lines)', { only: keys(o.only), shared: keys(o.shared), over: keys(o.overdue) });
ok(keys(o.routedAway).join() === ['inv:I1', 'sub:S1', 'td:hot1:asg:L1'].sort().join(), 'fresh routed cards leave the owner’s list (sub bill, invoice sign-off → PM; lead assign → office)', keys(o.routedAway));
ok(o.routedAway.find(x => x.key === 'sub:S1').routedTo.role === 'pm' && o.routedAway.find(x => x.key === 'sub:S1').routedTo.name === 'Demo PM' && o.routedAway.find(x => x.key === 'td:hot1:asg:L1').routedTo.role === 'office', 'routed by role: the job’s PM / the office', o.routedAway.map(x => x.routedTo));
ok(keys(o.overdue).join() === 'exp:E1' && /^1 approval overdue with others \(3\+ business days\): PMs 1$/.test(SL.overdueLine(o.overdue)), 'a routed card 8 days old is ONE overdue line for the owner', SL.overdueLine(o.overdue));
ok(SL.businessDays(Date.parse('2026-12-18T16:00:00Z'), NOW) === 1 && SL.businessDays(Date.parse('2026-12-16T16:00:00Z'), NOW) === 3, 'business days skip the weekend (Fri→Mon = 1, Wed→Mon = 3)');
ok(keys(o.only).join() === ['ap2:Q2', 'sub:S3', 'td:chk1', 'td:pay:R1'].sort().join() && keys(o.shared).join() === 'ap2:W1', 'only-you: payroll, checks to sign, the no-PM bill, the customer update at the admin step; shared: the welcome card (admins + office)', { only: keys(o.only), shared: keys(o.shared) });
const dup = o.archived.find(x => x.key === 'ap2:Q1'), done = o.archived.find(x => x.key === 'sub:S9');
ok(dup && dup.dupOf === 'ap2:Q2' && dup.archived && ![...o.only, ...o.shared].some(x => x.key === 'ap2:Q1'), 'two identical progress-update cards collapse into one (the newest stays, the other archived)', dup);
ok(done && /closed/.test(done.archivedWhy) && done.archived, 'a card on a closed job clears itself (archived with the reason)', done);
const all = [...o.only, ...o.shared, ...o.overdue, ...o.routedAway, ...o.archived].map(x => x.key).sort();
ok(all.join() === keys(cards).join(), 'nothing deleted: every card is in exactly one place', { all, cards: keys(cards) });
const p = SL.slim(cards.filter(x => /^(sub|exp|inv):/.test(x.key)), PM, ctx, NOW);
ok(['sub:S1', 'exp:E1', 'inv:I1'].every(k => [...p.only, ...p.shared].some(x => x.key === k)) && !p.routedAway.length, 'the PM keeps the cards routed to him (in his own list)', { only: keys(p.only), shared: keys(p.shared) });
const of = SL.slim([cards[3]], OFFICE, ctx, NOW);
ok([...of.only, ...of.shared].length === 1, 'the office keeps the lead-assign card', of);
/* owner 12/21: "admin definitely doesn't approve basic office type things like possible duplicates, that's office" */
const dupc = c('ap2:D1', 'dup_review', 'Possible duplicate invoice — same job, number, differs in amount', 'J1', 9 * DAY, { noRoute: true, shared: true });
const dA = SL.slim([dupc], OWNER, ctx, NOW), dO = SL.slim([dupc], OFFICE, ctx, NOW), dN = SL.slim([dupc], OWNER, { users: [users[0]], projects }, NOW);
ok(!dA.only.length && !dA.shared.length && !dA.overdue.length && dA.routedAway.length === 1, 'an admin never sees a possible duplicate, not even as overdue', dA);
ok(dO.only.length + dO.shared.length === 1, 'the office has it');
ok(dN.only.length + dN.shared.length === 1, 'nobody in the office role → it is not lost: the admin keeps it');
ok(['portal_publish', 'thank_you', 'invoice', 'contract', 'proposal_send', 'sign_change_order', 'pay_draft', 'pay_app', 'offer_letter', 'staff_access'].every(k => { const r = SL.slim([c('ap2:M', k, 'x', 'J3', 1, { noRoute: true })], OWNER, ctx, NOW); return r.kept.length === 1; }), 'money, contracts, change orders, payroll and access stay with the admin');
const g = SL.groupByType(o.only.concat(o.shared));
ok(g.length >= 3 && g.every(x => x.rows.length) && g.map(x => x.type).join() === SL.TYPES.map(t => t[0]).filter(t => g.some(x => x.type === t)).join(), 'grouped by type in the fixed order, empty groups hidden', g.map(x => [x.label, x.rows.length]));
const money = SL.groupByType([c('pay:a', '', 'Payroll', '', 5 * 36e5), c('inv:b', 'invoice_signoff', 'x', 'J1', 1 * 36e5), c('nt:c', 'notice', 'Heads up', '', 1)]);
ok(money.map(x => x.type + ':' + x.rows[0].key).join() === 'invoices:inv:b,payroll:pay:a,notices:nt:c' && money.some(x => x.type === 'notices'), 'an invoice and a payroll run each in their own group (owner 12/29: sections by what type of approval); phone notices get their own "Notices" group', money.map(x => [x.type, x.rows.map(r => r.key)]));
ok(SL.PROPOSED_AUTO.length >= 8 && SL.PROPOSED_AUTO.every(([k]) => !SL.autoAllowed(k, {}) && !SL.autoAllowed(k, { rules: {} })), 'every proposed auto-approve kind is OFF by default');
ok(SL.autoAllowed('drive_public', { rules: { drive_public: { on: true } } }) && !SL.autoAllowed('drive_public', { paused: true, rules: { drive_public: { on: true } } }), 'an admin switch turns one on (and the pause holds it)');
ok(['payroll', 'invoice', 'customer_welcome', 'sub_award', 'store_price', 'refund', 'staff_access', 'progress_update'].every(k => !SL.autoAllowed(k, { rules: { [k]: { on: true } } })), 'never auto: payroll, invoices, welcome texts, awards, prices, refunds, access, customer messages');
ok(SL.PROPOSED_AUTO.every(([k]) => !/pay|money|invoice|customer|welcome|portal|price|award|license|delete/.test(k)), 'the proposed list has no money / customer / award / price / delete kind', SL.PROPOSED_AUTO.map(x => x[0]));

console.log('B. the server sweep');
const IB = require(path.join(ROOT, 'netlify/functions/_lib/apprinbox.js'));
let store = [
  { key: 'card:a1', kind: 'drive_public', title: 'Make the link open', jobId: 'J1', emails: [], status: 'waiting', createdAt: new Date(NOW - 3 * DAY).toISOString() },
  { key: 'card:a2', kind: 'drive_public', title: 'Make the link open', jobId: 'J1', emails: [], status: 'waiting', createdAt: new Date(NOW - DAY).toISOString() },
  { key: 'card:b1', kind: 'record_fix', title: 'Fix the address', jobId: 'J2', emails: [], status: 'waiting', createdAt: new Date(NOW - DAY).toISOString() },
  { key: 'card:c1', kind: 'record_fix', title: 'Fix the phone', jobId: 'J1', emails: [], status: 'waiting', createdAt: new Date(NOW - DAY).toISOString() }];
const D0 = Object.assign({}, IB.D);
IB.D.kvListUpdate = async (k, f) => { const r = f(JSON.parse(JSON.stringify(store))); if (r && r.list) store = r.list; return { ok: true, result: r && r.result }; };
IB.D.now = () => NOW;
const sw = await IB.slimSweep({ data: { projects, gc_deleted_projects: [] } });
Object.assign(IB.D, D0);
const st = Object.fromEntries(store.map(x => [x.key, x]));
ok(store.length === 4, 'nothing removed from the store', store.length);
ok(st['card:a1'].status === 'archived' && /same as card:a2/.test(st['card:a1'].why) && st['card:a2'].status === 'waiting', 'the older duplicate is archived, the newest waits', st['card:a1']);
ok(st['card:b1'].status === 'archived' && /closed/.test(st['card:b1'].why) && st['card:c1'].status === 'waiting', 'the closed job’s card is archived; the open job’s card waits', [st['card:b1'], st['card:c1'].status]);
ok(sw.dup === 1 && sw.done === 1, 'the sweep reports 1 duplicate, 1 done', sw);
/* owner 12/21, a screenshot of "Possible duplicate document — same file (same contents), differs in job": "I don't want to approve these at all" */
let aqs = [{ id: 'appr_dup_1', kind: 'dup_review', status: 'waiting', title: 'Possible duplicate document — same file (same contents), differs in job', jobId: 'J1' }, { id: 'keep1', kind: 'weekly_update', status: 'waiting', title: 'Weekly update', jobId: 'J1' }];
IB.D.kvListUpdate = async (k, f) => { const mine = k === 'gc_approval_queue', r = f(JSON.parse(JSON.stringify(mine ? aqs : store))); if (r && r.list) { if (mine) aqs = r.list; else store = r.list; } return { ok: true }; };
await IB.slimSweep({ data: { projects, gc_deleted_projects: [] } }); Object.assign(IB.D, D0);
ok(aqs.length === 2 && aqs[0].status === 'archived' && /not a duplicate/.test(aqs[0].why) && aqs[1].status === 'waiting', 'waiting "possible duplicate" cards clear themselves (archived with the reason); other cards wait', aqs);
ok(SL.slim([{ key: 'ap2:appr_dup_1', kind: 'dup_review', title: 'Possible duplicate document — same file (same contents), differs in job', pid: 'J1', noRoute: true }], { role: 'admin' }, { projects, users: [] }, NOW).kept.length === 0, 'and the page does not show them meanwhile');

console.log('C. the page');
const T = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const BLK = fs.readFileSync(path.join(ROOT, 'tools/apprslim_block.js'), 'utf8').replace(/\n+$/, '');
ok(T.includes('<script id="gc-patch-apprslim">\n' + BLK + '\n</script><!-- /APPRSLIM -->'), 'the block is in index.html word for word');
ok(T.includes('<script src="apprslim-core.js"></script>') && fs.readFileSync(path.join(ROOT, 'apprslim-core.js'), 'utf8') === fs.readFileSync(path.join(ROOT, 'netlify/functions/_lib/apprslim.js'), 'utf8'), 'apprslim-core.js is loaded and = the server file');
ok(/slimH = W\._gcApprSlim\.tabHtml\(sc, rows, list, now/.test(T) && /!UI\.f && !slimH\) \{ var pmc/.test(T), 'the Approvals tab draws the sections (default view)');
/* the block in a stub window: the owner signed in */
const LSD = {
  gc_sub_approvals: JSON.stringify([{ id: 'S1', pid: 'J1', pmName: 'Demo PM', status: 'pending_pm', createdAt: new Date(Date.now() - 36e5).toISOString() }, { id: 'S3', pid: 'J3', pmName: '', status: 'pending_pm', createdAt: new Date(Date.now() - 2 * DAY).toISOString() }, { id: 'S7', pid: 'J1', pmName: 'Demo PM', status: 'pending_pm', createdAt: new Date(Date.now() - 8 * DAY).toISOString() }]),   /* S7: already the PM's (not in the owner's set), 8 days */
  gc_expense_approvals: JSON.stringify([{ id: 'expId:E1', expId: 'E1', jobId: 'J1', pm: 'Demo PM', status: 'pending_pm', enteredAt: new Date(Date.now() - 9 * DAY).toISOString() }]) };
const W = { console: { log(){}, warn(){} }, setInterval(){ return 0; }, setTimeout(f){ return 0; }, Date, JSON, Math, Object, Array, String, Number, RegExp, isFinite, parseFloat };
W.window = W; W.self = W;
W.localStorage = { getItem: k => LSD[k] == null ? null : LSD[k], setItem(){} };
W.document = { addEventListener(){}, getElementById(){ return null; }, createElement(){ return { set textContent(v){} }; }, head: { appendChild(){} } };
W.__GC_AUTH__ = { email: () => 'owner@example.com', isAdmin: () => true };
W._crm = { users, projects, invoices: [{ id: 'I1', pid: 'J1', type: 'client', status: 'draft', createdAt: new Date(Date.now() - 36e5).toISOString() }], leads: [] };
const BASE = { email: [{ id: 'ap2:W1', title: 'Welcome text' }], subinv: [{ id: 'sub:S1', title: 'Sample Sub LLC' }, { id: 'sub:S3', title: 'No-PM bill' }], invsign: [{ id: 'inv:I1', title: 'Sample Roof' }], expense: [{ id: 'exp:E1', title: 'Sample Supply' }], other: [{ id: 'td:pay:R1', title: 'Payroll run to approve' }] };
W._gcApprovalSet = function(){ const g = JSON.parse(JSON.stringify(BASE)); let t = 0; Object.values(g).forEach(l => t += l.length); return { total: t, groups: g, tip: '' }; };
W._gcCustApprovals = () => ({ all: [{ id: 'W1', kind: 'customer_welcome', jobId: 'J1', status: 'waiting', step: 'admin', createdAt: new Date(Date.now() - 3 * 36e5).toISOString(), meta: { welcomeAppr: true } }] });
vm.createContext(W);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'apprslim-core.js'), 'utf8'), W);
vm.runInContext(BLK, W);
const set = W._gcApprovalSet();
const ids = Object.values(set.groups).flat().map(x => x.id);
ok(set.total === 4 && ids.includes('slim:overdue') && !ids.includes('sub:S1') && !ids.includes('inv:I1') && ids.includes('td:pay:R1') && ids.includes('sub:S3'), 'the owner’s badge set: 6 → 4 (2 routed to the PM gone, the 9-day expense = one overdue line)', ids);
const ovl = Object.values(set.groups).flat().find(x => x.id === 'slim:overdue');
ok(ovl && /^⏰ 2 approvals overdue with others \(3\+ business days\): PMs 2$/.test(ovl.title), 'ONE line for both overdue PM cards (the routed expense + a bill already waiting on the PM 8 days)', ovl && ovl.title);
const row = (key, kind, title, since, extra) => Object.assign({ key, kind, kindL: kind, title, pid: 'J1', since, mine: true }, extra || {});
const list = [row('td:pay:R1', 'todo', 'Payroll run to approve', Date.now() - 2 * 36e5), row('sub:S3', 'sub', 'No-PM bill', Date.now() - 2 * DAY), row('ap2:W1', 'customer_welcome', 'Welcome text', Date.now() - 3 * 36e5), row('td:slim:overdue', 'todo', '⏰ 1 approval overdue', 0)];
const rows = list.concat([row('exp:E1', 'expense', 'Sample Supply', Date.now() - 9 * DAY, { mine: false })]);
const h = W._gcApprSlim.tabHtml({ kind: 'admin' }, rows, list, Date.now(), r => '<div class="apx-r" data-k="' + r.key + '">' + r.title + '</div>', 25);
const iO = h.indexOf('data-slim-sec="only"'), iS = h.indexOf('data-slim-sec="shared"');
ok(iO > 0 && iS > iO, 'the tab: "Only you" first, "Shared" second', h.slice(0, 200));
const onlyH = h.slice(iO, iS), sharedH = h.slice(iS);
ok(/Payroll <b>1<\/b>/.test(onlyH) && /Bills to pay <b>1<\/b>/.test(onlyH) && /data-k="td:pay:R1"/.test(onlyH) && /data-k="sub:S3"/.test(onlyH), 'Only you: a group per type with its count (payroll under Payroll, the bill under Bills to pay: owner 12/29)', onlyH.replace(/<style[\s\S]*?<\/style>/, '').slice(0, 700));
W._gcApprSlim.openGroup('sh:over', true);
const h2 = W._gcApprSlim.tabHtml({ kind: 'admin' }, rows, list, Date.now(), r => '<div class="apx-r" data-k="' + r.key + '">' + r.title + '</div>', 25);
ok(!/data-k="exp:E1"/.test(sharedH) && /data-k="exp:E1"/.test(h2.slice(h2.indexOf('data-slim-sec="shared"'))), 'the overdue line is closed (no hidden cards); opened, it shows its card', h2.slice(h2.indexOf('sh:over'), h2.indexOf('sh:over') + 400));
ok(/data-k="ap2:W1"/.test(sharedH) && /Customer messages <b>1<\/b>/.test(sharedH) && /⏰ 2 approvals overdue with others/.test(sharedH), 'Shared: the welcome card (admins + office) and the one overdue line with its card', sharedH.slice(0, 900));
ok(!/data-k="td:slim:overdue"/.test(h) && !/navy|#000080|alert\(|confirm\(|prompt\(/.test(h + BLK), 'the synthetic line is not drawn as a card; no navy, no pop-ups');
console.log(`APPRSLIM ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
