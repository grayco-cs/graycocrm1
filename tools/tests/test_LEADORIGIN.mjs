// test_LEADORIGIN.mjs <build-dir> — patch LEADORIGIN (owner 12/16). What the owner saw: three leads assigned to a PM, each "✍️ Manual",
// stage Estimating / Site Visit — the PM says GrayCo gave him two — yet the CRM "defaulted to his lead" for all three. This does exactly
// what happened (a PM types in a lead the office phoned to him) and the owner's follow-ups:
//   A. the PM: a lead the office gave him → GrayCo's, the channel asked; "This is my own lead" ticked → waits for an admin; a phone that
//      matches a website lead / a lead the office assigned → the box is locked (🏢 GrayCo lead) and an own-claim is refused; the PM cannot
//      use the office's "assign anyone".
//   B. the office: ☎️ Phone call to office by default, GrayCo locked (no own box); 📋 Send to admin (default) → ONE admin card; 👤 Send
//      straight to a PM / an estimator / an admin → no card; the office reassigns any lead; the office cannot mark a lead PM-own.
//   C. the admin: the office card → ✅ Assign (the trail shows both steps); the PM's own → ✅ Approve → "👤 PM's own ✓" on the table;
//      🧭 New leads to confirm; the table chip shows the channel ("☎️ Office call") instead of "Manual".
// Made-up people and data only; nothing leaves this computer. Run with NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago.
import path from 'path'; import { pathToFileURL } from 'url';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const BUILD = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
/* the harness's sign-in accounts, picked by ROLE / id (never a real person) */
const AC = H.ACCOUNTS, mailOf = f => Object.keys(AC).find(e => f(AC[e]));
const ADMIN = mailOf(a => a.role === 'admin'), OFFICE = mailOf(a => a.role === 'office'), PMAIL = mailOf(a => a.id === 'u-pm'), ESTM = mailOf(a => a.id === 'u-sbiffle');
const at = new Date().toISOString(), ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office', active: true },
  { id: 'u5', name: 'Demo PM', email: PMAIL, role: 'Project Manager', active: true },
  { id: 'u6', name: 'Demo Estimator', email: ESTM, role: 'Estimator', active: true }]);
H.cset('leads', [
  { id: 'LEADIN-web1', name: 'Quinby Web Kitchen', phone: '(901) 555-0101', address: '10 Webform Way, Memphis TN', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, inboxId: 'LI-w1', stage: 'New Lead', createdAt: ago(5), updatedAt: ago(5) },
  { id: 'LOFFGAVE', name: 'Ormond Deck', phone: '901-555-0303', address: '30 Handed Rd', pm: 'Demo PM', assignedBy: 'Office Demo', assignedAt: ago(2), stage: 'Site Visit', createdAt: ago(2), updatedAt: ago(2) }]);
H.cset('customers', []);
const lead = (A, id) => A.ev(id => { let L = null; try { window._setLeads(p => { L = p; return p; }); } catch (e) {} const l = (L || (window._crm && window._crm.leads) || []).find(x => x.id === id); return l ? JSON.parse(JSON.stringify(l)) : null; }, id);
/* a new lead the way the add form saves it: stamped, into the leads list, then to the cloud (the CRM's own push, as after a priority click) */
const add = (A, rec) => A.ev(rec => { rec.createdAt = new Date().toISOString(); const o = window._gcSelfStamp(rec, 'lead', 'desk'); window._setLeads(p => p.concat([o]));
  setTimeout(() => { try { let L = null; window._setLeads(p => { L = p; return p; }); if (typeof window._supaUpsertNow === 'function' && Array.isArray(L)) window._supaUpsertNow('leads', L); } catch (e) {} }, 300); return JSON.parse(JSON.stringify(o)); }, rec);
