// test_PHONEFORM.mjs <build-dir> [shot-dir] — on a phone the Edit Project form's columns ran off the right edge: fields could not be read or tapped.
// An Admin, a Project Manager and the office on an iPhone (390 wide), then the same form on a small one (360): home → the job → "Open the full job page" →
// ✏️ Edit Project, by finger. Every word, box and button of the form is on the screen, nothing scrolls sideways, every box takes a tap and typing, Save is
// tapped and the job has the new values, also in the cloud. Then the other everyday forms: New job (＋ Add job and + New Project), New lead, New invoice, Add payment,
// Add expense, Schedule entry (the page and the job's tab), Change order (the job's and the page's). A computer (1440): every box stands where it stood.
// The office's job has very long names; for the Admin the phone app finishes its start late (Home must not come over the open job).
// Made-up people and jobs, offline. ONLY=admin|pm|office|desk (one of them, a comma between more). LOOK=1: only look (no typing), for a page that is not repaired.
import fs from 'fs'; import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), OUT = process.argv[3] || '', H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href);
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean), LOOK = !!process.env.LOOK, T0 = Date.now(), want = k => !ONLY.length || ONLY.includes(k);
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 900))); return !!c; };
const now = new Date().toISOString(), NW = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});try{['_helpShown','gc_help_welcomed','gc_tour_done'].forEach(k=>localStorage.setItem(k,'1'))}catch(e){}});`;
const PEOPLE = { admin: ['demo_29@example.com', 'an Admin'], pm: ['demo_548@example.com', 'a Project Manager'], office: ['office@example.com', 'the office'] };
function world(who){
  const long = who === 'office';   /* the office's job has very long names */
  H.resetCloud();
  H.cset('users', [{ id: 'u-wesley', name: 'Demo Admin', email: PEOPLE.admin[0], role: 'Admin', payType: 'owner', active: true }, { id: 'u-office', name: 'Office Demo', email: PEOPLE.office[0], role: 'Office Manager', active: true }, { id: 'u-pm', name: 'Demo PM', email: PEOPLE.pm[0], role: 'Project Manager', active: true }]);
  H.cset('projects', [{ id: 'P1', autoPO: 'A101', name: long ? 'Whole House Renovation and Second Floor Addition with Detached Garage and Outdoor Kitchen Phase Two' : 'Sample Kitchen Job', client: long ? 'Bartholomew-Montgomery Featherstonehaugh Family Revocable Living Trust' : 'Pat Sample', clientPhone: '9015550111', clientEmail: long ? 'bartholomew.montgomery.featherstonehaugh.trust@verylongexampledomainname.example.com' : 'pat@example.com', address: long ? '12345 North Germantown-Collierville Parkway Extended, Building 14, Suite 2200, Collierville, TN 38017-9999' : '11 Sample St, Memphis, TN 38104', pm: 'Demo PM', status: 'active', contract: 50000, contractSigned: true, contractStatus: 'signed', type: 'Residential Reno', sector: 'Residential', startDate: '2026-12-01', scope: 'New cabinets and counters', createdAt: now, updatedAt: now }]);
  H.cset('customers', [{ id: 'C1', name: 'Pat Sample', phone: '9015550111', email: 'pat@example.com' }]);
  H.cset('leads', [{ id: 'L1', name: 'Kim Sample', phone: '9015550112', address: '13 Sample St', stage: 'Contacted', pm: 'Demo PM', createdAt: now, updatedAt: now }]);
  H.cset('invs', [{ id: 'INV1', type: 'client', status: 'sent', pid: 'P1', po: 'A101', client: 'Pat Sample', desc: 'First draw', amt: 1200, date: now.slice(0, 10), sentDate: now.slice(0, 10), due: '2027-01-20' }]);
  H.cset('subs', [{ id: 'S1', name: 'Sample Tile LLC', trade: 'Tile', status: 'active' }]);
}
/* in the page: find a form (the box that holds the words or the button given), look at everything in it, give each box a number */
const PAGE = () => {
  const vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden', txt = e => (e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim(), F = 'input,select,textarea';
  window.__pf = {
    /* sel = a css selector, or /words/ of a heading or button inside the form; the form = the first box around it with at least min boxes to fill in */
    root(sel, min) { let e = null; if (sel[0] === '/') { const R = new RegExp(sel.slice(1), 'i'); e = [...document.querySelectorAll('b,strong,h1,h2,h3,button,div')].filter(x => vis(x) && !x.querySelector(F) && R.test(txt(x))).sort((a, b) => txt(a).length - txt(b).length)[0]; } else e = [...document.querySelectorAll(sel)].find(vis); while (e && [...e.querySelectorAll(F)].filter(vis).length < min) e = e.parentElement; return !e || e === document.body || e.id === 'root' || e.tagName === 'MAIN' ? null : e; },
    look(sel, min, W) {
      const r = this.root(sel, min); if (!r) return null; const off = [], small = [], all = [...r.querySelectorAll('*')].filter(vis); let boxes = 0;
      for (const e of all) { const own = [...e.childNodes].filter(c => c.nodeType === 3 && c.data.trim()); const q = []; if (/^(INPUT|SELECT|TEXTAREA|BUTTON|LABEL)$/.test(e.tagName)) q.push(e.getBoundingClientRect()); if (e.tagName !== 'OPTION') for (const c of own) { const g = document.createRange(); g.selectNodeContents(c); q.push(...g.getClientRects()); }
        if (q.some(b => b.width > 0 && (b.right > W + 1 || b.left < -1))) off.push(e.tagName + ' ' + (txt(e) || e.placeholder || e.value || e.type || '').slice(0, 26) + ' ' + Math.round(Math.min(...q.map(b => b.left))) + '-' + Math.round(Math.max(...q.map(b => b.right))));
        if (e.matches(F) && !/checkbox|radio|file|hidden/.test(e.type || '')) { boxes++; const w = e.getBoundingClientRect().width; if (w < 90 && !/^#/.test(e.placeholder || '')) small.push((e.placeholder || e.value || e.type) + ' ' + Math.round(w)); } }
      const side = []; for (let x = r; x && x !== document.documentElement; x = x.parentElement) { const o = getComputedStyle(x).overflowX; if (x.scrollWidth > x.clientWidth + 1 && (/auto|scroll/.test(o) || x === r) && x.clientWidth) side.push(x.tagName + '#' + x.id + ' ' + x.scrollWidth + '>' + x.clientWidth); }
      const M = r.closest('main'), wide = []; if (M && M.scrollWidth > M.clientWidth + 1) for (const e of M.querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (b.width && b.right + M.scrollLeft > W + 1) { let c = false; for (let x = e.parentElement; x && x !== M; x = x.parentElement) if (getComputedStyle(x).overflowX !== 'visible') { c = true; break; } if (!c) wide.push(e.tagName + '#' + e.id + '.' + String(e.className).slice(0, 20) + ' ' + txt(e).slice(0, 24) + ' ' + Math.round(b.left) + '-' + Math.round(b.right)); } }
      return { boxes, off, small, side, wide: wide.slice(0, 8), page: document.documentElement.scrollWidth, w: Math.round(r.getBoundingClientRect().width) };
    },
    mark(sel, min) { document.querySelectorAll('[data-pfn]').forEach(e => e.removeAttribute('data-pfn')); const r = this.root(sel, min); if (!r) return []; return [...r.querySelectorAll(F + ',button')].filter(vis).map((e, i) => { e.setAttribute('data-pfn', i); let l = e.closest('div') && e.parentElement; for (let k = 0; k < 4 && l && !l.querySelector('label'); k++) l = l.parentElement; const lb = l && l.querySelectorAll(F).length <= 6 && l.querySelector('label'); return { i, t: e.tagName, k: e.type || '', dis: !!(e.disabled || e.readOnly), l: e.tagName === 'BUTTON' ? txt(e) : lb ? txt(lb).slice(0, 40) : '', p: e.placeholder || '', v: e.value }; }); },
    at(i, sel, min) { let e = document.querySelector('[data-pfn="' + i + '"]'); if (!e && sel) { this.mark(sel, min); e = document.querySelector('[data-pfn="' + i + '"]'); } if (!e) return null; e.scrollIntoView({ block: 'center', inline: 'nearest' }); const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, h = document.elementFromPoint(x, y); return { x, y, hit: !!h && (h === e || e.contains(h) || (!!h.closest('label') && h.closest('label').contains(e))), over: h ? h.tagName + '#' + h.id + ' ' + txt(h).slice(0, 30) : 'outside the screen' }; }
  };
};
/* a slow phone: the start of the phone app that brings up Home comes late (only when the test lets it) */
const LATE = () => { window.__late = { held: true, ran: 0 }; let cur = window.setInterval;
  const outer = c => new Proxy(c, { apply(g, me, [f, ...a]) { if (typeof f !== 'function' || !/injectCSS\(\); ?buildTabs\(\); ?setTimeout/.test(String(f))) return Reflect.apply(g, me, [f, ...a]); return Reflect.apply(g, me, [function () { if (window.__late.held) return; window.__late.ran++; return f.apply(this, arguments); }, ...a]); } });
  Object.defineProperty(window, 'setInterval', { configurable: true, enumerable: true, get: () => outer(cur), set: v => { cur = v; } }); };
const errs = A => A.errs.filter(e => !/ResizeObserver|Failed to fetch|net::ERR|Load failed|AbortError|NetworkError/i.test(e));
async function boot(who, phone){
  world(who); const A = await H.computer(who, { build: BUILD, mobile: phone, viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, init: phone && who === 'admin' ? [NW, PAGE, LATE] : [NW, PAGE], deviceScaleFactor: 2 });
  A.P = A.page(); await H.signIn(A, PEOPLE[who][0], 60000); await H.waitFor(A, ph => !!(window._crm && (window._crm.projects || []).length && window._openJobDetail && window._gcInvoiceEditor && (!ph || document.querySelector('#_gcJobPick'))), phone, 90000); await H.sleep(5000);
  A.look = (f, W) => A.ev(([s, m, W]) => window.__pf.look(s, m, W), [f.s, f.m, W]);
  A.pic = nm => OUT ? A.P.screenshot({ path: path.join(OUT, 'phoneform_' + who + '_' + nm + '.png') }).catch(() => 0) : 0;
  A.click = re => A.ev(re => { const R = new RegExp(re, 'i'), b = [...document.querySelectorAll('button,a,[role=button]')].filter(e => R.test((e.innerText || '').replace(/\s+/g, ' ').trim()) && e.getClientRects().length).pop(); if (!b) return false; b.scrollIntoView({ block: 'center' }); b.click(); return true; }, re);
  /* a finger: on what is really there */
  A.tap = async re => { const h = await A.ev(re => { const R = new RegExp(re, 'i'); for (const e of [...document.querySelectorAll('button,a,[role=button],b,strong,span,div')].filter(e => e.getClientRects().length && R.test((e.innerText || '').replace(/\s+/g, ' ').trim())).sort((a, b) => a.innerText.length - b.innerText.length)) { e.scrollIntoView({ block: 'center' }); const q = e.getBoundingClientRect(), x = q.left + Math.min(q.width / 2, 60), y = q.top + q.height / 2, t = document.elementFromPoint(x, y); if (t && (e.contains(t) || t.contains(e))) return { x, y }; } return null; }, re); if (!h) return false; await A.P.touchscreen.tap(h.x, h.y); return true; };
  return A;
}
/* everything of the form on the screen, at 390 and at 360 */
async function fits(A, who, f, name){
  let good = true;
  for (const W of [390, 360]) {
    await A.P.setViewportSize({ width: W, height: W === 390 ? 844 : 740 }); await H.sleep(900); const x = await A.look(f, W); if (process.env.INFO) console.log('    ' + name + ' ' + W + ' ' + JSON.stringify(x));
    good = ok(who + ', ' + name + ', ' + W + ' wide: every word, box and button is on the screen, nothing goes sideways', !!x && x.boxes >= f.m && !x.off.length && !x.side.length && !x.small.length, x) && good;
    await A.pic(f.id + '_' + W);
  }
  await A.P.setViewportSize({ width: 390, height: 844 }); await H.sleep(500); return good;
}
/* every box takes a tap (the box itself is under the finger and gets it) */
async function taps(A, who, f, name){
  const L = await A.ev(([s, m]) => window.__pf.mark(s, m), [f.s, f.m]), miss = []; let k = 0;
  for (const b of L) { const a = await A.ev(([i, s, m]) => window.__pf.at(i, s, m), [b.i, f.s, f.m]); if (!a || !a.hit || a.x < 0 || a.x > 390) { miss.push([b.l || b.p || b.k, a]); continue; } if (b.t === 'BUTTON' || b.dis || /date|checkbox|radio|file/.test(b.k) || b.t === 'SELECT') { k++; continue; } let on = false; for (let g = 0; g < 2 && !on; g++) { const q = g ? await A.ev(([i, s, m]) => window.__pf.at(i, s, m), [b.i, f.s, f.m]) : a; if (!q) break; await A.P.touchscreen.tap(q.x, q.y); await H.sleep(g ? 400 : 120); on = await A.ev(i => { const e = document.querySelector('[data-pfn="' + i + '"]'); return !!e && document.activeElement === e; }, b.i); } if (on) k++; else miss.push([b.l || b.p || b.k, 'the tap went elsewhere']); }
  await A.ev(() => document.activeElement && document.activeElement.blur()); ok(who + ', ' + name + ': a tap on every box and button lands on it (' + k + ')', L.length > 3 && !miss.length, miss.slice(0, 8)); return L;
}
const EDIT = { id: 'edit', s: '/^Edit Project$', m: 6 };
for (const who of ['admin', 'pm', 'office']) {
  if (!want(who)) continue; const W = PEOPLE[who][1]; let A;
  try {
    A = await boot(who, true); console.log(W + ' is in after ' + Math.round((Date.now() - T0) / 1000) + ' s');
    await A.ev(() => window._gcJobDashboard('P1')); await H.sleep(3500); let o1 = await A.tap('Open the full job page'); if (!await H.waitFor(A, () => [...document.querySelectorAll('main button')].some(b => /Edit Project$/.test(b.textContent.trim()) && b.getClientRects().length), null, 12000)) { await A.ev(() => window._gcJobDashboard('P1')); await H.sleep(3500); o1 = await A.tap('Open the full job page'); } await H.waitFor(A, () => [...document.querySelectorAll('main button')].some(b => /Edit Project$/.test(b.textContent.trim()) && b.getClientRects().length), null, 15000); await H.sleep(2000);
    const open = async () => { const t = await A.tap('^\\W*Edit Project$'); return t && !!(await H.waitFor(A, () => !!window.__pf.root('/^Edit Project$', 6), null, 8000)); };
    if (who === 'admin') { await A.ev(() => { window.__late.held = false; }); const ran = await H.waitFor(A, () => window.__late.ran > 0, null, 20000); await H.sleep(3000);
      const home = await A.ev(() => !!document.querySelector('#_gcJobPick')); ok(W + ': the phone app finishes its start late, and the full job page stays in front (Home does not come over it)', !!ran && !home, { ran, home }); await A.pic('late'); await A.ev(() => { const h = document.querySelector('#_gcJobPick'); if (h) h.remove(); }); }
    ok(W + ': the job → the full job page → Edit Project opens', o1 && await open()); await H.sleep(1500);
    await A.ev(() => { const b = [...document.querySelectorAll('b')].find(x => x.textContent.trim() === 'Edit Project'); if (b) b.scrollIntoView({ block: 'start' }); });
    await fits(A, W, EDIT, 'Edit Project');
    if (!LOOK) {
      const L = await taps(A, W, EDIT, 'Edit Project'), put = { 'Name': 'Sample Kitchen Job Two', 'Client Phone': '9015550199', 'Client Email': 'pat.two@example.com', 'Address': '12 Sample St, Memphis, TN 38104', 'Start Date': '2026-12-02', 'End Date': '2027-02-10', 'Scope of Work': 'Cabinets, counters and a sink' }, done = {};
      for (const b of L) { const v = put[Object.keys(put).find(k => k.toLowerCase() === b.l.toLowerCase())]; if (!v || b.dis || b.t === 'BUTTON' || done[b.l]) continue; done[b.l] = v; const a = await A.ev(([i, s, m]) => window.__pf.at(i, s, m), [b.i, EDIT.s, EDIT.m]); await A.P.touchscreen.tap(a.x, a.y); if (b.k === 'date') await A.P.locator('[data-pfn="' + b.i + '"]').fill(v); else { await A.P.keyboard.press('End'); for (let i = 0; i < 200 && await A.ev(() => (document.activeElement.value || '').length); i++) await A.P.keyboard.press('Backspace'); await A.P.keyboard.type(v); } await H.sleep(150); }
      const had = Object.keys(done).length; ok(W + ': the boxes for the name, phone, e-mail, address, dates and scope are typed in by finger (' + had + ')', had === 7, Object.keys(done));
      await A.pic('edit_typed'); ok(W + ': Save is reached with a finger', await A.tap('^Save$')); await H.sleep(4000);
      const T = () => ['name', 'clientPhone', 'clientEmail', 'address', 'startDate', 'endDate', 'scope'], same = p => { const v = Object.values(put); return !!p && T().every((k, i) => k === 'clientPhone' ? String(p[k]).replace(/\D/g, '').slice(-10) === v[i] : p[k] === v[i]); };
      const p = await A.ev(() => window._crm.projects.find(x => x.id === 'P1')); ok(W + ': the job has the new values', same(p), p && T().map(k => p[k]));
      let c = null; for (let i = 0; i < 40; i++) { c = (H.cget('projects') || []).find(x => x && x.id === 'P1') || c; if (same(c)) break; await H.sleep(1000); } ok(W + ': and the cloud has them', same(c), c && T().map(k => c[k]));
    }
    /* the other everyday forms, each opened the way the page opens it */
    const go = async v => { await A.ev(v => { document.querySelectorAll('#_gcInvEditOv,#_gcPayOv,.gc-fs-sheet').forEach(o => o.remove()); const h = document.querySelector('#_gcJobPick'); if (h) h.remove(); const d = document.getElementById('_gcJobDash'); if (d) d.remove(); window._setView(v); }, v); await H.sleep(3500); };
    const F = [
      { id: 'jobsched', n: 'Schedule entry on the job', s: '#_qsTitle', m: 5, f: async () => A.click('^\\W*Schedule( \\(\\d+\\))?$') },
      { id: 'jobco', n: 'Change order on the job', s: '#gc-co-desc', m: 5, x: '#gc-addco-overlay', f: async () => A.ev(() => { window.gcAddCO.open('P1', 'Sample Kitchen Job', 'A101', 'Pat Sample', 'Demo PM'); return true; }) },
      { id: 'newproj', n: 'New job (+ New Project)', s: '/^Create$', m: 4, f: async () => { await go('projects'); await A.click('^\\W*All Projects$'); await H.sleep(2500); return A.click('^\\+ New Project$'); } },
      { id: 'addjob', n: 'New job (Add job)', s: '#gc-aj-name', m: 3, f: async () => { await A.ev(() => window._gcJobPicker && window._gcJobPicker()); await H.sleep(2500); return await A.ev(() => { const b = [...document.querySelectorAll('[data-a="addjob"],[data-ra-a="addjob"],[data-fh="addjob"],[data-pmf-a="addjob"]')].find(e => e.offsetWidth); if (b) b.click(); return !!b; }) || await A.click('^\\W*New job$'); }, done: async () => A.ev(() => { let x = document.getElementById('gc-aj-name'); while (x && x.parentElement !== document.body) x = x.parentElement; if (x) x.remove(); }) },
      { id: 'newlead', n: 'New lead', s: '/^Add New$', m: 6, f: async () => { await go('leads'); return A.click('^\\W*(\\+ Add|Add( a)? lead|New lead)$'); } },
      { id: 'expense', n: 'Add expense', s: '/^Add New$', m: 6, f: async () => { await go('expenses'); return A.click('^\\+ Add$'); } },
      { id: 'cos', n: 'Change order (its page)', s: '/^Add New$', m: 5, f: async () => { await go('changeorders'); return A.click('^\\+ Add$'); } },
      { id: 'sched', n: 'Schedule entry', s: '/^Add New$', m: 8, f: async () => { await go('schedule'); return A.click('^\\+ Add$'); } },
      { id: 'inv', n: 'New invoice', s: '#_ie_desc', m: 6, x: '#_gcInvEditOv', f: async () => A.ev(() => { window._gcInvoiceEditor(null, 'P1'); return true; }) },
      { id: 'pay', n: 'Add payment', s: '#_pay_total', m: 5, x: '#_gcPayOv', f: async () => A.ev(() => { window._gcRecordCustomerPayment(); return true; }) },
      { id: 'invpage', n: 'New invoice (its page)', s: '/^New Client Invoice$', m: 6, f: async () => { await go('invoices'); return A.click('^\\+ New Invoice$'); }, done: async () => A.click('^Cancel$') },
      { id: 'payrec', n: 'Add payment (its page)', s: '/Record Payment / Receipt$', m: 7, f: async () => { await go('pnl'); await A.click('^Payments \\('); await H.sleep(1200); return A.click('^\\+ Record Payment$'); } },
      { id: 'payview', n: 'Add payment (Payments)', s: '/^Record Inbound Payment$', m: 4, f: async () => { await go('payments'); return A.click('^\\+ Record Payment$'); } }
    ];
    for (const f of F) {
      if (process.env.FORM && !process.env.FORM.split(',').includes(f.id)) continue;
      let up = false; try { const c = await f.f(); up = c && await H.waitFor(A, ([s, m]) => !!window.__pf.root(s, m), [f.s, f.m], 7000); await H.sleep(800); } catch (e) { console.log('    ' + f.id + ' ' + String(e).slice(0, 160)); }
      if (!up) { console.log('NOTE ' + W + ': ' + f.n + ' does not open here on a phone (this role has no such button)'); if (process.env.INFO) { console.log('    ' + await A.ev(() => [...document.querySelectorAll('button')].filter(b => b.getClientRects().length).map(b => b.innerText.replace(/\s+/g, ' ').trim().slice(0, 24)).filter(Boolean).slice(0, 60).join(' | '))); await A.pic(f.id + '_none'); } continue; }
      f.up = 1; await A.ev(([s, m]) => { const r = window.__pf.root(s, m); r && r.scrollIntoView({ block: 'start' }); }, [f.s, f.m]); await fits(A, W, f, f.n); if (!LOOK) await taps(A, W, f, f.n);
      if (f.done) await f.done(); if (f.x) await A.ev(x => { const o = document.querySelector(x); if (o && window.gcAddCO && x === '#gc-addco-overlay') window.gcAddCO.close(); else if (o) o.remove(); }, f.x);
    }
    if (who === 'admin' && !process.env.FORM) ok(W + ': the everyday forms were all looked at', ['jobsched', 'jobco', 'newproj', 'addjob', 'newlead', 'expense', 'sched', 'inv', 'pay'].every(i => F.some(f => f.id === i && f.up)), F.filter(f => !f.up).map(f => f.id));
    ok(W + ': no page error', !errs(A).length && !A.dialogs.length, [errs(A), A.dialogs]);
  } catch (e) { ok(W + ': the run went through', false, String(e && e.stack || e).slice(0, 500)); }
  if (A) await A.close().catch(() => 0); console.log('    ' + Math.round((Date.now() - T0) / 1000) + ' s');
}
if (want('desk')) {
  let A; try {
    A = await boot('admin', false); const at = () => A.ev(() => [...document.querySelectorAll('main input,main select,main textarea,main label,main button')].filter(e => e.getClientRects().length).map(e => { const b = e.getBoundingClientRect(); return [e.tagName, Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)].join(' '); }));
    await A.ev(() => window._setView('projects')); await H.sleep(2500); await A.ev(() => window._openJobDetail(window._crm.projects.find(p => p.id === 'P1'))); await H.sleep(5000); await A.click('^\\W*Edit Project$'); await H.waitFor(A, () => !!window.__pf.root('/^Edit Project$', 6), null, 8000); await H.sleep(1500);
    const cols = await A.ev(() => { const r = window.__pf.root('/^Edit Project$', 6), g = r && [...r.querySelectorAll('div')].find(d => getComputedStyle(d).display === 'grid'); return g ? getComputedStyle(g).gridTemplateColumns.split(' ').length : 0; }); ok('a computer: Edit Project keeps its four columns', cols === 4, cols); await A.pic('desk_edit');
    const a = await at(), had = await A.ev(() => { const s = document.getElementById('gc-phoneform-css'); if (s) s.disabled = true; return !!s; }); await H.sleep(500); const b = await at(); ok('a computer: every box, label and button stands exactly where it stood', LOOK || had && a.length > 20 && a.join() === b.join(), [had, a.length, b.length]);
    ok('a computer: no page error', !errs(A).length, errs(A));
  } catch (e) { ok('a computer: the run went through', false, String(e && e.stack || e).slice(0, 500)); }
  if (A) await A.close().catch(() => 0);
}
console.log('PHONEFORM: ' + (n - bad) + '/' + n + ' in ' + Math.round((Date.now() - T0) / 1000) + ' s'); process.exit(bad ? 1 : 0);
