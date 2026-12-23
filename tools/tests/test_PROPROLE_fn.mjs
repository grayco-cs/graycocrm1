/* Owner 12/23 (photo): a proposal the PM made said "Your estimator"; it must say "Your project manager". node tools/tests/test_PROPROLE_fn.mjs */
import fs from 'fs'; import assert from 'assert';
const src = fs.readFileSync('tools/portaltpl.js', 'utf8'), page = fs.readFileSync('index.html', 'utf8'), a = src.indexOf('function person(name)'), body = src.slice(a, src.indexOf('/* patch ESTFLOW (owner 12/4, v4.1)', a));
assert.ok(page.includes(body), 'the page carries the same code');
const users = [{ name: 'Demo Manager', email: 'dm@x.test', role: 'Project Manager' }, { name: 'Demo Estimator', role: 'Estimator' }, { name: 'Demo Admin', role: 'Admin' }, { name: 'Demo Two', role: 'Project Manager' }, { name: 'Demo Short', role: 'PM' }];
const F = new Function('users', "var s=function(v){return v==null?'':String(v).trim();},low=function(v){return s(v).toLowerCase();},arr=function(v){return Array.isArray(v)?v:[];},esc=s,C=function(){return {users:users};},coInfo=function(){return {phone:'1',email:'o@x.test'};};" + body + ';return teamHtml;')(users);
const L = (est, pm) => [...F({ estimator: est }, { pm }).matchAll(/<b>([^:<]+):<\/b> ([A-Z][a-z]+ [A-Z]\w+)/g)].map(m => m[1] + '=' + m[2]).join(', ');
const T = [['the job’s PM made it', 'Demo Manager', 'Demo Manager', 'Your project manager=Demo Manager'], ['a PM made it, no PM on the job yet', 'Demo Manager', '', 'Your project manager=Demo Manager'], ['role written PM', 'Demo Short', '', 'Your project manager=Demo Short'],
  ['the estimate has the PM’s e-mail', 'dm@x.test', 'Demo Manager', 'Your project manager=Demo Manager'], ['an estimator made it for a PM', 'Demo Estimator', 'Demo Manager', 'Your estimator=Demo Estimator, Your project manager=Demo Manager'], ['an estimator, no PM', 'Demo Estimator', '', 'Your estimator=Demo Estimator'],
  ['another PM made it', 'Demo Two', 'Demo Manager', 'Prepared by=Demo Two, Your project manager=Demo Manager'], ['an admin who runs the job', 'Demo Admin', 'Demo Admin', 'Your project manager=Demo Admin']];
let bad = 0; for (const [n, e, p, w] of T) { const g = L(e, p); if (g !== w) bad++; console.log((g === w ? '✓ ' : '✗ ') + n + ' — ' + g); }
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