const inCloud = async ids => { for (let i = 0; i < 40; i++) { if (ids.every(id => cloudIds().includes(id))) return true; await H.sleep(1000); } return false; };
const cloudIds = () => { const v = H.cget('leads'); const L = Array.isArray(v) ? v : (typeof v === 'string' ? JSON.parse(v) : []); const man = H.cget('leads__manifest'); let all = L; if (man && man.chunked) { all = []; for (let i = 0; i < man.count; i++) all = all.concat(H.cget('leads__chunk' + i) || []); } return all.map(l => l && l.id); };
/* the page is ready when the hand-made rule (PMTRACK) and the self-stamp are loaded, as on a real page; a slow first load is reloaded once */
const ready = async (A, fn) => { for (let i = 0; i < 3; i++) { const v = await H.waitFor(A, fn, null, 45000).catch(() => false); if (v) return true; try { await A.page().reload(); } catch (e) {} await H.sleep(4000); } return false; };
const hisOwn = l => !!l && ((l.ownLeadClaim && l.ownLeadClaim.state === 'pending') || /self-generated/i.test(String(l.source || '') + String(l.leadSource || '')) || l.ownLead === true || /own lead/i.test(String(l.leadSourceTag || '')));
const mountTest = (A, extraInput) => A.ev(v => { const f = document.createElement('div'); f.id = 'zz-form'; f.innerHTML = '<div><input id="zz-phone"></div>'; document.body.appendChild(f); if (v) { const i = f.querySelector('#zz-phone'); i.value = v; }
  const box = window.GCLeadOriginUI && window.GCLeadOriginUI.mountForm(f); if (v) f.querySelector('#zz-phone').dispatchEvent(new Event('input', { bubbles: true })); return !!box; }, extraInput || '');
const unmount = A => A.ev(() => { const f = document.getElementById('zz-form'); if (f) f.remove(); });

/* ════ A. the PM ════ */
const P = await H.computer('pm', { build: BUILD });
ok('A0 signed in as the PM', await H.signIn(P, PMAIL, 25000));
ok('A0b the page is ready', await ready(P, () => (window._crm && window._crm.leads || []).length >= 2 && typeof window._gcSelfStamp === 'function' && !!window.GCPmTrackCore && !!window._gcPmTrack)); await H.sleep(2500);   /* the hand-made rule (PMTRACK) is loaded, as on a real page */
/* exactly what happened: the office phoned him a lead, he typed it in (no earlier record anywhere) */
await mountTest(P);
const ask = await P.ev(() => { const b = document.getElementById('gc-lo-form'); if (!b) return null; const sel = b.querySelector('select[data-lo="ch"]'), own = b.querySelector('input[data-lo="own"]');
  return { q: /Where did this lead come from\?/.test(b.textContent), first: sel ? [...sel.options].slice(1, 4).map(o => o.value) : [], hasOwnCh: sel ? [...sel.options].some(o => o.value === 'pm_own') : true, own: own ? { checked: own.checked, disabled: own.disabled } : null }; });
ok('A1 the PM\'s add form asks "Where did this lead come from?" — GrayCo channels first, the own-lead box unchecked', ask && ask.q && ask.first[0] === 'admin_handoff' && ask.first[1] === 'office_call' && !ask.hasOwnCh && ask.own && !ask.own.checked && !ask.own.disabled, ask);
await P.ev(() => { const s = document.querySelector('#gc-lo-form select[data-lo="ch"]'); if (!s) return; s.value = 'office_call'; s.dispatchEvent(new Event('change', { bubbles: true })); });
const a2 = await add(P, { id: 'LPMGAVE', name: 'Harlan Gift Roof', phone: '901-555-0202', address: '22 Gift Ln, Memphis TN', stage: 'Estimating' });
await unmount(P);
ok('A2 (the bug) a lead the office gave him, typed in by the PM, is NOT his own lead — a GrayCo lead', !hisOwn(a2) && a2.leadOrigin === 'grayco' && a2.commissionSource !== 'self', { claim: a2.ownLeadClaim, src: a2.source, tag: a2.leadSourceTag, origin: a2.leadOrigin });
ok('A3 …he still runs it (field work is not blocked); channel ☎️ Phone call to office; the trail: created by the PM, assigned; on the admin\'s 🧭 New leads to confirm', a2.pm === 'Demo PM' && a2.intakeChannel === 'office_call' && (a2.intakeBy || {}).kind === 'pm'
  && (a2.trail || []).some(t => t.k === 'created') && (a2.trail || []).some(t => t.k === 'assigned') && (a2.intakeConfirm || {}).state === 'pending', { ch: a2.intakeChannel, by: a2.intakeBy, trail: a2.trail, ic: a2.intakeConfirm });
/* a real personal referral, ticked as his own */
await mountTest(P);
await P.ev(() => { const b = document.getElementById('gc-lo-form'); if (!b) return; const s = b.querySelector('select[data-lo="ch"]'); s.value = 'ref_other'; s.dispatchEvent(new Event('change', { bubbles: true }));
  const c = b.querySelector('input[data-lo="own"]'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); const w = b.querySelector('input[data-lo="why"]'); w.value = 'my neighbor — personal referral'; w.dispatchEvent(new Event('input', { bubbles: true })); });
