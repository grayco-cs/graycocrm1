/* netlify/functions/design-price.js — patch DESIGNPRICE: what the Design Studio and the plan builder's customer page may show about money (owner 12/24:
   "I want to show them low end and high end in the average budget price"). PUBLIC. It answers with, per choice: ONLY the mark ($, $$ or $$$) and
   under / within / over the visitor's own budget (owner 12/24: "yes only the 3 $"). No dollar number at all before the name and number are confirmed (the
   pass of docs/DESIGN-LEADS.md); then the range of the whole design and of the appliances they buy, still none per part. Only rows an Admin marked "OK to
   show". It never sends our cost, material or labor, a margin, a note, a store's name, who priced it, or anything about another person. Nothing about the visitor is kept.   Contract: docs/DESIGN-PRICING.md.
     POST { space, style, picks: [ids], layout, budget: { low, high }, items: { cabinets: 9999 }, pass }   or   { plan: [...], … }                       */
'use strict';
require('./_lib/pause').install();
const DP = require('./_lib/designprice.js'), s = v => v == null ? '' : String(v).trim();
function originOk(o){ try { return require('./website-intake.js')._test.originOk(o); } catch (e) { return false; } }
function head(e, k){ const h = (e && e.headers) || {}, f = Object.keys(h).find(x => x.toLowerCase() === k); return f ? s(h[f]) : ''; }
function J(e, code, body){ const o = head(e, 'origin').replace(/\/$/, ''); return { statusCode: code, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Access-Control-Allow-Origin': originOk(o) ? o : 'https://grayco-cs.com', Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '600' }, body: JSON.stringify(body) }; }
/* the confirmed person comes from the design-lead part of the CRM: me({ pass }) → their record, or null */
async function confirmed(pass, deps){ if (!s(pass)) return false; try { const DL = deps.me ? deps : require('./_lib/designlead.js'), me = DL.me || (DL.X && DL.X.me); if (typeof me !== 'function') throw new Error('no way to check a confirmed number'); return await me({ pass: s(pass) }) || false; } catch (e) { try { console.log('[design-price] confirmed: ' + s(e && e.message).slice(0, 120)); } catch (x) {} return false; } }
const seen = new Map();   /* the same question again within a few seconds is answered from memory */
async function handle(event, deps){
  deps = deps || {}; const m = String(event.httpMethod || '').toUpperCase(); if (m === 'OPTIONS') return J(event, 204, {}); if (m !== 'POST') return J(event, 405, { ok: false });
  const o = head(event, 'origin'); if (o && !originOk(o.replace(/\/$/, ''))) return J(event, 403, { ok: false }); if (String(event.body || '').length > 60000) return J(event, 413, { ok: false });
  let b; try { b = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString() : event.body || '{}'); } catch (e) { return J(event, 400, { ok: false }); } if (!b || typeof b !== 'object' || Array.isArray(b)) return J(event, 400, { ok: false });
  try {
    const D = DP.linesOf(b); if (!D) return J(event, 400, { ok: false }); const doc = await DP.load(), rec = await confirmed(b.pass, deps), sure = !!rec, L0 = (rec && rec.lead) || {}, ours = sure && DP.isOurs(doc, [L0.id, L0.crm]), k = JSON.stringify([doc.rev || 0, sure, ours, b.space || b.room, b.style, b.picks, b.layout, b.budget, b.items, b.plan]), hit = seen.get(k), now = DP._D.now();
    if (hit && now - hit.t < 30000) return J(event, 200, hit.v); const v = DP.answer(doc, await DP.book(doc), D, b, sure, ours); if (seen.size > 300) seen.clear(); seen.set(k, { t: now, v }); await DP.flushWant(); return J(event, 200, v);
  } catch (e) { try { console.log('[design-price] ' + s(e && e.message).slice(0, 160)); } catch (x) {} return J(event, 503, { ok: false, retry: true }); }
}
exports.handler = event => handle(event || {});
exports._t = { handle, clear: () => seen.clear() };
exports.handler = require('./_lib/pubguard.js').wrap('design-price', exports.handler, { preset: 'open' });
