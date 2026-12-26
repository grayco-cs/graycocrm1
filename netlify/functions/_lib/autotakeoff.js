/* patch AUTOTAKEOFF — the server side of ⚡ Auto takeoff (the reading itself runs in the staff member's browser:
   planbuilder/js/autotakeoff-run.js → PlanBuilder's own plan-set reader; nothing here reads a PDF or calls a paid service).

   ONE record per job in gc_kv "gc_autotakeoff_<jobId>" (class 'staff': gc_kv_class's default — the CRM's staff only; the sub
   portal, the customer portal and the bid site never read it: autotakeoff-core.js isInternalKey, and they strip the fields).
     { v, at, by, jobId, planFiles: [ids], trades: { <trade>: { items: [{ id, trade, item, qty, unit, ref, method, confidence }],
       materials: [{ item, qty, unit, unitPrice|null, priceSource|null, basis }], laborHours: null|{ hours, from },
       total: null|number, approved: { by, at, sig }|null, flags: [{ kind, text }] } }, flags, questions, source, accuracy }
   confidence: 'blue' (read from a schedule / table / stated) · 'yellow' (measured from the vector drawing) · 'manual' · null (blank).

     model3d: { ref: 'gc_autotakeoff3d_<jobId>', at, levels, rooms, openings, blankMarked, flags } | absent — PlanBuilder's 3D model
       of the job built from the same plan set (a PlanBuilder project, in the gc_pb_plans record shape, staff-only key).
   Phase 1 (estimate draft / bid review) reads it with:
     const { autotakeoffFor } = require('./_lib/autotakeoff.js');
     const r = await autotakeoffFor(jobId)   → { ok, jobId, record|null }   record.trades[t].approvedForEstimate === true only
                                               when an Admin / estimator approved THESE numbers (signed by the server; any edit
                                               after the approval, or an approval written by anything but this server, = not approved).
     const m = await model3dFor(jobId)     → { ok, model3d|null, url }  url = '/planbuilder/?autotakeoff=<jobId>&view=3d' — open it
                                               (window.open / an iframe) for "🧊 View 3D"; on the CRM page window._gcAutoTakeoff.view3d(jobId).

   act(deps, who, body) — netlify/functions/autotakeoff.js:
     get · save (a fresh auto run; manual edits win, approvals stay only when the list did not change) · manual (a person's edits,
     method 'manual') · approve / unapprove (Admin or estimator) · rules-get / rules-save (the Assembly rules) · accuracy.
   Roles only, never names. Never sends anything. Never logs plan data. */
'use strict';
const crypto = require('crypto');
const C = require('../../../autotakeoff-core.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ const n = Number(v); return isFinite(n) ? n : null; }
function clip(v, k){ return s(v).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, k); }
function parse(v){ if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return null; } } return v; }

const SB_DEFAULT = 'https://ieeonhpfahmwwecizdut.supabase.co';
function sbUrl(){ return (process.env.SUPABASE_URL || SB_DEFAULT).replace(/\/$/, ''); }
function svc(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function H(extra){ const k = svc(); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }

/* ── storage (service key; the page never writes these keys itself) ── */
function realDeps(){
  const f = globalThis.fetch;
  async function kvGet(key){
    const r = await f(sbUrl() + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: H() });
    if (!r.ok) throw new Error('read ' + r.status);
    const rows = await r.json(); return rows && rows[0] ? { value: parse(rows[0].value), at: s(rows[0].updated_at) } : null;
  }
  async function kvList(key){   /* a CRM list, single row or <key>__manifest + __chunkN (the CRM's own format) */
    const r = await f(sbUrl() + '/rest/v1/gc_kv?select=key,value,updated_at&key=in.(' + ['"' + key + '"', '"' + key + '__manifest"'].join(',') + ')', { headers: H() });
    if (!r.ok) return [];
    const rows = arr(await r.json()), one = rows.find(x => x.key === key), man = rows.find(x => x.key === key + '__manifest');
    const mv = man && parse(man.value);
    if (mv && mv.chunked && mv.count > 0 && (!one || s(man.updated_at) >= s(one.updated_at))) {
      const names = []; for (let i = 0; i < Math.min(mv.count, 60); i++) names.push('"' + key + '__chunk' + i + '"');
      const rr = await f(sbUrl() + '/rest/v1/gc_kv?select=key,value&key=in.(' + names.join(',') + ')', { headers: H() });
      if (rr.ok) { const by = {}; arr(await rr.json()).forEach(x => { by[x.key] = parse(x.value); }); let all = []; for (let i = 0; i < mv.count; i++) all = all.concat(arr(by[key + '__chunk' + i])); return all; }
    }
    return arr(one && parse(one.value));
  }
  async function kvPut(key, value, prevAt){
    const now = new Date().toISOString();
    const r = prevAt
      ? await f(sbUrl() + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&updated_at=eq.' + encodeURIComponent(prevAt), { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ value: value, updated_at: now }) })
      : await f(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify({ key: key, value: value, updated_at: now }) });
    if (!r.ok) return false;
    const rows = await r.json().catch(() => []); return arr(rows).length > 0;
  }
  async function staffNames(emails){   /* + AUTOTAKEOFF round 3: e-mail → the person's name on the staff list */
    const list = [...new Set(arr(emails).map(e => s(e).toLowerCase()).filter(e => /^[^\s"(),]+@[^\s"(),]+$/.test(e)))].slice(0, 100); if (!list.length) return {};
    const r = await f(sbUrl() + '/rest/v1/gc_staff?select=email,name&email=in.(' + list.map(e => '"' + e + '"').join(',') + ')', { headers: H() }).catch(() => null);
    const out = {}; if (r && r.ok) arr(await r.json().catch(() => [])).forEach(x => { if (s(x.name)) out[s(x.email).toLowerCase()] = s(x.name); }); return out;
  }
  return { kvGet, kvList, kvPut, staffNames, now: () => new Date().toISOString(), secret: () => process.env.AUTOTAKEOFF_SECRET || svc() };
}

/* ── the approval is signed for THESE numbers (an approval the page wrote, or any edit after it, does not verify) ── */
function sigOf(secret, jobId, trade, by, at, mats){
  if (!secret) return '';
  return crypto.createHmac('sha256', 'autotakeoff|' + secret).update([C.cleanId(jobId), trade, s(by).toLowerCase(), s(at), C.matSig(mats)].join('\n')).digest('hex').slice(0, 40);
}
function verified(secret, jobId, trade, tr){
  const a = tr && tr.approved; if (!a || !a.sig || !a.by || !a.at) return false;
  const want = sigOf(secret, jobId, trade, a.by, a.at, tr.materials);
  return !!want && want.length === s(a.sig).length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(s(a.sig)));
}

