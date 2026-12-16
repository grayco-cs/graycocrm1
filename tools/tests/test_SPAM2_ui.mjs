// test_SPAM2_ui.mjs <build-dir> — patch SPAM2 (owner 12/8: "We shouldn't see these leads ever, you should be screening these leads so we
// don't see them"): the CRM page's own copy of a screened lead. The CRM page (offline harness, made-up leads only):
//   · an admin desk loads the Lead Inbox: a CRM lead whose inbox item the Sales & spam filter took (the server's "screened later (12/8)")
//     is archived the way "✕ Not a lead" does it (reason kept, _fe-stamped, never deleted), sgKind 'sales' — off the Leads list, the
//     needs-action badge and 🚨 Leads at risk; saved to the cloud; once per load (a second load changes nothing);
//   · a real lead is untouched; a lead the office called "Actually a lead" (its inbox item back, notSpam) is put back as it was;
//   · a PM's desk (not admin / office) never moves anything; no dialogs, no page errors.
import path from 'path';
import { pathToFileURL } from 'url';
const SPD = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, onFn } = await import(pathToFileURL(HARNESS).href);

const H = 3600e3, now = Date.now(), ago = h => new Date(now - h * H).toISOString();
const L = (id, o) => Object.assign({ id, stage: 'New Lead', createdAt: ago(20), updatedAt: ago(20), savedAt: ago(20), city: 'Memphis', state: 'TN', source: 'Website (grayco-cs.com)', origin: 'website', leadKind: 'Residential', createdBy: 'Lead Inbox', inboxRev: 1 }, o);
const WHY = 'sales: screened later (12/8): monthly price offer ("$49 a month"); "reply YES" (score 15)';
function seeds(){
  return [
    L('LEADIN-sp2pitch', { name: 'SPAM2 Free estimate — Vendor Rep', inboxId: 'LI-sp2pitch', contactName: 'Vendor Rep', phone: '5550101234', scope: 'Most website companies will pitch you $299 a month …', pm: 'Demo PM', pmEmail: 'pm@grayco-cs.com' }),
    L('LEADIN-sp2real', { name: 'SPAM2 Roof leak — Test Customer', inboxId: 'LI-sp2real', contactName: 'Test Customer', phone: '9015550142', scope: 'My roof is leaking into the bedroom.' }),
    L('LEADIN-sp2back', { name: 'SPAM2 Actually a lead — Test Customer B', inboxId: 'LI-sp2back', contactName: 'Test Customer B', phone: '9015550143', scope: 'Can you quote a deck?', archived: true, archivedAt: ago(5), archivedBy: 'Sales & spam filter',
      archivedWhy: 'not a lead — moved to 🧹 Sales & spam (sales: …)', sgKind: 'sales', lwNot: { at: ago(5), by: 'Sales & spam filter', why: 'moved to 🧹 Sales & spam' }, _fe: { lwNot: { v: { why: 'x' }, at: ago(5), by: 'Sales & spam filter' } },
      spamMove: { at: ago(5), by: 'Sales & spam filter', why: 'sales: …', inboxId: 'LI-sp2back', was: { stage: 'Contacted', pm: 'Demo PM', pmEmail: 'pm@grayco-cs.com' } } })
  ];
}
const ITEMS = [
  { id: 'LI-sp2real', status: 'imported', rev: 1, title: 'SPAM2 Roof leak — Test Customer', source: 'Website (grayco-cs.com)', origin: 'website', type: 'Residential', receivedAt: ago(20) },
  { id: 'LI-sp2back', status: 'new', rev: 1, title: 'SPAM2 Actually a lead — Test Customer B', source: 'Website (grayco-cs.com)', origin: 'website', type: 'Residential', receivedAt: ago(20), leadExtra: { notSpam: true, notSpamBy: 'office@grayco-cs.com' } }
];
const SCREENED = [{ id: 'LI-sp2pitch', at: ago(1), why: WHY }];
let inboxCalls = 0;
onFn('bid-inbox', ({ method, query }) => { if (method === 'POST') return { ok: true }; inboxCalls++;
  const me = { email: 'wjohnson@grayco-cs.com', admin: true };
  return query && query.leads ? { ok: true, lite: true, items: ITEMS, open: ITEMS.length, screened: SCREENED, settings: {}, me, at: new Date().toISOString() }
    : { items: ITEMS.concat([{ id: 'LI-sp2pitch', status: 'dismissed', dismissedBy: 'Sales & spam filter', dismissReason: WHY, title: 'x' }]), settings: {}, notices: [], portal: { ready: true }, me, at: new Date().toISOString() }; });
const lead = (A, id) => A.ev(i => { const l = (window._crm.leads || []).find(x => x.id === i); return l ? JSON.parse(JSON.stringify(l)) : null; }, id);
const pull = A => A.ev(() => { try { window._gcLeadInbox && window._gcLeadInbox.refresh && window._gcLeadInbox.refresh(); } catch (e) {} });

