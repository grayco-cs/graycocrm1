// test_JOBFOLD.mjs [build = .] [picture folder] — owner 12/28: "These should be buttons I can open up, it's a lot to take in right there, there is no accounts payable
// for residential that is only commercial or multi family". Does what he did: opens a homeowner job, a private commercial job, a school job and an apartment job.
//   PART=admin  the job page: all closed the first time, a short status and what needs a person on each row, every box opens by a tap and holds every button it held
//               before (JF_BASE = a file this test wrote on the page before the change: JF_SAVE=file), stays open next time, a jump opens it, typed text stays, late cards never flash
//   PART=edit   Edit Project: the everyday fields in view, the rest closed; every field still there; saved closed = the same record; no accounts payable for a homeowner
//   PART=roles  office, PM, Assistant PM, superintendent     PART=phone  the same page on an iPhone-size screen
// Made-up people, companies, jobs and amounts only; nothing leaves the machine.
import fs from 'fs'; import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), OUT = process.argv[3] || '', PART = process.env.PART || 'all';
if (OUT) { fs.mkdirSync(OUT, { recursive: true }); process.env.GC_SCALE = '2'; }
const H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href), { sleep, waitFor } = H;
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 1500))); };
const SAVE = process.env.JF_SAVE || '', BASE = process.env.JF_BASE && fs.existsSync(process.env.JF_BASE) ? JSON.parse(fs.readFileSync(process.env.JF_BASE, 'utf8')) : {}, NOW = {};
const rec = (k, v) => { NOW[k] = v; if (SAVE) { const o = fs.existsSync(SAVE) ? JSON.parse(fs.readFileSync(SAVE, 'utf8')) : {}; o[k] = v; fs.writeFileSync(SAVE, JSON.stringify(o, null, 1)); } return v; };
const has = p => PART === 'all' || PART.split(',').includes(p), iso = d => new Date(Date.now() + d * 864e5).toISOString();