/* ── cleaning what a browser sends ── */
const CONF = ['blue', 'yellow', 'manual'];
function cleanItem(i, trade){
  if (!i || typeof i !== 'object') return null;
  const q = i.qty == null || i.qty === '' ? null : num(i.qty);
  const o = { id: clip(i.id, 90), trade: trade, item: clip(i.item, 200), qty: q, unit: clip(i.unit, 12), ref: clip(i.ref, 160), method: clip(i.method, 200), confidence: q == null ? null : (CONF.indexOf(i.confidence) > -1 ? i.confidence : null) };
  if (o.confidence == null) o.qty = null;   /* unknown stays blank */
  if (Array.isArray(i.alt)) o.alt = i.alt.slice(0, 8).map(a => ({ method: clip(a && (a.method || a.room), 120), qty: a && a.qty != null ? num(a.qty) : null }));
  ['mark', 'size', 'finish', 'note', 'type', 'look', 'tag', 'schedule', 'brand', 'finishLabel'].forEach(k => { if (i[k] != null && i[k] !== '') o[k] = clip(i[k], 160); });
  if (Array.isArray(i.finishCodes)) o.finishCodes = i.finishCodes.slice(0, 12).map(c => clip(c, 16));
  if (Array.isArray(i.marks)) o.marks = i.marks.slice(0, 300).map(c => clip(c, 16));
  if (i.fire != null && num(i.fire) > 0) o.fire = num(i.fire);
  if (i.commercial) o.commercial = true;
  if (Array.isArray(i.rooms)) o.rooms = i.rooms.slice(0, 200).map(r => clip(r, 60));
  if (i.thicknessIn != null) o.thicknessIn = num(i.thicknessIn);
  if (i.found != null) o.found = num(i.found);
  if (i.question) o.question = true;
  /* + ESTFIX5: the review mark, the scope type, a template line, a quantity stated on the plans */
  if (i.mark === '✅' || i.mark === '⚠') { o.mark = i.mark; o.markWhy = clip(i.markWhy, 120); }
  ['scope', 'template'].forEach(k => { if (i[k]) o[k] = clip(i[k], 30); });
  if (i.stated) o.stated = true; if (i.info) o.info = true;
  if (i.proven) o.proven = true;
  if (i.pick) o.pick = 1; if (Array.isArray(i.byRoom) && i.byRoom.length) o.byRoom = i.byRoom.slice(0, 1500).map(r => ({ room: clip(r && r.room, 60), qty: num(r && r.qty) })).filter(r => r.qty != null);   /* patch MATONLY */
  if (i.measure && o.qty == null) o.measure = true;   /* patch WALLSTOP: the walls were not read for sure — a person measures them */
  if (i.method === 'manual') { o.method = 'manual'; o.manual = { by: clip(i.manual && i.manual.by, 120), at: clip(i.manual && i.manual.at, 30) }; if (i.manual && i.manual.confirmed) o.manual.confirmed = true; if (i.manual && i.manual.used) o.manual.used = true; if (i.gone) o.gone = 1; if (i.goneOk) o.goneOk = 1; if (i.newer && i.newer.qty != null && num(i.newer.qty) != null) o.newer = { qty: num(i.newer.qty), ref: clip(i.newer.ref, 60) }; if (i.manual && i.manual.note) o.manual.note = clip(i.manual.note, 300); if (i.auto) o.auto = { qty: num(i.auto.qty), method: clip(i.auto.method, 200), confidence: CONF.indexOf(i.auto.confidence) > -1 ? i.auto.confidence : null }; }
  return o;
}
/* patch TICKKEEP: lines are never cut. A trade keeps every line it has; what is over the limit is refused whole, with words, before anything is written. */
const LINES = 5000;
function tooMany(trades, needs){
  const bad = Object.keys(trades || {}).map(k => { const t = trades[k] || {}, n = Math.max(arr(t.items).length, arr(t.materials).length, arr(t.scopePrices).length); return n > LINES ? k + ' has ' + n.toLocaleString('en-US') + ' lines' : ''; }).filter(Boolean);
  if (arr(needs).length > LINES) bad.push('the price list has ' + needs.length.toLocaleString('en-US') + ' lines');
  return bad.length ? { ok: false, code: 413, tooMany: true, error: 'Not saved: ' + bad.join(', ') + ', and the limit is ' + LINES.toLocaleString('en-US') + '. Nothing was cut and what was saved before is still there. Read the plans in smaller parts.' } : null;
}
function cleanTrade(t, trade){
  t = t && typeof t === 'object' ? t : {};
  const materials = arr(t.materials).map(m => ({ item: clip(m && m.item, 200), qty: num(m && m.qty), unit: clip(m && m.unit, 12), unitPrice: m && m.unitPrice != null && num(m.unitPrice) > 0 ? num(m.unitPrice) : null, priceSource: m && m.unitPrice != null && num(m.unitPrice) > 0 ? clip(m.priceSource, 160) || null : null, basis: clip(m && m.basis, 300), ...(m && m.mat ? { mat: clip(m.mat, 160) } : {}), ...(m && m.typed && num(m.unitPrice) > 0 ? { typed: true } : {}),
    ...(m && m.unitPrice == null && Array.isArray(m.seenPrices) && m.seenPrices.length ? { seenPrices: m.seenPrices.slice(0, 6).map(x => ({ price: num(x && x.price), source: clip(x && x.source, 80) })) } : {}),
    /* + ROUND 5: a suggested price is kept as a suggestion (never counted until staff approve it here, server-side) */
    ...(m && (m.unitPrice == null || !(num(m.unitPrice) > 0)) && m.suggested && num(m.suggested.unitPrice) > 0 ? { suggested: { unitPrice: Math.round(num(m.suggested.unitPrice) * 100) / 100, source: clip(m.suggested.source, 160) } } : {}) })).filter(m => m.item && m.qty != null);
  const need = materials.filter(m => m.unitPrice == null).length;
  /* patch MATONLY: a new takeoff: the lines and their materials; blank = nobody named it yet */
  const mo = t.matOnly ? { matOnly: 1, listOf: clip(t.listOf, 20), picks: arr(t.picks).slice(0, 5000).map(p => { if (!p || typeof p !== 'object' || !s(p.part)) return null; const m = clip(p.material, 160), by = m ? clip(p.by, 120) : '', sheet = m && !by ? clip(p.sheet, 30) : '';
    return { id: clip(p.id, 170), of: clip(p.of, 90), part: clip(p.part, 60), label: clip(p.label, 260), where: arr(p.where).slice(0, 300).map(w => clip(w, 60)), qty: num(p.qty), unit: clip(p.unit, 12), src: clip(p.src, 120), material: m, status: m ? (by || !sheet ? 'picked' : 'named') : 'pick-material', ...(sheet ? { sheet } : {}), ...(p.read ? { read: true } : {}), ...(by ? { by, at: clip(p.at, 30) } : {}), ...(Array.isArray(p.seen) && p.seen.length ? { seen: p.seen.slice(0, 6).map(x => ({ material: clip(x && x.material, 160), sheet: clip(x && x.sheet, 30) })) } : {}) }; }).filter(Boolean) } : {};
  const open = mo.picks ? mo.picks.filter(p => !p.material && !p.read).length : 0;
  const lh = !t.matOnly && t.laborHours && num(t.laborHours.hours) > 0 && /rate book/i.test(s(t.laborHours.from)) ? { hours: num(t.laborHours.hours), from: clip(t.laborHours.from, 160), per: clip(t.laborHours.per, 12) } : null;   /* labor only from the Rate Book */
  /* + ESTFIX6: scope lines say HOW each is priced — 'material' (from the trade's material list: Rate Book / Products / Price Log / the
     material price search, with source + date) or 'sub' (labor / install / sub-trade: "🔎 Sub needed", filled by a sub's quote). Never a
     suggested sell price, never a number the page made up. */
  const scopePrices = arr(t.scopePrices).map(x => { if (!x || typeof x !== 'object' || !s(x.item)) return null;
    const st = x.state === 'material' ? 'material' : x.state === 'gc' ? 'gc' : 'sub';
    return { id: clip(x.id, 90), item: clip(x.item, 200), qty: x.qty == null ? null : num(x.qty), unit: clip(x.unit, 12), scope: clip(x.scope, 30), kind: clip(x.kind, 12), state: st, sellPrice: null, mark: '⚠',
      markWhy: st === 'sub' ? '🔎 Sub needed' : st === 'gc' ? 'GC line — scope only; staff price it' : 'material — priced from the material list', need: st === 'sub' ? '🔎 Sub needed' : st === 'gc' ? 'staff price' : '' }; }).filter(x => x && !(t.matOnly && x.state === 'sub'));
  return { ...mo, ...(t.gate ? { gate: +t.gate >= 2 ? 2 : 1 } : {}), ...(t.madeFrom ? { madeFrom: clip(t.madeFrom, 20) } : {}), scopePrices: scopePrices, scopeTotal: null, items: arr(t.items).map(i => cleanItem(i, trade)).filter(Boolean), materials: materials,
    laborHours: lh, total: materials.length && !need && !open ? Math.round(materials.reduce((a, m) => a + m.qty * m.unitPrice, 0) * 100) / 100 : null,
    approved: null, flags: arr(t.flags).slice(0, 60).map(f => ({ kind: clip(f && f.kind, 30), text: clip(f && f.text, 600) })) };
}
const KEEP = ['plansAt', 'priceApprovals', 'accuracy', 'model3d', 'targetEstimate', 'supplierShare', 'subShare', 'approvals', 'targetLog', 'shareLog', 'shareSettings'];
const ARCH = 'gc_autotakeoff_arch_';
const TRADE_IDS = ['framing', 'drywall', 'insulation', 'paint', 'flooring', 'trim', 'doors', 'windows', 'roofing', 'ceilings', 'concrete', 'plumbing', 'hvac', 'electrical', 'fire', 'site', 'specialties', 'siding', 'casework', 'stairs', 'gc', 'metal', 'masonry', 'eifs'];   /* + ESTFIX5, + PBSWEEP roofing / siding */
function cleanRecord(r, jobId){
  r = r && typeof r === 'object' ? r : {};
  const trades = {};
  Object.keys(r.trades || {}).forEach(k => { if (TRADE_IDS.indexOf(k) > -1) trades[k] = cleanTrade(r.trades[k], k); });
  return { v: 1, at: clip(r.at, 30), by: '', jobId: C.cleanId(jobId), planFiles: arr(r.planFiles).slice(0, 20).map(x => clip(x, 80)), trades: trades,
    flags: arr(r.flags).slice(0, 40).map(f => ({ kind: clip(f && f.kind, 30), text: clip(f && f.text, 600) })),
    questions: arr(r.questions).slice(0, 200).map(q => ({ id: clip(q && q.id, 40), kind: clip(q && q.kind, 30), sheet: clip(q && q.sheet, 60), text: clip(q && q.text, 400) })),
    source: r.source && typeof r.source === 'object' ? { sheets: num(r.source.sheets), levels: num(r.source.levels), rooms: num(r.source.rooms), ms: num(r.source.ms) } : null,
    rulesUsed: r.rulesUsed && typeof r.rulesUsed === 'object' ? cleanRules(r.rulesUsed) : null,
    finishLegend: arr(r.finishLegend).slice(0, 200).map(f => ({ code: clip(f && f.code, 16), label: clip(f && f.label, 200), desc: clip(f && f.desc, 120), mfr: clip(f && f.mfr, 80), product: clip(f && f.product, 160), type: clip(f && f.type, 40), look: clip(f && f.look, 30), field: clip(f && f.field, 16), sheet: clip(f && f.sheet, 20) })),
    gaps: arr(r.gaps).slice(0, 5000).map(cleanGap).filter(Boolean),
    wallsRead: r.wallsRead && typeof r.wallsRead === 'object' ? { v: num(r.wallsRead.v) || 1, sure: r.wallsRead.sure !== false, levels: arr(r.wallsRead.levels).slice(0, 40).map(L => ({ level: clip(L && L.level, 60), sheet: clip(L && L.sheet, 30), sure: !(L && L.sure === false), why: arr(L && L.why).slice(0, 8).map(w => clip(w, 240)) })) } : null,   /* patch WALLSTOP */
    /* + ESTFIX5: what the plans state / which sheets could not be read / the review counts */
    facts: r.facts && typeof r.facts === 'object' ? { allUnreadable: !!r.facts.allUnreadable, unreadable: arr(r.facts.unreadable).slice(0, 200).map(u => ({ sheet: clip(u && u.sheet, 30), why: clip(u && u.why, 120) })), templates: arr(r.facts.templates).slice(0, 8).map(x => clip(x, 12)), gcAsk: !!r.facts.gcAsk, role: /^(prime|sub)$/.test(s(r.facts.role)) ? s(r.facts.role) : '',   /* + ESTFIX6 */
      walls: r.facts.walls && typeof r.facts.walls === 'object' ? { metal: !!r.facts.walls.metal, cmu: !!r.facts.walls.cmu, eifs: !!r.facts.walls.eifs, notStud: !!r.facts.walls.notStud } : null,
      stated: arr(r.facts.stated).slice(0, 60).map(q => ({ kind: clip(q && q.kind, 12), item: clip(q && q.item, 120), qty: num(q && q.qty), unit: clip(q && q.unit, 8), ref: clip(q && q.ref, 80), quote: clip(q && q.quote, 160) })) } : null,
    review: r.review && typeof r.review === 'object' ? { sure: num(r.review.sure) || 0, check: num(r.review.check) || 0 } : null,
    needsPricing: arr(r.needsPricing).map(cleanNP).filter(Boolean),
    pdfLayers: r.pdfLayers && typeof r.pdfLayers === 'object' ? { total: num(r.pdfLayers.total) || 0,
      sheets: arr(r.pdfLayers.sheets).slice(0, 200).map(x => ({ sheet: clip(x && x.sheet, 20), title: clip(x && x.title, 80), layers: arr(x && x.layers).slice(0, 60).map(l => ({ name: clip(l && l.name, 60), lines: num(l && l.lines) || 0 })), wallLines: num(x && x.wallLines) || 0 })),
      levels: arr(r.pdfLayers.levels).slice(0, 40).map(L => ({ level: clip(L && L.level, 60), sheet: clip(L && L.sheet, 20), wallsFrom: clip(L && L.wallsFrom, 120), check: L && L.check && typeof L.check === 'object' ? { from: clip(L.check.from, 20), walls: num(L.check.walls), planWalls: num(L.check.planWalls), doubtful: num(L.check.doubtful), confirmed: num(L.check.confirmed), skipped: clip(L.check.skipped, 120) } : null })) } : null };
}
const NP_STATUS = ['new', 'requested', 'priced'];
const WTF_TYPES = ['supplier', 'manufacturer rep', 'distributor', 'sub who installs it'], WTF_SRC = ['our suppliers list', 'spec', 'manufacturer site', 'past jobs', 'staff choice'];
function cleanNP(n){
  if (!n || typeof n !== 'object' || !s(n.item)) return null;
  const brand = clip(n.brand, 120) || 'brand not specified — basis of design needed';
  return { item: clip(n.item, 200), trade: clip(n.trade, 30), specSection: clip(n.specSection, 40), brand: brand, model: clip(n.model, 160), basisOfDesign: clip(n.basisOfDesign, 200), orEqual: !!n.orEqual, alternates: arr(n.alternates).slice(0, 8).map(x => clip(x, 120)),
    description: clip(n.description, 300), qty: n.qty == null ? null : num(n.qty), unit: clip(n.unit, 12), refs: clip(n.refs, 160),
    whereToFind: arr(n.whereToFind).slice(0, 12).map(w => ({ type: WTF_TYPES.indexOf(w && w.type) > -1 ? w.type : 'supplier', name: clip(w && w.name, 120), source: WTF_SRC.indexOf(w && w.source) > -1 ? w.source : 'our suppliers list', id: clip(w && w.id, 60) })).filter(w => w.name),
    status: NP_STATUS.indexOf(n.status) > -1 ? n.status : 'new', assignedTo: clip(n.assignedTo, 80), rateRef: clip(n.rateRef, 160), stated: !!n.stated, chosenBy: clip(n.chosenBy, 80), mark: clip(n.mark, 60), needsInfo: clip(n.needsInfo, 120) };
}
function cleanGap(g){
  if (!g || typeof g !== 'object' || !s(g.key)) return null;
  const ob = g.object && typeof g.object === 'object' ? { shape: 'box', w: num(g.object.w), h: num(g.object.h), d: num(g.object.d), conf: g.object.conf && typeof g.object.conf === 'object' ? { w: clip(g.object.conf.w, 8), h: clip(g.object.conf.h, 8), d: clip(g.object.conf.d, 8) } : null, unit: clip(g.object.unit, 8), trade: clip(g.object.trade, 30), label: clip(g.object.label, 160), size: clip(g.object.size, 60) } : null;
  return { key: clip(g.key, 120), what: clip(g.what, 200), kind: clip(g.kind, 20), trade: clip(g.trade, 30), sheets: arr(g.sheets).slice(0, 40).map(x => clip(x, 60)), text: clip(g.text, 300), unit: clip(g.unit, 8), status: clip(g.status, 20), needs: clip(g.needs, 200), object: ob && ob.w > 0 && ob.h > 0 && ob.d > 0 ? ob : null, n: num(g.n) };
}
const RULE_KEYS = { drywall: ['sheetSF', 'wastePct', 'screwsPerSheet', 'screwsPerBox', 'sfPerMudBox', 'sfPerTapeRoll'], framing: ['spacingIn', 'wastePct', 'studsPerOpening', 'cornerPct', 'platesPerLF'],
  paint: ['sfPerGal', 'coats', 'primerCoats', 'wastePct'], flooring: ['wastePct', 'carpetWastePct', 'tileWastePct'], trim: ['stickFt', 'wastePct', 'casingSides'], ceilings: ['tileSF', 'wastePct'],
  insulation: ['sfPerBag', 'wastePct'], concrete: ['wastePct'] };