const a4 = await add(P, { id: 'LPMOWN', name: 'Neville Fence', phone: '901-555-0404', address: '44 Neighbor Ct, Memphis TN', stage: 'Site Visit' });
await unmount(P);
ok('A4 ticked "This is my own lead" with a reason → PM\'s own, waiting for an admin; still GrayCo\'s until approved', (a4.pmOwn || {}).state === 'pending' && a4.pmOwn.pm === 'Demo PM' && a4.leadOrigin === 'grayco' && a4.commissionSource !== 'self' && a4.ownLead !== true, { pmOwn: a4.pmOwn, origin: a4.leadOrigin, cs: a4.commissionSource });
/* locked: the phone matches the website lead */
await mountTest(P, '(901) 555-0101');
const lk = await P.ev(() => { const b = document.getElementById('gc-lo-form'); if (!b) return {}; const c = b.querySelector('input[data-lo="own"]'); return { disabled: c.disabled, line: b.querySelector('[data-lo="lockline"]').textContent }; });
ok('A5 a phone that matches a website lead → "🏢 GrayCo lead" and the own box is locked, with the reason', lk.disabled && /GrayCo lead/.test(lk.line) && /phone/.test(lk.line), lk);
await unmount(P);
await P.ev(() => window.GCLeadOriginUI && window.GCLeadOriginUI.pick({ channel: 'walkin', own: true, reason: 'mine really' }));
const a6 = await add(P, { id: 'LPMLOCK', name: 'Sorrel Same Phone', phone: '901.555.0101', address: '99 Other St', stage: 'New Lead' });
ok('A6 forcing "own" on that lead anyway (no UI) is refused — it is saved as a GrayCo lead', !a6.pmOwn && a6.leadOrigin === 'grayco' && !hisOwn(a6), { pmOwn: a6.pmOwn });
const a7 = await P.ev(() => (window.GCLeadOriginUI ? window.GCLeadOriginUI.claim('LOFFGAVE', 'I want it') : { ok: null }));
ok('A7 a lead the office assigned to him: "my own" is refused as GrayCo for sure', a7 && a7.ok === false && a7.locked === true && /GrayCo/.test(a7.error), a7);
await P.ev(() => window._setView && window._setView('leads')); await H.sleep(2500);
const a8 = await P.ev(() => Promise.resolve(window.GCLeadOriginUI && window.GCLeadOriginUI.assign('LOFFGAVE', 'Demo Estimator')).then(r => ({ r, can: !!(window._gcLeadsHub && window._gcLeadsHub.canAssign && window._gcLeadsHub.canAssign()) })));
const a8l = await lead(P, 'LOFFGAVE');
ok('A8 the PM cannot use the office\'s "assign anyone" on a lead (refused; the existing assign rule stays office / admin only)', a8.r === false && a8.can === false && a8l.pm === 'Demo PM' && !a8l.estimator, { a8, pm: a8l.pm });
await H.waitFor(P, () => true, null, 100); await H.sleep(6000);
ok('A9 the PM\'s new leads reached the cloud', await inCloud(['LPMGAVE', 'LPMOWN', 'LPMLOCK']), cloudIds());
await P.close();