const WHO = { admin: ['olive.jf@example.test', 'Olive Owner', 'Admin', 'admin'], office: ['omar.jf@example.test', 'Omar Office', 'Office', 'office'], pm: ['pat.jf@example.test', 'Pat Pm', 'Project Manager', 'staff', 'pm'], apm: ['amy.jf@example.test', 'Amy Apm', 'Assistant PM', 'staff', 'apm'], super: ['sam.jf@example.test', 'Sam Super', 'Superintendent', 'staff', 'super'] };
const JOBS = ['PH', 'PC', 'PS', 'PA'], NAME = { PH: 'the homeowner job', PC: 'the private commercial job', PS: 'the school job', PA: 'the apartment job' };
function world(){
  H.resetCloud(); for (const k in WHO) { const w = WHO[k]; H.ACCOUNTS[w[0]] = { id: 'u-' + k, name: w[1], role: w[3] }; if (w[4]) H.SS.staff[w[0]] = { profile: w[4] }; }
  H.cset('users', Object.keys(WHO).map(k => Object.assign({ id: 'u-' + k, name: WHO[k][1], email: WHO[k][0], role: WHO[k][2], active: true, payType: k === 'admin' ? 'owner' : 'salary' }, k === 'apm' ? { assistsPm: 'Pat Pm' } : {})));
  const P = (id, name, client, o) => Object.assign({ id, name, client, autoPO: 'D' + id, address: '1 Demo Rd, Bartlett TN', pm: 'Pat Pm', assistantPm: 'Amy Apm', apm: 'Amy Apm', superintendent: 'Sam Super', status: 'active', contract: 12000, contractSigned: true, contractStatus: 'signed', startDate: '2026-12-01', endDate: '2027-03-01', drawSchedule: '50/50',
    scope: 'Demo scope: two rooms, paint and floors.', type: 'Commercial TI', sector: 'Commercial', source: 'grayco', createdAt: iso(-3), updatedAt: iso(-2) }, o);
  H.cset('projects', [P('PH', 'Demo Kitchen', 'Sample Homeowner', { type: 'Kitchen', sector: 'Residential', customerId: 'CH', portalUrl: 'https://portal.example.test/#demo-ph' }), P('PC', 'Demo Cafe Build-out', 'Demo Cafe LLC', { customerId: 'CC', clientEmail: 'cafe@example.test' }),
    P('PS', 'Classroom Floors', 'Demo County Schools', { clientEmail: 'school@example.test' }), P('PA', 'Demo Flats Building 4', 'Demo Flats', { type: 'Whole-Home Reno', sector: 'Multi-Family', clientEmail: 'flats@example.test' }), P('PN', 'Demo Bath', 'New Homeowner', { type: 'Bath', sector: 'Residential', clientEmail: 'newhome@example.test' })]);
  H.cset('customers', [{ id: 'CH', name: 'Sample Homeowner', type: 'homeowner', email: 'home@example.test', phone: '', gcInfo: { billingEmail: 'bills.home@example.test', apEmails: [{ email: 'bills.home@example.test', name: 'Bills' }] }, updatedAt: iso(-3) },
    { id: 'CC', name: 'Demo Cafe LLC', type: 'commercial', email: 'cafe@example.test', phone: '', gcInfo: { billingEmail: 'ap.cafe@example.test', apEmails: [{ email: 'ap.cafe@example.test', name: 'AP' }] }, updatedAt: iso(-3) }]);
  H.cset('subs', [{ id: 'S1', name: 'Demo Tile Co', company: 'Demo Tile Co', trade: 'Tile', isSub: true, email: 'tile@example.test', active: true, assignedJobs: ['PC'], projects: ['PC'] }]);
  ['invs', 'expenses', 'schedule', 'leads', 'vendors', 'punch', 'projectDocs', 'estimates'].forEach(k => H.cset(k, []));
  H.onFn('davis-bacon', ({ body }) => { const b = typeof body === 'string' ? JSON.parse(body || '{}') : body || {}; return b.op === 'state' && (!b.pid || b.pid === 'PS') ? { ok: true, admin: true, today: '2026-12-28', jobs: [{ pid: 'PS', name: 'Classroom Floors', why: 'the customer is public (demo county schools)', first: '', needs: ['wage determination no.'], subs: [], packets: [], files: [], weeks: {} }] } : b.op === 'holds' ? { ok: true, holds: {}, today: '2026-12-28' } : { ok: true, on: false }; });
}
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const SEEN = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} };
async function start(who, o){
  const A = await H.computer('JF' + who, Object.assign({ build: BUILD, init: [NOWRONG, SEEN] }, o || {})); await H.signIn(A, WHO[who][0], 60000);
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 5 && window._openJobDetail && window._gcAcctMail && document.querySelector('main'), null, 120000); await sleep(4000); return A;
}
async function open(A, id){
  await A.ev(() => { document.querySelectorAll('[data-gc-day-x]').forEach(b => b.click()); if (window._setView) window._setView('projects'); }); await sleep(900);
  await A.ev(i => window._openJobDetail(window._crm.projects.find(x => x && x.id === i)), id);
  await waitFor(A, () => [...document.querySelectorAll('main button')].some(b => /←\s*All Projects/.test(b.textContent)) && document.getElementById('gc-job-widgets'), null, 45000);
  await waitFor(A, () => document.querySelectorAll('#gc-jp2-portals .gcjp2-half>*').length > 3, null, 12000); await sleep(4500);
}
/* what can be seen and pressed in a box: "button Post", "input another e-mail" … */
const seen = (A, sel) => A.ev(sel => { const r = sel === 'EDIT' ? [...document.querySelectorAll('main b')].find(x => x.textContent === 'Edit Project').parentElement : document.querySelector(sel); if (!r) return []; const T = e => (e || '').replace(/\s+/g, ' ').trim().slice(0, 60), out = [];
  r.querySelectorAll('button,input,select,textarea,a[href],summary').forEach(e => { if (!e.getClientRects().length || e.closest('.gcf-row')) return; const l = e.closest('label') || (e.previousElementSibling && /LABEL|SPAN|DIV/.test(e.previousElementSibling.tagName) ? e.previousElementSibling : null);
    out.push(e.tagName.toLowerCase() + ' ' + (e.tagName === 'BUTTON' || e.tagName === 'A' || e.tagName === 'SUMMARY' ? T(e.textContent) || T(e.getAttribute('aria-label') || e.title) : T(e.getAttribute('data-db') || e.placeholder || (l && l.textContent) || (e.parentElement && e.parentElement.textContent) || e.type))); }); return out.sort(); }, sel);
