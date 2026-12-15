/* ============================================================================
   GrayCo — SPECIFIED MATERIALS from the plans / specs, straight to the subs (patch SPECMATS, owner 12/15:
   "We should automatically give all subs the materials or specced materials if notified in notes of the project" ·
   "If we havnt put a scope in at the least show them materials for their trade").
   netlify/functions/_lib/specmats.js — pure (no network). The reading side runs inside the plan read (_lib/planscope-io.js build).

   WHAT IT READS (never invents — every line is a quote of the documents with its source):
     · spec sections: PART 2 – PRODUCTS → "Manufacturers:" lists, "Basis-of-Design Product:", "<Product>: <spec>" lines
     · drawing sheets: general notes / keynotes / legend + schedule rows that name a brand, a model / series, "basis of design",
       "or equal" / "no substitutions"
     · the AI pass of the plan read (planscope TOOL → trades[].specMaterials) — each line kept ONLY when its words are in the
       documents (verifySpec), like verifyCount for numbers
   NEVER: a quantity (notakeoff.strip), a price (planscope hasPrice — the line is dropped), a trade guess to a sub (a line whose trade
   the reading is not sure of stays on the staff list until staff give it a trade).
   STAFF: hide / edit any line (ps.specEdits[id]) — the edit wins over every re-read (the id is the trade + item + spec of the line read).
   SUBS: job.specMats (written by planscope-io pushJob; the bid site save never takes it from a page) → subJobView → forSub():
         the groups of the trades that sub is invited to / bids (all of them for a supplier / a sub with no trade, or whose trade matches
         none — the same fallback as the scope text), each marked noScope
         when GrayCo has not written a scope for that trade yet (the page shows the materials in the scope's place).
   Tests: tools/tests/test_SPECMATS_fn.mjs
   ========================================================================== */
