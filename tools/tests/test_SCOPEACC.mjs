// test_SCOPEACC.mjs [worktree] — patch SCOPEACC: is the 📐 Plans → Scopes finder still finding the RIGHT scopes, and is its % honest?
// Owner 12/16: "That automatic scope finder from plans and estimator tool for me to review needs to be top notch. I need to make sure it's
// still finding correct scopes and it has an accurate percentage."
//   B. THE BENCHMARK — 15 made-up, hand-labelled plan / spec sets (tools/tests/scopeacc/docs.mjs: residential remodel, kitchen / bath, roof,
//      commercial TI, multi-trade, MEP-heavy, sitework only, a spec book, a scan (OCR), misleading "NIC / by owner / no roofing work" notes,
//      an RFP scope of work, a metal building with concrete by others, title-only sheets, "existing to remain", spec sections) — the REAL rule
//      pass (pdftext → _lib/planscope.js ruleRead → mergeDrafts; no AI, no network) → per trade and overall precision / recall, every false
//      positive with the words that triggered it, every miss. Floors below: a change that loses accuracy fails here.
//   C. CALIBRATION — every trade found (kept or asked) with its stated % → a reliability table by bucket (does "~90 %" come true ~90 % of
//      the time?) over the benchmark + the standing ESTBENCH sets; each tier's % in /scopeacc-core.js must equal what the bench measures.
//   E. EVIDENCE — each kept scope says WHY ("found: '60 MIL TPO MEMBRANE' on sheet A-501 · spec 07 54 23") with the file + page to jump to.
//   R. THE REVIEW — lowest % first, ✅ Keep / ✖ Not in scope / ✏️ Rename, "Accept all ≥ 90 %" only for scopes with evidence, labels only.
//   S. THE SERVER — op 'scopelabels' keeps labels only (no job, no words); ?planpage signs one plan file for staff; drafts keep conf on save.
//   U. THE PAGE — scopeacc-ui.js (no alert / confirm / prompt, no navy, no timers), patch_SCOPEACC.py idempotent, the planscope copy in step.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_SCOPEACC.mjs [worktree]
import path from 'path'; import fs from 'fs'; import os from 'os'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ok   ' : '  FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-test';
globalThis.fetch = async (u) => { throw new Error('no network in this test: ' + u); };
const PS = require(ROOT + '/netlify/functions/_lib/planscope.js'), PDFT = require(ROOT + '/netlify/functions/_lib/pdftext.js'), A = require(ROOT + '/scopeacc-core.js');
const G = await import(ROOT + '/planbuilder/tests/plangen.mjs');
const { DOCS } = await import(ROOT + '/tools/tests/scopeacc/docs.mjs');
const { FIXTURES } = await import(ROOT + '/tools/tests/bench/fixtures.mjs');
const pc = v => v == null ? '—' : Math.round(v * 1000) / 10 + '%';

/* ── read one set the way the server does (IO.build): words of each page; a scan → the OCR text (simulated here, offline) ── */
function readSet(id, bytes, ocr){
  const text = PDFT.text(Buffer.from(bytes)), rd = PDFT.readable(text);
  let pages = text.split(/\f/).map(x => x.trim()).filter(Boolean), via = 'text';
  if (!rd.ok) { if (!ocr) return { unreadable: true, drafts: [] }; pages = ocr.split(/\f/).map(x => x.trim()).filter(Boolean); via = 'scan'; }
  const file = { name: id + '.pdf', pages, ocr: via === 'scan' };
  const rule = PS.ruleRead([file], {});
  const drafts = PS.mergeDrafts(rule, [], [], {}, PS.squash(pages.join('\n')));
  return { drafts, rule, via };
}
function predsOf(drafts, truth){
  const by = {};
  drafts.forEach(d => { const k = A.tradeKey(d.trade); if (!k) return; const pct = typeof d.conf === 'number' ? d.conf : d.question ? 30 : d.mark === '✅' ? 90 : 70, kept = !d.question;   /* before SCOPEACC: the marks read as ✅ ≈ 90 %, ⚠ ≈ 70 %, a question ≈ 30 % */
    const trig = d.evidence && d.evidence.length ? A.evidenceText(d.evidence, 1) : ((d.inclusions || [])[0] || {}).text || ((d.refs || [])[0] || {}).ref || d.why || '';
    const cur = by[k]; if (!cur || (kept && !cur.kept) || (kept === cur.kept && pct > cur.pct)) by[k] = { k, trade: d.trade, pct, kept, tier: d.tier || (d.question ? 'question' : d.mark === '✅' ? 'mark-ok' : 'mark-warn'), right: truth.indexOf(k) > -1, trig, d }; });
  return Object.values(by);
}

