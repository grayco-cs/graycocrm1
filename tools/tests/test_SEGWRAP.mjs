// test_SEGWRAP.mjs <repo> [index.html] — phone 390 and 360 wide: every choice of 📅 New appointment / 🛠 Schedule work / "How far along" is whole and lies free of the next one.
import fs from 'fs'; import { createRequire } from 'module'; const rq = createRequire('/opt/node22/lib/node_modules/'), { chromium } = rq('playwright');
const R = process.argv[2], src = fs.readFileSync(process.argv[3] || R + '/index.html', 'utf8'), css = [...src.matchAll(/^\s*'(\.gc-pmf-seg.*?)',/gm)].map(m => m[1]).join('\n'), kinds = eval(/var APPT_KINDS = (\[.*?\])/.exec(src)[1]);
const b = await chromium.launch(), p = await b.newPage(); let ok = 0, bad = 0;
for (const w of [390, 360]) { await p.setViewportSize({ width: w, height: 844 });
  for (const [n, l] of [['What', kinds], ['Who', ['🔧 A sub', '👷 Our crew', '🙋 Me']], ['How far along', ['0%', '25%', '50%', '75%', '100%']]]) {
    await p.setContent('<style>*{box-sizing:border-box}' + css + '</style><div style="padding:16px"><div class="gc-pmf-seg wide">' + l.map((k, i) => '<button' + (i ? '' : ' class="on"') + '>' + k + '</button>').join('') + '</div></div>');
    const r = await p.evaluate(() => { const B = [...document.querySelectorAll('button')], t = B.map(x => { const g = document.createRange(); g.selectNodeContents(x); const a = g.getBoundingClientRect(), o = x.getBoundingClientRect(); return { k: x.textContent, l: a.left, r: a.right, t: a.top, out: a.left < o.left || a.right > o.right + .5, h: o.height }; }); return { rows: new Set(B.map(x => Math.round(x.getBoundingClientRect().top))).size, hit: t.filter((x, i) => x.out || t.some((y, j) => j > i && Math.abs(y.t - x.t) < 5 && y.l < x.r + 2)).map(x => x.k), low: t.filter(x => x.h < 36).length }; });
    const good = !r.hit.length && !r.low && (n === 'What' || r.rows === 1); good ? ok++ : bad++; console.log((good ? '  ok ' : '  FAIL ') + w + ' ' + n + ' ' + JSON.stringify(r)); } }
await b.close(); console.log(ok + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
