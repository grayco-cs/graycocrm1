/* netlify/functions/_lib/subscope.js — patch SUBSCOPE (owner 12/9: "when I'm assigning jobs to subs for their portal have where I can click
   entire job, their trades, or single line items for their scopes by trades they will do").

   The CRM (index.html, tools/subscope_tail.js) keeps the assignment on the sub's own row of the job (project.subs[]):
     row.scope    = { v, mode: 'job' | 'trades' | 'lines', trades: [..], lineIds: [..], lines: [{ id, trade, desc, qty, unit }], estId, at, by }
     row.scopeLog = the earlier scopes (each + replacedAt / replacedBy) — archived, never purged.
   The lines are a copy made when staff saved the scope: words, quantities and units only (no GrayCo price, cost or markup is ever copied).

   view(rows, p) → what the SUB sees for that job in the sub portal (portal-access.js p-job), or null when no scope was picked
   (then the portal shows what it showed before). Only the signed-in sub's own live rows are passed in, so another sub's lines never
   reach this sub. Every text goes through subsafe.clean (no carrier / claim number) and any $ amount is taken out of the words.
   The only price is the sub's OWN agreed price that the portal already uses (row.bidAmt — the invoice maker's "agreement" when no
   scope was signed); nothing is made up. */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v.filter(Boolean) : []; }
function clip(v, n){ const t = s(v); return t.length > n ? t.slice(0, n) : t; }
function num(v){ if (v == null || v === '') return 0; if (typeof v === 'number') return isFinite(v) ? v : 0; const n = parseFloat(String(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
const MODES = ['job', 'trades', 'lines'];
/* "$1,234.50", "@ $3.50/SF", "$ 12" → gone (a GrayCo price must never reach a sub, even inside a description) */
function noPrice(t){ return s(t).replace(/@?\s*\$\s*[\d,]+(?:\.\d+)?(?:\s*\/\s*[A-Za-z]{1,6})?/g, ' ').replace(/\s+/g, ' ').replace(/\s*[—–-]+\s*$/, '').trim(); }
function cleanText(t, p){ let x = noPrice(t); try { x = require('./subsafe.js').clean(x, p); } catch (e) {} return x; }
function lineOut(l, p){
  return { desc: clip(cleanText(l.desc, p), 400), qty: l.qty === '' || l.qty == null ? '' : num(l.qty), unit: clip(noPrice(l.unit), 20) };
}
function live(r){ return !!r && !/reject|declin|^removed/i.test(s(r.status)) && !s(r.removedAt) && r.deleted !== true; }
function hasScope(r){ return !!(r && r.scope && typeof r.scope === 'object' && MODES.indexOf(s(r.scope.mode)) > -1); }
/* one sub may have two rows on one job (two trades): their scopes add up; "Entire job" on any row wins */
function view(rows, p){
  const mine = arr(rows).filter(function(r){ return live(r) && hasScope(r); });
  if (!mine.length) return null;
  const job = mine.some(function(r){ return r.scope.mode === 'job'; });
  const seen = {}, groups = {}, order = [];
  mine.forEach(function(r){
    arr(r.scope.lines).slice(0, 600).forEach(function(l, i){
      if (!l || typeof l !== 'object') return;
      const k = s(r.scope.estId) + '|' + (s(l.id) || ('#' + i + ':' + s(l.desc)));
      if (seen[k]) return; seen[k] = 1;
      const o = lineOut(l, p); if (!o.desc) return;
      if (r.scope.budgetShow === true && num(l.budget) > 0) o.price = Math.round(num(l.budget) * 100) / 100;   /* patch GIVESCOPE */
      const tr = clip(cleanText(l.trade, p), 60) || 'General';
      if (!groups[tr]) { groups[tr] = []; order.push(tr); }
      groups[tr].push(o);
    });
  });
  const trades = [];
  mine.forEach(function(r){ arr(r.scope.trades).forEach(function(t){ t = clip(cleanText(t, p), 60); if (t && trades.indexOf(t) < 0) trades.push(t); }); });
  order.forEach(function(t){ if (trades.indexOf(t) < 0) trades.push(t); });
  const at = mine.map(function(r){ return s(r.scope.at); }).sort().pop() || '';
  const price = mine.reduce(function(t, r){ return t + Math.max(0, num(r.bidAmt)); }, 0);
  /* patch GIVESCOPE: our budget reaches the sub only when staff ticked "Let the sub see this pricing" */
  const bud = mine.reduce(function(t, r){ return t + (r.scope.budgetShow === true ? Math.max(0, num(r.scope.budget)) : 0); }, 0);
  return Object.assign(bud > 0 ? { budget: Math.round(bud * 100) / 100 } : {}, {
    mode: job ? 'job' : (mine.every(function(r){ return r.scope.mode === 'trades'; }) ? 'trades' : 'lines'),
    trades: trades.slice(0, 40),
    groups: order.slice(0, 40).map(function(t){ return { trade: t, lines: groups[t] }; }),
    count: order.reduce(function(n, t){ return n + groups[t].length; }, 0),
    updated: at.slice(0, 10),
    price: price > 0 ? Math.round(price * 100) / 100 : null   /* the sub's own bid on their row (already their agreement in the portal) */
  });
}
module.exports = { view: view, noPrice: noPrice, MODES: MODES };