function cleanRules(x){
  const out = {}; x = x && typeof x === 'object' ? x : {};
  Object.keys(RULE_KEYS).forEach(t => { const src = x[t]; if (!src || typeof src !== 'object') return; RULE_KEYS[t].forEach(k => { const v = num(src[k]); if (v != null && v >= 0 && v <= 100000 && src[k] !== '') (out[t] = out[t] || {})[k] = v; }); });
  return out;
}

/* ── the reader for phase 1 (and the panel) ── */
function view(rec, secret, jobId){
  if (!rec || typeof rec !== 'object') return null;
  const out = JSON.parse(JSON.stringify(rec)); out.trades = out.trades || {}; if (out.targetEstimate) out.targetEstimate = C.gate('target', out.targetEstimate);
  Object.keys(out.trades).forEach(k => {
    const tr = out.trades[k]; const ok = verified(secret, jobId, k, tr);
    if (tr.approved && !ok) { tr.flags = arr(tr.flags).concat([{ kind: 'approval', text: 'The approval does not match this list (changed after it was approved, or not approved through the CRM) — approve it again.' }]); tr.approved = null; }
    if (tr.approved) delete tr.approved.sig;
    tr.approvedForEstimate = !!tr.approved;
    tr.toPick = C.openPicks(tr).length; tr.priceNeeded = arr(tr.materials).filter(m => m.unitPrice == null).length + tr.toPick;   /* patch MATONLY: a blank material has no price either */
    tr.priceSuggested = arr(tr.materials).filter(m => m.unitPrice == null && m.suggested).length;   /* + ROUND 5 */
    tr.blank = arr(tr.items).filter(i => i.qty == null).length;
  });
  return out;
}
async function autotakeoffFor(jobId, deps){
  deps = deps || realDeps();
  const key = C.key(jobId); if (!key) return { ok: false, error: 'no job id' };
  let row = null; try { row = await deps.kvGet(key); } catch (e) { return { ok: false, error: 'The auto takeoff could not be read.' }; }
  return { ok: true, jobId: C.cleanId(jobId), record: row ? view(row.value, deps.secret(), jobId) : null };
}
/* the 3D model for the bid review: { ok, jobId, model3d: { ref, at, levels, flags, blankMarked } | null, url } — url opens
   PlanBuilder's 3D view of it (staff sign-in; the model itself is read through netlify/functions/autotakeoff.js 'model-get') */
async function model3dFor(jobId, deps){
  const r = await autotakeoffFor(jobId, deps); if (!r.ok) return r;
  const m = r.record && r.record.model3d;
  return { ok: true, jobId: r.jobId, model3d: m && m.ref ? m : null, url: m && m.ref ? C.viewUrl(jobId, '3d') : '' };
}

/* ── actions ── */
function deny(why){ return { ok: false, code: 403, error: why }; }
async function write(deps, key, fn){
  for (let i = 0; i < 4; i++) {
    const row = await deps.kvGet(key); const next = fn(row ? row.value : null);
    if (!next) return { ok: false, error: 'nothing to save' };
    if (await deps.kvPut(key, next, row ? row.at : '')) return { ok: true, value: next };
  }
  return { ok: false, code: 409, error: 'Someone saved this at the same moment — try again.' };
}
/* marks / library items carry byName (the staff list's name, never shown as an e-mail); older ones are named here */
async function withNames(deps, items){
  const need = arr(items).filter(x => x && !s(x.byName) && s(x.by)).map(x => x.by);
  const names = need.length && deps.staffNames ? await deps.staffNames(need).catch(() => ({})) : {};
  return arr(items).map(x => Object.assign({}, x, { byName: s(x.byName) || names[s(x.by).toLowerCase()] || 'GrayCo staff' }));
}
/* patch TKNOMONEY: who sees prices (decided at the door with the people list; a caller without it: by the role alone) */
function seesPrices(who){ return C.canSeePrices(who) && (who.seesPrices != null ? who.seesPrices === true : require('./nomoney.js').seesPrices(who, { users: [] })); }
/* everything that goes back to somebody without prices leaves without them, whatever the action: no price, cost or total key, no "$" amount in a text */
async function act(deps, who, body){
  const r = await actAll(deps, who, body); if (!r || !C.canRead(who) || seesPrices(who)) return r;
  const out = hide(r, !r.plan); if (r.can) out.can = Object.assign({}, r.can, { prices: false }); if (r.settings) out.settings = r.settings;
  if (r.estimate && r.estimate.lines) out.estimate = { noPrices: true, total: null, lines: r.estimate.lines.map(l => ({ trade: l.trade, item: C.stripPrices(l.item), qty: l.qty, unit: l.unit, need: l.need === 'needs measuring' ? l.need : '' })) };
  return out;
}
/* what somebody without prices is sent: no price field, no "$" amount; in our own notes also an amount written without "$" (nomoney.js scrub) */
function hide(v, notes, k, d){ d = d || 0; if (d > 40 || v == null) return v;
  if (typeof v === 'string') { const t = C.stripPrices(v); return notes && /^(text|note|notes)$/.test(k || '') ? require('./nomoney.js').scrub(t) : t; }
  if (Array.isArray(v)) return v.map(x => hide(x, notes, k, d + 1)); if (typeof v !== 'object') return v;
  const o = {}; Object.keys(v).forEach(x => { if (!C.PRICE_KEYS.test(x)) o[x] = hide(v[x], notes, x, d + 1); }); return o; }
/* and what he sends back: every price field we hold stays as it was, whatever the page sent; a price he sends is dropped; a text he got without its amount gets it back.
   Lines are matched by id, else by name and unit, else by their place in a list of the same length */
function keepMoney(old, inc, notes, k, d){ d = d || 0; if (d > 40 || inc == null) return inc;
  if (typeof inc === 'string') return typeof old === 'string' && old !== inc && hide(old, notes, k) === inc ? old : inc;
  if (typeof inc !== 'object') return inc;
  if (Array.isArray(inc)) { const O = arr(old), by = new Map(), key = x => x && typeof x === 'object' ? (x.id != null ? 'i' + x.id : x.item != null || x.name != null ? 'n' + s(x.item != null ? x.item : x.name) + '|' + s(x.unit) : '') : ''; O.forEach(x => { const q = key(x); if (q && !by.has(q)) by.set(q, x); });
    return inc.map((x, n) => { const q = key(x); return keepMoney(q ? by.get(q) : O.length === inc.length ? O[n] : undefined, x, notes, k, d + 1); }); }
  const o = old && typeof old === 'object' && !Array.isArray(old) ? old : {}, out = {};
  Object.keys(inc).forEach(x => { if (!C.PRICE_KEYS.test(x)) out[x] = keepMoney(o[x], inc[x], notes, x, d + 1); }); Object.keys(o).forEach(x => { if (C.PRICE_KEYS.test(x)) out[x] = o[x]; }); return out; }
