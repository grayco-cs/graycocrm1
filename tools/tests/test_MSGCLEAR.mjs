// test_MSGCLEAR.mjs <build-dir> [shot-dir] — patch MSGCLEAR (owner 12/17, crm.grayco-cs.com → 💬 Messages, "For you (31)": the pointer at the
// far right edge of a card — "I need to be able to clear messages by clicking a button where my pointer is." Then: "Also have a delete
// button and a clear button, both small buttons top right." and "make these pages bigger, all the way to the right" / "Whole screen").
//   Offline harness, made-up people and messages only. As the PM on a 1920 px desk:
//   - every For-you card has ✓ Clear and 🗑 Delete in its top-right corner; a click AT THAT CORNER clears / deletes the card, the count
//     and the 💬 badge go down, the thread does NOT open, an Undo toast brings it back; "Clear all" in the header (+ Undo)
//   - per person, archive only: the message stays in the job thread (for him and for another person), nothing in gc_job_messages changes;
//     the dismissal is kept per person, per message (gc_apx_decided_approvals, newest-wins per record) → a reload and another device
//     (his phone) still have it cleared; "🗑 Deleted (n)" at the bottom lists deleted ones, ↺ Restore puts them back
//   - opening a thread clears its card; a new @mention later on the same thread shows up again
//   - the page fills the screen: at 1920 and 2560 px the card reaches within 40 px of the right edge; the phone has no sideways scroll
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_MSGCLEAR.mjs <dir with index.html> [shot dir]
import { pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOT = process.argv[3] || process.env.GC_SHOT || '';
if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = H.sleep;
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const OFF = mail('u-office'), PM = mail('u-pm'), EST = mail('u-sbiffle');
const ago = h => new Date(Date.now() - h * 36e5).toISOString();
const parse = v => { if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return Array.isArray(v) ? v : []; };
const J1 = 'PRJmc1', J2 = 'PRJmc2', J3 = 'PRJmc3';
const TO_PM = [{ id: 'mcu5', e: PM, n: 'Demo PM', why: 'mention' }];
const LONG = 'Walk-through notes: ' + 'the north wall needs new flashing, the gutter on the east side is loose, and the owner wants a second price for the porch. '.repeat(6);
const MSGS = [
  { id: 'MC_A', pid: J1, authorId: 'mcu3', authorName: 'Office Demo', authorEmail: OFF, text: '@Demo PM — you are the Estimator on this one, please set the walk-through', tags: ['mcu5'], notify: TO_PM, at: ago(5) },
  { id: 'MC_B', pid: J1, authorId: 'mcu3', authorName: 'Office Demo', authorEmail: OFF, text: '@Demo PM bid coverage: two roofers still needed', tags: ['mcu5'], notify: TO_PM, at: ago(4) },
  { id: 'MC_C', pid: J2, authorId: 'mcu3', authorName: 'Office Demo', authorEmail: OFF, text: '@Demo PM the customer asked for Friday instead of Thursday', tags: ['mcu5'], notify: TO_PM, at: ago(3) },
  { id: 'MC_D', pid: J3, authorId: 'mcu3', authorName: 'Office Demo', authorEmail: OFF, text: '@Demo PM ' + LONG, tags: ['mcu5'], notify: TO_PM, at: ago(2) }];

H.resetCloud();
H.cset('users', [
  { id: 'mcu3', name: 'Office Demo', email: OFF, role: 'Office Admin', title: 'office manager', active: true },
  { id: 'mcu4', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
  { id: 'mcu5', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', [
  { id: J1, autoPO: 'J8875', name: 'Free estimate demo', client: 'Sample Owner One', address: '100 Demo St', pm: 'Demo PM', status: 'active', contractSigned: true },
  { id: J2, autoPO: 'J8876', name: 'Porch repair demo', client: 'Sample Owner Two', address: '200 Demo St', pm: 'Demo PM', status: 'active', contractSigned: true },
  { id: J3, autoPO: 'J8877', name: 'Roof walk demo', client: 'Sample Owner Three', address: '300 Demo St', pm: 'Demo PM', status: 'active', contractSigned: true }]);
H.cset('gc_job_messages', JSON.stringify(MSGS));
H.cset('gc_office_tasks', JSON.stringify([]));

const W = []; const close = async () => { for (const c of W) await c.b.close().catch(() => {}); };
const ready = c => H.waitFor(c, () => (window._crm && (window._crm.users || []).length >= 3 && (window._crm.projects || []).length >= 3 && window._gcJM && window._gcOpenJobMessages && window._gcMeUser && (window._gcMeUser() || {}).email) ? 1 : 0, null, 90000);
/* what is on screen: the For-you cards (the visual card = the wrapper when there is one), the header count, the 💬 badge */
const state = c => c.ev(() => {
  const fy = document.querySelector('#gc-rp-msg .gcjm-fy');
  const cards = [...document.querySelectorAll('#gc-rp-msg .gcjm-fyi')].map(b => b.getAttribute('data-mid'));
  const head = fy ? (fy.textContent.match(/For you \((\d+)\)/) || [])[1] : null;
  const nb = [...document.querySelectorAll('.gcjm-nb')].filter(x => /Messages/.test(x.parentElement ? x.parentElement.textContent : '')).map(x => x.textContent);
  const tb = document.querySelector('#gc-topbar [data-tb="msg"] .tb-n');
  return { cards, head: head == null ? null : +head, badge: nb.length ? +nb[0] : (tb && !tb.hidden ? +tb.textContent : 0), count: window._gcJobMsgForMeCount ? window._gcJobMsgForMeCount() : -1, thread: !!document.getElementById('_gcJobMsgOv') };
});
const cardBox = (c, mid) => c.ev(mid => { const b = document.querySelector('#gc-rp-msg .gcjm-fyi[data-mid="' + mid + '"]'); if (!b) return null; const el = b.closest('.gcjm-fyw') || b; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, right: r.right }; }, mid);
/* a click where the owner's pointer is: the button in the card's top-right corner (before the fix there is none — the same spot) */
/* pop-ups that open by themselves on sign-in (the daily digest, the help welcome) are closed first — the owner's screen had none */
const unblock = c => c.ev(() => { document.querySelectorAll('#_dailyDig,#_gcHelpWelcome,#_gcJobPick,#_gcJobDash').forEach(o => o.remove()); });
async function cornerClick(c, mid, act){
  await unblock(c);
  const r = await cardBox(c, mid); if (!r) return { err: 'no card ' + mid };
  const btn = await c.ev(([mid, act]) => { const b = document.querySelector('#gc-rp-msg .gcjm-fyi[data-mid="' + mid + '"]'); const w = b && b.closest('.gcjm-fyw'); const x = w && w.querySelector('[data-mc="' + act + '"]'); if (!x) return null; const r = x.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, label: x.textContent.trim(), title: x.title }; }, [mid, act]);
  const pt = btn || { x: r.right - (act === 'clear' ? 24 : 70), y: r.y + 20 };
  await c.page().mouse.click(pt.x, pt.y); await sleep(900);
  return { btn, inCorner: pt.x > r.right - 130 && pt.y < r.y + 46, card: r };
}
const toastUndo = c => H.waitFor(c, () => { const t = document.querySelector('.gcjm-toast [data-mc="undo"]'); return t ? t.closest('.gcjm-toast').textContent : null; }, null, 3000);
const width = c => c.ev(() => { const b = document.querySelector('#gc-rp-msg .gcjm-fyi'); const el = b && (b.closest('.gcjm-fyw') || b); const vw = document.documentElement.clientWidth; return el ? { right: Math.round(el.getBoundingClientRect().right), vw, gap: Math.round(vw - el.getBoundingClientRect().right), sw: document.documentElement.scrollWidth, chain: (() => { const o = []; for (let e = el; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e), r = e.getBoundingClientRect(); if (cs.maxWidth !== 'none' || r.right < vw - 40) o.push((e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className || '').split(' ')[0]) + ' r=' + Math.round(r.right) + ' mw=' + cs.maxWidth + ' pr=' + cs.paddingRight); } return o.slice(0, 8); })() } : null; });
const dsf = { deviceScaleFactor: 2 };
try {
  // ══════════ the PM on a wide desk ══════════
  const P = await H.computer('PM_DESK', Object.assign({ build, viewport: { width: 1920, height: 1080 } }, dsf)); W.push(P);
  await H.signIn(P, PM, 9000);
  ok(!!(await ready(P)), 'the PM is signed in on a 1920 px desk');
  await P.ev(() => window._setView && window._setView('messages'));
  let st = await H.waitFor(P, () => document.querySelectorAll('#gc-rp-msg .gcjm-fyi').length >= 4 ? 1 : 0, null, 30000);
  st = await state(P);
  ok(st.cards.length === 4 && st.head === 4 && st.badge === 4, '💬 Messages → 🔔 For you (4), the 💬 badge says 4', st);
  if (SHOT) await unblock(P), await P.page().screenshot({ path: SHOT + '/desk1920_foryou.png' });

  /* the whole screen */
  let wd = await width(P);
  ok(!!wd && wd.gap <= 40, 'at 1920 px the card reaches the right edge (within 40 px): gap ' + (wd && wd.gap) + ' px', wd);
  await P.page().setViewportSize({ width: 2560, height: 1300 }); await sleep(1500);
  const wd2 = await width(P);
  ok(!!wd2 && wd2.gap <= 40, 'at 2560 px the card reaches the right edge (within 40 px): gap ' + (wd2 && wd2.gap) + ' px', wd2);
  if (SHOT) await unblock(P), await P.page().screenshot({ path: SHOT + '/desk2560_foryou.png' });
  await P.page().setViewportSize({ width: 1920, height: 1080 }); await sleep(1200);
  const wrap = await P.ev(() => { const b = document.querySelector('#gc-rp-msg .gcjm-fyi'); const t = b && b.querySelector('span:last-child'); if (!t) return null; const cs = getComputedStyle(t); return { lines: Math.round(t.getBoundingClientRect().height / parseFloat(cs.lineHeight || 16)), w: Math.round(t.getBoundingClientRect().width), ow: cs.overflowWrap }; });
  const dCard = await cardBox(P, 'MC_D');
  ok(!!dCard && dCard.right <= 1920 && (await P.ev(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)), 'the long message wraps inside its card (no sideways scroll)', { dCard, wrap });

  /* ✓ Clear at the top-right corner of the J2 card */
  const c1 = await cornerClick(P, 'MC_C', 'clear');
  ok(!!c1.btn && c1.inCorner && /Clear/.test(c1.btn.label + c1.btn.title) && c1.btn.w >= 32 && c1.btn.h >= 32, 'a ✓ Clear button sits in the card\'s top-right corner (tap target ≥ 32 px)', c1);
  st = await state(P);
  ok(!st.thread, 'clicking it does NOT open the thread', st);
  ok(!st.cards.includes('MC_C') && st.cards.length === 3 && st.head === 3, 'the card is gone; For you (3)', st);
  ok(st.badge === 3 && st.count === 3, 'the 💬 badge goes down to 3', st);
  let tu = await toastUndo(P);
  ok(!!tu && /Cleared/i.test(tu), 'an Undo toast shows: "' + tu + '"', tu);
  if (SHOT) await unblock(P), await P.page().screenshot({ path: SHOT + '/desk1920_undo_toast.png' });
  ok(P.dialogs.length === 0, 'no alert / confirm / prompt', P.dialogs);
  await unblock(P); await P.page().locator('.gcjm-toast [data-mc="undo"]').click().catch(() => {}); await sleep(600);
  st = await state(P);
  ok(st.cards.includes('MC_C') && st.head === 4 && st.badge === 4, 'Undo brings it back (4)', st);
  await cornerClick(P, 'MC_C', 'clear'); st = await state(P);
  ok(!st.cards.includes('MC_C') && st.head === 3 && !st.thread, 'cleared again (3)', st);

  /* 🗑 Delete at the top-right corner of the J3 card */
  const d1 = await cornerClick(P, 'MC_D', 'del');
  ok(!!d1.btn && d1.inCorner && /Delete/.test(d1.btn.label + d1.btn.title) && d1.btn.w >= 32 && d1.btn.h >= 32, 'a 🗑 Delete button sits next to it in the top-right corner', d1);
  st = await state(P);
  ok(!st.thread && !st.cards.includes('MC_D') && st.head === 2 && st.badge === 2, 'Delete removes the card (2), the badge follows, the thread does not open', st);
  tu = await toastUndo(P);
  ok(!!tu && /Deleted/i.test(tu), 'an Undo toast for the delete: "' + tu + '"', tu);
  await unblock(P); await P.page().locator('.gcjm-toast [data-mc="undo"]').click().catch(() => {}); await sleep(600);
  st = await state(P);
  ok(st.cards.includes('MC_D') && st.head === 3, 'Undo brings the deleted one back (3)', st);
  await cornerClick(P, 'MC_D', 'del'); st = await state(P);
  ok(!st.cards.includes('MC_D') && st.head === 2, 'deleted again (2)', st);
  const delLink = await P.ev(() => { const a = document.querySelector('#gc-rp-msg [data-mc="deleted"]'); return a ? a.textContent.trim() : null; });
  ok(/🗑 Deleted \(1\)/.test(delLink || ''), 'the bottom of the page has "🗑 Deleted (1)"', delLink);
  if (SHOT) await unblock(P), await P.page().screenshot({ path: SHOT + '/desk1920_after_clear_delete.png' });

  /* archive only: the messages are untouched, the dismissal is per person and synced */
  await sleep(1500);
  const cm = parse(H.cget('gc_job_messages'));
  ok(MSGS.every(m => { const x = cm.find(y => y.id === m.id); return x && x.text === m.text && !x.deleted && !x.deletedBy; }), 'gc_job_messages still has all 4 messages, unchanged (nothing deleted for everyone)', cm.map(m => [m.id, m.deleted]));
  const rec = parse(H.cget('gc_apx_decided_approvals')).filter(x => /^jx:/.test(x.id));
  ok(rec.some(x => x.mid === 'MC_C' && x.st === 'clr' && x.by === PM) && rec.some(x => x.mid === 'MC_D' && x.st === 'del' && x.deletedBy === PM && x.deletedAt), 'the cloud keeps one record per person per message (clear / delete with deletedBy, deletedAt)', rec);

  /* a reload */
  await P.page().reload({ waitUntil: 'domcontentloaded' }); await ready(P); await sleep(1500);
  await P.ev(() => window._setView && window._setView('messages'));
  await H.waitFor(P, () => document.querySelectorAll('#gc-rp-msg .gcjm-fyi').length >= 1 ? 1 : 0, null, 30000); await sleep(1500);
  st = await state(P);
  ok(st.cards.length === 2 && !st.cards.includes('MC_C') && !st.cards.includes('MC_D') && st.head === 2 && st.badge === 2, 'after a reload: still cleared and deleted (2)', st);

  // ══════════ his phone (another device) ══════════
  const M = await H.computer('PM_PHONE', Object.assign({ build, mobile: true }, dsf)); W.push(M);
  await H.signIn(M, PM, 9000); await ready(M);
  await M.ev(() => window._setView && window._setView('messages'));
  await H.waitFor(M, () => document.querySelectorAll('#gc-rp-msg .gcjm-fyi').length >= 1 ? 1 : 0, null, 30000); await sleep(2500);
  let ms = await state(M);
  ok(ms.cards.length === 2 && !ms.cards.includes('MC_C') && !ms.cards.includes('MC_D'), 'his phone: the same 2 (cleared on the desk = cleared on the phone)', ms);
  const ph = await M.ev(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  ok(ph.sw <= ph.cw + 1, 'phone: no sideways scroll on Messages (' + ph.sw + ' ≤ ' + ph.cw + ')', ph);
  const pb = await M.ev(() => [...document.querySelectorAll('#gc-rp-msg .gcjm-fyw [data-mc]')].map(b => { const r = b.getBoundingClientRect(); return [b.getAttribute('data-mc'), Math.round(r.width), Math.round(r.height)]; }));
  ok(pb.length >= 4 && pb.every(x => x[1] >= 36 && x[2] >= 36), 'phone: the Clear / Delete tap targets are ≥ 36 px', pb);
  if (SHOT) { await M.ev(() => { const f = document.querySelector('#gc-rp-msg .gcjm-fy'); if (f) f.scrollIntoView({ block: 'start' }); }); await sleep(300); await unblock(M), await M.page().screenshot({ path: SHOT + '/phone_foryou.png' }); }
  if (pb.length) {
    await cornerClick(M, ms.cards[0], 'clear'); await toastUndo(M);
    if (SHOT) await unblock(M), await M.page().screenshot({ path: SHOT + '/phone_undo_toast.png' });
    await unblock(M);
    const ub = await M.ev(() => { const b = document.querySelector('.gcjm-toast [data-mc="undo"]'); if (!b) return null; const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return { x, y, w: r.width, h: r.height, onTop: top === b, top: top ? (top.id || top.className || top.tagName) : '' }; });
    if (ub) await M.page().touchscreen.tap(ub.x, ub.y); await sleep(900);
    ok(!!ub && ub.onTop && ub.h >= 36, 'phone: the Undo button is on top and ≥ 36 px tall', ub);
    ms = await state(M); ok(ms.cards.length === 2 && !ms.thread, 'phone: a tap on ✓ Clear + Undo works too', ms);
  } else ok(false, 'phone: a tap on ✓ Clear + Undo works too');

  const mErrs = M.errs.slice(), mDialogs = M.dialogs.slice(); await M.close().catch(() => {});   /* the phone is done (fewer browsers at once) */
  /* 🗑 Deleted (1) → ↺ Restore */
  await unblock(P); await P.page().locator('#gc-rp-msg [data-mc="deleted"]').click().catch(() => {}); await sleep(500);
  const dl = await P.ev(() => [...document.querySelectorAll('#gc-rp-msg [data-mc-del-row]')].map(r => ({ mid: r.getAttribute('data-mc-del-row'), t: r.textContent.replace(/\s+/g, ' ').slice(0, 100) })));
  ok(dl.length === 1 && dl[0].mid === 'MC_D' && /Roof walk demo|J8877/.test(dl[0].t), 'Deleted lists the deleted message', dl);
  if (SHOT) await unblock(P), await P.page().screenshot({ path: SHOT + '/desk1920_deleted_list.png' });
  await unblock(P); await P.page().locator('#gc-rp-msg [data-mc="restore"]').first().click().catch(() => {}); await sleep(700);
  st = await state(P);
  ok(st.cards.includes('MC_D') && st.head === 3 && !st.thread, '↺ Restore puts it back in For you (3)', st);

  /* Clear all */
  await unblock(P); await P.page().locator('#gc-rp-msg [data-mc="clearall"]').click().catch(() => {}); await sleep(600);
  await H.waitFor(P, () => { const tb = document.querySelector('#gc-topbar [data-tb="msg"] .tb-n'); return !document.querySelector('.gcjm-nb') && (!tb || tb.hidden) ? 1 : 0; }, null, 4000);
  st = await state(P);
  ok(st.cards.length === 0 && !st.badge && st.count === 0 && !st.thread, 'Clear all empties For you, the badge goes away', st);
  tu = await toastUndo(P);
  ok(!!tu && /3/.test(tu), 'Clear all has an Undo toast: "' + tu + '"', tu);
  await unblock(P); await P.page().locator('.gcjm-toast [data-mc="undo"]').click().catch(() => {}); await sleep(600);
  st = await state(P); ok(st.cards.length === 3 && st.head === 3, 'Undo brings all 3 back', st);
  await unblock(P); await P.page().locator('#gc-rp-msg [data-mc="clearall"]').click().catch(() => {}); await sleep(600);
  await H.waitFor(P, () => { const tb = document.querySelector('#gc-topbar [data-tb="msg"] .tb-n'); return !document.querySelector('.gcjm-nb') && (!tb || tb.hidden) ? 1 : 0; }, null, 4000);
  st = await state(P); ok(st.cards.length === 0 && !st.badge, 'Clear all again (0)', st);

  /* the message is still in the job thread — for him, and for someone else */
  await P.ev(id => window._gcOpenJobMessages(id), J2);
  let th = await H.waitFor(P, () => { const t = document.querySelector('#_jmThread'); return t && /Friday instead of Thursday/.test(t.innerText) ? t.innerText : null; }, null, 10000);
  ok(!!th, 'the cleared message is still in the J2 thread for him', th);
  const tw = await P.ev(() => { const o = document.querySelector('#_gcJobMsgOv > div'); return o ? Math.round(o.getBoundingClientRect().width) : 0; });
  ok(tw >= 1920 - 2 * 40, 'the thread view uses the screen width too (' + tw + ' px)', tw);
  if (SHOT) await unblock(P), await P.page().screenshot({ path: SHOT + '/desk1920_thread.png' });
  await P.ev(() => { const x = document.getElementById('_jmX'); if (x) x.click(); else { const o = document.getElementById('_gcJobMsgOv'); if (o) o.remove(); } });

  const O = await H.computer('OFFICE', { build }); W.push(O);
  await H.signIn(O, OFF, 9000); await ready(O);
  await O.ev(id => window._gcOpenJobMessages(id), J3);
  th = await H.waitFor(O, () => { const t = document.querySelector('#_jmThread'); return t && /Walk-through notes/.test(t.innerText) ? t.innerText : null; }, null, 10000);
  ok(!!th, 'the message the PM deleted is still in the J3 thread for the office', (th || '').slice(0, 120));
  /* a new @mention on the J2 thread (the one he cleared) */
  await O.ev(() => { const o = document.getElementById('_gcJobMsgOv'); if (o) o.remove(); });
  await O.ev(id => window._gcOpenJobMessages(id), J2);
  await H.waitFor(O, () => document.querySelector('#_jmText') ? 1 : 0, null, 10000); await sleep(1500);
  await O.ev(() => { const t = document.querySelector('#_jmText'); t.value = '@Demo PM one more thing: bring the color samples'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  await unblock(O); await O.page().locator('#_jmSend').click();
  const nm = await H.waitFor(O, () => { const l = JSON.parse(localStorage.getItem('gc_job_messages') || '[]'); return l.find(m => /color samples/.test(m.text || '') && (m.notify || []).length) || null; }, null, 15000);
  ok(!!nm && (nm.notify || []).some(x => x.n === 'Demo PM' && x.why === 'mention'), 'the office @mentions him again on J2', nm || await O.ev(() => ({ all: JSON.parse(localStorage.getItem('gc_job_messages') || '[]').filter(m => /color/.test(m.text || '')), box: (document.querySelector('#_jmText') || {}).value, ov: !!document.getElementById('_gcJobMsgOv'), me: (window._gcMeUser() || {}).name })));
  await P.page().reload({ waitUntil: 'domcontentloaded' }); await ready(P);
  await P.ev(() => window._setView && window._setView('messages'));
  const back = await H.waitFor(P, id => { const b = document.querySelector('#gc-rp-msg .gcjm-fyi[data-mid="' + id + '"]'); return b ? 1 : 0; }, nm && nm.id, 70000);
  st = await state(P);
  ok(!!back && st.cards.length === 1 && st.head === 1 && st.badge === 1, 'the new mention shows up in For you (1); the cleared ones stay cleared', st);

  /* opening a thread clears its card */
  if (back) {
    await unblock(P); const r = await cardBox(P, nm.id);
    await P.page().mouse.click(r.x + 60, r.y + r.h / 2); await sleep(1500);
    ok(await P.ev(() => !!document.getElementById('_gcJobMsgOv')), 'a click on the card itself still opens the thread');
    await P.ev(() => { const x = document.getElementById('_jmX'); if (x) x.click(); }); await sleep(1800);
    st = await state(P);
    ok(st.cards.length === 0 && !st.badge, 'opening the thread cleared its card', st);
  }

  const errs = [P, O].flatMap(c => c.errs).concat(mErrs).filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::/.test(e));
  ok(errs.length === 0, 'no page errors', errs.slice(0, 5));
  ok([P, O].every(c => !c.dialogs.length) && !mDialogs.length, 'no dialogs anywhere', [P.dialogs, O.dialogs, mDialogs]);
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
finally { await close(); }
console.log('\nMSGCLEAR: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
