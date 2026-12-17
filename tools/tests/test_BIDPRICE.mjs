// test_BIDPRICE.mjs <build-dir> [shot-dir] — patch BIDPATH BIDPRICE, the CRM side (owner 12/16). Offline: the REAL subportal.js / bid-hub.js on
// qaa_world's in-memory Supabase and the CRM (offline harness). Made-up people, companies, jobs, PDFs and amounts only.
//   U1 📊 All bids: a bid with one PDF total shows "📄 Read from PDF — check" + ✅ OK; a 4-PDF bid shows "$0 · 4 quotes to sort"
//   U2 ✅ OK from the list → checked (saved on the bid)
//   U3 the 4-quote bid's detail: "🗂 4 quotes — sort before accepting", each quote with its read total as a hint and 📄 Open;
//      saving with one quote unsorted → an inline message (no dialog); sorted → base $40,000 + GrayCo's alternate, the chip goes away
//   U4 ✏️ Edit price on a blank PDF bid: base + an alternate → saved; "GrayCo price changes" shows who / the old value; fits a phone
import path from 'path'; import fs from 'fs'; import zlib from 'zlib'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
function textPdf(lines){
  const content = 'BT /F1 12 Tf 72 720 Td ' + lines.map((l, i) => (i ? '0 -16 Td ' : '') + '(' + l.replace(/[()\\]/g, '\\$&') + ') Tj').join(' ') + ' ET';
  const z = zlib.deflateSync(Buffer.from(content, 'latin1'));
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = Buffer.from('%PDF-1.4\n'); const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); const n = i + 1; out = Buffer.concat([out, o === null ? Buffer.concat([Buffer.from(n + ' 0 obj\n<< /Length ' + z.length + ' /Filter /FlateDecode >>\nstream\n'), z, Buffer.from('\nendstream\nendobj\n')]) : Buffer.from(n + ' 0 obj\n' + o + '\nendobj\n')]); });
  const x = out.length, xr = 'xref\n0 6\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  return Buffer.concat([out, Buffer.from(xr + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF')]);
}
W.install();
const F = W.fns(BUILD);
const OWN = 'owner@grayco-cs.com';
W.H.ACCOUNTS[OWN] = { id: 'u-owner', name: 'Demo Owner', role: 'admin' };
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('leads', []); W.H.cset('estimates', []); W.H.cset('projects', []);
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Owner-Pass-1', id: 'auth-st_own' };
const SUBS = {
  ann: { id: 'u_ann', email: 'ann@demodrywall.test', name: 'Ann Board', company: 'Demo Drywall LLC', trades: ['Drywall'] },
  ned: { id: 'u_ned', email: 'ned@demoplumb.test', name: 'Ned Pipe', company: 'Demo Plumbing', trades: ['Plumbing'] },
  fay: { id: 'u_fay', email: 'fay@demopaint.test', name: 'Fay Coat', company: 'Demo Painting Co', trades: ['Painting'] }
};
Object.values(SUBS).forEach(u => putRow('users', u.id, Object.assign({ role: 'sub', approved: true, authUserId: 'auth-' + u.id, emailVerifiedAt: ago(500) }, u), { user_id: u.id, email: u.email }));
const BT = 'j_price_ui';
putRow('jobs', BT, { id: BT, title: 'Demo Clinic - Shell', address: '5 Demo Rd, Demo TN', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(8), grayCoRole: 'sub', tradesSought: 'Drywall, Plumbing, Painting',
  pmId: 'st_own', estimatorId: 'st_own', postedAt: ago(200), postedBy: OWN, createdAt: ago(200), plans: [] }, { job_id: BT });
const put = (ref, lines) => { const b = textPdf(lines); W.STORE.set('subportal-files/' + ref, b); return { name: ref.split('/').pop(), type: 'application/pdf', size: b.length, fileRef: ref }; };
const bid = (id, k, docs) => putRow('bids', id, { id, jobId: BT, userId: SUBS[k].id, userName: SUBS[k].name, userCompany: SUBS[k].company, userEmail: SUBS[k].email, trade: SUBS[k].trades[0], amount: '', scope: 'Per plans',
  docs: docs.map((d, i) => Object.assign({ id: id + 'd' + i }, d)), submittedAt: ago(20) }, { job_id: BT, user_id: SUBS[k].id });