/* ════════ B. the benchmark ════════ */
console.log('\n── B. the labelled benchmark (' + DOCS.length + ' made-up sets) ──');
ok('B0 at least 12 labelled sets, each with its true trades', DOCS.length >= 12 && DOCS.every(d => d.truth.length && d.truth.every(k => A.tradeKey(k) === k)), DOCS.filter(d => !d.truth.every(k => A.tradeKey(k) === k)).map(d => d.id));
const results = [], allPreds = [], FP = [], FN = [];
for (const doc of DOCS) {
  const rs = readSet(doc.id, doc.pdf(G), doc.ocr), P = predsOf(rs.drafts, doc.truth), kept = P.filter(p => p.kept).map(p => p.k);
  results.push({ id: doc.id, truth: doc.truth, kept, preds: P, rs });
  P.forEach(p => allPreds.push(Object.assign({ doc: doc.id }, p)));
  P.filter(p => p.kept && !p.right).forEach(p => FP.push(doc.id + ': ' + p.trade + ' ← ' + p.trig));
  doc.truth.filter(k => kept.indexOf(k) < 0).forEach(k => { const q = P.find(p => p.k === k); FN.push(doc.id + ': ' + A.keyLabel(k) + (q ? ' (asked, ' + q.pct + '%: ' + (q.d.why || q.trig) + ')' : ' (not found)')); });
}
const M = A.prf(results);
console.log('  set'.padEnd(24) + 'truth  kept  tp  fp  fn');
results.forEach(r => { const m = A.prf([r]); console.log('  ' + r.id.padEnd(22) + String(r.truth.length).padStart(5) + String(r.kept.length).padStart(6) + String(m.tp).padStart(4) + String(m.fp).padStart(4) + String(m.fn).padStart(4)); });
console.log('\n  per trade        tp  fp  fn  precision  recall');
Object.keys(M.byTrade).sort().forEach(k => { const x = M.byTrade[k]; console.log('  ' + A.keyLabel(k).padEnd(16) + String(x.tp).padStart(3) + String(x.fp).padStart(4) + String(x.fn).padStart(4) + pc(x.p).padStart(11) + pc(x.r).padStart(8)); });
console.log('\n  OVERALL precision ' + pc(M.precision) + ' · recall ' + pc(M.recall) + ' · tp ' + M.tp + ' fp ' + M.fp + ' fn ' + M.fn);
console.log('  false positives (trigger):' + (FP.length ? '\n    ' + FP.join('\n    ') : ' none'));
console.log('  false negatives:' + (FN.length ? '\n    ' + FN.join('\n    ') : ' none'));
const HO = A.prf(results.filter(r => DOCS.find(d => d.id === r.id).heldout));
console.log('  held-out sets only (written after the first fixes): precision ' + pc(HO.precision) + ' · recall ' + pc(HO.recall) + '  (their first, untuned run: 96.8 % / 93.8 %; before SCOPEACC: 94.7 % / 56.3 %)');
ok('B1 overall precision ≥ 95 % (95.5 % before SCOPEACC)', M.precision >= 0.95, FP);
ok('B2 overall recall ≥ 95 % (65.3 % before SCOPEACC)', M.recall >= 0.95, FN);
ok('B3 no trade below 80 % recall with 3+ labelled sets', Object.keys(M.byTrade).every(k => { const x = M.byTrade[k]; return x.tp + x.fn < 3 || x.r >= 0.8; }), M.byTrade);
const byId = Object.fromEntries(results.map(r => [r.id, r]));
const kept = id => byId[id].kept;
ok('B4 negation: "NO ROOFING WORK", "PAINT BY OWNER", "CARPET: N.I.C.", "EXISTING HVAC TO REMAIN", "BY TENANT\'S CONTRACTOR", "NOT IN CONTRACT" → none of those kept',
  ['roofing', 'paint', 'flooring', 'hvac', 'electrical', 'fire'].every(k => kept('misleading-notes').indexOf(k) < 0), kept('misleading-notes'));
