// test_ROLEBTN.mjs <worktree> [out-dir] — every menu entry, tab and button for every role, on the computer and on the phone (test_DEEPCRAWL.mjs walks).
// A walk is long, a run is short: each call takes the next roles that are not finished, two side by side, stops by itself after RUNMS and goes on there the
// next time (progress in <out-dir>/done_*.json). ONLY=pm,apm_phone picks roles. When all are finished it prints the table (role × pressed / problems).
import fs from 'fs'; import path from 'path'; import { spawn } from 'child_process'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), WT = path.resolve(process.argv[2] || path.join(HERE, '../..')), OUT = path.resolve(process.argv[3] || path.join(process.env.TMPDIR || '/tmp', 'rolebtn')); fs.mkdirSync(OUT, { recursive: true });
const RUNMS = +(process.env.RUNMS || 385e3), T0 = Date.now(), ROLES = ['super', 'pm', 'apm', 'office', 'tech', 'admin', 'est', 'ins', 'mkt', 'sales', 'mit', 'mitt', 'book', 'insr', 'none'];
const all = (process.env.ONLY || ROLES.flatMap(r => [r, r + '_phone']).join(',')).split(','), rd = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const prog = k => rd(path.join(OUT, 'done_' + k + '.json')), done = k => { const d = prog(k); return !!d && d.all > 0 && Object.keys(d.tabs).length >= d.all; };
/* two of these side by side never take the same person: a file says who is being walked (older than a run = left over) */
const busy = k => path.join(OUT, 'busy_' + k), free = k => { try { if (Date.now() - fs.statSync(busy(k)).mtimeMs > 9 * 60e3) fs.unlinkSync(busy(k)); } catch (e) {} try { fs.writeFileSync(busy(k), String(process.pid), { flag: 'wx' }); return true; } catch (e) { return false; } };
let todo = all.filter(k => !done(k)); { const far = k => { const d = prog(k); return d && d.all ? Object.keys(d.tabs).length / d.all : 0; }; todo.sort((a, b) => far(a) - far(b)); }   /* nobody is left out: who was walked least goes first */
console.log('to walk: ' + todo.join(' '));
const one = k => new Promise(r => { const left = RUNMS - (Date.now() - T0); if (left < 70e3) return r(); const [role, ph] = k.split('_');
  const c = spawn(process.execPath, [path.join(HERE, 'test_DEEPCRAWL.mjs'), WT, OUT], { env: Object.assign({}, process.env, { ROLE: role, PHONE: ph ? '1' : '', ROLEWALK: OUT, TMAX: String(left - 25e3), MAXB: process.env.MAXB || '30', MAXIN: process.env.MAXIN || (ph ? '12' : '8'), SHARD: '1/1' }) });
  const say = d => String(d).split('\n').filter(x => x.trim()).forEach(x => console.log(k + ' | ' + x.slice(0, 330))); c.stdout.on('data', say); c.stderr.on('data', say); const t = setTimeout(() => c.kill('SIGKILL'), left); c.on('exit', () => { clearTimeout(t); r(); }); });
const free4 = () => { try { return +/MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8'))[1] / 1048576; } catch (e) { return 9; } };   /* two browsers only when the computer has room */
await Promise.all((free4() > 5 ? [0, 1] : [0]).map(async () => { while (todo.length && Date.now() - T0 < RUNMS - 70e3) { const k = todo.shift(); if (done(k) || !free(k)) continue; await one(k); try { fs.unlinkSync(busy(k)); } catch (e) {} } }));
let bad = 0; for (const k of all) { const d = prog(k); if (!d) { console.log(k.padEnd(14) + ' not walked'); continue; } const n = {}; (d.fails || []).forEach(f => { n[f.kind] = (n[f.kind] || 0) + 1; }); bad += (d.fails || []).length;
  console.log(k.padEnd(14) + (done(k) ? ' done ' : ' part ') + Object.keys(d.tabs).length + '/' + (d.all || '?') + ' screens, ' + (d.clicks || 0) + ' pressed, ' + (d.same || 0) + ' pressed by another role before, ' + (d.dead || []).length + ' did nothing · ' + Object.keys(n).map(x => x + ' ' + n[x]).join(', ')); }
process.exit(bad ? 1 : 0);
