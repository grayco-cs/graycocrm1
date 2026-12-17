// test_IDBONE.mjs <dir with index.html> — patch IDBONE: the app's idbGet / idbSet keep one connection to IndexedDB grayco_crm.
//   the patch is idempotent; values written are read back (both call styles); 60 reads + writes open at most one new connection;
//   asked to close (an upgrade / delete elsewhere) it closes and the next write reopens; a write on a closed connection is retried;
//   no page errors. Offline harness, made-up data only.
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process';
import { computer, signIn, sleep, ACCOUNTS } from './lib/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 400) : '')); } };
const SRC = fs.readFileSync(path.join(fs.realpathSync(path.join(build, 'tools')), '..', 'index.html'), 'utf8');
ok((SRC.match(/\/\* patch IDBONE \*\//g) || []).length === 1, 'the IDBONE marker is in index.html once');
{ const t = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'idbone-')), 'p.html'); fs.writeFileSync(t, SRC);
  const o = execFileSync('python3', ['-B', path.join(build, 'tools/patch_IDBONE.py'), t], { encoding: 'utf8' }).trim();
  ok(/already patched/.test(o) && fs.readFileSync(t, 'utf8') === SRC, 'a second run of tools/patch_IDBONE.py says "already patched" and changes nothing', o); }
const OWNER = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'admin');   /* a made-up admin of the harness */
const A = await computer('owner', { build });
try {
  await A.page().addInitScript(() => { const no = indexedDB.open.bind(indexedDB); window.__idbOpens = 0; indexedDB.open = function(n, v){ if (n === 'grayco_crm') window.__idbOpens++; return no(n, v); }; });
  await signIn(A, OWNER, 15000);
  await A.page().reload({ waitUntil: 'domcontentloaded' });
  await sleep(8000);
  const r = await A.ev(async () => {
    const out = { canon: typeof window._gcIdbRead === 'function' && typeof window._gcIdbWrite === 'function' };
    out.w = await window.idbSet('gc_idbone_test', { a: 1, list: [1, 2, 3] });
    out.r = await window.idbGet('gc_idbone_test');
    out.r2 = await window.idbGet('kv', 'gc_idbone_test');   /* the old two-argument style */
    await window._gcIdbRead('gc_idbone_test');
    const before = window.__idbOpens;
    for (let i = 0; i < 30; i++) { await window._gcIdbWrite('gc_idbone_n', i); await window._gcIdbRead('gc_idbone_n'); }
    out.opened = window.__idbOpens - before; out.n = await window._gcIdbRead('gc_idbone_n');
    return out;
  });
  ok(r.canon, 'the canonical reader / writer are installed (window._gcIdbRead / _gcIdbWrite)');
  ok(r.w === true && JSON.stringify(r.r) === '{"a":1,"list":[1,2,3]}' && JSON.stringify(r.r2) === JSON.stringify(r.r), 'a value written is read back (idbGet(key) and idbGet(store, key))', r);
  ok(r.n === 29 && r.opened <= 1, '30 writes + 30 reads open at most one new connection (was one each: 60)', r);
  const d = await A.ev(async () => {
    /* the kept connection: the browser asks it to close (a database upgrade / delete elsewhere) → it closes, the next write reopens */
    let kept = null; const T = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function(){ if (this.name === 'grayco_crm') kept = this; return T.apply(this, arguments); };
    await window._gcIdbRead('gc_idbone_test');
    const o0 = window.__idbOpens; kept.dispatchEvent(new Event('versionchange'));
    let closed = false; try { kept.transaction('kv', 'readonly'); } catch (e) { closed = e.name === 'InvalidStateError'; }
    const w1 = await window._gcIdbWrite('gc_idbone_after', 'yes'), v1 = await window._gcIdbRead('gc_idbone_after'), o1 = window.__idbOpens - o0;
    /* a connection the browser closed under it: the write is retried once on a fresh connection, never lost */
    let threw = 0; IDBDatabase.prototype.transaction = function(){ if (this.name === 'grayco_crm' && !threw) { threw = 1; const e = new Error('closed'); Object.defineProperty(e, 'name', { value: 'InvalidStateError' }); throw e; } return T.apply(this, arguments); };
    const w2 = await window._gcIdbWrite('gc_idbone_after2', 'saved'); IDBDatabase.prototype.transaction = T;
    const v2 = await window._gcIdbRead('gc_idbone_after2');
    return { closed, w1, v1, o1, threw, w2, v2 };
  });
  ok(d.closed && d.w1 === true && d.v1 === 'yes' && d.o1 === 1, 'asked to close (an upgrade / delete elsewhere): it closes, the next write opens one new connection and is saved', d);
  ok(d.threw === 1 && d.w2 === true && d.v2 === 'saved', 'a write on a connection the browser closed is retried once on a fresh one and saved', d);
  const E = A.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::ERR/.test(e));
  ok(!E.length, 'no page errors', E.slice(0, 3));
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }
finally { try { await A.close(); } catch (e) {} }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
