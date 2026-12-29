// test_LEADTRASH.mjs <build-dir> [shots] — patch LEADTRASH (owner 12/28: "I'm not sure where the little trash can went on this page so I can
// delete leads when we get them if I want"). Admin's desk (1884, 1440, 1366, 1280 wide): a 🗑 in sight at the right end of every row, not cut;
// tap → "Delete this lead?" at the row → Keep keeps it, Delete takes the row away at once with Undo; Recently deleted has it. A PM has no 🗑.
import * as T from './lib/n28lead.mjs'; const { ok, L, ev, sleep, H } = T;
T.seed([L('T1', { name: 'Oak Street Bath' }), L('T2', { name: 'Elm Kitchen', pm: 'Demo PM', pmEmail: T.PM, createdAt: T.iso(24 * 60), updatedAt: T.iso(24 * 60) }), L('T3', { name: 'Pine Deck' })]);
const eye = (A, id) => ev(A, id => { const b = document.querySelector('#gc-leads-hub tr[data-gcl-id="' + id + '"] .gcl-del'); if (!b) return null; const r = b.getBoundingClientRect(), w = b.closest('.gcl-wrap').getBoundingClientRect(), row = b.closest('tr').getBoundingClientRect(), cs = getComputedStyle(b);
  const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { shown: cs.display !== 'none' && r.width > 20 && +cs.opacity > .7, w: r.width, h: r.height, inWrap: r.right <= Math.min(w.right, innerWidth) + 1, end: row.right - r.right < 40, top: at === b || b.contains(at) }; }, id);
try {
  const A = await T.comp('ADMIN', T.ADMIN), p = A.page(); await T.toLeads(A);
  for (const w of [1884, 1440, 1366, 1280]) { await p.setViewportSize({ width: w, height: 900 }); await sleep(500); const e = await eye(A, 'T1'); ok(e && e.shown && e.inWrap && e.end && e.top, w + ' wide: the 🗑 is in sight at the right end of the row, not cut off', e); }
  await p.setViewportSize({ width: 1440, height: 900 }); await sleep(400);
  const tap = id => p.locator('#gc-leads-hub tr[data-gcl-id="' + id + '"] .gcl-del').click({ timeout: 4000 }).then(() => 1, () => 0);
  ok(await tap('T1'), 'a tap on the 🗑'); await sleep(400);
  const q = await ev(A, () => { const o = document.querySelector('#gcl-delq .b'), r = o && o.getBoundingClientRect(), b = document.querySelector('#gc-leads-hub tr[data-gcl-id="T1"]').getBoundingClientRect(); return o && { t: o.innerText, gap: Math.min(Math.abs(r.top - b.bottom), Math.abs(b.top - r.bottom)), w: r.width, bt: [...o.querySelectorAll('button')].map(x => x.textContent.trim()) }; });
  ok(q && /Delete this lead\?/.test(q.t) && /Oak Street Bath/.test(q.t) && q.w <= 340 && q.gap < 40, 'a small "Delete this lead?" right at the row', q);
  ok(q && q.bt.join('|') === '🗑 Delete|Keep', 'Delete / Keep', q && q.bt); ok(!A.dialogs.length, 'no browser pop-up');
  await T.shot(A, 'delete_question'); await p.locator('#gcl-delq [data-a=cancel]').click().catch(() => {}); await sleep(400);
  ok((await T.rows(A)).includes('T1'), 'Keep: the lead stays');
  await tap('T1'); await sleep(300); await p.locator('#gcl-delq [data-a=delete]').click().catch(() => {}); await sleep(600);
  ok(!(await T.rows(A)).includes('T1'), 'Delete: the row goes at once'); const u = await ev(A, () => (document.getElementById('gcl-deltoast') || {}).innerText || ''); ok(/Deleted/.test(u) && /Undo/.test(u), 'Undo shows', u); await T.shot(A, 'delete_undo');
  await p.locator('#gcl-deltoast [data-a=undo]').click().catch(() => {}); ok(await T.until(async () => (await T.rows(A)).includes('T1'), 12000), 'Undo brings the lead back');
  await tap('T3'); await sleep(300); await p.locator('#gcl-delq [data-a=delete]').click().catch(() => {});
  ok(await T.until(() => !T.cloudLead('T3'), 30000), 'without Undo: deleted for everyone'); ok(await ev(A, async () => { const f = window._gcLDEL; const l = f && f.list ? await f.list() : null; return l === null || JSON.stringify(l).indexOf('T3') >= 0; }), 'it is in Recently deleted');
  ok(await ev(A, () => window._gcPageMore.rowItems(document.querySelector('#gc-leads-hub .gclu-rm')).some(x => /Delete/.test(x.name))), 'the line in the ⋯ menu stays');
  const F = await T.comp('PHONE', T.ADMIN, { mobile: true, viewport: undefined }); await ev(F, () => { try { window._gcChooseView('desk'); } catch (e) {} }); await sleep(1200); await T.toLeads(F);
  const f = await eye(F, 'T1'); ok(f && f.shown && f.inWrap && f.end && f.h >= 34, "an admin's phone: the 🗑 at the right of each lead", f);
  ok(await ev(F, () => document.documentElement.scrollWidth <= innerWidth + 1), 'phone: no sideways scroll'); await T.shot(F, 'phone_list');
  const P = await T.comp('PM', T.PM); await T.toLeads(P); ok((await T.rows(P)).includes('T2') && await ev(P, () => !document.querySelector('#gc-leads-hub .gcl-del')), 'a PM may not delete leads (as before): no 🗑', await T.rows(P));
} catch (e) { T.crash(e); }
T.end('LEADTRASH');