/* how much there is to take in: every line of text and every control on the screen in the box */
const load = A => A.ev(() => { const r = document.getElementById('gc-job-widgets'); let k = 0; r.querySelectorAll('*').forEach(e => { if (e.getClientRects().length && (/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(e.tagName) || [...e.childNodes].some(c => c.nodeType === 3 && c.nodeValue.trim()))) k++; }); const p = document.getElementById('gc-jp2-portals'), b = document.querySelector('#gc-job-widgets>.gcja-bar'); return { n: k, h: Math.round((p ? p.getBoundingClientRect().height : 0)), text: ((p && p.innerText || '') + ' ' + (b && b.innerText || '')).replace(/\s+/g, ' ').trim() }; });
const rows = (A, sel) => A.ev(sel => Object.fromEntries([...document.querySelectorAll((sel || '#gc-job-widgets') + ' .gcf-row')].filter(b => b.getClientRects().length).map(b => [b.getAttribute('data-gcf-k'), { on: b.getAttribute('aria-expanded'), t: b.innerText.replace(/\s+/g, ' ').trim(), nd: (b.querySelector('.gcf-nd') || {}).textContent || '', h: Math.round(b.getBoundingClientRect().height), amber: b.querySelector('.gcf-nd') ? getComputedStyle(b.querySelector('.gcf-nd')).color : '' }])), sel || '');
const tap = async (A, k) => { const l = A.page().locator('.gcf-row[data-gcf-k="' + k + '"]').first(); await l.scrollIntoViewIfNeeded(); await l.click(); await sleep(250); };
const all = async (A, on, sel) => { const R = await rows(A, sel); for (const k in R) if (R[k].on !== String(on)) await tap(A, k); return Object.keys(R); };
const missing = (was, is) => { const l = is.slice(); return was.filter(x => { const i = l.indexOf(x); if (i < 0) return true; l.splice(i, 1); return false; }); };
const pic = async (A, f, top) => { if (!OUT) return; await A.ev(t => { const e = t === 'EDIT' ? [...document.querySelectorAll('main b')].find(x => x.textContent === 'Edit Project') : document.querySelector(t); if (e) e.scrollIntoView({ block: 'start' }); }, top || '#gc-job-widgets'); await sleep(500); await A.page().screenshot({ path: path.join(OUT, f + '.png') }).catch(() => 0); };
const errs = A => A.errs.filter(e => !/ResizeObserver|Failed to fetch|net::ERR|Load failed|AbortError/i.test(e));
const OLD = !/gc-patch-jobfold/.test(fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8').slice(-400000)), AP = /accounts?[ -]payable/i;

if (has('admin')) {
  world(); const A = await start('admin');
  for (const id of JOBS) {
    await open(A, id); const L = await load(A), R = await rows(A), who = NAME[id]; await pic(A, (OLD ? 'before' : 'after') + '_job_' + id);
    if (OLD) { rec('load_' + id, L); rec('box_' + id, await seen(A, '#gc-job-widgets')); }
    ok(who + ': no accounts payable words on the job page' + (id === 'PH' ? '' : ' (none there before either)'), !AP.test(await A.ev(() => document.querySelector('main').innerText)));
    ok(who + ': the boxes are closed rows with a name and a status', ['cust', 'sub', 'sched', 'auto'].concat(id === 'PS' ? 'davis' : []).every(k => R[k] && R[k].on === 'false' && R[k].h >= 44) && !(id !== 'PS' && R.davis), R);
    if (OLD) continue;
    ok(who + ': "Customer portal: not invited yet", "Sub portal: 0 subs", "Schedule: Strict dates", "Automations: N on"', /Customer portal.*not invited yet/.test(R.cust.t) && /Sub portal.*\d+ subs?/.test(R.sub.t) && /Schedule.*(Strict|Relaxed) dates/.test(R.sched.t) && /Automations.*\d+ on/.test(R.auto.t), R);
    if (id === 'PS') ok(who + ': the closed Davis-Bacon row says in amber what is missing', /needs wage determination no/.test(R.davis.nd) && R.davis.amber === 'rgb(146, 64, 14)', R.davis);
    if (BASE['load_' + id]) ok(who + ': far less to take in (' + BASE['load_' + id].n + ' things before, ' + L.n + ' now)', L.n < BASE['load_' + id].n * .6, [BASE['load_' + id].n, L.n]);
    const K = await all(A, true), B = await seen(A, '#gc-job-widgets'); rec('box_' + id, B);
    if (BASE['box_' + id]) ok(who + ': with every row open, every button and field of before is there (' + BASE['box_' + id].length + ')', !missing(BASE['box_' + id], B).length && B.length >= BASE['box_' + id].length, missing(BASE['box_' + id], B));
    else ok(who + ': an open row shows its buttons', B.some(x => /Post/.test(x)) && B.some(x => /Subs & portal messages/.test(x)) && B.some(x => /Strict dates/.test(x)) && B.includes('button Change'), B);
    if (id === 'PC') await pic(A, 'after_job_PC_open');
    await all(A, false); const R2 = await rows(A); ok(who + ': a second tap closes each one', K.every(k => R2[k] && R2[k].on === 'false') && (await load(A)).n <= L.n + 2, R2);
  }
  if (!OLD) {
    /* what was opened stays open: another job, and the next time */
    await tap(A, 'sub'); await open(A, 'PC'); let R = await rows(A); ok('what he opened stays open on the next job, the rest is closed', R.sub.on === 'true' && R.cust.on === 'false' && R.auto.on === 'false', R);
    await A.page().reload(); await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 5 && window._openJobDetail && window._gcAcctMail && document.querySelector('main'), null, 90000); await sleep(3000); await open(A, 'PC'); R = await rows(A);
    ok('and after the page is loaded again', R.sub.on === 'true' && R.cust.on === 'false', R); await tap(A, 'sub');
    /* a jump to something inside a closed row */
    const J = await A.ev(async () => { const vis = e => !!e && e.getClientRects().length > 0, W = ms => new Promise(r => setTimeout(r, ms)), c = document.querySelector('.gcq-card [data-q="post"]'), was = vis(c); c.scrollIntoView({ block: 'center' }); await W(300); const r = c.getBoundingClientRect(); return { was, now: vis(c), on: r.top >= 0 && r.bottom <= innerHeight, ls: Object.keys(localStorage).filter(k => /^gc_jobfold/.test(k)).map(k => localStorage.getItem(k)).join() }; });
    ok('a link that jumps to a button in a closed row opens the row and brings it into view (and is not kept as "opened by him")', !J.was && J.now && J.on && !/cust/.test(J.ls), J);
    /* typed text stays when it closes, and when the card is drawn again */
    const T = await A.ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), h = document.querySelector('[data-jp2-half="cust"]'), i = document.createElement('input'); i.id = 'jf-typed'; h.querySelector('.gcq-card').appendChild(i); i.focus(); i.value = 'half a sentence'; const y0 = h.getBoundingClientRect().top; document.querySelector('.gcsy').firstChild.textContent += ' '; await W(400); const f = document.activeElement === i, y1 = h.getBoundingClientRect().top;
      const b = document.querySelector('.gcf-row[data-gcf-k="cust"]'); b.click(); await W(200); const shut = !i.getClientRects().length; b.click(); await W(200); const v = i.value; i.remove(); b.click(); return { f, jump: Math.abs(y1 - y0), shut, v }; });
    ok('typing is not disturbed by a redraw, and typed text is there after closing and opening', T.f && T.jump < 2 && T.shut && T.v === 'half a sentence', T);
    /* a card drawn late never flashes */
    const F = await A.ev(async () => { const s = document.querySelector('.gcsy'), p = s.parentNode, nx = s.nextSibling; s.remove(); await Promise.resolve(); await new Promise(r => requestAnimationFrame(r)); const gone = !document.querySelector('.gcf-row[data-gcf-k="sched"]'); p.insertBefore(s, nx && nx.parentNode === p ? nx : null); await Promise.resolve(); const at = s.getClientRects().length; await new Promise(r => requestAnimationFrame(r)); return { gone, at, after: s.getClientRects().length, row: !!document.querySelector('.gcf-row[data-gcf-k="sched"]') }; });
    ok('a card that comes late does not flash open: its row is there at once', F.gone && F.at === 0 && F.after === 0 && F.row, F);
    /* its own window from a closed row's button still works; Automations: Change opens inside */
    await tap(A, 'auto'); await A.page().locator('#gc-job-widgets>.gcja-bar button').click(); await sleep(500); const U = await A.ev(() => { const e = document.getElementById('gc-jp2-auto'); return !!e && e.getClientRects().length > 0; }); await tap(A, 'auto');
    const U2 = await A.ev(() => [document.getElementById('gc-jp2-auto'), document.querySelector('#gc-job-widgets>.gcja-bar')].map(e => !!e && e.getClientRects().length > 0)); ok('Automations: Change opens the switches inside; closing the row closes both', U && !U2[0] && !U2[1], [U, U2]);
    const st = await A.ev(async () => { let k = 0; const o = new (window.__GC_NATIVE_MO__ || MutationObserver)(m => { k += m.length; }); document.querySelectorAll('#gc-job-widgets .gcf-row,#gc-job-widgets .gcjp2-half').forEach(e => o.observe(e, { childList: true, subtree: true, characterData: true })); await new Promise(r => setTimeout(r, 5000)); o.disconnect(); return k; }); ok('the rows are not redrawn while nothing changes', st < 30, st);
  }
  ok('no page error', !errs(A).length, errs(A)); await A.close();
}