ok('B5 "ARCHITECTURAL: NO WORK" + "EXISTING … TO REMAIN" → no doors / drywall / ceilings on the MEP set', ['openings', 'drywall', 'ceilings'].every(k => kept('mep-heavy').indexOf(k) < 0), kept('mep-heavy'));
ok('B6 "CARPET TILE" is flooring, "ACOUSTICAL CEILING TILE" is ceilings, painting door frames is not a door scope', kept('sow-rfp').indexOf('tile') < 0 && kept('sow-rfp').indexOf('openings') < 0, kept('sow-rfp'));
ok('B7 a spec book: section numbers map to their trade (09 65 → flooring, 23 xx → HVAC, 26 51 → electrical, 07 92 sealants → nothing new)', ['flooring', 'hvac', 'electrical', 'roofing'].every(k => kept('spec-book').indexOf(k) > -1) && kept('spec-book').length === 8, kept('spec-book'));
ok('B8 a scan read by OCR ("GYPSUM B0ARD", "SHlNGLES", "W00D STUDS") still finds framing / drywall / concrete / roofing / door', ['framing', 'drywall', 'concrete', 'roofing', 'openings'].every(k => kept('scanned-addition').indexOf(k) > -1), kept('scanned-addition'));
ok('B9 "CONCRETE … BY OTHERS" is not ours, "… BY THE PEMB SUPPLIER" still leaves the metal building ours', kept('metal-bldg-by-others').indexOf('concrete') < 0 && kept('metal-bldg-by-others').indexOf('metal-building') > -1, kept('metal-bldg-by-others'));
ok('B10 "CONCRETE CURB AND GUTTER" is not a gutters scope', kept('sitework-only').indexOf('gutters') < 0, kept('sitework-only'));

/* ════════ C. calibration ════════ */
console.log('\n── C. is the % honest? ──');
const pool = allPreds.slice();
for (const f of FIXTURES) { if (f.expected.unreadable) continue; const truth = Array.from(new Set(f.expected.scopes.map(A.tradeKey))); const rs = readSet('bench-' + f.id, f.pdf(G), null); predsOf(rs.drafts, truth).forEach(p => pool.push(Object.assign({ doc: 'bench:' + f.id }, p))); }
const REL = A.reliability(pool);
console.log('  bucket     n   stated  observed  gap   (' + pool.length + ' trades found over ' + DOCS.length + ' SCOPEACC sets + ' + FIXTURES.filter(f => !f.expected.unreadable).length + ' ESTBENCH sets)');
REL.rows.forEach(r => console.log('  ' + (r.lo + '–' + r.hi + '%').padEnd(9) + String(r.n).padStart(3) + (r.stated == null ? '—' : r.stated + '%').padStart(9) + (r.observed == null ? '—' : r.observed + '%').padStart(10) + (r.gap == null ? '—' : r.gap).toString().padStart(5)));
console.log('  expected calibration error (weighted gap): ' + REL.ece + ' points');
const TC = A.tierCounts(pool);
console.log('\n  tier       found  right  measured%  stated%');
A.TIERS.forEach(t => { const c = TC[t.id] || { n: 0, right: 0 }; console.log('  ' + t.id.padEnd(10) + String(c.n).padStart(6) + String(c.right).padStart(7) + String(A.pctOf(c.n, c.right)).padStart(10) + String(A.pctOf(t.n, t.right)).padStart(9)); });
ok('C1 every prediction carries a numeric % (draft.conf) and a tier', pool.every(p => typeof p.d.conf === 'number' && A.tierById(p.d.tier)), pool.filter(p => typeof p.d.conf !== 'number').map(p => p.doc + ':' + p.trade).slice(0, 8));
ok('C2 each tier\'s stated % is what the benchmark measures (re-measure → update TIERS in scopeacc-core.js)', A.TIERS.every(t => { const c = TC[t.id] || { n: 0, right: 0 }; return c.n === t.n && c.right === t.right; }),
  A.TIERS.map(t => ({ id: t.id, stored: [t.n, t.right], measured: [(TC[t.id] || {}).n || 0, (TC[t.id] || {}).right || 0] })));
