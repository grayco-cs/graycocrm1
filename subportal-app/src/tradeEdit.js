/* ============================================================================
   patch TRADEEDIT (owner 12/11: "need to be able to add trades here and edit stuff") — the rules behind the job page's
   TRADE-SPECIFIC SCOPES card for GrayCo staff who can edit the job (the same people as ✎ Edit Job Details). Pure functions, no
   React, no network: the card hands the result to the same job save as ✎ Edit Job Details (setJobs → sset('jobs') → subportal.js),
   so the server's rules on a job save still apply.
   · rows: the job's tradeScopes, plus a row for each trade in tradesSought that has no scope row yet (so its scope can be written)
   · ops: scope (edit the text) · rename · remove · reopen · add · move
   · remove keeps the trade's scope text (tradeScopesRemoved + the job's log) — a trade that has bids is never removed: it stays,
     marked closed for new bids (closed: true), and its bids are untouched
   · every trade change writes tradesSought (open trades, in the card's order) and tradesPicked: true (a person picked them)
   · every change → one line in the job's log ({ at, by, what }, the same shape bid-hub's 📝 Details changed writes)
   ============================================================================ */
export const teNorm = v => String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9/ ]+/g, ' ').replace(/\s+/g, ' ').trim();
const s = v => String(v == null ? '' : v).trim();
const clip = (v, n) => { v = s(v); return v.length > n ? v.slice(0, n - 1) + '…' : v; };
const arr = v => Array.isArray(v) ? v : [];

