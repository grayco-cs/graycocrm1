// test_COWHY_fn.mjs [repo] — a PM sends a change order from the phone with a reason and a photo; the admin opens it on Approvals
// ("Review & approve"). The admin must see that reason and that photo, not "No PDF … Upload the signed paper". Made-up data, no browser.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const repo = path.resolve(process.argv[2] || '.'); let pass = 0, fail = 0;
const ok = (c, w, x) => { c ? pass++ : fail++; console.log((c ? '  ok ' : '  FAIL ') + w + (c ? '' : '  ' + JSON.stringify(x).slice(0, 400))); };
async function open(co){
  const pane = { innerHTML: '', _im: {}, querySelector(q){ const m = /data-oca-ph="(\d+)"/.exec(q); return m && this.innerHTML.includes('data-oca-ph="' + m[1] + '"') ? (this._im[m[1]] = this._im[m[1]] || {}) : null; } };
  let host = null; const el = () => ({ setAttribute(){}, remove(){ host = null; }, style: {}, classList: { add(){} }, appendChild(){} });
  const D = { getElementById: id => id === 'gc-oca' ? host : null, createElement: () => el(), querySelector: q => /data-oca-pdf/.test(q) ? pane : null, querySelectorAll: () => [], addEventListener(){}, head: { appendChild(){} }, body: { appendChild(e){ if (e.id === 'gc-oca') host = e; } }, documentElement: { appendChild(){} } };
  const W = { setTimeout: f => 0, URL, document: D, _gcFileUrl: ref => Promise.resolve('https://files.example.test/' + encodeURIComponent(ref)), _crm: { projects: [{ id: 'P1', name: 'Sample Kitchen' }], users: [], changeOrders: [co] } };
  W.window = W; vm.runInNewContext(fs.readFileSync(path.join(repo, 'opencoappr.js'), 'utf8'), { window: W, document: D, console: { log(){}, warn: console.log }, URL, Blob });
  W._gcOpenCoAppr.open({ pid: 'P1', coId: co.id }); await new Promise(r => setTimeout(r, 20)); return { pane, box: host ? host.innerHTML : '' };
}
const co = { id: 'CO1', pid: 'P1', desc: 'Add a pot filler', amt: 450, status: 'pending', approvedBy: 'pm', by: 'Pat Pm', createdAt: '2026-12-27T10:00:00Z', reason: 'Customer asked <today>', proofReason: 'Customer asked <today>', proofPhotos: [{ ref: 'sb:crm-files/a.jpg', name: 'pic.jpg' }, { thumb: 'https://files.example.test/t.jpg' }] };
let r = await open(co), h = r.pane.innerHTML;
ok(/Customer asked &lt;today&gt;/.test(h), 'the reason the PM gave is shown', h);
ok((h.match(/<img/g) || []).length === 2 && /t\.jpg/.test(h) && /a\.jpg/.test(r.pane._im[0] && r.pane._im[0].src || ''), 'both photos are shown (the stored one gets its address)', [h, r.pane._im]);
ok(!/Upload the signed paper/.test(h), 'it does not ask for a signed paper that does not exist yet', h);
ok(!/approved by/.test(r.box) && /asked by Pat Pm/.test(r.box), 'a change order that waits does not say "approved by"', r.box.slice(-900));
r = await open({ id: 'CO2', pid: 'P1', desc: 'Old one', amt: 5, status: 'pending' });
ok(/No PDF is attached/.test(r.pane.innerHTML), 'without a paper, reason or photo: the old words', r.pane.innerHTML);
r = await open(Object.assign({}, co, { status: 'approved', approvedBy: 'Olive Owner' }));
ok(/approved by Olive Owner/.test(r.box), 'an approved one says who approved it', r.box.slice(-900));
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