/* ── A. the owner's desk (admin) ── */
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u5', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
cset('leads', seeds());
const A = await computer('wjohnson@grayco-cs.com', { build });
await signIn(A, 'wjohnson@grayco-cs.com', 15000); await sleep(5000);
await A.ev(() => window._setView('leads')); await sleep(2000);
ok('the page has the SPAM2 sync', await A.ev(() => !!(window._gcSpam2 && window._gcSpam2.sync)));
await pull(A);
const st = await waitFor(A, () => { const s = window._gcSpam2 && window._gcSpam2.state().last; return s && (s.moved.length || s.restored.length) ? s : null; }, null, 120000);
ok('after the Lead Inbox load: the screened lead moved, the "Actually a lead" one put back', st && st.moved.join() === 'LEADIN-sp2pitch' && st.restored.join() === 'LEADIN-sp2back', st);
let p = await lead(A, 'LEADIN-sp2pitch');
ok('the pitch lead is archived the way "✕ Not a lead" does it (reason kept, _fe-stamped)', p && p.archived === true && p.archivedBy === 'Sales & spam filter' && /Sales & spam/.test(p.archivedWhy) && /screened later \(12\/8\)/.test(p.archivedWhy) && p.lwNot && p.lwNot.why && p._fe && p._fe.lwNot && p.sgKind === 'sales', p && { archived: p.archived, by: p.archivedBy, why: p.archivedWhy, lwNot: p.lwNot, fe: p._fe, sg: p.sgKind });
ok('… never deleted, who had it kept (spamMove.was), a note on the lead', p && !p.deleted && !p._deleted && p.spamMove && p.spamMove.was.pm === 'Demo PM' && p.spamMove.inboxId === 'LI-sp2pitch' && (p.activity || []).some(a => /Sales & spam/.test(a.text)), p && p.spamMove);
await A.ev(() => { try { window._gcLeadsHub.redraw && window._gcLeadsHub.redraw(); } catch (e) {} }); await sleep(1500);
const vis = await A.ev(() => { let f = [], na = null, risk = null; try { f = window._gcLeadsHub.filtered(); } catch (e) {} try { na = window._gcLeadsNeedAction && window._gcLeadsNeedAction(); } catch (e) {}
  try { const l = window._crm.leads.find(x => x.id === 'LEADIN-sp2pitch'); risk = !!window._gcLeadWatchCore.risk(l, Date.now()); } catch (e) {}
  return { f, na: na && na.ids, risk, text: (document.body.innerText || '').indexOf('SPAM2 Free estimate') >= 0 }; });
ok('off the Leads list', !vis.f.includes('LEADIN-sp2pitch') && vis.f.includes('LEADIN-sp2real'), vis.f);
ok('off the needs-action badge / counts', !(vis.na || []).includes('LEADIN-sp2pitch'), vis.na);
ok('off 🚨 Leads at risk (the To-Do rule)', vis.risk === false, vis.risk);
ok('not shown anywhere on the Leads page', vis.text === false);
let r0 = await lead(A, 'LEADIN-sp2real');
ok('the real lead is untouched', r0 && !r0.archived && !r0.sgKind && !r0.spamMove, r0 && { a: r0.archived, sg: r0.sgKind });
let b0 = await lead(A, 'LEADIN-sp2back');
ok('"Actually a lead": put back as it was (stage, PM), notSpam, the _fe stamp updated', b0 && b0.archived === false && b0.notSpam === true && b0.stage === 'Contacted' && b0.pm === 'Demo PM' && b0.spamMove.restoredAt && b0._fe.lwNot && b0._fe.lwNot.v === null, b0 && { a: b0.archived, st: b0.stage, pm: b0.pm, fe: b0._fe });
const saved = await waitFor(A, () => true, null, 1) && await (async () => { for (let i = 0; i < 40; i++) { const c = cget('leads'); const l = Array.isArray(c) ? c : (c && c.v) || []; const x = l.find(y => y && y.id === 'LEADIN-sp2pitch'); if (x && x.archived) return x; await sleep(500); } return null; })();
ok('saved to the cloud (other computers get it archived)', !!saved && saved.archivedBy === 'Sales & spam filter', saved && { a: saved.archived });
/* once per load: a second load changes nothing */
const before = await A.ev(() => JSON.stringify((window._crm.leads || []).map(l => [l.id, l.archived, l.updatedAt])));
await A.ev(() => { try { window._gcSpam2.state().last = null; } catch (e) {} });
await A.ev(() => window._gcSpam2.sync());
const again = await A.ev(() => window._gcSpam2.state().last);
const after = await A.ev(() => JSON.stringify((window._crm.leads || []).map(l => [l.id, l.archived, l.updatedAt])));
ok('a second run moves nothing (once)', again && !again.moved.length && !again.restored.length && before === after, again);
ok('no dialogs', !A.dialogs.length, A.dialogs);
ok('no page errors', !A.errs.length, A.errs);
await A.close();

/* ── B. a PM's desk never moves anything ── */
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u5', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
cset('leads', seeds());
const B = await computer('pm@grayco-cs.com', { build });
await signIn(B, 'pm@grayco-cs.com', 15000); await sleep(8000);
await waitFor(B, () => { try { if (window._crm && window._setView) { window._setView('leads'); return true; } } catch (e) {} return false; }, null, 30000); await sleep(1500);
await waitFor(B, () => { try { window._gcLeadInbox && window._gcLeadInbox.refresh && window._gcLeadInbox.refresh(); return true; } catch (e) { return false; } }, null, 20000); await sleep(15000);
const bs = await B.ev(async () => { const r = window._gcSpam2 ? await window._gcSpam2.sync() : 'none'; return r; });
const bp = await lead(B, 'LEADIN-sp2pitch');
ok('a PM\'s desk: nothing moved (admin / office only)', bs === null && (!bp || !bp.archived), { bs, a: bp && bp.archived });
ok('no page errors (PM)', !B.errs.length, B.errs);
await B.close();

const n = R.filter(Boolean).length; console.log('SPAM2_ui ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