bid('b_ann', 'ann', [put('u/u_ann/ann-proposal.pdf', ['Demo Drywall LLC - Proposal', 'Total: $12,500.00'])]);
bid('b_ned', 'ned', [put('u/u_ned/ned-scope.pdf', ['Demo Plumbing - scope letter', 'Pricing to follow'])]);
bid('b_fay', 'fay', [['Quote A - Base building', 'Total: $40,000.00'], ['Quote B - Site lighting', 'Total: $6,500.00'], ['Quote C - Generator', 'Total: $18,000.00'], ['Quote D - Old revision', 'Total: $41,200.00']].map((l, i) => put('u/u_fay/quote-' + 'ABCD'[i] + '.pdf', l)));
const raw = id => rowData('bids/' + id) || {};

const C = await W.H.computer(OWN, { build: BUILD });
try {
  await W.wireCrm(C, BUILD, F);
  ok('U0 the owner signs in to the CRM', await W.H.signIn(C, OWN, 60000));
  await until(() => C.ev(() => !!(window._gcBidEst && window._gcBidEst.open && window._gcBidAlts)), 90000);
  await C.ev(id => window._gcBidEst.open(id), BT);
  const cells = await until(() => C.ev(() => { const o = {}; document.querySelectorAll('#gcsys-modal tr[data-be-bid]').forEach(tr => { o[tr.getAttribute('data-be-bid')] = tr.children[1] ? tr.children[1].innerText : ''; }); const v = Object.values(o); return v.length >= 3 && v.some(x => /quotes to sort/.test(x)) ? o : null; }), 30000);
  const cellOf = id => Object.keys(cells || {}).filter(k => k.indexOf(id) > -1).map(k => cells[k])[0] || '';
  ok('U1 the list: Ann\'s one-total PDF → "$12,500" + "📄 Read from PDF — check" with ✅ OK', /12,500/.test(cellOf('b_ann')) && /Read from PDF — check/.test(cellOf('b_ann')) && /✅ OK/.test(cellOf('b_ann')), cells);
  ok('U1 …Fay\'s 4 PDFs → "$0 · 4 quotes to sort" (no price picked)', /\$0 · 4 quotes to sort/.test(cellOf('b_fay')) && !/40,000/.test(cellOf('b_fay')), cells);
  await C.ev(() => { const b = [...document.querySelectorAll('#gcsys-modal [data-ba-ok]')].find(x => /b_ann/.test(x.getAttribute('data-ba-ok'))); b.click(); });
  const okd = await until(() => { const d = raw('b_ann'); return d.amountStaff && d.amountStaff.checked ? d : null; }, 10000);
  ok('U2 ✅ OK from the list → saved as checked by Demo Owner', !!okd && okd.amountStaff.checkedBy === OWN && okd.amount === 12500, raw('b_ann').amountStaff);
  const fk = Object.keys(cells).find(k => k.indexOf('b_fay') > -1);
  await C.ev(k => window._gcBidAlts.open(k), fk);
  const det = await until(() => C.ev(() => { const m = document.getElementById('gc-bidalts'); if (!m) return null; return { t: m.innerText, q: m.querySelectorAll('[data-ba-quote]').length, open: m.querySelectorAll('[data-ba-quote] [data-ba-ref]').length }; }), 10000);
  ok('U3 the 4-quote bid\'s detail: "🗂 4 quotes — sort before accepting", 4 quotes each with its read total (hint) and 📄 Open', !!det && /🗂 4 quotes — sort before accepting/.test(det.t) && det.q === 4 && det.open === 4 && /\$40,000/.test(det.t) && /\$41,200/.test(det.t), det);
  const pick = (i, as, name) => C.ev(([i, as, name]) => { const q = document.querySelector('#gc-bidalts [data-ba-quote="' + i + '"]'); q.querySelector('[data-q=as]').value = as; if (name) q.querySelector('[data-q=name]').value = name; }, [i, as, name]);
  await pick(0, 'base'); await pick(1, 'alt', 'Alt 1 - Site lighting'); await pick(2, 'separate', 'Generator');
  await C.ev(() => document.querySelector('#gc-bidalts [data-ba-pe="sort"]').click());
  const m1 = await until(() => C.ev(() => { const x = document.querySelector('#gc-bidalts [data-ba-pmsg]'); return x && x.textContent ? x.textContent : null; }), 5000);
  ok('U3 one quote left unsorted → an inline message, nothing saved, no dialog', /Sort every quote/.test(m1 || '') && raw('b_fay').quoteSort.state === 'needed' && C.dialogs.length === 0, m1);
  await pick(3, 'ignore');
  await C.ev(() => document.querySelector('#gc-bidalts [data-ba-pe="sort"]').click());
  const srt = await until(() => { const d = raw('b_fay'); return d.quoteSort && d.quoteSort.state === 'sorted' ? d : null; }, 10000);
  const after = await until(() => C.ev(k => { const tr = [...document.querySelectorAll('#gcsys-modal tr[data-be-bid]')].find(t => t.getAttribute('data-be-bid') === k); return tr && !/quotes to sort/.test(tr.children[1].innerText) ? tr.children[1].innerText : null; }, fk), 8000);
  ok('U3 sorted → base $40,000 + GrayCo\'s alternate "Alt 1 - Site lighting" $6,500; the list chip is gone', !!srt && srt.amount === 40000 && (srt.altsStaff || [])[0].amount === 6500 && /40,000/.test(after || ''), { a: srt && srt.amount, after });
  const nk = Object.keys(cells).find(k => k.indexOf('b_ned') > -1);
  await C.ev(() => { const c = document.querySelector('#gc-bidalts [data-ba-close]'); if (c) c.click(); });
  await C.ev(k => window._gcBidAlts.open(k), nk);
  await until(() => C.ev(() => !!document.querySelector('#gc-bidalts [data-ba-pe="edit"]')), 8000);
  await C.ev(() => document.querySelector('#gc-bidalts [data-ba-pe="edit"]').click());
  await C.ev(() => { const m = document.getElementById('gc-bidalts'); m.querySelector('[data-ba-base-in]').value = '9,900'; m.querySelector('[data-ba-pe="altadd"]').click(); const r = m.querySelector('[data-ba-altrow]'); r.querySelector('[data-k=name]').value = 'Alt - PEX in lieu of copper'; r.querySelector('[data-k=sign]').value = 'deduct'; r.querySelector('[data-k=amount]').value = '1,100'; m.querySelector('[data-ba-pe="save"]').click(); });
  const ed = await until(() => { const d = raw('b_ned'); return d.amount === 9900 ? d : null; }, 10000);
  ok('U4 ✏️ Edit price: base $9,900 + a deduct alternate saved as GrayCo\'s (the sub\'s blank original kept)', !!ed && (ed.altsStaff || [])[0].sign === 'deduct' && ed.subOriginal && ed.subOriginal.amount === null, ed && { a: ed.amount, alts: ed.altsStaff, o: ed.subOriginal });
  const dt = await until(() => C.ev(() => { const m = document.getElementById('gc-bidalts'); return m && m.querySelector('[data-ba-staffrevs]') ? m.innerText : null; }), 8000);
  ok('U4 the sheet shows "GrayCo price changes" (by Demo Owner, it was —) and "✓ Saved."', /GrayCo price changes/.test(dt || '') && /Demo Owner/.test(dt || '') && /Saved/.test(dt || '') && /The sub sent: no price typed/.test(dt || ''), (dt || '').slice(0, 900));
  await C.page().setViewportSize({ width: 390, height: 844 }); await sleep(300);
  const pw = await C.ev(() => { const m = document.querySelector('#gc-bidalts .ba-in'); return { sw: m ? m.scrollWidth : 0, w: window.innerWidth }; });
  ok('U5 the edit sheet fits a phone (no sideways scroll)', pw.sw > 0 && pw.sw <= pw.w + 1, pw);
  if (SHOTS) { await C.ev(() => { const c = document.getElementById('gc-boot-cover'); if (c) c.remove(); }); await C.page().screenshot({ path: path.join(SHOTS, 'bidprice_phone.png') }); }
  await C.page().setViewportSize({ width: 1440, height: 900 });
  ok('U6 CRM: no page errors, no blocking dialogs', C.errs.length === 0 && C.dialogs.length === 0, { e: C.errs, d: C.dialogs });
} catch (e) { ok('run', false, String(e && e.stack || e).slice(0, 1200)); }
await C.close();
const n = R.filter(Boolean).length; console.log('\nBIDPRICE ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