'use strict';
const crypto = require('crypto');
function P(){ return require('./planscope.js'); }
function N(){ return require('./notakeoff.js'); }
function TG(){ return require('./tradeguess.js'); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function squash(t){ return low(t).replace(/[^a-z0-9]+/g, ' ').trim(); }
function norm(t){ return low(t).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }

const MAX = { perSection: 14, perPage: 14, lines: 160, perTrade: 40 };
const SUBS_NO = /\bno\s+substitut\w*|\bsubstitut\w*\s+(?:are\s+|is\s+|will\s+|shall\s+)?not\s+(?:be\s+)?(?:permitted|allowed|accepted|acceptable|considered)|\bwithout\s+substitut\w*/i;
const SUBS_EQ = /\bor\s+(?:an?\s+)?(?:approved\s+)?equal\b|\bapproved\s+equal\b|\bor\s+equivalent\b|\bequal\s+as\s+approved\b/i;
/* manufacturers that show up on GrayCo's plans (a name alone is a signal; the line still has to be in the documents) */
const BRANDS = ['sherwin[- ]?williams', 'benjamin moore', 'ppg', 'behr', 'glidden', 'tnemec', 'armstrong', 'usg', 'certainteed', 'national gypsum', 'georgia[- ]pacific', 'gold bond', 'sheetrock', 'durock', 'firecode', 'densglass', 'densarmor',
  'clarkdietrich', 'rockfon', 'mohawk', 'shaw contract', 'shaw industries', 'tarkett', 'mannington', 'johnsonite', 'roppe', 'daltile', 'american olean', 'crossville', 'schluter', 'mapei', 'laticrete', 'custom building products',
  'formica', 'wilsonart', 'corian', 'cambria', 'silestone', 'lithonia', 'acuity', 'cooper lighting', 'hubbell', 'leviton', 'lutron', 'legrand', 'pass ?(?:&|and) ?seymour', 'square d', 'eaton', 'siemens', 'schlage', 'sargent', 'corbin russwin',
  'von duprin', 'lcn', 'ives', 'hager', 'mckinney', 'rockwood', 'glynn[- ]johnson', 'pemko', 'steelcraft', 'ceco', 'curries', 'republic doors?', 'masonite', 'vt industries', 'andersen', 'pella', 'marvin', 'milgard', 'jeld[- ]?wen',
  'kawneer', 'ykk', 'oldcastle', 'tubelite', 'efco', 'gaf', 'owens corning', 'johns manville', 'carlisle', 'firestone', 'versico', 'duro[- ]last', 'tremco', 'sika', 'simpson strong[- ]tie', 'james hardie', 'hardieplank', 'hardiepanel',
  'lp smartside', 'trex', 'azek', 'dryvit', 'stoguard', 'sto corp', 'greenheck', 'ruskin', 'titus', 'mitsubishi', 'daikin', 'trane', 'carrier', 'lennox', 'goodman', 'rheem', 'a\\.? ?o\\.? smith', 'bradford white', 'rinnai', 'navien',
  'kohler', 'american standard', 'sloan', 'zurn', 'elkay', 'haws', 'bradley', 'toto', 'moen', 'chicago faucets', 'symmons', 'watts', 'oatey', 'uponor', 'viega', 'charlotte pipe', 'victaulic', 'bobrick', 'koala kare', 'bilco', 'velux',
  'kalwall', 'larsen', 'jl industries', 'nystrom', 'inpro', 'construction specialties', 'gerflor', 'altro', 'forbo', 'patcraft', 'milliken', 'stonhard', 'viking', 'tyco', 'reliable automatic', 'notifier', 'simplex', 'knauf', 'rockwool',
  'roxul', 'thermafiber', 'tyvek', 'typar', 'hilti', 'blum', 'hafele', 'whirlpool', 'frigidaire', 'wooster', 'musson', 'pittsburgh paints', 'valspar', 'dur-?o-?wal', 'hohmann', 'wire-?bond', 'mbci', 'butler manufacturing', 'nucor',
  'varco pruden', 'metl-?span', 'kingspan', 'centria', 'atas', 'petersen aluminum', 'pac-?clad', 'firestone building', 'polyglass', 'grace', 'henry company', 'quikrete', 'sakrete', 'w\\. ?r\\. meadows'];
const BRAND_RX = new RegExp('\\b(?:' + BRANDS.join('|') + ')\\b', 'i');
const SIGNAL_RX = /\bbasis[- ]of[- ]design\b|\bmanufacturer'?s?\b|\bmfr\.?\b|\bmodel\s*(?:no\.?|#|number)?\s*[:#]?\s*[A-Z0-9]|\bseries\s+[A-Z0-9]|\bor\s+(?:approved\s+)?equal\b|\bapproved\s+equal\b|\bno\s+substitut/i;
const SPEC_RX = /\bASTM\b|\bANSI\b|\bUL\b|\bNFPA\b|\btype\s+[A-Z0-9]|\b\d+(?:\/\d+)?\s*(?:"|inch|in\.|mil|mm|ga\.?|gauge)\b|\bgauge\b|\bcolor\b|\bfinish\b|\bmodel\b|\bseries\b|\bR-\d|\bSTC\b|\bNRC\b|\bgrade\b|\bclass\s+[A-Z0-9]|\bstyle\b|\bpattern\b|\bthickness\b|\bfire[- ]rated|\bSW\s?\d{4}\b/i;
/* legend / schedule tags → trades (only when the line itself does not name a trade) */
const TAG_TRADE = [[/^(PT|P|EP|EPX|PNT)-?\d/i, 'Paint'], [/^(CPT|CP|CT?-?CPT|LVT|LVP|VCT|RB|RF|RES|SV|SHV|RT|WD-?FLR|ESD)-?\d/i, 'Flooring'], [/^(CT|PT?-?CT|QT|PORC|T|TL|WT|FT)-?\d/i, 'Tile'],
  [/^(ACT|AC|CLG|ACP)-?\d/i, 'Ceilings'], [/^(SS|QZ|SSM|CTOP|PL|PLAM|HPL)-?\d/i, 'Cabinets'], [/^(WC|LAV|UR|SK|MS|DF|EWC|FD|WH|SH|TUB|MOP)-?\d/i, 'Plumbing'], [/^(HW|HDW)-?\d/i, 'Windows & Doors']];
const SCHED_HEAD = [[/\bDOOR\s+(?:AND\s+FRAME\s+)?SCHEDULE\b|\bHARDWARE\s+(?:SETS?|SCHEDULE)\b/i, 'Windows & Doors', 'door schedule'], [/\bWINDOW\s+SCHEDULE\b/i, 'Windows & Doors', 'window schedule'],
  [/\b(?:ROOM\s+)?FINISH\s+(?:SCHEDULE|LEGEND)\b|\bMATERIALS?\s+(?:LEGEND|SCHEDULE)\b/i, '', 'finish schedule'], [/\bPLUMBING\s+FIXTURE\s+SCHEDULE\b/i, 'Plumbing', 'plumbing fixture schedule'],
  [/\bLIGHT(?:ING)?\s+FIXTURE\s+SCHEDULE\b/i, 'Electrical', 'lighting fixture schedule'], [/\b(?:MECHANICAL|EQUIPMENT|HVAC)\s+(?:EQUIPMENT\s+)?SCHEDULE\b/i, 'HVAC', 'mechanical schedule']];
const NOTE_HEAD = [[/^\s*(?:KEYED\s+NOTES|KEYNOTES|KEY\s+NOTES|SHEET\s+KEYNOTES)\b/i, 'keynote'], [/^\s*(?:GENERAL\s+NOTES|NOTES:|GENERAL\s+[A-Z ]{3,30}NOTES|[A-Z ]{3,30}\s+NOTES:?)\s*$/i, 'note']];

function subsOf(t, fallback){ return SUBS_NO.test(t) ? 'no substitutions' : SUBS_EQ.test(t) ? 'or equal' : (fallback || ''); }
function master(t){ try { return P().master(t); } catch (e) { return s(t); } }
function tradesOf(t){ let l = []; try { l = TG().tradesIn(s(t).replace(new RegExp(BRAND_RX.source, 'ig'), ' ')); } catch (e) { l = []; } const out = []; l.forEach(x => { const m = master(x); if (m && out.indexOf(m) < 0) out.push(m); }); return out; }
function specWords(t){ try { return P().specWords(t); } catch (e) { return s(t); } }
function cap1(t){ t = s(t).toLowerCase(); return t ? t[0].toUpperCase() + t.slice(1) : t; }   /* "GYPSUM BOARD" → "Gypsum board" */
/* quantities out (notakeoff), a price line out (planscope), extra spaces out */
function clean(t, n){ t = s(t); if (!t) return ''; try { if (P().hasPrice(t)) return null; } catch (e) {} t = N().strip(t).replace(/,?\s*\b(?:total|approx\.?|approximately)\b\.?\s*$/i, '').replace(/\s+/g, ' ').replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, '').trim(); return clip(t, n || 240); }
function idOf(trade, item, spec){ return 'sm_' + crypto.createHash('sha1').update(norm(trade) + '|' + squash(item) + '|' + squash(spec)).digest('hex').slice(0, 10); }
function mk(o){
  const item = clean(o.item, 140), spec = clean(o.spec, 280), ref = clip(s(o.ref), 80);
  if (item === null || spec === null || !ref || (!item && !spec)) return null;
  const trade = o.sure && s(o.trade) ? master(o.trade) : '';
  return { id: idOf(trade || 'unsure', item, spec), trade, guess: trade ? '' : clip(s(o.trade), 60), item: item || spec, spec: item ? spec : '', ref, subs: o.subs === 'or equal' || o.subs === 'no substitutions' ? o.subs : '', by: o.by || 'rules', upd: s(o.upd) };
}
/* a note / row → item + spec: the words before the first manufacturer / "or equal" / model are the item, the rest the spec */
function split(t){
  t = s(t).replace(/^\s*(?:\d{1,2}|[A-Z])[.)]\s+/, '');
  const m = BRAND_RX.exec(t) || SIGNAL_RX.exec(t);
  let item = m ? t.slice(0, m.index) : t, spec = m ? t.slice(m.index) : '';
  item = item.replace(/^\s*(?:CONTRACTOR\s+(?:TO|SHALL)\s+)?(?:FURNISH\s+AND\s+INSTALL|PROVIDE\s+AND\s+INSTALL|PROVIDE|INSTALL|FURNISH|USE|ALL)\s+/i, '').replace(/[\s,;:–—-]+(?:BY|AS|FROM|SHALL\s+BE|TO\s+BE)?\s*$/i, '').trim();
  if (item.length < 3) { item = ''; spec = t; }
  /* only "or equal" / "no substitutions" after the item → the whole note is the item (the chip says the rest) */
  if (spec && !squash(spec.replace(SUBS_EQ, ' ').replace(SUBS_NO, ' ').replace(/\b(?:or|by|as|approved)\b/ig, ' '))) { item = t.replace(SUBS_EQ, ' ').replace(SUBS_NO, ' ').replace(/[\s,;:–—-]+(?:BY|AS)?\s*[.,]?\s*$/i, '').replace(/\s+/g, ' ').trim(); spec = ''; }
  return { item, spec };
}

