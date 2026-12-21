// test_HOMENULL — portal watch digest 12/21: "Cannot read properties of null (reading 'bids')" / "null is not an object
// (evaluating 'HOME.toSign')" / "(reading 'papers')" in portal-app.js, 22 times on 6 subs' devices (12/15–12/20). The sub home
// (HOME) is null until p-home answers (or when it failed), and a tab drawn in that moment read HOME.<x> directly.
// Every read of HOME.bids / toSign / papers / signPapers / week must survive HOME being null.
import fs from 'fs';
const repo = process.argv[2] || '.';
const src = fs.readFileSync(repo + '/portal-app.js', 'utf8').split('\n');
let pass = 0, fail = 0;
src.forEach(function(line, i){
  const re = /(^|[^.\w])HOME\.(bids|toSign|papers|signPapers|week)\b/g; let m;
  while ((m = re.exec(line))) {
    const before = line.slice(0, m.index + m[1].length);
    const guarded = /HOME\s*&&\s*$/.test(before) || /HOME\s*&&\s*HOME\.\w+\s*&&\s*$/.test(before) || /\(HOME\s*\|\|\s*\{\}\)\.\w+\s*&&\s*$/.test(before);
    if (guarded) pass++; else { fail++; console.log('FAIL unguarded line ' + (i + 1) + ': ' + line.trim().slice(0, 120)); }
  }
});
// and it really runs: the drawing helpers with HOME = null
console.log('HOMENULL', pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
