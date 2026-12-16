// test_WRONGLEAD.mjs <build-dir> — owner 12/16 (screenshots): a RESIDENTIAL CompanyCam homeowner lead ("Casey …", came in 10/28 7:00 PM)
// showed a commercial BuildingConnected bid: its Notes box was the bid invite (scope, trades, GC, "Message from GC … (Preconstruction PM …)"),
// P10, assigned, stage Estimating with "Lost because: Not bidding (bid job deleted)"; "this thing with Morgan shouldn't be on this job";
// and "won't let me x out". Exactly that shape, made-up data only: a CompanyCam lead 10/28 + a BuildingConnected invite 10/27, the same
// assignee, the bid lead holding the CompanyCam lead's id from an old duplicates merge (mergedFrom) — LEADKEEP then copied the bid's
// notes / priority / stage onto the homeowner lead.
//   A. the cross-write: Casey never gets the bid's notes, P10 or stage; the bid keeps them
//   B. a new GC message from the Lead Inbox lands only on its own bid lead (same assignee, same day as Casey)
//   C. the uncertain note waits in "📨 GC message — pick the lead" (Leads ⋯ More) → picked → on the bid, once
//   D. the already-polluted lead: ✕ closes (plain, a press while the drawer redraws, the lead gone from the list), Esc, phone width
//   E. no "Lost because" on an Estimating lead; a stage change archives the stale reason; a reopened lead shows none
//   F. "↪ Not this lead → move to…" moves the bid lines to the bid (a copy kept in notesArchive); "⛓ Unlink bid" (kept in unlinkedBids)
import { computer, signIn, sleep, cset, cget, resetCloud, waitFor, onFn } from './lib/wN/harness_N.mjs';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 300) : '')); };
resetCloud();
const iso = ms => new Date(ms).toISOString(), NOW = Date.now();
const T0 = '2026-10-29T00:00:00.000Z', T1 = iso(NOW - 30 * 864e5), T2 = iso(NOW - 2 * 864e5), dueIn = d => iso(NOW + d * 864e5).slice(0, 10);
const OFFICE = ['office', 'grayco-cs.com'].join('@');
const BIDNOTES = ['312-unit multifamily development with (10) 3-story apartment buildings, leasing/clubhouse, maintenance building and trash compactor enclosure. Drywall Labor bid package.',
  'Trades: drywall labor, drywall', 'GC: Stoa Example Builders',
  'Message from GC Morgan Example (Preconstruction PM, Stoa Example Builders, 1 Example Way): if pricing drywall turnkey, confirm Type C material (not Type X) is included for breezeway ceilings. Screenshot attachment (shot-1027.png) is only available via the BuildingConnected link.'].join('\n');
const BIDNOTES2 = ['Leasing clubhouse — Drywall Labor bid package.', 'GC: Stoa Example Builders',
  'Message from GC Morgan Example (Preconstruction PM, Stoa Example Builders): confirm Type C at the clubhouse ceilings.'].join('\n');
