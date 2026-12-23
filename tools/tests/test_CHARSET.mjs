// test_CHARSET.mjs [index.html] — patch CHARSET: the page arrives in pieces and the server does not name the letters (a kept copy, a proxy, a test server): the browser must still read
// it as UTF-8. Before the patch it guessed windows-1252 and two scripts of the page stopped with "Invalid regular expression".
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; const require = createRequire('/opt/node22/lib/node_modules/'); const { chromium } = require('playwright');
const body = fs.readFileSync(process.argv[2] && fs.statSync(process.argv[2]).isFile() ? process.argv[2] : 'index.html').subarray(0, 700000); let N = 0, bad = 0;
const srv = http.createServer((q, r) => { if (q.url !== '/') { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': 'text/html' }); r.write(body.subarray(0, N)); setTimeout(() => r.end(body.subarray(N)), 250); }).listen(0);
const b = await chromium.launch(), c = await b.newContext({ javaScriptEnabled: false }), out = [];
for (N of [1500, 9000, 65536, 300000]) { const p = await c.newPage(); await p.goto('http://127.0.0.1:' + srv.address().port + '/'); out.push(await p.evaluate(() => document.characterSet)); await p.close(); }
bad = out.filter(x => x !== 'UTF-8').length; console.log((bad ? '  ✗ FAIL ' : '  ✓ ') + 'read as UTF-8, however the page arrives  ' + out.join(' ')); console.log(`\n${4 - bad} passed, ${bad} failed`);
await b.close(); process.exit(bad ? 1 : 0);