/* a trade: the same, and its own totals follow the amounts; a scope price goes only with the line it belongs to */
function keepPrices(old, inc){
  const out = keepMoney(old, inc, true); arr(out.materials).forEach(m => { if (m.unitPrice == null) { m.unitPrice = null; m.priceSource = null; } if (m.unitPrice != null && arr(old && old.materials).some(x => x.typed && x.item === m.item && x.unit === m.unit)) m.typed = true; else delete m.typed; });
  out.total = C.tradeTotal(out.materials); out.laborHours = out.laborHours || null; out.scopeTotal = out.scopeTotal == null ? null : out.scopeTotal;
  const gone = new Set(arr(old && old.items).map(i => s(i.id)).filter(id => id && !arr(inc.items).some(i => s(i.id) === id)));
  out.scopePrices = arr(out.scopePrices).filter(x => !gone.has(s(x && x.id).replace(/:[ml]$/, ''))); return out;
}
async function actAll(deps, who, body){
  body = body || {}; const a = s(body.action);
  if (!C.canRead(who)) return deny('The auto takeoff and material lists are for GrayCo admins, estimators, PMs and the office.');
  const secret = deps.secret(), now = deps.now(), me = s(who.email).toLowerCase();
  const can = { run: C.canRun(who), approve: C.canApprove(who), rules: C.canEditRules(who), prices: seesPrices(who) };   /* + PBSHELL: prices = a role */
  if (a === 'rules-get' || a === 'rules-save') {
    if (a === 'rules-save') {
      if (!can.rules) return deny('Assembly rules are changed by an Admin or an estimator.');
      const r = await write(deps, C.RULES_KEY, () => ({ rules: cleanRules(body.rules), by: me, at: now }));
      return r.ok ? { ok: true, rules: r.value.rules, by: me, at: now } : r;
    }
    const row = await deps.kvGet(C.RULES_KEY).catch(() => null);
    return { ok: true, rules: (row && row.value && row.value.rules) || {}, by: row && row.value && row.value.by || '', at: row && row.value && row.value.at || '', can: can };
  }
  if (a === 'library-list') { const row = await deps.kvGet(C.LIBRARY_KEY).catch(() => null); return { ok: true, items: await withNames(deps, arr(row && row.value && row.value.items).filter(x => !x.archived)) }; }
  if (a === 'library-save' || a === 'library-archive') {
    if (!can.run) return deny('The model library is for admins, estimators, PMs and the office.');
    const it = body.item && typeof body.item === 'object' ? body.item : {};
    const r = await write(deps, C.LIBRARY_KEY, prev => {
      const items = arr(prev && prev.items).map(x => Object.assign({}, x));
      if (a === 'library-archive') { items.forEach(x => { if (x.id === s(body.id) && !x.archived) x.archived = { by: me, at: now }; }); return { items, at: now }; }
      const m = C.cleanMark(Object.assign({ kind: 'object' }, it.mark || it), who, now); if (!m) return null;
      items.push({ id: 'lib_' + now.replace(/[^0-9]/g, '').slice(0, 14) + '_' + items.length, name: clip(it.name, 80) || clip(m.link && m.link.item, 80) || 'Object', mark: m, by: me, byName: clip(who.name, 80), at: now });
      return { items: items.slice(-2000), at: now };
    });
    return r.ok ? { ok: true, items: await withNames(deps, r.value.items.filter(x => !x.archived)) } : r;
  }
  if (a === 'lead-start') {   /* patch GCINVITE: a priority was just set on this lead (setPriority on the page) → its plans now; the server reads the priority itself */
    if (!can.run) return deny('Not allowed.');
    const id = C.cleanId(body.jobId); if (!id) return { ok: false, code: 400, error: 'Which lead?' };
    return await startNow(deps, { id: s(body.jobId).slice(0, 120), prio: can.approve ? Math.round(+body.priority) || 0 : 0 });   /* an Admin / estimator just picked it: the save may still be on its way */
  }
  if (a === 'queue-claim' || a === 'queue-done') {   /* the page's background runner: take the next queued plan set / report back */
    if (!can.run) return deny('Not allowed.');
    let got = null;
    const r = await write(deps, C.QUEUE_KEY, prev => {
      const list = arr(prev && prev.list).map(x => Object.assign({}, x));
      if (a === 'queue-claim') { const n = C.nextQueued(list, now, 0, body.from === 'server' && me === 'auto@server' ? 'server' : 'page'); if (!n) return null;   /* patch SERVERREAD */ const x = list.find(y => y.id === n.id); x.state = 'reading'; x.claimedAt = now; x.claimedBy = me; x.tries = (x.tries || 0) + 1; got = x; }
      else { const x = list.find(y => y.id === s(body.id)); if (!x) return null; if (body.needPage) { x.state = 'queued'; x.needPage = true; } else { x.state = body.failed ? 'failed' : 'done'; x.doneAt = now; } x.why = clip(body.why, 300); got = x; }
      return { list: list.filter(y => y.state === 'queued' || y.state === 'reading' || Date.parse(now) - Date.parse(y.doneAt || y.at || now) < 30 * 864e5).slice(-500), at: now };
    });
    return { ok: true, item: r.ok ? got : null };
  }
  if (a === 'gaps-list') { const row = await deps.kvGet(C.GAPS_KEY).catch(() => null); const pr = await deps.kvGet(C.PROMOTED_KEY).catch(() => null); return { ok: true, list: arr(row && row.value && row.value.list), types: arr(pr && pr.value && pr.value.types), can: can }; }
  if (a === 'gaps-merge') {   /* one job's gaps into the shared "Missing from PlanBuilder" list (a job counts once) */
    if (!can.run) return deny('Not allowed.');
    const jid = C.cleanId(body.jobId); if (!jid) return { ok: false, code: 400, error: 'Which job?' };
    if (C.isSandbox(jid) && jid !== C.sandboxId(me)) return deny('That test-plans sandbox belongs to someone else.');
    const gaps = arr(body.gaps).slice(0, 300).map(cleanGap).filter(Boolean);
    const r = await write(deps, C.GAPS_KEY, prev => ({ list: C.mergeGaps(arr(prev && prev.list), gaps, jid, now, clip(body.where, 60)).slice(-3000), at: now }));
    return r.ok ? { ok: true, list: r.value.list } : r;
  }
  if (a === 'gaps-promote' || a === 'gaps-status') {   /* staff review → a first-class type (no price: "price needed" until the Rate Book / catalog has one) */
    if (!can.approve) return deny('Promoting to the catalog is for an Admin or an estimator.');
    let type = null;
    const r = await write(deps, C.GAPS_KEY, prev => {
      const list = arr(prev && prev.list);
      if (!list.some(x => x.key === s(body.key))) return null;
      if (a === 'gaps-status') { const st = s(body.status); if (['new', 'auto-built', 'needs build', 'built'].indexOf(st) < 0) return null; return { list: list.map(x => (x.key === s(body.key) ? Object.assign({}, x, { status: st, statusBy: me, statusAt: now }) : x)), at: now }; }
      const p = C.promote(list, s(body.key), me, now, body.patch && typeof body.patch === 'object' ? { label: clip(body.patch.label, 120), trade: clip(body.patch.trade, 30), unit: clip(body.patch.unit, 8), look: clip(body.patch.look, 30), match: clip(body.patch.match, 120) } : {});
      type = p.type; return { list: p.list, at: now };
    });
    if (!r.ok) return r.error ? r : { ok: false, code: 404, error: 'That item is not on the list.' };
    if (type) { const r2 = await write(deps, C.PROMOTED_KEY, prev => ({ types: arr(prev && prev.types).filter(t => t.id !== type.id).concat([type]).slice(-1000), at: now })); if (!r2.ok) return r2; }
    return { ok: true, list: r.value.list, type: type };
  }
  if (a === 'book-get' || a === 'book-build' || a === 'scope-approve') return { ok: false, code: 410, error: 'The price book from past proposals was removed (owner 12/14) — prices come only from your Rate Book / Products / Price Log or the material price search; labor comes from a sub quote.' };   /* patch ESTFIX6 */
  if (a === 'sandbox') return { ok: true, jobId: C.sandboxId(me), note: 'Your Test plans sandbox — never a project, never on a portal.' };
  const jobId = C.cleanId(body.jobId), key = C.key(jobId);
  if (!key) return { ok: false, code: 400, error: 'Which job?' };
  if (C.isSandbox(jobId) && jobId !== C.sandboxId(me)) return deny('That test-plans sandbox belongs to someone else.');
  if (a === 'sandbox') return { ok: true, jobId: C.sandboxId(me) };
  if (a === 'np-status') {   /* 🔎 Needs pricing: requested / priced (link to the Rate Book line) / assigned — never a price here */
    if (!can.run) return deny('Not allowed.');
    const idx = num(body.index), st = s(body.status);
    const r = await write(deps, key, prev => {
      if (!prev || !Array.isArray(prev.needsPricing) || !(idx >= 0 && idx < prev.needsPricing.length)) return null;
      const next = Object.assign({}, prev, { needsPricing: prev.needsPricing.map((n, i) => (i === idx ? Object.assign({}, n, NP_STATUS.indexOf(st) > -1 ? { status: st } : {}, body.assignedTo != null ? { assignedTo: clip(body.assignedTo, 80) } : {}, body.rateRef != null ? { rateRef: clip(body.rateRef, 160) } : {}, body.whereToFind ? { whereToFind: cleanNP({ item: 'x', whereToFind: body.whereToFind }).whereToFind } : {}, { by: me, at: now }) : n)) });
      return next;
    });
    return r.ok ? { ok: true, item: r.value.needsPricing[idx] } : (r.error ? r : { ok: false, code: 404, error: 'No such line.' });
  }
  if (a === 'get') {
    const r = await autotakeoffFor(jobId, deps);
    const acc = await deps.kvGet(C.ACC_KEY).catch(() => null);
    /* + PBSHELL: the build sequence follows the job's CRM schedule (gc_kv "schedule", this job's entries) when it has one */
    let schedule = [];
    try { if (deps.kvList && !C.isSandbox(jobId)) schedule = arr(await deps.kvList('schedule')).filter(x => x && s(x.pid) === jobId && x.deleted !== true && !x.archived && !require('./schedvis.js').isHeld(x) && s(x.title) && !/meeting|walk|inspection/i.test(s(x.type)))
      .slice(0, 300).map(x => ({ title: clip(x.title, 80), date: s(x.date).slice(0, 10), endDate: s(x.endDate || x.end || '').slice(0, 10), done: x.done === true || x.status === 'done' })); } catch (e) { schedule = []; }
    if (r && r.record && !can.prices) r.record = C.stripPrices(r.record);   /* + PBSHELL: no $ without the role (server-side) */
    /* patch ESTFIX6 (owner 12/14): no price book from past jobs — other jobs' approved prices and the sent-proposal scope book are no
       longer sent to the page (the stored data is kept, unread) */
    return Object.assign(r, { can: can, me: s(who.name).slice(0, 80), score: (acc && acc.value && acc.value.score) || {}, schedule: schedule, settings: { customerPrices: C.customerPricesOf(r && r.record) } });
  }
  if (a === 'save') {
    if (!can.run) return deny('Running the auto takeoff is for admins, estimators, PMs and the office.');
    const big = tooMany(body.record && body.record.trades, body.record && body.record.needsPricing); if (big) return big;
    const inc = cleanRecord(body.record, jobId); inc.by = me; inc.at = now; let prevForArchive = null, stale = false, older = false;
    const r = await write(deps, key, prev => {
      /* patch MATONLY: a page from before this release would turn the takeoff back into the old list and lose the picks: nothing is written */
      older = !!(prev && Object.keys(prev.trades || {}).some(k => prev.trades[k] && prev.trades[k].matOnly && inc.trades && inc.trades[k] && !inc.trades[k].matOnly)); if (older) return null;
      const out = C.keepManual(prev, inc); stale = false;
      /* patch WALLSTOP2: a list must be made with the amounts that are kept: a typed amount the sent record did not have means it was made
         from an older takeoff. The page reads again and sends again; a page from before this check gets the list without amounts. */
      Object.keys(out.trades).forEach(k => { const L = arr(inc.trades && inc.trades[k] && inc.trades[k].items);
        if (!arr(out.trades[k].items).some(i => i && i.method === 'manual' && !L.some(x => x && (x.id === i.id || s(x.item) === s(i.item)) && x.qty === i.qty))) return;
        stale = true; const t = out.trades[k]; out.trades[k] = Object.assign({}, t, { materials: arr(t.materials).map(m => Object.assign({}, m, { qty: null })), total: null }); });
      Object.keys(out.trades).forEach(k => { if (prev && prev.trades && prev.trades[k] && out.trades[k].matOnly && C.carryPicks(prev.trades[k], out.trades[k])) stale = true; });   /* patch MATONLY: a pick made at the same moment stays; its list is made again */
      if (stale && body.lists) return null;
      if (!can.prices) Object.keys(out.trades).forEach(k => { out.trades[k] = keepPrices(prev && prev.trades && prev.trades[k], out.trades[k]); });
      Object.keys(out.trades).forEach(k => { if (prev && prev.trades && prev.trades[k]) C.carryApprovedPrices(prev.trades[k], out.trades[k]); });   /* + ROUND 5: approved prices stay on a re-run */
      Object.keys(out.trades).forEach(k => { const o = prev && prev.trades && prev.trades[k], n = out.trades[k]; if (o && o.approved && verified(secret, jobId, k, o) && C.matSig(o.materials) === C.matSig(n.materials)) n.approved = o.approved; else n.approved = null; });
      KEEP.forEach(f => { if (prev && prev[f] != null) out[f] = prev[f]; });
      if (prev && Array.isArray(prev.needsPricing) && Array.isArray(out.needsPricing)) out.needsPricing = out.needsPricing.map(n => { const o = prev.needsPricing.find(x => x.trade === n.trade && x.item === n.item); return o ? Object.assign({}, n, { status: o.status, assignedTo: o.assignedTo, rateRef: o.rateRef || '' }) : n; });   /* a re-run keeps the review's statuses */
      if (prev && Array.isArray(prev.needsPricing)) { const fp = prev.needsPricing.filter(n => n && n.mark); if (fp.length) out.needsPricing = arr(out.needsPricing).filter(n => !n.mark).concat(fp); }   /* 🎨 staff-chosen finishes stay */
      /* patch COUNTSTOP: a new file (an addendum, the second half of a set) does not quietly take the place of the takeoff before it */
      if (prev && Object.keys(prev.trades || {}).length) { const same = s(arr(prev.planFiles).join(',')) === s(arr(inc.planFiles).join(',')), was = arr(prev.flags).find(f => f && f.kind === 'newPlans');
        if (!same || was) out.flags = arr(out.flags).filter(f => f.kind !== 'newPlans').concat([same ? was : { kind: 'newPlans', text: 'New plans came in: this job has 2 takeoffs or more. The amounts below are from the newest file only' + (s(prev.at) ? ' (the one before was read ' + s(prev.at).slice(0, 10) + ' and is kept)' : '') + '. If the files belong together, put all sheets in one PDF and run again.' }]); }
      out.runs = arr(prev && prev.runs).concat([{ at: now, by: me, planFiles: inc.planFiles, source: s(body.source).slice(0, 40) || 'page' }]).slice(-20);
      out.status = { state: 'ready', at: now };
      const t3 = C.estimate3d(out); if (out.targetEstimate && !out.targetEstimate.superseded && t3.total !== out.targetEstimate.total) out.targetEstimate.stale = { at: now, newTotal: t3.total };
      prevForArchive = prev;
      return out;
    });
    if (!r.ok && older) return { ok: false, code: 409, stale: true, error: 'Nothing was saved: this page is older than the takeoff. Reload the page, then read the plans again.' };
    if (!r.ok && stale && body.lists) return { ok: false, code: 409, stale: true, error: 'Someone changed an amount at the same moment. Try again.' };
    if (r.ok && prevForArchive && prevForArchive.trades && Object.keys(prevForArchive.trades).length && s(arr(prevForArchive.planFiles).join(',')) !== s(arr(r.value.planFiles).join(','))) {
      /* a newer plan set / addendum: the old run is kept (archived), never purged */
      await write(deps, ARCH + jobId, a0 => ({ runs: arr(a0 && a0.runs).concat([{ archivedAt: now, by: me, record: prevForArchive }]).slice(-12) })).catch(() => null);
    }
    return r.ok ? { ok: true, record: can.prices ? view(r.value, secret, jobId) : C.stripPrices(view(r.value, secret, jobId)) } : r;
  }
  if (a === 'manual') {
    if (!can.run) return deny('Changing the takeoff is for admins, estimators, PMs and the office.');
    const trade = s(body.trade); if (TRADE_IDS.indexOf(trade) < 0) return { ok: false, code: 400, error: 'Which trade?' };
    const big = tooMany({ [trade]: body.tradeRecord }); if (big) return big;
    const inc = cleanTrade(body.tradeRecord, trade), base = body.base == null ? null : s(body.base), emptied = arr(body.emptied).map(s); let moved = false;
    const r = await write(deps, key, prev => {
      const out = prev && typeof prev === 'object' ? JSON.parse(JSON.stringify(prev)) : { v: 1, at: now, jobId: jobId, planFiles: [], trades: {} };
      const old = (out.trades || {})[trade] || { items: [] };
      /* patch MATONLY: two people in the same trade: the later save never takes the first one's work away. The page reads again, puts its own changes on top and sends again */
      moved = base == null ? !!old.matOnly : base !== C.tradeVer(prev, trade); if (moved) return null;
      inc.items.forEach(i => {   /* the server stamps who changed what — a page cannot write someone else's name */
        if (i.method !== 'manual') return;
        const was = arr(old.items).find(x => x.id === i.id);
        if (!was || was.method !== 'manual' || was.qty !== i.qty || s(was.unit) !== s(i.unit)) i.manual = Object.assign({}, i.manual, { by: me, at: now });
        else i.manual = was.manual;
        if (i.qty != null) i.confidence = 'manual';
      });
      if (!can.prices) Object.assign(inc, keepPrices(old, inc));
      /* patch MATONLY: the server writes who picked a material or typed a price, and when; a saved takeoff keeps its kind */
      if (old.matOnly && !inc.matOnly) { inc.matOnly = 1; inc.picks = arr(old.picks); inc.listOf = ''; inc.laborHours = null; inc.scopePrices = arr(inc.scopePrices).filter(x => x.state !== 'sub'); }
      arr(inc.picks).forEach(p => { const o = arr(old.picks).find(x => x.id === p.id); if (!p.material) return; if (o && s(o.material) === p.material) { if (o.by) { p.by = o.by; p.at = o.at; p.status = 'picked'; delete p.sheet; } else { delete p.by; delete p.at; if (o.sheet) { p.sheet = o.sheet; p.status = 'named'; } } } else { p.by = me; p.at = now; p.status = 'picked'; delete p.sheet; } });
      if (can.prices) inc.materials.filter(m => m.typed && m.unitPrice != null).forEach(m => { const o = arr(old.materials).find(x => x.typed && x.item === m.item && x.unit === m.unit && x.unitPrice === m.unitPrice); if (o) { m.priceSource = o.priceSource; m.priceApproved = o.priceApproved; } else { m.priceSource = 'typed by ' + me + ', ' + now.slice(0, 10); m.priceApproved = { by: me, at: now, from: 'typed' }; } });
      C.carryApprovedPrices(can.prices && emptied.length ? Object.assign({}, old, { materials: arr(old.materials).filter(m => emptied.indexOf(m.item + '|' + m.unit) < 0) }) : old, inc);   /* + ROUND 5: approved prices stay approved (one a person emptied stays empty) */
      inc.approved = null; inc.editedAt = now; inc.editedBy = me;
      out.trades = out.trades || {}; out.trades[trade] = inc;
      if (Array.isArray(out.needsPricing)) {   /* patch WALLSTOP2: the list a confirmed amount makes now: its materials without a price are asked for too */
        const have = new Set(out.needsPricing.filter(n => n && n.trade === trade).map(n => s(n.item)));
        inc.materials.filter(m => m.unitPrice == null && !have.has(s(m.item))).forEach(m => { const n = cleanNP({ item: m.item, trade: trade, description: m.basis || m.item, qty: m.qty, unit: m.unit }); if (n) out.needsPricing.push(n); });
      }
      return out;
    });
    if (!r.ok && moved) return { ok: false, code: 409, stale: true, error: base == null ? 'Not saved: this page is older than the takeoff. Reload the page, then type it again.' : 'Someone saved this trade a moment ago. Look again, then save.' };
    return r.ok ? { ok: true, record: can.prices ? view(r.value, secret, jobId) : C.stripPrices(view(r.value, secret, jobId)) } : r;
  }
  if (a === 'approve' || a === 'unapprove') {
    if (!can.approve) return deny('A material list is approved by an Admin or an estimator.');
    const trade = s(body.trade);
    let why = '';
    const r = await write(deps, key, prev => {
      const tr = prev && prev.trades && prev.trades[trade];
      if (!tr) { why = 'No list for that trade yet.'; return null; }
      if (a === 'approve' && !arr(tr.materials).length) { why = 'The list is empty — nothing to approve.'; return null; }
      if (a === 'approve' && (C.wallsSafe(prev).trades[trade] || {}).measure) { why = 'Measure the walls first: this list was made before December 24. Run the takeoff again, then approve.'; return null; }   /* patch WALLSTOP */
      if (a === 'approve' && (C.provenOnly(prev).trades[trade] || {}).measure) { why = 'This list is not made from amounts a person typed or ticked. Count or tick them, save this trade, then approve.'; return null; }   /* patch WALLSTOP2 */
      if (a === 'approve' && body.sig && s(body.sig) !== C.matSig(tr.materials)) { why = 'The list changed since you opened it — look again, then approve.'; return null; }
      const out = JSON.parse(JSON.stringify(prev));
      if (a === 'approve') out.trades[trade].approved = { by: me, at: now, sig: sigOf(secret, jobId, trade, me, now, tr.materials), priceNeeded: arr(tr.materials).filter(m => m.unitPrice == null).length, blank: arr(tr.items).filter(i => i.qty == null).length };
      else out.trades[trade].approved = null;
      out.approvals = arr(prev.approvals).concat([{ trade: trade, what: a, by: me, at: now }]).slice(-100);
      return out;
    });
    if (!r.ok) return why ? { ok: false, code: 409, error: why } : r;
    return { ok: true, record: view(r.value, secret, jobId) };
  }
  if (a === 'price-approve') {   /* + ROUND 5: approve suggested unit prices — one line ({ trade, index }) or all ({ all: true }); Admin / estimator with the price role */
    if (!can.approve || !can.prices) return deny('Suggested prices are approved by an Admin or an estimator.');
    const trade = s(body.trade), all = body.all === true;
    if (!all && TRADE_IDS.indexOf(trade) < 0) return { ok: false, code: 400, error: 'Which trade?' };
    let got = [];
    const r = await write(deps, key, prev => {
      if (!prev || !prev.trades) return null;
      const out = JSON.parse(JSON.stringify(prev)); got = [];
      (all ? Object.keys(out.trades) : [trade]).forEach(k => { const tr = out.trades[k]; if (!tr) return;
        const idx = all || body.index == null ? null : [].concat(body.index).map(Number).filter(n => n >= 0);
        const res = C.approveSuggested(tr, idx, me, now); got = got.concat(res.approved); });
      if (!got.length) return null;
      out.priceApprovals = arr(prev.priceApprovals).concat([{ by: me, at: now, n: got.length, trade: all ? 'all' : trade }]).slice(-200);
      return out;
    });
    if (!r.ok) return got.length ? r : { ok: false, code: 409, error: 'Nothing suggested to approve.' };
    /* patch ESTFIX6: approved prices no longer feed a past-jobs price book (owner 12/14) */
    return { ok: true, approved: got.length, record: view(r.value, secret, jobId) };
  }
  if (a === 'customer-prices') {   /* + PBSHELL: the "customer prices" switch — off by default, Admin / estimator; nothing reads it yet */
    if (!can.approve) return deny('The customer prices setting is changed by an Admin or an estimator.');
    const on = body.on === true;
    const r = await write(deps, key, prev => Object.assign({}, prev || { v: 1, at: now, jobId: jobId, planFiles: [], trades: {} }, { shareSettings: Object.assign({}, prev && prev.shareSettings, { customerPrices: on, by: me, at: now }) }));
    return r.ok ? { ok: true, customerPrices: on } : r;
  }
  if (a === 'model-save') {
    if (!can.run) return deny('Saving the auto 3D model is for admins, estimators, PMs and the office.');
    const P = body.project;
    if (!P || typeof P !== 'object' || !Array.isArray(P.levels) || !P.levels.length) return { ok: false, code: 400, error: 'No model to save.' };
    const text = JSON.stringify(P); if (text.length > 6e6) return { ok: false, code: 413, error: 'The model is too big to keep (' + Math.round(text.length / 1e6) + ' MB).' };
    const k3 = C.key3d(jobId), sum = body.model3d && typeof body.model3d === 'object' ? body.model3d : {};
    /* the same record shape as a PlanBuilder plan in the cloud (gc_pb_plans) — in its own staff-only key, so the CRM's plan
       sync and the Estimate Builder are never touched; saving it from PlanBuilder makes it an ordinary plan of the job */
    const w1 = await write(deps, k3, old3 => ({ id: s(P.id) || 'auto_' + jobId, name: clip(P.name, 120), pid: jobId, kind: 'job', auto: true, updatedAt: now, by: me, data: can.prices ? P : keepMoney(old3 && old3.data, P) }));
    if (!w1.ok) return w1;
    const m3 = { ref: k3, at: now, levels: P.levels.length, rooms: num(sum.rooms), openings: num(sum.openings), blankMarked: num(sum.blankMarked) || 0, flags: arr(sum.flags).slice(0, 20).map(f => clip(f, 300)) };
    const r = await write(deps, key, prev => Object.assign({}, prev || { v: 1, at: now, jobId: jobId, planFiles: [], trades: {} }, { model3d: m3 }));
    return r.ok ? { ok: true, model3d: m3, url: C.viewUrl(jobId, '3d') } : r;
  }
  if (a === 'model-get') {
    const row = await deps.kvGet(C.key3d(jobId)).catch(() => null);
    return row && row.value ? { ok: true, plan: row.value } : { ok: false, code: 404, error: 'No 3D model for this job yet — run ⚡ Auto takeoff on its plan set.' };
  }
  if (a === 'accuracy') {
    const row = await deps.kvGet(key); if (!row) return { ok: true, accuracy: {}, missing: ['no auto takeoff for this job yet'] };
    const pos = await deps.kvList('gc_supplier_pos'), exp = await deps.kvList('expenses');
    const P = C.purchasesOf(jobId, pos, exp), acc = C.accuracyFor(row.value, P.lines);
    const missing = [];
    if (!P.lines.length) missing.push('no sent / received supplier PO or itemized receipt on this job yet');
    if (P.amountOnly) missing.push(P.amountOnly + ' material expense' + (P.amountOnly > 1 ? 's carry' : ' carries') + ' a dollar amount only (no quantities) — not compared');
    Object.keys(acc).forEach(k => { if (acc[k].errPct == null) missing.push((C.TRADE_NAME[k] || k) + ': ' + acc[k].why); });
    if (P.lines.length && can.run) {
      await write(deps, key, prev => Object.assign({}, prev, { accuracy: { at: now, trades: acc, missing: missing } }));
      await write(deps, C.ACC_KEY, prev => { const v = prev && typeof prev === 'object' ? JSON.parse(JSON.stringify(prev)) : { jobs: {} }; v.jobs = v.jobs || {}; v.jobs[jobId] = acc; v.score = C.accuracyScore(v.jobs); v.at = now; return v; });
    }
    const all = await deps.kvGet(C.ACC_KEY).catch(() => null);
    return { ok: true, accuracy: acc, missing: missing, score: (all && all.value && all.value.score) || {}, lines: P.lines.length };
  }

  if (a === 'status') {   /* "Reading plans…" while a run is on (the page or the background reader sets it) */
    if (!can.run) return deny('Running the auto takeoff is for admins, estimators, PMs and the office.');
    const st = ['reading', 'ready', 'failed', 'queued'].indexOf(s(body.state)) > -1 ? s(body.state) : 'reading';
    const r = await write(deps, key, prev => Object.assign({}, prev || { v: 1, at: now, jobId: jobId, planFiles: [], trades: {} }, { status: { state: st, at: now, by: me, why: clip(body.why, 300) } }));
    return r.ok ? { ok: true, status: r.value.status } : r;
  }
  if (a === 'review') {   /* patch LEADPAGE: "✅ I checked it" — a person looked at this run (a new run needs a new look) */
    if (!can.run) return deny('Not allowed.');
    const r = await write(deps, key, prev => (prev && prev.trades && Object.keys(prev.trades).length ? Object.assign({}, prev, { reviewed: body.off ? null : { by: me, name: clip(who.name, 80), at: now, run: s(prev.at) } }) : null));
    return r.ok ? { ok: true, reviewed: r.value.reviewed } : (r.error ? r : { ok: false, code: 404, error: 'No takeoff to review yet.' });
  }
  if (a === 'estimate3d') {   /* the 🧊 3D estimate: priced material lines (pricing.js order only), "price needed" never filled in */
    const row = await deps.kvGet(key); if (!row || !row.value) return { ok: false, code: 404, error: 'No auto takeoff for this job yet.' };
    return { ok: true, estimate: C.estimate3d(row.value), target: C.gate('target', row.value.targetEstimate) || null, approved: C.targetOk(row.value.targetEstimate), can: can };
  }
  if (a === 'target-approve') {   /* "Approve as tentative target" — Admin / estimator; the number = the priced lines only */
    if (!can.approve) return deny('The tentative estimate target is approved by an Admin or an estimator.');
    let why = '';
    const r = await write(deps, key, prev => {
      if (!prev || !prev.trades) { why = 'No auto takeoff for this job yet.'; return null; }
      const e = C.estimate3d(prev);
      if (!(e.total > 0)) { why = 'Nothing is priced yet — every line is "price needed". Add prices (Rate Book / Products / catalog), then approve.'; return null; }
      if (body.total != null && Math.abs(num(body.total) - e.total) > 0.005) { why = 'The 3D estimate changed since you opened it — look again, then approve.'; return null; }
      const out = JSON.parse(JSON.stringify(prev));
      if (out.targetEstimate && !out.targetEstimate.superseded) out.targetLog = arr(out.targetLog).concat([Object.assign({ replacedAt: now }, out.targetEstimate)]).slice(-30);
      out.targetEstimate = { total: e.total, approvedBy: me, at: now, source: '3d', priced: e.priced, priceNeeded: e.priceNeeded, gate: 2 };
      return out;
    });
    if (!r.ok) return why ? { ok: false, code: 409, error: why } : r;
    return { ok: true, targetEstimate: r.value.targetEstimate };
  }
  if (a === 'target-withdraw' || a === 'target-supersede') {   /* withdraw (Admin / estimator) · superseded when the real estimate is adopted */
    if (!can.approve && a === 'target-withdraw') return deny('The tentative estimate target is changed by an Admin or an estimator.');
    if (!can.run) return deny('Not allowed.');
    const r = await write(deps, key, prev => {
      if (!prev || !prev.targetEstimate || prev.targetEstimate.superseded) return null;
      const out = JSON.parse(JSON.stringify(prev));
      out.targetEstimate.superseded = { by: me, at: now, why: a === 'target-withdraw' ? 'withdrawn' : clip(body.why, 200) || 'the real estimate was adopted' };
      out.targetLog = arr(out.targetLog).concat([Object.assign({}, out.targetEstimate)]).slice(-30);
      return out;
    });
    return r.ok ? { ok: true, targetEstimate: r.value.targetEstimate } : { ok: true, targetEstimate: null, note: 'no active target' };
  }
  if (a === 'share-suppliers' || a === 'unshare-suppliers') {   /* per trade; only an APPROVED list; staff who may approve */
    if (!can.approve) return deny('Sharing a takeoff with suppliers is for an Admin or an estimator.');
    const trade = s(body.trade); let why = '';
    const r = await write(deps, key, prev => {
      const tr = prev && prev.trades && prev.trades[trade];
      if (!tr) { why = 'No list for that trade.'; return null; }
      if (a === 'share-suppliers' && !verified(secret, jobId, trade, tr)) { why = 'Approve the list first — only an approved list can be shared with suppliers.'; return null; }
      const out = JSON.parse(JSON.stringify(prev)); const sh = out.supplierShare = out.supplierShare || { trades: {} }; sh.trades = sh.trades || {};
      if (a === 'share-suppliers') sh.trades[trade] = { by: me, at: now, sig: C.matSig(tr.materials) };
      else if (sh.trades[trade]) sh.trades[trade].revoked = { by: me, at: now };
      out.shareLog = arr(out.shareLog).concat([{ to: 'suppliers', trade: trade, what: a, by: me, at: now }]).slice(-200);
      return out;
    });
    if (!r.ok) return why ? { ok: false, code: 409, error: why } : r;
    return { ok: true, supplierShare: r.value.supplierShare };
  }
  if (a === 'share-subs3d') {   /* "Show 3D model to subs": off (default) · selected · all; revoke = archive (kept in the log) */
    if (!can.approve) return deny('Showing the 3D model to subs is for an Admin or an estimator.');
    const mode = ['off', 'selected', 'all'].indexOf(s(body.mode)) > -1 ? s(body.mode) : 'off';
    const r = await write(deps, key, prev => {
      const out = JSON.parse(JSON.stringify(prev || { v: 1, at: now, jobId: jobId, planFiles: [], trades: {} }));
      const sh = C.subShareOf(out); sh.subs = arr(sh.subs); sh.log = arr(sh.log);
      sh.mode = mode;
      arr(body.add).slice(0, 50).forEach(x => { const id = clip(x && x.id, 80), em = clip(x && x.email, 160).toLowerCase(); if (!id && !em) return; if (sh.subs.some(y => !y.revoked && ((id && y.id === id) || (em && y.email === em)))) return; sh.subs.push({ id: id, email: em, name: clip(x && x.name, 120), by: me, at: now }); sh.log.push({ what: 'grant', id: id, email: em, by: me, at: now }); });
      arr(body.revoke).slice(0, 50).forEach(x => { const id = clip(x && x.id, 80), em = clip(x && x.email, 160).toLowerCase(); sh.subs.forEach(y => { if (!y.revoked && ((id && y.id === id) || (em && y.email === em))) { y.revoked = { by: me, at: now }; sh.log.push({ what: 'revoke', id: y.id, email: y.email, by: me, at: now }); } }); });
      sh.log.push({ what: 'mode', mode: mode, by: me, at: now }); sh.log = sh.log.slice(-300);
      out.subShare = sh; return out;
    });
    return r.ok ? { ok: true, subShare: r.value.subShare } : r;
  }
  if (a === 'marks-photo-save') {   /* a repair photo (JPEG / PNG / WebP data URL ≤ 1.5 MB) in its own staff-only key → the ref "mkp:<id>" kept on the mark */
    if (!can.run) return deny('Markups are for admins, estimators, PMs and the office.');
    const data = s(body.data); if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data) || data.length > 1.5e6) return { ok: false, code: 400, error: 'Not a photo (JPEG, PNG or WebP, up to 1.5 MB).' };
    const pid = 'p' + now.replace(/[^0-9]/g, '').slice(0, 14) + Math.random().toString(36).slice(2, 7), pk = C.keyMarks(jobId) + '__photo_' + pid;
    const w = await write(deps, pk, () => ({ data: data, markId: s(body.markId).slice(0, 60), by: me, at: now }));
    return w.ok ? { ok: true, ref: 'mkp:' + pid } : w;
  }
  if (a === 'marks-photo-get') {
    const m = /^mkp:(p[0-9a-z]{6,30})$/.exec(s(body.ref)); if (!m) return { ok: false, code: 400, error: 'No such photo.' };
    const row = await deps.kvGet(C.keyMarks(jobId) + '__photo_' + m[1]).catch(() => null);
    return row && row.value && row.value.data ? { ok: true, data: row.value.data } : { ok: false, code: 404, error: 'No such photo.' };
  }
  if (a === 'marks-list') {
    const row = await deps.kvGet(C.keyMarks(jobId)).catch(() => null), all = arr(row && row.value && row.value.marks);
    return { ok: true, marks: await withNames(deps, body.archived ? all : all.filter(m => !m.archived)) };
  }
  if (a === 'marks-save' || a === 'marks-archive') {   /* one mark or several; archive on delete, never purge */
    if (!can.run) return deny('Markups are for admins, estimators, PMs and the office.');
    const inc = (Array.isArray(body.marks) ? body.marks : [body.mark]).slice(0, 200).map(m => C.cleanMark(m, who, now)).filter(Boolean);
    const ids = new Set(arr(body.ids).map(x => s(x)));
    const r = await write(deps, C.keyMarks(jobId), prev => {
      const list = arr(prev && prev.marks).map(m => Object.assign({}, m));
      if (a === 'marks-archive') list.forEach(m => { if (ids.has(m.id) && !m.archived) m.archived = { by: me, at: now }; });
      else inc.forEach(m => { const i = list.findIndex(x => x.id === m.id); if (i > -1) { if (list[i].archived && !body.restore) return; m.by = list[i].by; m.byName = list[i].byName || m.byName; m.at = list[i].at; m.editedBy = me; m.editedAt = now; if (body.restore) delete m.archived; list[i] = m; } else { m.by = me; m.at = now; list.push(m); } });
      return { marks: list.slice(-5000), at: now };
    });
    if (!r.ok) return r;
    /* drawn objects with trade + item + qty → the takeoff, method 'manual' (manual wins) */
    const man = C.marksToManual(r.value.marks);
    const named = await withNames(deps, r.value.marks);
    const w = await write(deps, key, prev => {
      const out = JSON.parse(JSON.stringify(prev || { v: 1, at: now, jobId: jobId, planFiles: [], trades: {} })); out.trades = out.trades || {};
      let changed = false;
      Object.keys(out.trades).concat(Object.keys(man)).forEach(t => {
        if (TRADE_IDS.indexOf(t) < 0) return;
        const tr = out.trades[t] = out.trades[t] || { items: [], materials: [], laborHours: null, total: null, approved: null, flags: [] };
        const keep = arr(tr.items).filter(i => !/^mk_/.test(s(i.id))), add = arr(man[t]).map(i => Object.assign({ trade: t }, i));
        const before = JSON.stringify(arr(tr.items).filter(i => /^mk_/.test(s(i.id))).map(i => [i.id, i.qty, i.unit, i.item]));
        const after = JSON.stringify(add.map(i => [i.id, i.qty, i.unit, i.item]));
        if (before !== after) { tr.items = keep.concat(add); tr.approved = null; changed = true; tr.flags = arr(tr.flags).filter(f => f.kind !== 'marks').concat(add.length ? [{ kind: 'marks', text: add.length + ' item' + (add.length > 1 ? 's' : '') + ' drawn in 3D (manual) — re-check the material list, then approve again.' }] : []); }
      });
      /* 🎨 chosen finishes → 🔎 Needs pricing (status / assignment kept per line) */
      const fp = C.finishPricing(named).map(cleanNP).filter(Boolean), had = arr(out.needsPricing).filter(n => n && n.mark);
      if (prev && JSON.stringify(had.map(n => [n.item, n.brand, n.model, n.description, n.whereToFind.map(x => x.name)])) !== JSON.stringify(fp.map(n => [n.item, n.brand, n.model, n.description, n.whereToFind.map(x => x.name)]))) {
        out.needsPricing = arr(out.needsPricing).filter(n => !(n && n.mark)).concat(fp.map(n => { const o = had.find(x => x.mark === n.mark); return o ? Object.assign({}, n, { status: o.status, assignedTo: o.assignedTo, rateRef: o.rateRef || '' }) : n; })); changed = true; }
      return changed ? out : null;
    });
    return { ok: true, marks: await withNames(deps, r.value.marks.filter(m => !m.archived)), takeoffChanged: !!(w && w.ok) };
  }
  return { ok: false, code: 400, error: 'Unknown action' };
}