const FORM = async (A, id) => { await open(A, id); await A.ev(() => [...document.querySelectorAll('main button')].find(b => /Edit Project/.test(b.textContent)).click()); await waitFor(A, () => [...document.querySelectorAll('main b')].some(x => x.textContent === 'Edit Project'), null, 15000); await sleep(1500); };
const formText = A => A.ev(() => [...document.querySelectorAll('main b')].find(x => x.textContent === 'Edit Project').parentElement.innerText.replace(/\s+/g, ' '));
const STAMP = /^(updatedAt|savedAt|updatedBy|_.*|modifiedAt|lastEdited.*|syncedAt)$/;
if (has('edit')) {
  world(); const A = await start('admin'), F0 = H.cget('projects').reduce((o, p) => (o[p.id] = p, o), {});
  for (const id of JOBS.concat('PN')) {
    await FORM(A, id); const who = NAME[id] || 'a homeowner with no customer record', R = await rows(A, 'main'), S = await seen(A, 'EDIT'), t = await formText(A); await pic(A, (OLD ? 'before' : 'after') + '_edit_' + id, 'EDIT');
    if (OLD) rec('edit_' + id, S);
    const home = id === 'PH' || id === 'PN';
    if (home) ok(who + ', Edit Project: no accounts payable anywhere', !AP.test(t), (t.match(/.{40}accounts? payable.{40}/gi) || []));
    ok(who + ', Edit Project: the other groups are closed rows', ['ed-mail', 'ed-gcout', 'ed-more', 'ed-scope'].concat(id === 'PS' ? 'ed-davis' : []).every(k => R[k] && R[k].on === 'false') && !(id !== 'PS' && R['ed-davis']), R);
    if (!OLD) {
      ok(who + ', Edit Project: name, client, phone, e-mail, type, property, status, address, PM, contract, PO and dates stay in view', ['Name', 'Client', 'Client Phone', 'Client Email', 'Type', 'Property', 'Status', 'Address', 'PM', 'Contract $', 'Auto PO #', 'Start Date', 'End Date'].every(l => new RegExp('(^| )' + l.replace(/[$]/g, '\\$') + '( |$)', 'i').test(t)), t.slice(0, 900));
      if (id === 'PS') ok(who + ', Edit Project: the closed Davis-Bacon row says what it needs', /needs .*wage determination/i.test(R['ed-davis'].nd), R['ed-davis']);
      await all(A, true, 'main .gcf-ed'); const S2 = await seen(A, 'EDIT'), t2 = await formText(A), was = (BASE['edit_' + id] || []).filter(x => !(home && /accounts payable/i.test(x))); if (id === 'PC' || id === 'PH') await pic(A, 'after_edit_' + id + '_open', 'EDIT');
      if (was.length) ok(who + ', Edit Project: every field and button of before is there with the rows open (' + was.length + ')', !missing(was, S2).length, missing(was, S2));
      if (home) ok(who + ', Edit Project open: still no accounts payable' + (id === 'PH' ? '; the kept address is one more e-mail of the client, invoices go where they went' : ''), !AP.test(t2) && (id !== 'PH' || /Client e-mails: home@example\.test ?bills\.home@example\.test/.test(t2) && /TO bills\.home@example\.test/.test(t2)), t2.slice(0, 1200));
      else ok(who + ', Edit Project open: accounts payable as today', AP.test(t2), t2.slice(0, 900));
      await all(A, false, 'main .gcf-ed');
    }
    /* saved with everything closed: the same record */
    if (id !== 'PN') { await A.ev(() => { const f = [...document.querySelectorAll('main b')].find(x => x.textContent === 'Edit Project').parentElement; [...f.querySelectorAll('button')].filter(b => b.textContent.trim() === 'Save' && b.getClientRects().length).pop().click(); }); await sleep(3500);
      const q = (H.cget('projects') || []).find(p => p.id === id) || {}, live = await A.ev(i => window._crm.projects.find(p => p.id === i), id), keys = o => Object.keys(o).filter(k => !STAMP.test(k)), dif = (a, b) => [...new Set(keys(a).concat(keys(b)))].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
      const rc = Object.fromEntries(keys(live).map(k => [k, live[k]])); rec('saved_' + id, rc);
      ok(who + ': saved with the rows closed, no field of the job is lost or changed', !dif(F0[id], live).filter(k => k in F0[id] || BASE['saved_' + id] && !(k in BASE['saved_' + id])).length, dif(F0[id], live).map(k => [k, F0[id][k], live[k]]));
      if (BASE['saved_' + id]) { const d = dif(BASE['saved_' + id], rc).filter(k => !/At$/.test(k)); ok(who + ': field by field the same record the page saved before this change (' + Object.keys(rc).length + ' fields)', !d.length, d.map(k => [k, BASE['saved_' + id][k], rc[k]])); }
    } else if (!OLD) {
      await all(A, true, 'main .gcf-ed'); await A.page().locator('[data-gc-amedit]').click(); await sleep(600); const w = await A.ev(() => document.getElementById('_gcAmOv').innerText); ok(who + ': the small e-mail window has client e-mails only', /Client e-mails/i.test(w) && !AP.test(w), w); await A.page().locator('#_gcAmOv [data-am="close"]').first().click();
      /* typed in an open group, closed, opened: still there */
      await A.page().locator('[data-gc-amjobnew]').fill('half@typed'); await tap(A, 'ed-mail'); await tap(A, 'ed-mail'); ok(who + ': a half typed e-mail is still there after closing and opening', await A.page().locator('[data-gc-amjobnew]').inputValue() === 'half@typed'); await all(A, false, 'main .gcf-ed');
      const j = await A.ev(async () => { const i = document.querySelector('[data-jp2-gcout]'); const was = i.getClientRects().length; i.focus(); await new Promise(r => setTimeout(r, 200)); return { was, now: i.getClientRects().length, f: document.activeElement === i }; }); ok(who + ': a jump to a field in a closed group opens it and lands in the field', !j.was && j.now && j.f, j);
    }
  }
  /* the customer's own card */
  const C = await A.ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), out = {}; for (const c of ['CH', 'CC']) { const o = window._gcAMOpenCust(window._crm.customers.find(x => x.id === c)); await W(200); out[c] = o.innerText.replace(/\s+/g, ' ') + ' ' + [...o.querySelectorAll('input')].map(i => i.value).join(' '); o.remove(); } return out; });
  ok('a homeowner\'s e-mail window: no accounts payable, the kept address is in the client list', OLD ? AP.test(C.CH) : !AP.test(C.CH) && /bills\.home@example\.test/.test(C.CH), C.CH); ok('a company\'s e-mail window: accounts payable as today', AP.test(C.CC) && /ap\.cafe@example\.test/.test(C.CC), C.CC);
  ok('no page error', !errs(A).length, errs(A)); await A.close();
}

