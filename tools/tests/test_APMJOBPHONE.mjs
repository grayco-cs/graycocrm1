// test_APMJOBPHONE.mjs <build-dir> [shot-dir] — an Assistant PM tapped a job on the phone and got an empty page: only "Open the
// full job page". The part that takes the money out looks for the box around "Customer portal"; Automations beside it is hidden for him as well, so it
// took the next box up: the whole job. Real taps: the job, then ➕ More. The work buttons stay, also after a while; no customer money, no portal / change order / invoice
// button. A Project Manager and a superintendent (his page is another one) keep theirs. Made-up people and jobs, offline. ONLY=apm|super|pm
import fs from 'fs'; import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), OUT = process.argv[3] || '', H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href);
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 900))); };
const E = 'andy.apm@example.test', now = new Date().toISOString(); H.ACCOUNTS[E] = { id: 'u-a', name: 'Andy Sample', role: 'staff' };
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const WORK = ['update', 'photos', 'receipt', 'sched', 'msg', 'docs', 'punch'];
for (const [k, role] of [['apm', 'Assistant PM'], ['super', 'Superintendent'], ['pm', 'Project Manager']]) {
  if (process.env.ONLY && process.env.ONLY !== k) continue;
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
  if (no) ok(role + ': no amount, and no portal, change order or invoice button', !b.money.length && !b.b.some(x => /^(portal|co)$/.test(x)) && !b.words.some(x => /customer portal|change order|invoice/i.test(x) && !/sub/i.test(x)), [b.money, b.b, b.words]);
  else ok(role + ': change order and Customer portal are there as before', b.b.includes('co') && b.b.includes('portal'), b);
  if (!sup) {
  ok(role + ': ➕ More opens', await tap('More for this job')); await H.sleep(4000); const c = await look(); await pic('more');
  ok(role + ': under More there are more buttons' + (no ? ', still no money' : ''), c.words.length > b.words.length && (!no || (!c.money.length && !c.words.some(x => /customer portal|change order|enter invoice/i.test(x)))), [b.words.length, c.words, c.money]);
  }
  ok(role + ': no page error', !A.errs.filter(e => !/ResizeObserver|Failed to fetch|net::ERR|Load failed|AbortError/i.test(e)).length, A.errs); await A.close();
}
console.log('APMJOBPHONE: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