/* ── plans arrived for a job / lead (any route: 📐 plan-set upload, zip import, e-mail pickup, bid-site plans / addendum, a job
   posted to the bid site) → queue the automatic run IF the owner's rule says so: a PRIME bid or Priority 8–10 (C.autoRunWanted).
   Everything else is left for "⚡ Auto takeoff" by hand. Prime first in the queue. Never throws into the caller (fire and forget). ── */
function roleFnServer(){
  let BR = null; try { BR = require('./bid-role.js'); } catch (e) { BR = null; }
  return function(l){
    const st = s(l && l.bidRole).toLowerCase();
    let c = {}; try { c = BR && typeof BR.roleOf === 'function' ? (BR.roleOf(l) || {}) : {}; } catch (e) { c = {}; }
    if (!l.bidRoleManual && (st === 'prime' || st === 'sub')) return /not a bid/.test(s(c.why)) ? '' : st;
    return s(c.role);
  };
}
async function leadOf(deps, id){
  const want = s(id); if (!want) return null;
  for (const k of ['leads', 'projects']) { const L = await deps.kvList(k).catch(() => []); const hit = arr(L).find(x => x && s(x.id) === want); if (hit) return hit; }
  return null;
}
/* patch AUTOP8: the lead with its real priority (its own stamp or gc_lead_keep, the newest — _lib/prio10.js) */
async function withPrio(deps, lead, keep){
  if (!lead) return lead;
  try { if (!keep) { const r = await deps.kvGet('gc_lead_keep'); keep = r && r.value; } const v = require('./prio10.js').prioOf(lead, keep || {}).v; return v ? Object.assign({}, lead, { priority: v }) : lead; } catch (e) { return lead; }
}
/* the lead's plan set: a PDF kept on the lead, its Lead Inbox item (e-mailed, picked up from a plan room) or its documents. Never a spec book, an
   addendum, an invitation or our own paper; the ones marked plans first, then plan names, then one big PDF; the biggest of the best. */