/* split a trade list on , ; and new lines (+ any extra seps), never inside ( ) or [ ] — "Masonry (CMU, brick)" is one trade */
export function teSplitTop(v, seps = ',;\n') {
  const out = []; let d = 0, cur = '';
  for (const c of String(v == null ? '' : v)) {
    if (c === '(' || c === '[') d++; else if ((c === ')' || c === ']') && d > 0) d--;
    if (d === 0 && seps.includes(c)) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  out.push(cur.trim()); return out.filter(Boolean);
}

/* the trade list is saved as "A, B, C": a comma or ; in a name only survives inside ( ) */
const COMMA_ERR = 'Put commas inside ( ) in a trade name — e.g. "Masonry (CMU, brick)" — or use & instead.';

/* tradesSought: a string ("Framing, Concrete") or a list (strings / { trade }) → names */
export function teSplit(v) {
  const l = Array.isArray(v) ? v.map(x => (x && typeof x === 'object' ? x.trade || x.name : x)) : teSplitTop(v);
  return l.map(s).filter((x, i, a) => x && a.findIndex(y => teNorm(y) === teNorm(x)) === i);
}
const namesOf = r => [r.trade].concat(arr(r.aka)).map(teNorm).filter(Boolean);

/* the card's rows: the scope rows in their order, then the tradesSought trades with no row (virtual: true) */
export function teRows(job) {
  const rows = arr(job && job.tradeScopes).filter(x => x && typeof x === 'object').map((x, i) => Object.assign({}, x, { id: s(x.id) || 'tsi_' + i }));
  teSplit(job && job.tradesSought).forEach(tr => {
    if (!rows.some(r => namesOf(r).includes(teNorm(tr)))) rows.push({ id: 'tsv_' + teNorm(tr).replace(/[^a-z0-9]+/g, '_'), trade: tr, scope: '', virtual: true });
  });
  return rows;
}

/* bids placed for a trade (by the trade's name or a name it had before a rename); a withdrawn bid does not count */
export function teBidsFor(bids, row) {
  const names = namesOf(row || {}); if (!names.length) return [];
  return arr(bids).filter(b => b && !b.withdrawn && s(b.status).toLowerCase() !== 'withdrawn' && names.includes(teNorm(b.trade)));
}

let seq = 0;
const newTsId = () => 'ts_' + Date.now().toString(36) + (++seq).toString(36) + Math.random().toString(36).slice(2, 5);

/* apply one change → { job } (a new job object, ready for the job save) or { err } (nothing changed) */
export function teApply(job, op, ctx) {
  ctx = ctx || {};
  const by = s(ctx.by) || 'GrayCo', at = ctx.at || new Date().toISOString();
  const rows = teRows(job).map(r => Object.assign({}, r));
  const i = op.id != null ? rows.findIndex(r => r.id === op.id) : -1, row = i >= 0 ? rows[i] : null;
  if (op.kind !== 'add' && !row) return { err: 'That trade is not on this job any more.' };
  let what = '', tradesChanged = true, removed = null;
  const taken = (name, skip) => rows.some((r, k) => k !== skip && namesOf({ trade: r.trade }).includes(teNorm(name)));
  if (op.kind === 'scope') {
    const to = String(op.scope == null ? '' : op.scope).replace(/\s+$/, '').slice(0, 8000);
    if (to === s(row.scope) || to === String(row.scope || '')) return { err: '' };
    what = '✎ ' + row.trade + ' scope ' + (s(row.scope) ? 'changed' : 'added') + ': ' + (to ? clip(to, 160) : '(cleared)') + (s(row.scope) ? ' (was: ' + clip(row.scope, 90) + ')' : '');
    row.scope = to; row.scopeEditedAt = at; row.scopeEditedBy = by; tradesChanged = false;
  } else if (op.kind === 'rename') {
    const to = s(op.to).slice(0, 60);
    if (!to) return { err: 'Type the trade’s name.' };
    if (to === row.trade) return { err: '' };
    if (teSplitTop(to).length > 1) return { err: COMMA_ERR };
    if (taken(to, i)) return { err: to + ' is already on this job.' };
    what = '✏️ Trade renamed: ' + row.trade + ' → ' + to;
    if (teNorm(to) !== teNorm(row.trade)) row.aka = arr(row.aka).concat([row.trade]).filter((x, k, a) => a.indexOf(x) === k).slice(-10);
    row.trade = to;
  } else if (op.kind === 'remove') {
    const nb = teBidsFor(ctx.bids, row).length;
    if (nb) {
      if (row.closed) return { err: '' };
      row.closed = true; row.closedAt = at; row.closedBy = by;
      what = '🔒 ' + row.trade + ' closed for new bids (' + nb + ' bid' + (nb === 1 ? '' : 's') + ' kept)';
    } else {
      removed = Object.assign({}, row, { removedAt: at, removedBy: by }); delete removed.virtual;
      rows.splice(i, 1);
      what = '🗑 Trade removed: ' + row.trade + (s(row.scope) ? ' — its scope is kept: ' + clip(row.scope, 200) : '');
    }
  } else if (op.kind === 'reopen') {
    if (!row.closed) return { err: '' };
    delete row.closed; delete row.closedAt; delete row.closedBy;
    what = '🔓 ' + row.trade + ' open for bids again';
  } else if (op.kind === 'add') {
    const tr = s(op.trade).slice(0, 60);
    if (!tr) return { err: 'Pick a trade or type a new one.' };
    if (teSplitTop(tr).length > 1) return { err: COMMA_ERR };
    if (taken(tr, -1)) return { err: tr + ' is already on this job.' };
    let scope = String(op.scope == null ? '' : op.scope).replace(/\s+$/, '').slice(0, 8000);
    const back = arr(job && job.tradeScopesRemoved).slice().reverse().find(r => r && teNorm(r.trade) === teNorm(tr));
    if (!s(scope) && back && s(back.scope)) scope = back.scope;   /* added back: its old scope comes back with it */
    const nr = { id: newTsId(), trade: tr, scope, files: back && !s(op.scope) ? arr(back.files) : [], addedAt: at, addedBy: by };
    rows.push(nr);
    what = '＋ Trade added: ' + tr + (s(scope) ? ' — scope: ' + clip(scope, 160) : '');
  } else if (op.kind === 'move') {
    const to = Math.max(0, Math.min(rows.length - 1, Number(op.to)));
    if (!Number.isFinite(to) || to === i) return { err: '' };
    rows.splice(i, 1); rows.splice(to, 0, row);
    what = '↕ Trades reordered: ' + rows.map(r => r.trade).join(', ');
  } else return { err: 'Unknown change.' };

  const out = Object.assign({}, job);
  out.tradeScopes = rows.map(r => { const x = Object.assign({}, r); if (x.virtual) { x.id = newTsId(); x.files = []; } delete x.virtual; if (!x.files) x.files = []; return x; });
  if (tradesChanged) { out.tradesSought = rows.filter(r => !r.closed).map(r => r.trade).join(', '); out.tradesPicked = true; }
  if (removed) out.tradeScopesRemoved = arr(job && job.tradeScopesRemoved).concat([removed]).slice(-100);
  out.log = arr(job && job.log).concat([{ at, by, what: clip(what, 300) }]).slice(-300);
  out.updatedAt = at; out.updatedBy = by;
  return { job: out, what };
}

/* the add box's type-ahead: the standard list's trades (groups → { en, es }) matching what was typed, minus the job's own */
export function teSuggest(groups, typed, job, lang) {
  const q = teNorm(typed), have = teRows(job).flatMap(namesOf), seen = {};
  const all = [];
  arr(groups).forEach(g => arr(g && g.trades).forEach(tr => { const en = s(tr && tr.en); if (!en || seen[teNorm(en)]) return; seen[teNorm(en)] = 1; all.push({ en, es: s(tr.es) || en, id: tr.id }); }));
  const label = x => (lang === 'es' ? x.es : x.en);
  /* 0 the name starts with it · 1 a word of it does · 2 it is inside (3+ letters typed) */
  const rank = x => { const l = teNorm(label(x)), both = l + ' ' + teNorm(x.en) + ' ' + teNorm(x.es);
    if (!q || l.startsWith(q)) return 0; if (both.split(/[ /]+/).some(w => w.startsWith(q))) return 1; return q.length >= 3 && both.includes(q) ? 2 : 9; };
  return all.filter(x => !have.includes(teNorm(x.en))).map(x => ({ x, r: rank(x) })).filter(o => o.r < 9)
    .sort((a, b) => a.r - b.r || label(a.x).localeCompare(label(b.x))).map(o => o.x)
    .slice(0, 8);
}