/* ════ B. the office ════ */
const O = await H.computer('office', { build: BUILD });
ok('B0 signed in as the office', await H.signIn(O, OFFICE, 25000));
ok('B0b the page is ready (with the PM\'s leads)', await ready(O, () => (window._crm && window._crm.leads || []).some(l => l.id === 'LPMOWN') && typeof window._gcSelfStamp === 'function' && !!window.GCPmTrackCore)); await H.sleep(2500);
await mountTest(O);
const of = await O.ev(() => { const b = document.getElementById('gc-lo-form'); if (!b) return null; const r = b.querySelector('[data-lo="route"]:checked'); return { ch: b.querySelector('select[data-lo="ch"]').value, own: !!b.querySelector('input[data-lo="own"]'), route: r && r.value, gray: /GrayCo lead/.test(b.textContent), opts: [...b.querySelectorAll('select[data-lo="to"] option')].map(o => o.value) }; });
ok('B1 the office form: ☎️ Phone call to office, 🏢 GrayCo lead (no own box), "📋 Send to admin" pre-selected; send-straight list has the PM, the estimator and the admin', of && of.ch === 'office_call' && !of.own && of.route === 'admin' && of.gray && ['Demo PM', 'Demo Estimator', 'Demo Owner'].every(n => of.opts.includes(n)), of);
const b2 = await add(O, { id: 'LOFADM', name: 'Tobin Phoned Gutter', phone: '901-555-0505', address: '55 Phone Pl, Memphis TN', stage: 'New Lead' });
await unmount(O);
ok('B2 the default send → office intake waiting for an admin, channel ☎️ office call, nobody assigned, the trail says "Sent to admin"', (b2.officeIntake || {}).state === 'pending' && b2.intakeChannel === 'office_call' && !b2.pm && (b2.trail || []).some(t => t.k === 'sent'), { oi: b2.officeIntake, ch: b2.intakeChannel, pm: b2.pm });
await O.ev(() => window.GCLeadOriginUI && window.GCLeadOriginUI.pick({ channel: 'office_call', route: 'direct', to: 'Demo PM' }));
const b3 = await add(O, { id: 'LOFPM', name: 'Ulric Straight Siding', phone: '901-555-0606', address: '66 Straight St, Memphis TN', stage: 'New Lead' });
ok('B3 "👤 Send straight to" the PM → his at once, "assigned by Office Demo — office intake", info only for the admin', b3.pm === 'Demo PM' && b3.assignedBy === 'Office Demo' && (b3.trail || []).some(t => t.k === 'assigned' && /office intake/.test(t.text)) && (b3.intakeConfirm || {}).state === 'info', { pm: b3.pm, by: b3.assignedBy, trail: b3.trail });
await O.ev(() => window.GCLeadOriginUI && window.GCLeadOriginUI.pick({ channel: 'office_call', route: 'direct', to: 'Demo Estimator', asEstimator: true }));
const b4 = await add(O, { id: 'LOFEST', name: 'Varden Office Bid', phone: '901-555-0707', address: '77 Bid Blvd', stage: 'New Lead' });
await O.ev(() => window.GCLeadOriginUI && window.GCLeadOriginUI.pick({ channel: 'office_call', route: 'direct', to: 'Demo Owner' }));
const b5 = await add(O, { id: 'LOFOWN', name: 'Wexley Office To Owner', phone: '901-555-0808', address: '88 Owner Ave', stage: 'New Lead' });
ok('B4 the office may send straight to an estimator and to an admin', b4.estimator === 'Demo Estimator' && b5.pm === 'Demo Owner', { est: b4.estimator, pm: b5.pm });
await O.ev(() => window.GCLeadOriginUI && window.GCLeadOriginUI.pick({ channel: 'office_call', own: true, reason: 'office says own' }));
const b6 = await add(O, { id: 'LOFNOOWN', name: 'Yates Office Own Try', phone: '901-555-0909', address: '9 Try Trl', stage: 'New Lead' });
const b6c = await O.ev(() => (window.GCLeadOriginUI ? window.GCLeadOriginUI.claim('LOFPM', 'office tries') : { ok: null }));
ok('B5 the office cannot mark a lead PM-own (at create, or later)', !b6.pmOwn && b6.leadOrigin === 'grayco' && b6c.ok === false, { pmOwn: b6.pmOwn, b6c });
await O.ev(() => window._setView && window._setView('leads')); await H.sleep(2500);
const b7 = await O.ev(() => Promise.resolve(window.GCLeadOriginUI && window.GCLeadOriginUI.assign('LOFPM', 'Demo Estimator', true)).then(r => ({ r, can: !!(window._gcLeadsHub && window._gcLeadsHub.canAssign()) })));
await H.sleep(800);
const b7l = await lead(O, 'LOFPM');
ok('B6 the office reassigns any lead later (the same assign power as an admin, for leads)', b7.r === true && b7.can === true && (b7l.estimator === 'Demo Estimator' || b7l.pm === 'Demo Estimator') && (b7l.trail || []).filter(t => t.k === 'assigned').length >= 2, { b7, pm: b7l.pm, est: b7l.estimator });
const bar = await O.ev(() => !!document.getElementById('gc-lo-bar'));
ok('B7 the office sees "🧭 Lead check" in the Leads tab', bar);
await H.sleep(6000);
ok('B8 every lead (the PM\'s and the office\'s) is in the cloud', await inCloud(['LPMGAVE', 'LPMOWN', 'LOFADM', 'LOFPM', 'LOFNOOWN']), cloudIds());
await O.close();