const NOT_PLANS = /spec|manual|project ?book|addend|invit|\bitb\b|bid ?form|proposal|quote|estimate|insur|\bcoi\b|w-?9|contract|agreement|schedule of|receipt|invoice/i;
const PLANS = /plan|drawing|dwg|sheet|\barch|\b[as]-?\d{1,3}\b|(bid|permit|issue|full|cd)[ _-]?set|\bcds?\b/i;
function leadPlan(l, it){
  const seen = {}, L = [];
  arr(l && l.files).concat(arr(it && it.files), arr(l && l.docs)).forEach(f => { const ref = s(f && f.ref), name = s(f && f.name); if (!ref || seen[ref] || f.deleted || f.archived || f.kind === 'email' || !/\.pdf$/i.test(name) && !/pdf/i.test(s(f.type))) return; seen[ref] = 1;
    const k = s(f.kind).toLowerCase(), size = +f.size || 0; let g = 0;
    if (k === 'specs' || k === 'addendum' || f.addendum || NOT_PLANS.test(name)) g = 0; else if (k === 'plans' || k === 'plan') g = 3; else if (PLANS.test(name)) g = 2; else if (size > 4e6) g = 1;
    if (g) L.push({ ref, name, size, g }); });
  L.sort((a, b) => b.g - a.g || b.size - a.size); return L[0] || null;
}
/* every 10 minutes (bid-alerts.js): an open Priority 8–10 lead whose plan set was not read yet → the queue, whatever way the plans or the
   priority came. The same file is never queued twice (a failed read included: ⚡ Run again is a person's). At most 3 a run. */
