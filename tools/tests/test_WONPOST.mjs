// test_WONPOST.mjs [worktree] — patch WONPOST, offline, no browser, made-up data only.
//   1. the job page's top-row placer: a fixed order after ✏️ Edit Project whichever paint loop runs first; a second run moves nothing
//      (the old tug of war between 📢 Bid items and ⬆ Upload plan set is gone).
//   2. bid-hub postjob: a bid job the bid site marked WON opens for sub bids only on a won CRM job's post (takeBids); closed / lost /
//      awarded stay as they were.
//   3. the page wiring is in index.html (★ painter, takeBids, no notes in a won job's scope, patch is idempotent-marked).
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const WT = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i))); };
const html = fs.readFileSync(path.join(WT, 'index.html'), 'utf8');

/* a tiny DOM: enough for insertBefore / nextSibling / getElementById */
function node(id){ return { id, parentNode: null, get nextSibling(){ const p = this.parentNode; if (!p) return null; const i = p.children.indexOf(this); return p.children[i + 1] || null; } }; }
const row = { children: [], insertBefore(el, ref){ if (el.parentNode) { const a = el.parentNode.children; a.splice(a.indexOf(el), 1); } const i = ref ? this.children.indexOf(ref) : -1; if (i < 0) this.children.push(el); else this.children.splice(i, 0, el); el.parentNode = this; return el; } };
const all = {}; const doc = { getElementById: id => { const n = all[id]; return n && n.parentNode ? n : null; } };
const add = n => { all[n.id] = n; return n; };
const m = /<script id="gc-patch-wonpost-slots">([\s\S]*?)<\/script>/.exec(html);
ok('the placer is in index.html', !!m);
const W = { document: doc }; vm.runInNewContext(m[1], { window: W });
const ed = add(node('edit')); row.insertBefore(add(node('gen')), null); row.insertBefore(ed, null);
const up = add(node('gc-bp-up')), ar = add(node('gc-bp-arcbtn')), bi = add(node('jbi-btn'));
W._gcTopSlots(ed, up, ar);                 // BPBTNS paints first
W._gcTopSlots(ed, bi);                     // then ESTTYPES
const order = () => row.children.map(x => x.id).join(',');
ok('1a fixed order: Edit Project · Bid items · Upload plan set · Archive job', order() === 'gen,edit,jbi-btn,gc-bp-up,gc-bp-arcbtn', order());
let moved = 0; for (let i = 0; i < 10; i++) { moved += W._gcTopSlots(ed, up, ar); moved += W._gcTopSlots(ed, bi); }
ok('1b ten more rounds of both loops move nothing (no swapping)', moved === 0 && order() === 'gen,edit,jbi-btn,gc-bp-up,gc-bp-arcbtn', { moved, o: order() });

/* 2. the server rule */
const T = require(path.join(WT, 'netlify/functions/bid-hub.js'))._test;
ok('2a a WON bid job + takeBids (a won CRM job posted) → open for sub bids', T.postStatus({ status: 'won' }, { takeBids: true }) === 'open');
ok('2b without takeBids a WON bid job stays won', T.postStatus({ status: 'won' }, {}) === 'won');
ok('2c closed / lost / awarded stay as they were, even with takeBids', ['closed', 'lost', 'awarded'].every(st => T.postStatus({ status: st }, { takeBids: true }) === st));
ok('2d a new or open job is open', T.postStatus(null, {}) === 'open' && T.postStatus({ status: 'open' }, { takeBids: true }) === 'open');

/* 3. the page wiring */
ok('3a the ★ painter + its title, run from the existing paint loop', /function wpPaint\(\)/.test(html) && html.includes("try { wpPaint(); } catch (e) { warn(e); }") && html.includes('On the bid portal \\u2014 taking sub bids'));
ok('3b both paint loops use the one placer', html.includes('W._gcTopSlots(ed, up, ar)') && html.includes('W._gcTopSlots(ed, btn)'));
ok('3c a won job sends takeBids (📢 sheet and 📢 Bid items) and its notes stay out of the scope', (html.match(/body\.takeBids = true/g) || []).length === 2 && html.includes("(wpWon(p) ? '' : p.notes)"));
ok('3d no new timers or dialogs in the patch', !/setInterval|alert\(|confirm\(|prompt\(/.test(m[1]) && !/setInterval/.test((/var WP_WON[\s\S]*?W\._gcWonPost = /.exec(html) || [''])[0]));
const bad = R.filter(x => !x).length; console.log(`\n${R.length - bad}/${R.length} passed`); process.exit(bad ? 1 : 0);