if (has('roles')) for (const who of (process.env.ONLY || 'office,pm,apm,super').split(',')) {
  world(); const A = await start(who), role = WHO[who][2];
  for (const id of who === 'office' || who === 'pm' ? ['PH', 'PS'] : ['PC']) {
    await open(A, id); const R = await rows(A), k = 'role_' + who + '_' + id; await pic(A, (OLD ? 'before_' : 'after_') + who + '_' + id); const V = () => A.ev(() => document.querySelector('main').innerText);
    if (OLD) { rec(k, await seen(A, '#gc-job-widgets')); rec(k + '_t', (await load(A)).text); continue; }
    ok(role + ', ' + NAME[id] + ': the boxes he has are closed rows', (who === 'office' || who === 'pm' ? ['cust', 'sub', 'auto'] : []).every(x => R[x]) && Object.values(R).every(x => x.on === 'false'), R);
    if (who === 'apm' || who === 'super') ok(role + ': no money and no customer portal, as today', !R.cust && !/\$\s?\d|12,?000/.test(await A.ev(() => document.getElementById('gc-job-widgets').innerText)), R);
    await all(A, true); const S = await seen(A, '#gc-job-widgets'), T = (await load(A)).text;
    if (BASE[k]) { ok(role + ', ' + NAME[id] + ': every button of before (' + BASE[k].length + '), and none he did not have', !missing(BASE[k], S).length && !missing(S, BASE[k]).length, [missing(BASE[k], S), missing(S, BASE[k])]); }
    if (who === 'apm' || who === 'super') ok(role + ': also with the rows open', !/\$\s?\d|12,?000|customer portal/i.test(T), T); await all(A, false);
  }
  ok(role + ': no page error', !errs(A).length, errs(A)); await A.close();
}

