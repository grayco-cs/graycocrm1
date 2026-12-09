// test_USSPELL.mjs [repo-root] — patch USSPELL (owner 12/9: "It's labor not labour"). Fails when a British spelling (labour, colour,
// centre, organise/-ise, licence, cheque) shows up in an English word of the bid site, the CRM, the portals or the e-mails (and their
// code comments). Spanish and the words that RECOGNIZE a typed British spelling are kept on purpose (tools/usspell.py says which).
import path from 'path'; import fs from 'fs'; import { execFileSync } from 'child_process';
const ROOT = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + String(i).slice(0, 1500) : '')); };
let out = '', code = 0;
try { out = execFileSync('python3', [path.join(ROOT, 'tools/usspell.py'), ROOT, '--check'], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); code = e.status || 1; }
ok('1 no British spelling in any English UI string / e-mail / comment (labour, colour, centre, organise, licence, cheque)', code === 0, out);
const app = fs.readFileSync(path.join(ROOT, 'subportal-app/src/App.jsx'), 'utf8');
ok('2 the sign-up button says "Subcontractor (labor)"', /acctSub: 'Subcontractor \(labor\)'/.test(app) && !/\(labour\)/.test(app));
const bundle = fs.readdirSync(path.join(ROOT, 'subportal/assets')).filter(f => /^index-.*\.js$/.test(f)).map(f => fs.readFileSync(path.join(ROOT, 'subportal/assets', f), 'utf8')).join('\n');
ok('3 the built bid site has no "labour" / "colour" / "cheque" in English', !/\b(labour|colour|Cheque date)\b/i.test(bundle.replace(/Ls\([^()]*\)/g, '')));
ok('4 Spanish left as it is ("Cheque" in the Spanish argument)', /Ls\('Check', 'Cheque'\)/.test(app));
/* the checker itself: a planted "labour" in an English string is caught */
const tmp = fs.mkdtempSync('/dev/shm/usspell-');
fs.writeFileSync(path.join(tmp, 'portal-app.js'), "var T = { en: { b: 'Subcontractor (labour)' } };\n");
let c2 = 0; try { execFileSync('python3', [path.join(ROOT, 'tools/usspell.py'), tmp, '--check'], { encoding: 'utf8' }); } catch (e) { c2 = e.status || 1; }
ok('5 the check fails on a planted "labour"', c2 === 1);
fs.rmSync(tmp, { recursive: true, force: true });
const fails = R.filter(x => !x).length;
console.log(fails ? 'FAILED ' + fails + ' of ' + R.length : 'ALL ' + R.length + ' PASS');
process.exit(fails ? 1 : 0);
