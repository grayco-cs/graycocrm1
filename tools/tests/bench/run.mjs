// patch ESTFIX6 — the bench runner (shared by test_ESTBENCH.mjs): each synthetic fixture → the CRM's own Plans → Scopes RULE pass
// (pdftext → _lib/planscope.js ruleRead → mergeDrafts, no AI, no network) → scope lines kept (questions are not lines) + stated
// quantities → scored with /estfix6-core.js scoreBench (scope %, quantity hits, false extras). Never a price.
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const PS = require(ROOT + '/netlify/functions/_lib/planscope.js');
const PDFT = require(ROOT + '/netlify/functions/_lib/pdftext.js');
const E6 = require(ROOT + '/estfix6-core.js');
const G = await import(ROOT + '/planbuilder/tests/plangen.mjs');
const { FIXTURES } = await import('./fixtures.mjs');
export async function runBench() {
  const out = [];
  for (const f of FIXTURES) {
    const bytes = Buffer.from(f.pdf(G)), text = PDFT.text(bytes), rd = PDFT.readable(text);
    const pages = text.split(/\f/).map(x => x.trim()).filter(Boolean);
    const rule = rd.ok ? PS.ruleRead([{ name: f.id + '.pdf', pages }], { role: f.role || '' }) : { tradeRefs: {}, counts: [], stated: [], strong: {}, questions: [] };
    const drafts = rd.ok ? PS.mergeDrafts(rule, [], [], {}, PS.squash(pages.join('\n'))) : [];
    const kept = drafts.filter(d => !d.question);
    const got = { scopes: kept.map(d => d.trade), quantities: kept.flatMap(d => (d.counts || []).filter(c => c.qty != null).map(c => ({ item: c.item, qty: c.qty, unit: c.unit }))).concat((rule.stated || []).map(q => ({ item: q.item, qty: q.qty, unit: q.unit }))) };
    const sc = E6.scoreBench(f.expected, got);
    const unreadableOk = f.expected.unreadable ? !rd.ok : rd.ok;
    out.push({ id: f.id, kind: f.kind, scopePct: sc.scopePct, scopeHits: sc.scopeHits, scopeTotal: sc.scopeTotal, qtyHits: sc.qtyHits, qtyTotal: sc.qtyTotal, falseExtras: sc.falseExtras, missing: sc.missing, unreadableOk,
      questions: drafts.filter(d => d.question).map(d => d.trade), cited: kept.every(d => (d.inclusions || []).length && d.inclusions.every(x => x.ref)), drafts: kept });
  }
  return out;
}