ok('C3 calibrated: weighted gap between stated % and observed % ≤ 8 points', REL.ece <= 8, REL);
ok('C4 the ≥ 90 % bucket comes true ≥ 90 % of the time', (() => { const r = REL.rows[REL.rows.length - 1]; return r.n >= 10 && r.observed >= 90; })(), REL.rows);
ok('C5 never 100 %: the % is capped at ' + A.CAP, pool.every(p => p.d.conf <= A.CAP));

/* ════════ E. evidence ════════ */
console.log('\n── E. evidence on each scope ──');
const keptD = results.flatMap(r => r.preds.filter(p => p.kept).map(p => Object.assign({ doc: r.id }, p)));
ok('E1 every kept scope has evidence: the words, the sheet / section, the file and page to jump to', keptD.every(p => (p.d.evidence || []).some(e => e.quote && e.file && e.page >= 1)), keptD.filter(p => !(p.d.evidence || []).some(e => e.quote && e.file && e.page >= 1)).map(p => p.doc + ':' + p.trade));
const tpo = byId['multi-trade'].preds.find(p => p.k === 'roofing');
ok('E2 the why reads like "found: “60 MIL TPO MEMBRANE …” on sheet A-501"', tpo && /found: “60 MIL TPO MEMBRANE[^”]*” on sheet A-501/.test(tpo.d.confWhy || ''), tpo && tpo.d.confWhy);
const sb = byId['spec-book'].preds.find(p => p.k === 'flooring');
ok('E3 a spec-only scope cites the section ("spec 09 65 13 RESILIENT BASE …") and its page', sb && /spec 09 65 13 RESILIENT BASE/.test(sb.d.confWhy || '') && sb.d.evidence.some(e => e.page === 1), sb && sb.d);
const neg = byId['misleading-notes'].preds.find(p => p.k === 'roofing');
ok('E4 a trade given to others shows the words that gave it away, low %', !neg || (neg.d.question && neg.d.conf < 50 && /NO ROOFING WORK/.test(neg.d.confWhy || neg.d.why || '')), neg && neg.d);
const scanR = byId['scanned-addition'].preds.find(p => p.k === 'roofing');
ok('E5 a scan says it was read from a scan (its own tier)', scanR && scanR.d.tier === 'ocr' && /scan/i.test(scanR.d.confLabel || ''), scanR && scanR.d);
ok('E6 no prices and no invented quantities in any evidence or why', keptD.every(p => !PS.hasPrice(p.d.confWhy || '') && (p.d.evidence || []).every(e => !PS.hasPrice(e.quote))));

/* ════════ R. the review ════════ */
console.log('\n── R. the one-tap review ──');
const ds = JSON.parse(JSON.stringify(byId['commercial-ti'].rs.drafts.concat(byId['misleading-notes'].rs.drafts)));
ds.push({ id: 'x1', trade: 'Paint', conf: 95, tier: 'doc', evidence: [] });   /* a high % with no evidence: never accepted in bulk */
ds.push(...pool.filter(p => p.d.question).slice(0, 2).map(p => JSON.parse(JSON.stringify(p.d))));   /* the questions the bench asked (given to others) */
const ord = A.order(ds);
ok('R1 lowest % first', ord.every((d, i) => i === 0 || A.confOf(ord[i - 1]) <= A.confOf(d)) && A.confOf(ord[0]) < A.confOf(ord[ord.length - 1]), ord.map(d => d.conf));
const n90 = A.acceptAll(ds, 90, 'Demo Estimator', '2026-12-16T15:00:00Z');
ok('R2 "Accept all ≥ 90 %" keeps only scopes at ≥ 90 % WITH evidence (not the bare 95 %, not a question)', n90 > 0 && ds.every(d => d.review ? d.conf >= 90 && A.hasEvidence(d) : !(d.conf >= 90 && A.hasEvidence(d) && !d.question)) && !ds.find(d => d.id === 'x1').review, ds.map(d => [d.trade, d.conf, !!d.review]));
const q = ds.find(d => d.question); A.decide(q, 'keep', '', 'Demo Estimator');
ok('R3 ✅ Keep on a question → posted (skip off, question off), the old % remembered', q.skip === false && q.question === false && q.review.was.question === true);
const p = ds.find(d => !d.review); A.decide(p, 'no', '', 'Demo Estimator');
ok('R4 ✖ Not in scope → unticked', p.skip === true && p.review.decision === 'no');
const rn = ds.find(d => d.review && d.review.decision === 'keep' && d !== q); A.decide(rn, 'rename', 'Acoustic ceilings', 'Demo Estimator');
ok('R5 ✏️ Rename → the new trade name, kept, the original remembered', rn.trade === 'Acoustic ceilings' && rn.review.was.trade !== 'Acoustic ceilings' && rn.skip === false);
const labels = ds.map(A.labelOf).filter(Boolean);
ok('R6 labels are labels only: trade key, tier, %, decision — no job, no names, no words from the plans', labels.length >= 3 && labels.every(l => Object.keys(l).sort().join() === 'decision,k,pct,q,right,tier,to') && !JSON.stringify(labels).match(/Demo|OFFICE|SUITE|GYPSUM|\.pdf|A-\d/), labels);
ok('R7 cleanLabel drops anything else a page might send', JSON.stringify(A.cleanLabel({ k: 'TPO roofing', tier: 'words', pct: 88, decision: 'no', job: 'Sample Job', quote: 'TPO', by: 'x@y' })) === '{"k":"roofing","tier":"words","pct":88,"q":false,"decision":"no","to":"","right":false}' && A.cleanLabel({ decision: 'maybe', k: 'x' }) === null);
const realRel = A.reliability(labels);
ok('R8 the reviewer labels give the same reliability table (the nightly "real accuracy")', realRel.n === labels.length && realRel.rows.length === A.BUCKETS.length);

