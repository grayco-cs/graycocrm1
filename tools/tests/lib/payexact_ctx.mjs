// payexact_ctx.mjs — a page made of lifted scripts gets the one payroll rule the way index.html loads it (<script src="payexact-core.js">).
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
export function rules(ctx) {
  const a = process.argv[2] || '', dirs = [a, a && path.dirname(a), path.join(HERE, '../../..')].filter(Boolean), f = dirs.map(d => path.join(d, 'payexact-core.js')).find(x => { try { return fs.statSync(x).isFile(); } catch (e) { return false; } });
  if (f) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx);
  return ctx;
}
