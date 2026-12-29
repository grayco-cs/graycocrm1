/* 12/28: phone, a job's 📄 Documents: a tap on the name of a plan opens it (a big plan set, a file with a web address, a file of the CRM). Before: only the name came up.
   The page's own code, a made-up phone. node test_PLANOPEN_fn.mjs <repo folder> */
import fs from 'fs'; import path from 'path';
const T = fs.readFileSync(path.join(process.argv[2] || process.cwd(), 'index.html'), 'utf8'); let bad = 0; const ok = (c, w, x) => { if (!c) bad++; console.log((c ? '  ok ' : '  FAIL ') + w + (c ? '' : ' ' + JSON.stringify(x))); };
const e = T.indexOf("' — no file to open yet'"), i0 = T.lastIndexOf('function viewDoc(', e), i1 = T.lastIndexOf('function openPlan(', i0), i = i1 > 0 && i0 - i1 < 3000 ? i1 : i0, src = T.slice(i, T.indexOf('\n}', e) + 2);
async function tap(it, o = {}) {
  const R = { tab: '', viewer: '', toast: '', stat: '' }, w = { closed: false, close() { this.closed = true; R.tab = 'closed'; }, location: { set href(u) { R.tab = u; } } };
  const W = { navigator: { onLine: !o.off }, open: (u) => { if (u) { R.tab = u; return null; } R.tab = 'blank'; return w; }, _gcViewer: { open: x => { R.viewer = x.ref || 'data'; } }, fetch: async (u, q) => { if (o.off) throw new Error('no signal'); return { json: async () => ({ ok: true, url: 'https://files.example.test/signed/' + JSON.parse(q.body).id }) }; } };
  new Function('W', 'FD', 's', 'esc', 'stat', 'toast', 'token', src + '\nreturn viewDoc;')(W, () => ({ saveUrl: u => { R.tab = 'saved ' + u; } }), v => v == null ? '' : String(v), v => String(v), (_o, h) => { R.stat = h; }, t => { R.toast = t; }, () => 't')(it, { id: 'P1' }, {});
  await new Promise(r => setTimeout(r, 20)); return R;
}
let r = await tap({ k: 'plan', id: 'b1', t: 'Clubhouse set.pdf', name: 'Clubhouse set.pdf', big: true, file: true }); ok(/signed\/b1$/.test(r.tab), 'a big plan set opens in its own tab', r);
r = await tap({ k: 'plan', id: 'b1', t: 'Clubhouse set.pdf', name: 'Clubhouse set.pdf', big: true, file: true }, { off: true }); ok(/no signal/.test(r.stat) && r.tab !== 'blank', 'with no signal it says so, and no empty tab stays', r);
r = await tap({ k: 'jdoc', id: 'd1', t: 'Kitchen plan A1.pdf', url: 'https://files.example.test/plan.pdf', file: true, ref: '', d: {} }); ok(r.tab === 'https://files.example.test/plan.pdf', 'a plan kept as a web address opens', r);
r = await tap({ k: 'doc', id: 'd2', t: 'Plan.pdf', ref: 'sb:x', file: true, d: {} }); ok(r.viewer === 'sb:x' && !r.tab, 'a file of the CRM opens in the viewer as before', r);
r = await tap({ k: 'doc', id: 'd3', t: 'Old paper', file: false, d: {} }); ok(/no file to open yet/.test(r.toast), 'a paper with no file says so', r);
console.log(bad ? bad + ' failed' : 'all good'); process.exit(bad ? 1 : 0);