const MINE = 'Homeowner wants the hall bath redone';
cset('users', [{ id: 'u1', name: 'Demo Owner', email: 'owner@example.test', role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Estimator', email: 'est@example.test', role: 'Estimator', active: true }, { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true }]);
const STOA = { id: 'LEADIN-stoa1', inboxId: 'LI-stoa1', inboxRev: 1, name: 'Stoa Example Apartments - Drywall Labor', gc: 'Stoa Example Builders', city: 'Bartlett', state: 'TN', leadKind: 'Commercial', source: 'BuildingConnected',
  notes: BIDNOTES, priority: 10, prioritySetAt: T1, prioritySetBy: 'Demo Owner', stage: 'Estimating', stageChangedAt: T2, estimator: 'Demo Owner', assignedAt: T1, assignedBy: 'Demo Owner', inboxState: 'assigned',
  mergedFrom: ['LCC_casey1'], createdAt: '2026-10-27T15:00:00.000Z', inboxAt: '2026-10-27T15:00:00.000Z', bidDue: dueIn(20), updatedAt: T2 };
const CASEY = { id: 'LCC_casey1', name: 'Casey Example', company: 'Casey Example', source: 'CompanyCam', leadKind: 'Residential', type: 'Residential Reno', projectType: 'Residential Reno', created: '2026-10-29', ccamId: '990001',
  address: '12 Example Ln, Bartlett, TN', phone: '901-555-0100', stage: 'New Lead', stageChangedAt: T0, note: 'Moved off the job board — a CompanyCam project', pm: 'Demo Owner', assignedAt: '2026-10-29T01:00:00.000Z', assignedBy: 'Demo Owner', updatedAt: T0 };
const CASEY2 = { id: 'LCC_casey2', name: 'Casey Example (Oak St)', company: 'Casey Example', source: 'CompanyCam', leadKind: 'Residential', type: 'Residential Reno', created: '2026-10-29', ccamId: '990002', address: '9 Oak St, Bartlett, TN',
  notes: BIDNOTES2 + '\n' + MINE, stage: 'Estimating', lostReason: 'Not bidding (bid job deleted)', lostAt: '2026-11-12T14:04:58.000Z', contactedAt: '2026-11-12T14:04:58.000Z', contactedBy: 'Demo Owner',
  stageHistory: [{ from: 'New Lead', to: 'Lost', at: '2026-11-12T14:04:58.000Z', by: 'Demo Owner' }], priority: 10, estimator: 'Demo Estimator', inboxId: 'LI-stoa1', bidPortalJob: 'BJ-gone1', subPortal: { jobId: 'BJ-gone1', state: 'private' }, updatedAt: T0 };
const LR = { id: 'LR-1', name: 'Demo Reopen Bid', gc: 'Demo GC', city: 'Bartlett', leadKind: 'Commercial', stage: 'Contacted', bidDue: dueIn(10), createdAt: T1, updatedAt: T1 };
cset('leads', [STOA, CASEY, CASEY2, LR]);
/* B: the Lead Inbox has a new GC message for the Stoa clubhouse, same assignee, received the day Casey came in */
const ITEM = { id: 'LI-stoa3', rev: 1, status: 'new', title: 'Stoa Example Clubhouse - Drywall', type: 'commercial', source: 'BuildingConnected', gc: 'Stoa Example Builders', city: 'Bartlett', state: 'TN', receivedAt: '2026-10-29T00:30:00.000Z', bidDue: dueIn(25),
  estimator: 'Demo Owner', trades: ['drywall'], notes: ['Message from GC Morgan Example (Preconstruction PM, Stoa Example Builders): please price the clubhouse soffits.'] };
onFn('bid-inbox', ({ query }) => (query && (query.leads || query.list)) ? { ok: true, items: [ITEM], settings: {}, notices: [], at: new Date().toISOString(), me: {} } : { ok: true, items: [], settings: {}, notices: [] });

const A = await computer(OFFICE, { build: process.argv[2] });
await signIn(A, OFFICE, 15000); await sleep(4000);
const P = A.page();
const lead = id => A.ev(i => { const l = (window._crm.leads || []).find(x => x.id === i); return l ? JSON.parse(JSON.stringify(l)) : null; }, id);
/* A. LEADKEEP runs (load at 3.5 s after it is read, a 3 s tick): once it has its records, give it 15 s more */
await waitFor(A, () => !!(window._gcLeadKeep && window._gcLeadKeep.data().recs.length), null, 90000); await sleep(15000);
let c = await lead('LCC_casey1'), st = await lead('LEADIN-stoa1');
ok('A1 Casey (CompanyCam, residential) never gets the bid invite / GC message as notes', c && !/Message from GC|Preconstruction|Drywall Labor/.test(String(c.notes || '') + String(c.note || '')), c && { notes: c.notes, keptBy: c.keptBy });
ok('A2 …nor the bid\'s priority 10 or stage Estimating', c && +c.priority !== 10 && c.stage === 'New Lead', c && { p: c.priority, st: c.stage });
ok('A3 the bid lead keeps its notes, P10, Estimating', st && /Message from GC Morgan/.test(st.notes) && +st.priority === 10 && st.stage === 'Estimating', st && { p: st.priority, st: st.stage });
/* B. the Lead Inbox import */
await A.ev(() => { try { window._gcLeadInbox.refresh(); } catch (e) {} });
const s3 = await waitFor(A, () => { const l = (window._crm.leads || []).find(x => x.id === 'LEADIN-stoa3'); return l ? { notes: l.notes } : null; }, null, 30000);
c = await lead('LCC_casey1');
ok('B1 a new GC message from the Lead Inbox makes / updates only its own bid lead', s3 && /clubhouse soffits/.test(s3.notes), s3);
ok('B2 …never the residential lead with the same assignee and the same day', c && !/clubhouse soffits/.test(String(c.notes || '')), c && c.notes);
/* C. "📨 GC message — pick the lead" */
const held = await waitFor(A, () => { const K = window._gcLeadKeep; const h = K && K.held ? K.held() : []; return h.length ? h.map(x => ({ id: x.id, t: x.text.slice(0, 60), why: x.why })) : null; }, null, 15000);
ok('C1 the note LEADKEEP would not put on Casey waits as "pick the lead"', Array.isArray(held) && held.some(h => /^312-unit/.test(h.t)), held);
await A.ev(() => window._setView('leads')); await sleep(2500);
await A.ev(() => { const b = document.querySelector('[data-gclu-more]'); if (b) b.click(); }); await sleep(700);
const mi = await A.ev(() => { const b = document.querySelector('[data-gcl-gcmsgpick]'); return b ? b.textContent : null; });
ok('C2 Leads ⋯ More: "📨 GC message — pick the lead (1)"', mi && /GC message — pick the lead \(1\)/.test(mi), mi);
if (mi) {
  await A.ev(() => document.querySelector('[data-gcl-gcmsgpick]').click()); await sleep(600);
  const pk = await A.ev(() => { const m = document.getElementById('gc-wl-modal'); if (!m) return null; const sel = m.querySelector('[data-wl-item] [data-wl="to"]'); return { txt: m.textContent.slice(0, 200), opts: sel ? [...sel.options].map(o => o.value).slice(0, 4) : [] }; });
  ok('C3 the picker (the CRM\'s own window) offers the bid lead first', pk && pk.opts[1] === 'LEADIN-stoa1', pk);
  await A.ev(() => { const m = document.getElementById('gc-wl-modal'); const sel = m.querySelector('[data-wl-item] [data-wl="to"]'); sel.value = 'LEADIN-stoa1'; m.querySelector('[data-wl-item] [data-wl="attach"]').click(); });
  await sleep(2500);
  st = await lead('LEADIN-stoa1'); c = await lead('LCC_casey1');
  const left = await A.ev(() => window._gcLeadKeep.held().length);
  ok('C4 picked → on the bid lead once (not twice), the list is empty, Casey still clean', st && (st.notes.match(/Message from GC Morgan Example \(Preconstruction PM, Stoa Example Builders, 1 Example Way\)/g) || []).length === 1 && left === 0 && !/Message from GC/.test(String(c.notes || '')), { left, n: st && st.notes.length });
} else { ok('C3 the picker offers the bid lead first', false); ok('C4 picked → on the bid lead once', false); }
await A.ev(() => { const m = document.getElementById('gc-wl-modal'); if (m) m.remove(); document.body.click(); });
/* D. ✕ on the polluted lead's drawer */
const open = id => A.ev(i => window._gcLeadsHub.open(i), id);
const drawer = () => A.ev(() => !!document.getElementById('gcl-drawer'));
await open('LCC_casey2'); await sleep(800);
const hd = await A.ev(() => { const d = document.getElementById('gcl-drawer'); return d ? d.querySelector('.hd') && d.querySelector('.hd').textContent.slice(0, 120) : null; });
ok('D1 the drawer opens on the polluted lead (CompanyCam · Estimating)', hd && /Casey Example \(Oak St\)/.test(hd) && /Estimating/.test(hd), hd);
await P.click('#gcl-drawer [data-d="x"]'); await sleep(500);
ok('D2 ✕ closes it', !(await drawer()));
await open('LCC_casey2'); await sleep(800);
/* the nudge / To-Do notice (top right) is up, as it can be on the owner's screen: what is under the ✕? */
await A.ev(() => { if (!document.getElementById('gcn-card')) { const c = document.createElement('div'); c.id = 'gcn-card'; c.setAttribute('data-gc-keep', '1'); c.innerHTML = '<div class="hd">👉 Demo Owner nudged you</div><div class="tt">Call Casey back</div><div class="sb">2 min ago</div><div class="ac"><button type="button">Open</button><button type="button">✓ Got it</button></div>'; document.body.appendChild(c); } });
await sleep(300);
const top = await A.ev(() => { document.getElementById('gcl-drawer').scrollTop = 0; const x = document.querySelector('#gcl-drawer [data-d="x"]'), r = x.getBoundingClientRect(), cr = document.getElementById('gcn-card').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { onX: !!(e && e.closest && e.closest('#gcl-drawer [data-d="x"]')), el: e && (e.id || e.className || e.tagName), card: !!document.getElementById('gcn-card'), x: [r.left, r.top].map(Math.round), c: [cr.left, cr.top, cr.right, cr.bottom].map(Math.round) }; });
ok('D3a with the nudge notice up, the ✕ is on top (nothing covers it)', top.onX && top.card, top);
{ const bx = await P.locator('#gcl-drawer [data-d="x"]').first().boundingBox();
  await P.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await P.mouse.down();
  await open('LCC_casey2');   /* the drawer redraws while the finger is on ✕ (LEADKEEP rewrote the lead every 3 s) */
  await P.mouse.up(); await sleep(500); }
ok('D3 a real press on ✕ while the drawer redraws (notice up) → it closes', !(await drawer()));
await open('LCC_casey2'); await sleep(800);
await P.keyboard.press('Escape'); await sleep(400);
ok('D4 Esc closes it (focus on the page)', !(await drawer()));
await open('LCC_casey2'); await sleep(800);
await A.ev(() => { const l = window._crm.leads.find(x => x.id === 'LCC_casey2'); l.deleted = true; window._gcLeadsHub.redraw(); });   /* gone from the list (another computer) while it is open */
await sleep(1200);
await P.click('#gcl-drawer [data-d="x"]').catch(() => {}); await sleep(500);
ok('D5 ✕ closes even when the lead left the list meanwhile', !(await drawer()));
await A.ev(() => { const l = window._crm.leads.find(x => x.id === 'LCC_casey2'); delete l.deleted; window._gcLeadsHub.redraw(); }); await sleep(1500);
await P.setViewportSize({ width: 390, height: 844 }); await sleep(800);
await open('LCC_casey2'); await sleep(800);
await P.locator('#gcl-drawer [data-d="x"]').first().click().catch(() => {}); await sleep(500);
ok('D6 phone width: ✕ closes it', !(await drawer()));
await P.setViewportSize({ width: 1440, height: 900 }); await sleep(800);
/* E. Lost because */
await open('LCC_casey2'); await sleep(800);
const lb = await A.ev(() => /Lost because/.test((document.getElementById('gcl-drawer') || {}).textContent || ''));
ok('E1 an Estimating lead shows no "Lost because: Not bidding (bid job deleted)"', lb === false, lb);
await A.ev(() => window._gcLeadsHub.moveStage('LR-1', 'Lost', 'Not bidding (bid job deleted)')); await sleep(1500);
await A.ev(() => window._gcLeadsHub.moveStage('LR-1', 'Estimating')); await sleep(1500);
await open('LR-1'); await sleep(800);
const lr = await lead('LR-1'), lrTxt = await A.ev(() => (document.getElementById('gcl-drawer') || {}).textContent || '');
ok('E2 a lead marked Lost and reopened shows no "Lost because" (reason kept in history)', lr && lr.stage === 'Estimating' && !lr.lostReason && !/Lost because/.test(lrTxt), lr && { st: lr.stage, r: lr.lostReason });
await A.ev(() => window._gcLeadsHub.close());
/* F. Not this lead → move; Unlink bid */
await open('LCC_casey2'); await sleep(800);
const btns = await A.ev(() => [...document.querySelectorAll('#gcl-drawer [data-d="wlmove"],#gcl-drawer [data-d="wlunlink"]')].map(b => b.textContent));
ok('F1 office: "↪ Not this lead → move to…" and "⛓ Unlink bid" in Notes & activity', btns.length === 2 && /Not this lead/.test(btns[0]) && /Unlink bid/.test(btns[1]), btns);
if (btns.length) {
  await P.click('#gcl-drawer [data-d="wlmove"]'); await sleep(600);
  const mv = await A.ev(() => { const m = document.getElementById('gc-wl-modal'); if (!m) return null; return [...m.querySelectorAll('[data-wl-line]')].map(c => [c.checked, c.parentElement.textContent.trim().slice(0, 30)]); });
  ok('F2 the move window ticks the bid lines, not the homeowner\'s own line', mv && mv.filter(x => x[0]).length === 3 && mv.some(x => !x[0] && /hall bath/.test(x[1])), mv);
  await A.ev(() => { const m = document.getElementById('gc-wl-modal'); m.querySelector('[data-wl="to"]').value = 'LEADIN-stoa1'; m.querySelector('[data-wl="go"]').click(); });
  await sleep(2500);
  const c2 = await lead('LCC_casey2'); st = await lead('LEADIN-stoa1');
  ok('F3 moved: Casey keeps only her own line; the bid lines are in her notesArchive (archived, not deleted)', c2 && c2.notes.trim() === MINE && (c2.notesArchive || []).some(a => /clubhouse ceilings/.test(a.text) && a.movedTo === 'LEADIN-stoa1'), c2 && { notes: c2.notes, arch: (c2.notesArchive || []).length });
  ok('F4 …and on the bid lead ("moved from")', st && /clubhouse ceilings/.test(st.notes) && /moved from "Casey Example \(Oak St\)"/.test(st.notes));
  await open('LCC_casey2'); await sleep(800);
  await P.click('#gcl-drawer [data-d="wlunlink"]').catch(() => {}); await sleep(2500);
  const c3 = await lead('LCC_casey2');
  ok('F5 ⛓ Unlink bid: no inbox item / bid portal job on the lead; kept in unlinkedBids', c3 && !c3.inboxId && !c3.bidPortalJob && !(c3.subPortal && c3.subPortal.jobId) && (c3.unlinkedBids || []).some(u => u.was && u.was.inboxId === 'LI-stoa1' && u.was.bidPortalJob === 'BJ-gone1'), c3 && { ib: c3.inboxId, bj: c3.bidPortalJob, u: c3.unlinkedBids });
  await A.ev(() => { const s = document.querySelector('#gcl-drawer select[data-d="stage"]'); s.value = 'Contacted'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(2000);
  const c4 = await lead('LCC_casey2');
  ok('E3 moving the stage archives the stale lost reason (lostReasonHistory), off the card', c4 && !c4.lostReason && (c4.lostReasonHistory || []).some(h => /bid job deleted/.test(h.reason)), c4 && { r: c4.lostReason, h: c4.lostReasonHistory });
} else { ['F2', 'F3', 'F4', 'F5', 'E3'].forEach(n => ok(n + ' (no buttons)', false)); }
ok('G1 no page errors, no alert / confirm / prompt', !A.errs.length && !A.dialogs.length, { errs: A.errs.slice(0, 3), dialogs: A.dialogs.slice(0, 3) });
console.log('\n' + R.filter(Boolean).length + ' passed, ' + R.filter(x => !x).length + ' failed');
await A.close(); process.exit(R.every(Boolean) ? 0 : 1);