async function sweepLeads(deps, src, opts){
  deps = deps || realDeps(); src = src || {}; opts = opts || {}; const BR = require('./pmbidreview.js'), out = { looked: 0, queued: 0 }, now = Date.parse(deps.now());
  let keep = src.keep; if (!keep) { const k = await deps.kvGet('gc_lead_keep').catch(() => null); keep = (k && k.value) || {}; }
  const items = {}; arr(src.items).forEach(i => { if (i && s(i.id)) items[s(i.id)] = i; });
  const q = await deps.kvGet(C.QUEUE_KEY).catch(() => null), had = {}; arr(q && q.value && q.value.list).forEach(x => arr(x && x.planFiles).forEach(f => { had[s(x.jobId) + '|' + s(f)] = 1; }));
  /* patch GCINVITE: + a new Lead Inbox item that no page collected yet but an Admin already gave 8–10 by text */
  const PX = require('./prio10.js'), extra = src.only ? [] : arr(src.items).filter(i => i && s(i.status) === 'new' && PX.prioOf(null, keep, s(i.id)).v >= 8 && !PX.findLead(arr(src.leads), s(i.id))).map(itemLead).filter(Boolean);
  const want = [];
  for (const l of arr(src.leads).concat(extra)) {
    if (!l || !s(l.id) || BR.closed(l)) continue; const d = BR.daysTo(l.bidDue, now); if (d != null && d < 0) continue;
    const lead = await withPrio(deps, l, keep); if (C.priorityOf(lead) < 8) continue; out.looked++;
    const it = items[s(l.inboxId)] || items[s(l.inboxLinked)] || items['LI-' + s(l.id).replace(/^LEADIN-/, '')] || null, f = leadPlan(l, it); if (!f || had[C.cleanId(l.id) + '|' + f.ref]) continue;
    want.push({ lead, f });
  }
  want.sort((a, b) => C.priorityOf(b.lead) - C.priorityOf(a.lead) || (s(a.lead.bidDue) || '9').localeCompare(s(b.lead.bidDue) || '9'));
  for (const x of want) {
    if (out.queued >= 3) break; const id = C.cleanId(x.lead.id), r = await deps.kvGet(C.key(id)).catch(() => null); if (arr(r && r.value && r.value.planFiles).indexOf(x.f.ref.slice(0, 80)) > -1) continue;
    const y = await onPlansArrived(deps, { jobId: id, lead: x.lead, planFiles: [x.f.ref], file: { ref: x.f.ref, name: x.f.name }, source: 'the lead\'s plans', by: 'system' }, opts); if (y && y.queued) out.queued++;
  }
  return out;
}
/* patch GCINVITE (owner 12/23: "plans should already be being read and made scopes as soon as we put the lead to a priority"): a lead just got its
   priority, or its plans → the same rule as the 10-minute run (8–10, open, once per plan set), now, and the server's reader is started.
   o = { id | ids (CRM lead or Lead Inbox item) } → { queued, noPlans, had, low } */