if (has('phone')) {
  world(); const A = await start('admin', { viewport: { width: 390, height: 844 } });
  for (const id of ['PH', 'PS']) {
    await open(A, id); await A.ev(() => document.documentElement.classList.remove('_fieldmode')); const R = await rows(A), who = NAME[id]; await pic(A, (OLD ? 'before' : 'after') + '_phone_' + id, OLD ? '#gc-jp2-portals' : '#gc-job-widgets'); if (OLD) { rec('phone_' + id, await load(A)); continue; }
    const W = await A.ev(() => [...document.querySelectorAll('#gc-job-widgets .gcf-row')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.height), b.scrollWidth > b.clientWidth + 1]; }));
    ok(who + ' on a phone: the rows fit the screen and are easy to tap', Object.keys(R).length >= 4 && W.every(r => r[0] >= 0 && r[1] <= 390 && r[2] >= 44 && !r[3]), [R, W]); if (BASE['phone_' + id]) ok(who + ' on a phone: far less to scroll', (await load(A)).h < BASE['phone_' + id].h * .6, [BASE['phone_' + id].h, (await load(A)).h]);
    await tap(A, 'cust'); await pic(A, 'after_phone_' + id + '_open', '#gc-jp2-portals'); ok(who + ' on a phone: opens by a tap', (await seen(A, '#gc-jp2-portals')).some(x => /Post/.test(x))); await tap(A, 'cust');
  }
  ok('no page error', !errs(A).length, errs(A)); await A.close();
}
console.log((bad ? 'RED ' : 'GREEN ') + (n - bad) + '/' + n + (OLD ? '  (page before the change)' : '')); process.exit(bad ? 1 : 0);