/* ════════ S. the server ════════ */
console.log('\n── S. the server ──');
const IO = require(ROOT + '/netlify/functions/_lib/planscope-io.js'), F = require(ROOT + '/netlify/functions/planscope.js');
const ROWS = {}; let WHO = { ok: true, admin: false, estimator: true, name: 'Demo Estimator', email: 'est@example.test' };
Object.assign(IO._D, { getRow: async (c, id) => ROWS[c + '/' + id] ? { data: JSON.parse(JSON.stringify(ROWS[c + '/' + id])) } : null, putRow: async (c, id, data) => { ROWS[c + '/' + id] = JSON.parse(JSON.stringify(data)); }, now: () => Date.parse('2026-12-16T15:00:00Z'),
  plansOf: async () => [{ name: 'multi-trade.pdf', fileRef: 'staff/p/multi.pdf', category: 'Plans' }], sign: async ref => ref === 'staff/p/multi.pdf' ? 'https://sb.test/storage/v1/object/sign/x?token=t' : '' });
F._t.D.whoIs = async () => WHO;
const call = async (method, body, qs) => { const r = await F.handler({ httpMethod: method, headers: { origin: 'https://crm.grayco-cs.com' }, body: body ? JSON.stringify(body) : undefined, queryStringParameters: qs || {} }); return { code: r.statusCode, j: JSON.parse(r.body || '{}') }; };
let r1 = await call('POST', { op: 'scopelabels', labels: labels.concat([{ k: 'Paint', tier: 'doc', pct: 97, decision: 'keep', job: 'Secret Job Name', quote: 'PAINT BY OWNER' }]) });
const stored = JSON.stringify(ROWS['scopeacc/labels'] || {});
ok('S1 op scopelabels saves the cleaned labels (no job name, no plan words, no reviewer)', r1.code === 200 && r1.j.saved === labels.length + 1 && !/Secret|PAINT BY|Demo|est@/.test(stored) && /"k":"paint"/.test(stored), [r1, stored.slice(0, 300)]);
WHO = { ok: true, admin: true, name: 'Demo Owner', email: 'own@example.test' };
r1 = await call('GET', null, { scopelabels: '1' });
ok('S2 ?scopelabels=1 (Owners / admins): the real-accuracy table from the labels', r1.code === 200 && r1.j.n === labels.length + 1 && Array.isArray(r1.j.reliability.rows), r1);
WHO = { ok: true, estimator: true, name: 'Demo Estimator', email: 'est@example.test' };
r1 = await call('GET', null, { scopelabels: '1' });
ok('S3 … not for an estimator', r1.code === 403);
r1 = await call('GET', null, { planpage: 'job_demo1', file: 'multi-trade.pdf', page: '3' });
ok('S4 ?planpage: a signed link to that plan file at that page (staff)', r1.code === 200 && /^https:\/\/sb\.test\/.+#page=3$/.test(r1.j.url), r1);
r1 = await call('GET', null, { planpage: 'job_demo1', file: 'other.pdf', page: '1' });
ok('S5 ?planpage: a file not on that job → 404', r1.code === 404);
WHO = { ok: false, code: 401, error: 'Please sign in.' };
r1 = await call('GET', null, { planpage: 'job_demo1', file: 'multi-trade.pdf', page: '1' });
ok('S6 ?planpage: signed out → 401', r1.code === 401);
const saved = PS.cleanDraft(Object.assign({}, tpo.d, { review: { decision: 'keep', at: '2026-12-16T15:00:00Z', by: 'Demo Estimator', was: { trade: 'TPO roofing', conf: tpo.d.conf, tier: tpo.d.tier } } }), tpo.d, 'Demo Estimator', '2026-12-16T15:00:00Z');
ok('S7 a saved draft keeps its %, tier, why, evidence and the review', saved.conf === tpo.d.conf && saved.tier === tpo.d.tier && saved.confWhy === tpo.d.confWhy && saved.evidence.length === tpo.d.evidence.length && saved.review.decision === 'keep');
const pub = PS.publish({ id: 'j', tradeScopes: [], tradesSought: '' }, { drafts: [saved] }, [], 'Demo', '2026-12-16T15:00:00Z');
ok('S8 publishing to the bid site never carries the %, tier or evidence', !/conf|evidence|tier|found:/.test(JSON.stringify(pub.job.tradeScopes)), pub.job.tradeScopes);

/* ════════ U. the page ════════ */
console.log('\n── U. the review page ──');
const UI = fs.readFileSync(ROOT + '/scopeacc-ui.js', 'utf8'), CORE = fs.readFileSync(ROOT + '/scopeacc-core.js', 'utf8');
ok('U1 no alert / confirm / prompt, no navy, no timers that call the cloud', !/\b(alert|confirm|prompt)\s*\(/.test(UI) && !/navy|#000080|#001f3f|#0a1f44/i.test(UI + CORE) && !/setInterval|setTimeout\([^)]*fetch/.test(UI));
ok('U2 no model names in the new code', !/claude|anthropic|opus|sonnet|haiku|gpt/i.test(UI + CORE));
ok('U3 phone-friendly: one column under 640 px, 44 px tap targets', /@media\s*\(max-width:\s*640px\)/.test(UI) && /min-height:\s*44px/.test(UI));
ok('U4 the three one-tap buttons + "Accept all ≥ 90 %" + jump to the page', /✅ Keep/.test(UI) && /✖ Not in scope/.test(UI) && /✏️ Rename/.test(UI) && /Accept all ≥ 90/.test(UI) && /planpage/.test(UI));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopeacc-')); fs.copyFileSync(ROOT + '/index.html', tmp + '/index.html'); fs.copyFileSync(ROOT + '/tools/planscope.js', tmp + '/planscope.js');
const run = () => execFileSync('python3', [ROOT + '/tools/patch_SCOPEACC.py', tmp + '/index.html', tmp + '/planscope.js'], { encoding: 'utf8' });
let o1 = '', o2 = ''; try { o1 = run(); o2 = run(); } catch (e) { o1 = String(e.stdout || e.message); }
const IX = fs.readFileSync(ROOT + '/index.html', 'utf8');
ok('U5 patch_SCOPEACC.py: the second run says "already patched"', /already patched/.test(o2), [o1, o2]);
ok('U6 index.html loads scopeacc-core.js + scopeacc-ui.js once, and the 📝 Draft scopes tab shows "✅ Review scopes" + the % per trade', (IX.match(/<script src="scopeacc-core\.js"><\/script>/g) || []).length === 1 && (IX.match(/<script src="scopeacc-ui\.js"><\/script>/g) || []).length === 1 && /data-psc="sareview"/.test(IX) && /data-psc="sareview"/.test(fs.readFileSync(ROOT + '/tools/planscope.js', 'utf8')));
fs.rmSync(tmp, { recursive: true, force: true });

const pass = R.filter(Boolean).length; console.log('\n' + pass + ' passed, ' + (R.length - pass) + ' failed');
process.exit(R.length - pass ? 1 : 0);