/* ════ C. the admin ════ */
const A = await H.computer('owner', { build: BUILD });
ok('C0 signed in as the admin', await H.signIn(A, ADMIN, 25000));
ok('C0b the page is ready (with every lead)', await ready(A, () => ['LOFNOOWN', 'LPMOWN'].every(id => (window._crm && window._crm.leads || []).some(l => l.id === id)) && !!window.GCLeadOriginUI)); await H.sleep(3000);
const cards = await A.ev(() => { const all = (window._gcHot1Approvals ? window._gcHot1Approvals() : []).map(x => String(x.title || '')); return { phoned: all.filter(t => /Tobin Phoned Gutter/.test(t)), straight: all.filter(t => /Ulric Straight Siding|Varden Office Bid|Wexley Office To Owner/.test(t)), own: all.filter(t => /Neville Fence/.test(t)), gift: all.filter(t => /Harlan Gift Roof/.test(t)) }; });
ok('C1 the office\'s default send = exactly ONE admin card "📋 New lead from the office: … — assign"; straight sends = none', cards.phoned.length === 1 && /New lead from the office: Tobin Phoned Gutter — assign/.test(cards.phoned[0]) && cards.straight.length === 0, cards);
ok('C2 the PM\'s own lead waits on a quiet ✅ Approvals card; the lead the office gave him has no own card', cards.own.length === 1 && /PM’s own lead to approve/.test(cards.own[0]) && cards.gift.length === 0, cards);
await A.ev(() => window._setView && window._setView('leads')); await H.sleep(2500);
await A.ev(() => window.GCLeadOriginUI && window.GCLeadOriginUI.assign('LOFADM', 'Demo PM')); await H.sleep(1200);
const c3 = await lead(A, 'LOFADM');
const c3c = await A.ev(() => (window._gcHot1Approvals ? window._gcHot1Approvals() : []).filter(x => /Tobin Phoned Gutter/.test(String(x.title))).length);
ok('C3 the admin assigns it; the trail shows both steps (office → admin → the PM); the card is gone', c3.pm === 'Demo PM' && (c3.trail || []).some(t => t.k === 'sent' && /Office Demo/.test(t.by)) && (c3.trail || []).some(t => t.k === 'assigned' && /admin/.test(t.text)) && c3c === 0, { pm: c3.pm, trail: c3.trail, c3c });
await A.ev(() => window.GCLeadOriginUI && window.GCLeadOriginUI.decide('LPMOWN', 'approve')); await H.sleep(1500);
const c4 = await lead(A, 'LPMOWN');
ok('C4 the admin approves the PM\'s own lead → "PM\'s own ✓" (the pay fields follow)', (c4.pmOwn || {}).state === 'approved' && c4.leadOrigin === 'pm' && c4.commissionSource === 'self' && c4.leadOwner === 'Demo PM', { pmOwn: c4.pmOwn });
await A.ev(() => { if (window._gcLeadsHub) window._gcLeadsHub.redraw(); }); await H.sleep(1500);
const chips = await A.ev(() => { const g = id => { const r = document.querySelector('#gc-leads-hub tr[data-gcl-id="' + id + '"] td.c-src'); return r ? r.textContent.replace(/\s+/g, ' ').trim() : null; }; return { gift: g('LPMGAVE'), own: g('LPMOWN'), lock: g('LPMLOCK') }; });
ok('C5 the table chip shows the channel ("☎️ Office call"), not "Manual"; "👤 PM\'s own ✓" only on the approved one', chips.gift && /Office call/.test(chips.gift) && !/Manual/.test(chips.gift) && !/PM’s own ✓/.test(chips.gift) && /PM’s own ✓/.test(chips.own || ''), chips);
const tc = await A.ev(() => (window.GCLeadOriginUI ? window.GCLeadOriginUI.toConfirm() : []).map(l => l.id + ':' + l.intakeConfirm.state));
ok('C6 🧭 New leads to confirm: the PM\'s new lead (to confirm) and the office\'s straight send (info only)', tc.includes('LPMGAVE:pending') && tc.includes('LOFEST:info'), tc);
await A.ev(() => window.GCLeadOriginUI && window.GCLeadOriginUI.confirm('LPMGAVE', 'office_call')); await H.sleep(1000);
const c7 = await lead(A, 'LPMGAVE');
ok('C7 one click confirms the channel and the assignment (recorded in the trail)', (c7.intakeConfirm || {}).state === 'confirmed' && (c7.trail || []).some(t => t.k === 'confirmed'), c7.intakeConfirm);
const noPop = [P, O, A].every(x => !(x.dialogs && x.dialogs.length) && !(x.prompts && x.prompts.length));
ok('C8 no pop-ups (alert / confirm / prompt) anywhere', noPop);
await A.close();
const pass = R.filter(Boolean).length;
console.log((pass === R.length ? 'ALL PASS ' : 'SOME FAIL ') + pass + '/' + R.length);
process.exit(pass === R.length ? 0 : 1);