/* ── RULES: spec sections (PART 2 – PRODUCTS) ── */
function specLines(text, file){
  const out = [], T = s(text), heads = [];
  const rx = /SECTION\s+(\d{2})\s?(\d{2})\s?(\d{2})\s*[-–—:]?\s*([A-Z][A-Z0-9 ,&\/'-]{3,60})/g; let m;
  while ((m = rx.exec(T))) heads.push({ at: m.index, code: m[1] + ' ' + m[2] + ' ' + m[3], div: m[1], title: m[4].replace(/\s+/g, ' ').replace(/[-–—:\s]+$/, '').trim() });
  heads.forEach((h, i) => {
    let body = T.slice(h.at, i + 1 < heads.length ? heads[i + 1].at : T.length);
    const p2 = /PART\s*2\s*[-–—.:]?\s*PRODUCTS/i.exec(body); if (!p2) return;
    body = body.slice(p2.index); const p3 = /PART\s*3\s*[-–—.:]?\s*EXECUTION/i.exec(body); if (p3) body = body.slice(0, p3.index);
    const tl = tradesOf(specWords(h.title)), sure = tl.length === 1, trade = tl[0] || ((TG().CSI || {})[h.div] || [])[0] || '';
    const secSubs = subsOf(body, ''), ref = 'Section ' + h.code, what = cap1(h.title);
    const lines = body.split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    let n = 0;
    const push = o => { if (n >= MAX.perSection) return; const l = mk(Object.assign({ trade, sure, ref, by: 'rules' }, o)); if (l) { out.push(l); n++; } };
    for (let k = 0; k < lines.length; k++) {
      const L = lines[k];
      const bod = /^(?:[A-Z]|\d{1,2})\.\s+(?:Basis[- ]of[- ]Design(?:\s+Product)?|Basis\s+of\s+Design)\s*:\s*(.{3,})$/i.exec(L);
      if (bod) { push({ item: what + ' — basis of design', spec: bod[1], subs: subsOf(L, secSubs) }); continue; }
      const mf = /^(?:[A-Z]|\d{1,2})\.\s+(?:Acceptable\s+)?Manufacturers?\s*:\s*(.*)$/i.exec(L);
      if (mf) {
        let names = /subject\s+to\s+compliance|provide\s+(?:products|one)|one\s+of\s+the\s+following/i.test(mf[1]) || !s(mf[1]) ? [] : s(mf[1]).split(/\s*[;,]\s*/);
        let ctx = mf[1];
        for (let q = k + 1; q < lines.length && q < k + 10; q++) {
          const nm = /^(?:[a-z]|\d{1,2})[.)]\s+(.{2,70})$/.exec(lines[q]); if (!nm) { if (/subject\s+to\s+compliance|provide\s+products|one\s+of\s+the\s+following/i.test(lines[q])) { ctx += ' ' + lines[q]; continue; } break; }
          if (/:\s/.test(nm[1]) && !BRAND_RX.test(nm[1])) break;
          names.push(nm[1].replace(/\.$/, '')); ctx += ' ' + lines[q]; k = q;
        }
        names = names.map(x => s(x).replace(SUBS_NO, ' ').replace(SUBS_EQ, ' ').replace(/[\s.,;]+$/, '').trim()).filter(x => x && x.length < 80 && !/^or\s/i.test(x));
        if (names.length) push({ item: what + ' — manufacturers', spec: names.join('; '), subs: subsOf(ctx + ' ' + (lines[k + 1] || ''), secSubs) });
        continue;
      }
      const pr = /^(?:[A-Z]|\d{1,2})\.\s+([A-Z][A-Za-z0-9 ,\/&'()-]{2,50}?)\s*:\s+(.{4,})$/.exec(L);
      if (pr && !/^(source\s+limitations?|performance|regulatory|quality|delivery|submittals?|warranty|general|description|summary|related|definitions?|requirements?|products?|materials?|accessories|sustainab|mock-?ups?|testing|fire[- ]test[- ]response)/i.test(pr[1])
        && (SPEC_RX.test(pr[2]) || BRAND_RX.test(pr[2]) || SIGNAL_RX.test(pr[2]))) push({ item: pr[1], spec: pr[2], subs: subsOf(L, secSubs) });
    }
  });
  return out;
}
/* ── RULES: drawing sheets (notes / keynotes / legends / schedules) ── */
function sheetLines(pageText, sheet, file, page){
  const out = [], lines = s(pageText).split('\n').map(x => x.replace(/\s+/g, ' ').trim()); let ctxNote = '', ctxSched = null, n = 0;
  const base = s(sheet && sheet.no) || (s(file) + ' p' + page);
  lines.forEach(L => {
    if (!L || n >= MAX.perPage) return;
    const sh = SCHED_HEAD.find(x => x[0].test(L)); if (sh) { ctxSched = sh; ctxNote = ''; return; }
    const nh = NOTE_HEAD.find(x => x[0].test(L)); if (nh && L.length < 60) { ctxNote = nh[1]; ctxSched = null; return; }
    if (L.length < 10 || L.length > 400) return;
    const brand = BRAND_RX.test(L), sig = SIGNAL_RX.test(L);
    if (!brand && !sig) return;
    let ref = base, trade = '', sure = false;
    const num = /^(\d{1,2})[.)]\s+/.exec(L), tag = /^([A-Z]{1,4}-?\d{1,3}[A-Z]?)\s+/.exec(L);
    const body0 = L.replace(/^([A-Z]{1,4}-?\d{1,3}[A-Z]?)\s+/, ''), subj = tradesOf(split(body0).item);
    const named = subj.length === 1 ? subj : tradesOf(body0);   /* the item names the trade first ("WALL TILE: … KEYSTONES" is tile, not stone) */
    if (ctxSched) { ref = base + ' ' + ctxSched[2] + (tag ? ' ' + tag[1] : ''); trade = ctxSched[1]; }
    else if (num) ref = base + ' ' + (ctxNote || 'note') + ' ' + num[1];
    else if (tag) ref = base + ' ' + tag[1];
    if (!trade && tag) { const tt = TAG_TRADE.find(x => x[0].test(tag[1])); if (tt) trade = tt[1]; }
    if (trade) sure = true;
    else if (named.length === 1) { trade = named[0]; sure = true; }
    else trade = named[0] || '';
    if (trade) trade = master(trade);
    if (!brand && !(sig && (SPEC_RX.test(L) || named.length))) return;   /* a bare "or equal" with nothing named is not a material */
    const sp = split(tag ? L.slice(tag[0].length) : L);
    const l = mk({ trade, sure, item: tag ? (tag[1] + ' ' + sp.item).trim() : sp.item, spec: sp.spec, ref, subs: subsOf(L, ''), by: 'rules' });
    if (l) { out.push(l); n++; }
  });
  return out;
}
/* files [{ name, pages, addendum? }], sheetsBy { 'file#page': sheet } → the rule lines */
function ruleRead(files, sheetsBy){
  const out = [];
  arr(files).forEach(f => {
    const upd = f && f.addendum ? 'Addendum ' + f.addendum : '';
    const add = l => { if (upd) l.upd = upd; out.push(l); };
    specLines(arr(f.pages).join('\n'), f.name).forEach(add);
    arr(f.pages).forEach((pg, i) => { if (/PART\s*2\s*[-–—.:]?\s*PRODUCTS/i.test(pg)) return; sheetLines(pg, obj(sheetsBy)[f.name + '#' + (i + 1)], f.name, i + 1).forEach(add); });
  });
  return dedupe(out).slice(0, MAX.lines);
}

/* ── the AI lines: kept only when their words are in the documents ── */
const STOP = new Set('the a an and or of for to in on at by with all any per each as be is are from its it this that shall provide install furnish use new existing see note notes sheet section type'.split(' '));
function tokens(t){ return squash(t).split(' ').filter(w => w && (w.length >= 3 || /\d/.test(w)) && !STOP.has(w)); }
function corpusSet(corpus){ return new Set(squash(corpus).split(' ').filter(Boolean)); }
function has(set, w){ return set.has(w) || set.has(w.replace(/s$/, '')) || set.has(w + 's') || set.has(w.replace(/es$/, '')); }
function verifySpec(x, corpus, set){
  x = obj(x); set = set || corpusSet(corpus);
  const item = N().strip(s(x.item)).trim(), spec = N().strip(s(x.spec)).trim(), ref = s(x.ref);   /* quantities out first — they are never checked, never kept */
  if (!ref || !(item || spec)) return null;
  const tk = tokens(item + ' ' + spec); if (tk.length < 2) return null;
  const digits = tk.filter(w => /\d/.test(w)), words = tk.filter(w => !/\d/.test(w));
  if (!digits.every(w => has(set, w))) return null;                      /* a model / size number that is not in the documents → out */
  const found = words.filter(w => has(set, w)).length;
  if (words.length && found / words.length < 0.85) return null;          /* the words have to be the documents' own */
  /* "or equal" / "no substitutions" only when the documents say it NEAR this product (± 12 lines of the lines that carry its words, same section / sheet) */
  let subs = s(x.subs);
  if (subs === 'or equal' || subs === 'no substitutions') {
    const L = s(corpus).split('\n'), want = tokens(spec || item).slice(0, 8), rx = subs === 'or equal' ? SUBS_EQ : SUBS_NO;
    const hits = []; L.forEach((ln, i) => { const lt = new Set(squash(ln).split(' ')); if (want.length && want.filter(w => has(lt, w)).length / want.length >= 0.6) hits.push(i); });
    const HEAD = /^\s*SECTION\s+\d{2}\s?\d{2}\s?\d{2}\b|^\s*SHEET\s+[A-Z]{1,3}[-.]?\d/i;   /* never across a spec section / sheet */
    const near = i => { let a = i, b = i; while (a > 0 && i - a < 12 && !HEAD.test(L[a])) a--; while (b < L.length - 1 && b - i < 12 && !HEAD.test(L[b + 1])) b++; return L.slice(a, b + 1).join('\n'); };
    if (!hits.some(i => rx.test(near(i)))) subs = '';
  } else subs = '';
  return { item, spec, ref, subs };
}
/* ai = planscope AI trades [{ trade, specMaterials: [{ item, spec, ref, subs, tradeSure }] }] */
function fromAi(ai, corpus){
  const set = corpusSet(corpus), out = [];
  arr(ai).forEach(t => arr(t && t.specMaterials).forEach(x => {
    const v = verifySpec(x, corpus, set); if (!v) return;
    const tr = s(t.trade), sure = !!tr && x.tradeSure !== false;
    const l = mk({ trade: tr, sure, item: v.item, spec: v.spec, ref: v.ref, subs: v.subs, by: 'ai' }); if (l) out.push(l);
  }));
  return out;
}
function dedupe(list){
  const out = [];
  arr(list).forEach(l => {
    if (!l) return;
    const k = squash(l.item + ' ' + l.spec);
    const dup = out.find(o => o.id === l.id || (norm(o.trade) === norm(l.trade) && (squash(o.item + ' ' + o.spec) === k || (squash(o.spec).length > 8 && squash(l.spec).length > 8 && (squash(o.spec).indexOf(squash(l.spec)) > -1 || squash(l.spec).indexOf(squash(o.spec)) > -1)))));
    if (!dup) out.push(l); else if (!dup.subs && l.subs) dup.subs = l.subs;
  });
  return out;
}
/* the rules first, then the AI lines the rules did not have; prev = the last read (keeps "Updated by Addendum N"); addendum = the latest
   published addendum when it came after the last read → the lines new since then are marked with it */
function merge(rules, aiLines, prev, addendum){
  prev = obj(prev); const old = {}; arr(prev.lines).forEach(l => { if (l && l.id) old[l.id] = l; });
  const hadRead = !!arr(prev.lines).length, fresh = addendum && s(addendum.at) && (!s(prev.at) || s(addendum.at) > s(prev.at));
  const lines = dedupe(arr(rules).concat(arr(aiLines))).slice(0, MAX.lines).map(l => {
    const o = old[l.id]; if (o && s(o.upd) && !l.upd) l.upd = o.upd;
    if (!o && hadRead && fresh && !l.upd) l.upd = 'Addendum ' + addendum.num;
    return l;
  });
  return lines;
}

/* ── staff: edits (hide / edit — the edit wins over a re-read) ── */
function cleanEdit(b, who, at){
  b = obj(b); const e = { by: clip(who, 80), at: s(at) };
  if (b.hidden === true) e.hidden = true;
  ['item', 'spec', 'ref', 'trade'].forEach(k => { if (b[k] !== undefined) { const v = k === 'trade' ? (s(b[k]) ? master(b[k]) : '') : clean(b[k], k === 'spec' ? 280 : k === 'ref' ? 80 : 140); if (v === null) return; e[k] = v; } });
  if (b.subs !== undefined) e.subs = b.subs === 'or equal' || b.subs === 'no substitutions' ? b.subs : '';
  return e;
}
/* the read + the edits → what staff see (every line, hidden ones marked) */
function staffList(sm, edits){
  edits = obj(edits);
  return arr(obj(sm).lines).map(l => { const e = obj(edits[l.id]); const o = Object.assign({}, l);
    ['item', 'spec', 'ref', 'subs'].forEach(k => { if (e[k] !== undefined) o[k] = e[k]; });
    if (e.trade !== undefined) o.trade = e.trade;
    if (Object.keys(e).some(k => k !== 'by' && k !== 'at' && k !== 'hidden')) o.edited = { by: s(e.by), at: s(e.at) };
    if (e.hidden) o.hidden = { by: s(e.by), at: s(e.at) };
    return o; });
}
/* what goes on the job for the subs: lines with a trade, not hidden — by trade; no quantity, no price, nothing staff-only */
function forJob(sm, edits, at){
  const by = {}, order = [];
  staffList(sm, edits).forEach(l => {
    if (l.hidden || !s(l.trade)) return;
    const item = clean(l.item, 140), spec = clean(l.spec, 280); if (item === null || spec === null || !(item || spec)) return;
    const k = norm(l.trade); if (!by[k]) { by[k] = { trade: s(l.trade), lines: [] }; order.push(k); }
    if (by[k].lines.length < MAX.perTrade) by[k].lines.push({ id: l.id, item: item || spec, spec: item ? spec : '', ref: clip(l.ref, 80), subs: l.subs || '', upd: s(l.upd) });
  });
  return { at: s(at) || s(obj(sm).at), trades: order.map(k => by[k]) };
}

/* ── the sub's copy (subportal subJobView): their trades' groups; noScope when GrayCo has not written that trade's scope ── */
function tmatch(a, b){
  const x = norm(a), y = norm(b); if (!x || !y) return false;
  if (x === y || x.indexOf(y) > -1 || y.indexOf(x) > -1) return true;
  try { return P().tmatch(a, b); } catch (e) { return false; }
}
function forSub(v, j, trades){
  if (!v || typeof v !== 'object') return v;
  const src = obj(obj(j).specMats); delete v.specMats;
  const mine = arr(trades).map(s).filter(Boolean);
  const all = arr(src.trades).filter(g => g && s(g.trade));
  let groups = all.filter(g => !mine.length || mine.some(m => tmatch(m, g.trade)));
  if (!groups.length) groups = all;   /* their trade matches none (like the scope text, patch PLANDLHOT): every trade's materials — what the plans specify, never a sub's data */
  const out = groups.map(g => {
    const lines = arr(g.lines).map(l => { l = obj(l); const item = clean(l.item, 140), spec = clean(l.spec, 280); if (item === null || spec === null || !(item || spec)) return null;
      return { item: item || spec, spec: item ? spec : '', ref: clip(l.ref, 80), subs: l.subs === 'or equal' || l.subs === 'no substitutions' ? l.subs : '', upd: /^Addendum\s+\d{1,3}$/.test(s(l.upd)) ? s(l.upd) : '' }; }).filter(Boolean).slice(0, MAX.perTrade);
    const scoped = arr(v.tradeScopes).some(ts => ts && tmatch(ts.trade, g.trade) && (s(ts.scope) || arr(ts.files).length));
    return { trade: clip(g.trade, 80), noScope: !scoped, lines };
  }).filter(g => g.lines.length);
  if (out.length) v.specMaterials = out; else delete v.specMaterials;
  return v;
}

/* ── the AI part (added to the planscope reader's tool — no extra AI call) ── */
const AI_SCHEMA = { type: 'array', description: 'Materials / products the documents SPECIFY for this trade (manufacturer, product, model / series, type, color, size / gauge, rating) — only what the documents name, never quantities.',
  items: { type: 'object', properties: {
    item: { type: 'string', description: 'what it is, in the documents\' words (e.g. "Gypsum board", "Toilet partitions")' },
    spec: { type: 'string', description: 'the specification copied word for word: manufacturer / product / model / type / color / size / rating — no quantities, no prices' },
    ref: { type: 'string', description: 'where it is written: sheet + note / keynote / schedule mark, or the spec section (e.g. "A-501 note 4", "Section 09 29 00")' },
    subs: { type: 'string', enum: ['or equal', 'no substitutions', ''], description: '"or equal" / "no substitutions" only when the documents say so' },
    tradeSure: { type: 'boolean', description: 'false when it is not clear which trade furnishes it' } }, required: ['item', 'spec', 'ref'] } };
const AI_RULE = '7. specMaterials: the materials / products the documents SPECIFY for that trade — general notes, keynotes, detail callouts, finish / fixture schedules, spec PART 2 – PRODUCTS (manufacturers, basis of design, product lines). Copy the documents\' words exactly with the sheet / note or spec section in ref; subs only when they say "or equal" / "no substitutions"; tradeSure false when the trade is unclear. NEVER a quantity, a count, a price. If the documents name no product, leave it empty.';

/* the ⬇ Scopes download (subportal scopePack): the same filtered list the sub's view holds (v.specMaterials) as PDF lines —
   under each trade's scope ("Specified materials"), and a "Materials for <trade>" section for a trade with no scope written */
function lineText(l){ return '- ' + l.item + (l.spec ? ' - ' + l.spec : '') + (l.ref ? ' (' + l.ref + ')' : '') + (l.subs === 'no substitutions' ? ' [No substitutions]' : l.subs === 'or equal' ? ' [Or equal]' : '') + (l.upd ? ' - Updated by ' + l.upd : ''); }
function packOf(v){
  const G = arr(v && v.specMaterials).filter(g => g && arr(g.lines).length);
  const clean1 = l => { const item = clean(l.item, 280), spec = clean(l.spec, 280); return item === null || spec === null || !(item || spec) ? null : { item: item || spec, spec: item ? spec : '', ref: clip(l.ref, 80), subs: l.subs, upd: s(l.upd) }; };
  const linesOf = g => arr(g.lines).map(clean1).filter(Boolean).map(l => ['', lineText(l)]);
  return {
    forTrade: tr => { const g = G.find(x => !x.noScope && tmatch(x.trade, tr)); if (!g) return []; const L = linesOf(g); return L.length ? [['B', 'Specified materials']].concat(L) : []; },
    extra: G.filter(g => g.noScope).map(g => ({ trade: 'Materials for ' + clip(g.trade, 80), text: '', files: [], mats: linesOf(g) })).filter(x => x.mats.length)
  };
}
module.exports = { packOf, lineText, BRAND_RX, SIGNAL_RX, SUBS_NO, SUBS_EQ, MAX, AI_SCHEMA, AI_RULE, idOf, clean, mk, split, specLines, sheetLines, ruleRead, verifySpec, fromAi, dedupe, merge, cleanEdit, staffList, forJob, forSub, tmatch, subsOf };