async function startNow(deps, o, opts){
  deps = deps || realDeps(); opts = opts || {}; const P = require('./prio10.js'), BIL = require('../bid-inbox.js')._lib, out = { ok: true, queued: 0 };
  const ids = (Array.isArray(o.ids) ? o.ids : [o.id]).map(s).filter(Boolean), k = await deps.kvGet('gc_lead_keep').catch(() => null), keep = (k && k.value) || {};
  const items = arr(await BIL.kvGet(BIL.KV).catch(() => [])), itemOf = id => items.find(i => i && (s(i.id) === id || 'LEADIN-' + s(i.id).replace(/^LI-/, '') === id)) || null;
  if (!ids.some(id => id && (P.prioOf(null, keep, id).v >= 8 || !/^LI-/.test(id) || (itemOf(id) || {}).leadId))) return Object.assign(out, { low: true });
  const leads = await deps.kvList('leads').catch(() => []), L = [], I = [];
  ids.forEach(id => { const l = P.findLead(leads, id), it = itemOf(id) || (l && itemOf(s(l.inboxId))) || null; let x = l || itemLead(it); if (x && o.prio >= 8 && o.prio <= 10) x = Object.assign({}, x, { priority: o.prio, prioritySetAt: deps.now() }); if (x) { L.push(x); if (it) I.push(it); } });
  const hi = []; for (const l of L) if (C.priorityOf(await withPrio(deps, l, keep)) >= 8) hi.push(l); if (!hi.length) return Object.assign(out, { low: true });
  const r = await sweepLeads(deps, { leads: hi, items: I, keep, only: true }, opts); out.queued = r.queued;
  if (r.queued) out.started = await (opts.kick || require('./autoread.js').kick)();
  else if (!hi.some(l => leadPlan(l, I.find(i => s(l.inboxId) === s(i.id)) || I[0]))) out.noPlans = true; else out.had = true;
  return out;
}
/* a Lead Inbox item no CRM page has collected yet, as the lead it will be */
function itemLead(it){ return it && /^(new|imported)$/.test(s(it.status) || 'new') && !it.stub ? { id: 'LEADIN-' + s(it.id).replace(/^LI-/, ''), inboxId: s(it.id), name: s(it.title), bidDue: s(it.bidDue), bidRole: s(it.bidRole), gc: s(it.gc), source: s(it.source), files: arr(it.files) } : null; }
async function onPlansArrived(deps, o, opts){
  try {
    deps = deps || realDeps(); o = o || {}; opts = opts || {};
    const jobId = C.cleanId(o.jobId); if (!jobId) return { ok: false, why: 'no job' };
    const lead = await withPrio(deps, o.lead || await leadOf(deps, jobId));   /* patch AUTOP8: + the priority a person set on the pages */
    const want = C.autoRunWanted(lead, opts.roleFn || roleFnServer());
    if (o.forcePrime && want.run) want.first = true;   /* patch AUTOP8: Priority 8–10 only — a prime bid just goes first */
    if (!want.run) return { ok: true, queued: false, why: want.why };
    const files = arr(o.planFiles).map(s).filter(Boolean);
    let row = null;
    const r = await write(deps, C.QUEUE_KEY, prev => { const q = C.enqueue(prev && prev.list, { jobId, planFiles: files, reason: want.why, source: s(o.source), rank: want.rank, first: !!want.first, at: deps.now(), by: s(o.by), file: o.file || null }); row = q.row; return q.added ? { list: q.list, at: deps.now() } : null; });
    if (r.ok) await write(deps, C.key(jobId), prev => Object.assign({}, prev || { v: 1, at: deps.now(), jobId, planFiles: [], trades: {} }, { plansAt: deps.now(), status: { state: 'queued', at: deps.now(), why: want.why + ' · plans from ' + (s(o.source) || 'upload') } })).catch(() => null);
    return { ok: true, queued: !!r.ok, row: row, why: want.why };
  } catch (e) { return { ok: false, why: 'queue error' }; }
}
/* the bid site: a job posted with plans, or plans / an addendum added to a posted job. A PRIME bid is forced to the front;
   every bid runs by itself only when its lead is Priority 8–10 (patch AUTOP8). */
async function onBidJob(deps, job, op, opts){
  try {
    if (!job || typeof job !== 'object') return { ok: false, why: 'no job' };
    const crm = s(job.crmLeadId) || s(job.crmProjectId); if (!crm) return { ok: true, queued: false, why: 'not linked to a CRM lead / job' };
    const plans = arr(job.files).filter(f => f && !f.deleted && (/plan|drawing|addend/i.test(s(f.kind || f.type || f.cat || f.category)) || /\.pdf$/i.test(s(f.name)))).map(f => s(f.id || f.path || f.name));
    const links = arr(job.plansLinks).map(l => s(l && (l.id || l.url)));
    if (!plans.length && !links.length) return { ok: true, queued: false, why: 'no plans on the bid job yet' };
    deps = deps || realDeps(); opts = opts || {};
    const lead = await leadOf(deps, crm);
    const roleFn = opts.roleFn || roleFnServer();
    const prime = (lead && C.autoRunWanted(lead, roleFn).first) || /^prime$/i.test(s(job.bidRole || job.primeSub));
    return await onPlansArrived(deps, { jobId: crm, lead, planFiles: plans.concat(links), source: 'bid-site ' + s(op), forcePrime: !!prime }, { roleFn });
  } catch (e) { return { ok: false, why: 'hook error' }; }
}

/* ── the bid portal's readers (subportal.js) — every answer built from an explicit allow-list (autotakeoff-core.js) ── */
/* a SUPPLIER: approved + shared trades only, quantities / items / units / sheet refs, the notice, and the "I'll verify" tick */
async function supplierTakeoff(deps, who, crmJobId, ack){
  deps = deps || realDeps();
  if (!who || !who.isSupplier || who.isAdmin || !who.approved) return { ok: false, code: 403, error: 'Takeoffs are shared with approved supplier accounts only.' };
  const jobId = C.cleanId(crmJobId); if (!jobId) return { ok: false, code: 404, error: 'Not shared.' };
  const row = await deps.kvGet(C.key(jobId)).catch(() => null), rec = row && row.value;
  const secret = deps.secret();
  if (!rec || !rec.supplierShare) return { ok: false, code: 404, error: 'No takeoff has been shared for this job.' };
  /* only lists whose approval still verifies and whose shared signature equals the list now */
  const live = { trades: {} };
  Object.keys(rec.supplierShare.trades || {}).forEach(t => { const x = rec.supplierShare.trades[t], tr = rec.trades && rec.trades[t]; if (x && !x.revoked && tr && verified(secret, jobId, t, tr) && x.sig === C.matSig(tr.materials)) live.trades[t] = { at: x.at }; });
  const v = C.supplierView(rec, live);
  if (!v.trades.length) return { ok: false, code: 404, error: 'No takeoff has been shared for this job.' };
  const out = { ok: true, notice: v.notice, ack: v.ack, ackRequired: true, trades: v.trades.map(t => ({ trade: t.trade, name: t.name, items: t.items, materials: t.materials, needsPricing: t.needsPricing })) };
  out.download = ack === true ? { allowed: true } : { allowed: false, why: 'Tick "' + v.ack + '" first.' };
  return out;
}
/* a SUB: the view-only 3D model, only when GrayCo turned it on for this sub (or all subs bidding) and the sub is invited / bidding */
async function subModel(deps, who, crmJobId, invitedOrBidding){
  deps = deps || realDeps();
  if (!who || !who.isSub || who.isSupplier || who.isAdmin || !who.approved) return { ok: false, code: 403, error: 'Not shared with you.' };
  const jobId = C.cleanId(crmJobId); if (!jobId) return { ok: false, code: 403, error: 'Not shared with you.' };
  const row = await deps.kvGet(C.key(jobId)).catch(() => null), rec = row && row.value;
  const sub = { id: s(who.profile && who.profile.id), email: s(who.email || (who.profile && who.profile.email)) };
  if (!rec || !C.subMay(rec, sub, !!invitedOrBidding)) return { ok: false, code: 403, error: 'Not shared with you.' };
  const m = await deps.kvGet(C.key3d(jobId)).catch(() => null), plan = m && m.value;
  if (!plan || !plan.data) return { ok: false, code: 404, error: 'No 3D model for this job yet.' };
  const mk = await deps.kvGet(C.keyMarks(jobId)).catch(() => null);
  const v = C.subModelView(plan.data, plan.data.autoDetails || null, mk && mk.value && mk.value.marks);
  return { ok: true, note: v.note, viewOnly: true, project: v.project, details: v.details, marks: v.marks };
}

module.exports = { tooMany: tooMany, startNow, onPlansArrived, sweepLeads, leadPlan, withPrio, onBidJob, supplierTakeoff, subModel, leadOf, autotakeoffFor, model3dFor, act, realDeps, view, verified, sigOf, cleanRecord, cleanTrade, cleanRules, KEY: C.key, stripInternal: C.stripInternal, isInternalKey: C.isInternalKey };
