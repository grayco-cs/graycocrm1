// test_APMJOBPHONE.mjs <build-dir> [shot-dir] — an Assistant PM tapped a job on the phone and got an empty page: only "Open the
// full job page". The part that takes the money out looks for the box around "Customer portal"; Automations beside it is hidden for him as well, so it
// took the next box up: the whole job. Real taps: the job, then ➕ More. The work buttons stay, also after a while; no customer money, no portal / change order / invoice
// button. A Project Manager and a superintendent (his page is another one) keep theirs. Made-up people and jobs, offline. ONLY=apm|super|pm
// Second part (PART=2), phone and computer, Assistant PM and superintendent: a job with an open change order and an amount in its notes, one not signed yet
// called "Sub floor repair" with a priced estimate, one called "Bid package" for a customer called "Vendor Row". No change orders, draw, estimates, "Get the
// contract signed" or budget under Next up / This job; no window shows an amount because of a name; the amount in the note reads a dash and the note keeps it.
import fs from 'fs'; import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), OUT = process.argv[3] || '', H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href);
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 900))); };
const E = 'andy.apm@example.test', now = new Date().toISOString(); H.ACCOUNTS[E] = { id: 'u-a', name: 'Andy Sample', role: 'staff' };
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const WORK = ['update', 'photos', 'receipt', 'sched', 'msg', 'docs', 'punch'];
for (const [k, role] of [['apm', 'Assistant PM'], ['super', 'Superintendent'], ['pm', 'Project Manager']]) {
  if ((process.env.ONLY && process.env.ONLY !== k) || process.env.PART === '2') continue;
  H.resetCloud(); H.SS.staff[E] = { profile: { apm: 'apm', super: 'super', pm: 'pm' }[k] };
  H.cset('users', [{ id: 'u-a', name: 'Andy Sample', email: E, role, active: true, payType: 'salary' }, { id: 'u-p', name: 'Pat Sample', email: 'pat.pm@example.test', role: 'Project Manager', active: true, payType: 'salary' }]);
  H.cset('projects', [{ id: 'P1', autoPO: 'PO-1', name: 'Mock Kitchen One', client: 'Avery Sample', address: '1 Mock St, Memphis, TN', pm: k === 'pm' ? 'Andy Sample' : 'Pat Sample', assistantPm: 'Andy Sample', apm: 'Andy Sample', superintendent: 'Andy Sample', status: 'active', contract: 55555, updatedAt: now, createdAt: now }]);
  const A = await H.computer(k, { build: BUILD, mobile: true, init: [NOWRONG, () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} }] }), P = A.page();
  await H.signIn(A, E, 60000); await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length && document.querySelector('#_gcJobPick')), null, 90000); await H.sleep(6000);
  /* a finger on what can be seen */
  const tap = async re => { const h = (await P.evaluateHandle(re => { const R = new RegExp(re), l = [...document.querySelectorAll('button,a,b,strong,span,div')].filter(e => R.test((e.innerText || '').trim()) && e.getClientRects().length).sort((a, b) => a.innerText.length - b.innerText.length); return l.find(e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + Math.min(r.width / 2, 60), r.top + r.height / 2); return t && (t === e || e.contains(t) || t.contains(e)); }) || null; }, re)).asElement(); if (!h) return false; await h.tap({ timeout: 8000 }).catch(() => 0); return true; };
  const look = () => A.ev(() => { const d = document.getElementById('_gcJobDash'), v = e => e.getClientRects().length > 0; if (!d) return { none: 1, b: [], words: [], money: [] }; return { b: [...d.querySelectorAll('.gc-fs-jm [data-fs-j]')].filter(v).map(b => b.getAttribute('data-fs-j')), more: [...d.querySelectorAll('[data-fs-j="more"]')].some(v), words: [...d.querySelectorAll('button')].filter(v).map(b => b.innerText.replace(/\s+/g, ' ').trim()), money: d.innerText.match(/\$\s?\d[\d,]*|55,?555/g) || [] }; });
  const pic = f => OUT ? P.screenshot({ path: path.join(OUT, 'apmjob_' + k + '_' + f + '.jpg'), type: 'jpeg', quality: 60 }).catch(() => 0) : 0, no = k !== 'pm';
  ok(role + ': the job is on the phone home', await tap('^Mock Kitchen One')); await H.sleep(2500); if ((await look()).none) { await tap('^Open job$'); await H.sleep(2500); }   /* a superintendent's home: the job's missing papers, then Open job */ const a = await look(); await H.sleep(6000); const b = await look(); await pic('job');
  const sup = k === 'super', all = l => sup ? ['Update Progress', 'Add Photo', 'Daily Log', 'Schedule', 'Punch', 'receipt', 'Documents', 'Message'].every(w => l.words.some(x => x.includes(w))) : WORK.every(x => l.b.includes(x));
  ok(role + ': the job page has its work buttons, also some seconds later', all(a) && all(b) && (sup || b.more), [a, b]);
  if (no) ok(role + ': no amount, and no portal or invoice button' + (sup ? ', no change order button' : '; Change order is there, it asks no amount (patch APMCO)'), !b.money.length && !b.b.includes('portal') && b.b.includes('co') === !sup && !b.words.some(x => (sup ? /customer portal|change order|invoice/i : /customer portal|change orders|invoice/i).test(x) && !/sub/i.test(x)), [b.money, b.b, b.words]);
  else ok(role + ': change order and Customer portal are there as before', b.b.includes('co') && b.b.includes('portal'), b);
  if (!sup) {
  ok(role + ': ➕ More opens', await tap('More for this job')); await H.sleep(4000); const c = await look(); await pic('more');
  ok(role + ': under More there are more buttons' + (no ? ', still no money' : ''), c.words.length > b.words.length && (!no || (!c.money.length && !c.words.some(x => (sup ? /customer portal|change order|enter invoice/i : /customer portal|change orders|enter invoice/i).test(x)))), [b.words.length, c.words, c.money]);
  }
  ok(role + ': no page error', !A.errs.filter(e => !/ResizeObserver|Failed to fetch|net::ERR|Load failed|AbortError/i.test(e)).length, A.errs); await A.close();
}
const NOTE = 'Contract 55555 agreed at $55,555. Key is under the mat.';
for (const [k, role] of [['apm', 'Assistant PM'], ['super', 'Superintendent']]) for (const at of ['phone', 'desk']) {
  if ((process.env.ONLY && process.env.ONLY !== k) || process.env.PART === '1' || (process.env.AT && process.env.AT !== at)) continue;
  const who = role + (at === 'phone' ? ' on a phone' : ' on a computer'), J = (id, name, client, o) => Object.assign({ id, autoPO: 'PO-' + id, name, client, address: '1 Mock St, Memphis, TN', pm: 'Pat Sample', assistantPm: 'Andy Sample', apm: 'Andy Sample', superintendent: 'Andy Sample', contract: 55555, pct: 40, drawSchedule: '50/50', updatedAt: now, createdAt: now }, o);
  H.resetCloud(); H.SS.staff[E] = { profile: k }; H.cset('users', [{ id: 'u-a', name: 'Andy Sample', email: E, role, active: true, payType: 'salary' }, { id: 'u-p', name: 'Pat Sample', email: 'pat.pm@example.test', role: 'Project Manager', active: true, payType: 'salary' }]);
  H.cset('projects', [J('P1', 'Mock Kitchen One', 'Avery Sample', { status: 'active', contractStatus: 'signed', contractSigned: true, notes: NOTE }), J('P2', 'Sub floor repair', 'Blake Sample', { status: 'estimating', contract: 0 }), J('P3', 'Bid package', 'Vendor Row', { status: 'estimating', contract: 0 })]);
  const CO = [{ id: 'CO1', pid: 'P1', num: 1, amt: 2345, amount: 2345, status: 'pending', desc: 'Add closet', date: now.slice(0, 10) }]; H.cset('changeOrders', CO); H.cset('cos', CO);
  H.cset('estimates', ['P1', 'P2', 'P3'].map((p, i) => ({ id: 'E' + i, projectId: p, pid: p, num: 'E-' + i, name: 'Kitchen', total: 27311, totalCharge: 27311, status: p === 'P3' ? 'sent' : 'draft', items: [{ desc: 'Drywall', qty: 10, price: 27311, total: 27311 }] })));
  H.cset('projectDocs', [{ id: 'D1', pid: 'P2', name: 'Proposal - Sub floor repair.pdf', cat: 'Proposals', uploaded: now.slice(0, 10) }, { id: 'D2', pid: 'P2', name: 'Floor plan A1.pdf', cat: 'Plans/Drawings', uploaded: now.slice(0, 10) }]);
  const A = await H.computer(k + at, { build: BUILD, mobile: at === 'phone', init: [NOWRONG, () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} }] }), P = A.page();
  await H.signIn(A, E, 60000); await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length > 2 && window._openJobDetail && window._gcPmJob && window._gcNoCustMoney && window._gcNoCustMoney()), null, 120000); await H.sleep(6000);
  const pic = f => OUT ? P.screenshot({ path: path.join(OUT, 'apmjob2_' + k + '_' + at + '_' + f + '.jpg'), type: 'jpeg', quality: 60 }).catch(() => 0) : 0;
  const AMT = /.{0,60}(?:\$\s?\d[\d,]*|55,?555|27,?311|2,?345\b)/g, seen = () => P.evaluate(() => document.body.innerText + '\n' + [...document.querySelectorAll('input,textarea,select')].filter(e => e.getClientRects().length).map(e => e.tagName === 'SELECT' ? (e.selectedOptions[0] || {}).text : e.value).join('\n')), money = async () => ((await seen()).replace(/\$0\.00/g, '').match(AMT) || []);
  const note = () => A.ev(() => (window._crm.projects.find(p => p.id === 'P1') || {}).notes), click = re => A.ev(re => { const b = [...document.querySelectorAll('button')].filter(e => new RegExp(re, 'i').test((e.innerText || '').replace(/\s+/g, ' ').trim()) && e.getClientRects().length).pop(); if (!b) return false; b.scrollIntoView({ block: 'center' }); b.click(); return true; }, re), add = async () => { const i = P.locator('[data-gc-nm-note] input:visible').first(); if (!await i.count()) return false; await i.click(); await i.pressSequentially('Dog is friendly'); return true; };
  const desk = async id => { await A.ev(id => window._openJobDetail(window._crm.projects.find(x => x.id === id)), id); await H.waitFor(A, () => [...document.querySelectorAll('main button')].some(b => /←\s*All Projects/.test(b.textContent)), null, 15000); await H.sleep(4000); };
  if (at === 'desk') { await A.ev(() => window._setView('projects')); await H.sleep(4000); }
  /* the job screens */
  for (const id of ['P1', 'P2', 'P3']) {
    if (at === 'phone') {
      await A.ev(id => window._gcJobDashboard(id), id); await H.sleep(5000);
      const L = await A.ev(() => [...document.querySelectorAll('#_gcJobDash [data-pj]')].filter(e => e.getClientRects().length).map(e => e.innerText.replace(/\s+/g, ' ').trim())); await pic(id);
      ok(who + ', ' + id + ': under Next up and This job no change order, draw, estimate, contract or budget line', (k === 'super' || L.length > 2) && !L.some(x => /change order|\bdraws?\b|estimate|contract|budget|invoice/i.test(x)), L);
      if (k === 'apm') { const B = await A.ev(() => [...document.querySelectorAll('#_gcJobDash [data-fs-main] [data-fs-j]')].filter(e => e.getClientRects().length).map(e => e.getAttribute('data-fs-j'))); ok(who + ', ' + id + ': the work buttons are there', WORK.every(x => B.includes(x)), B); }
      const O = {}; for (const s of ['est', 'inv', 'cc', 'co']) { await A.ev(([s, id]) => { window._gcPmJob.close(); window._gcPmJob.open(s, id); }, [s, id]); await H.sleep(700); const m = await money(); if (m.length) O[s] = m; } await A.ev(() => window._gcPmJob.close());
      ok(who + ', ' + id + ': the screens behind them show no amount either', !Object.keys(O).length, O);
    } else { await desk(id); await pic(id); }
    if (at === 'desk') { const f = await P.evaluate(() => document.querySelector('main').innerText); ok(who + ', ' + id + ': Overview has the job\'s info and its notes, no money boxes', /Project Info/i.test(f) && /Add note/i.test(f) && !/expected margin|financial summary|draw payment|draw schedule|\b\d+% left/i.test(f), f.slice(0, 900)); }
    const m = await money(); ok(who + ', ' + id + ': no amount on the job page', !m.length && new RegExp({ P1: 'Mock Kitchen One', P2: 'Sub floor repair', P3: 'Bid package' }[id]).test(await seen()), m);
  }
  if (at === 'desk') { await desk('P2'); await click('^\\W*Files & Docs'); await H.sleep(3500); const f = await P.evaluate(() => document.querySelector('main').innerText); await pic('files'); ok(who + ': the proposal of "Sub floor repair" is not in the papers, the plan is', !/Proposal - Sub floor/.test(f) && /Files & Docs/.test(f), f.slice(0, 900)); }
  if (at === 'phone') { await A.ev(() => window._gcJobDashboard('P2')); await H.sleep(3000); await click('Documents$'); await H.sleep(4000); const f = await A.ev(() => [...document.querySelectorAll('.gc-fs-sheet')].map(o => o.innerText).join('\n')); await pic('files'); ok(who + ': Documents has the plan, not the proposal and not the estimate', /Floor plan A1/.test(f) && !/Proposal - Sub floor|Estimate/i.test(f), f.slice(0, 900)); await A.ev(() => document.querySelectorAll('.gc-fs-sheet').forEach(o => o.remove())); }
  /* windows: the name of the job or the customer never makes one "about subs"; a sub's own bid stays readable */
  const W = await A.ev(async () => { const L = [['📐 Estimate', 'Sub floor repair'], ['Kitchen total', 'Sub floor repair'], ['Payment', 'Vendor Row'], ['Kitchen', 'Bid package'], ['💵 Draws', 'Receipt House, no job of this name'], ['Sub bids', 'Mock Kitchen One']], R = {};
    for (const [t, n] of L) { const o = document.createElement('div'); o.style.cssText = 'position:fixed;top:0;left:0;z-index:9'; o.innerHTML = '<div><button>‹ Back</button><h3>' + t + '<small style="display:block">' + n + '</small></h3></div><div><b>Kitchen</b> <span>$27,311</span></div>'; document.body.appendChild(o); await new Promise(r => setTimeout(r, 1200)); R[t + ' / ' + n] = /27,311/.test(o.innerText); o.remove(); } return R; });
  ok(who + ': a name with sub, bid, vendor or receipt opens no amount', Object.entries(W).every(x => x[1] === /^Sub bids/.test(x[0])), W);
  /* the note */
  const edit = async () => { if (at === 'phone') { await A.ev(() => { document.querySelectorAll('.gc-fs-sheet').forEach(o => o.remove()); window._gcJobDashboard('P1'); }); await H.sleep(3500); return click('Edit job info'); } await desk('P1'); return click('Edit Project'); };
  if (await edit()) { await H.sleep(2500); const s = await seen(), m = s.match(AMT) || []; await pic('edit'); const words = /Key is under the mat/.test(s); ok(who + ': the note opens with a dash for the amount', !m.length && (words || at === 'desk'), [m, words]);
    await click('^\\W*Save'); await H.sleep(2500); ok(who + ': saving the form leaves the note as it was', await note() === NOTE, await note());
    if (words) { await edit(); await H.sleep(2500); const a = await add(); await click('^\\W*Save'); await H.sleep(3000); ok(who + ': what is added goes under the note, the amount stays in it', a && await note() === NOTE + '\nDog is friendly', [a, await note()]); } }
  else ok(who + ': there is no form with the note', k === 'super' && at === 'phone' && !/55,?555/.test(await seen()));
  if (at === 'desk') { await desk('P1'); await click('^\\W*Notes\\b'); await H.sleep(3000); const m = await money(); await pic('notes'); ok(who + ': the Notes tab shows the note with no amount', !m.length && /Key is under the mat/.test(await seen()), m); }
  ok(who + ': no page error', !A.errs.filter(e => !/ResizeObserver|Failed to fetch|net::ERR|Load failed|AbortError/i.test(e)).length, A.errs); await A.close();
}
console.log('APMJOBPHONE: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
