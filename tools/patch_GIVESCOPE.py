#!/usr/bin/env python3
"""GIVESCOPE (owner 12/22): "give it to a sub can be whole job or by line item and it creates a scope with a budget or with no price once
I click what line items they do". The SUBSCOPE picker (Entire job / Their trades / Pick line items) gets a Price choice — No price, or With
a budget — and 🤝 Give to a sub uses that picker. With a budget, each ticked line has its own $ (they add up), or one total is typed.
The pricing is ours: the sub sees it only when staff tick "Let the sub see this pricing" (owner: "sometimes I do want to show subs budget
pricing or enter pricing for the line item").
Changes the tools/*.js copies, index.html, _lib/subscope.js and portal-app.js. Idempotent."""
import os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
rd = lambda f: open(os.path.join(R, f), encoding='utf-8').read()
def wr(f, t): open(os.path.join(R, f), 'w', encoding='utf-8').write(t)
def rep(files, pairs, mark, block=None):
    n = 0
    for f in files:
        full = rd(f); a0, a1 = 0, len(full)
        if f == 'index.html': a0 = full.index('<script id="%s">' % block); a1 = full.index('</script>', a0)
        t = full[a0:a1]
        if mark in t: continue
        for a, b in pairs:
            if t.count(a) != 1: print('GIVESCOPE: %s: anchor found %d times: %s' % (f, t.count(a), a[:90])); sys.exit(1)
            t = t.replace(a, b)
        wr(f, full[:a0] + t + full[a1:]); n += 1
    return n

SCOPE = [
# who may set / see a budget: the money roles and the job's own PM — never an APM or a superintendent (by role)
("/* ── who else has these lines (warn, never block) ── */", r"""/* patch GIVESCOPE: the budget is for the money roles and the job's own PM — an APM or a superintendent never sees it (by role) */
function canBudget(pid){
  try { if (typeof W._gcCanSeeMoney === 'function' && W._gcCanSeeMoney()) return true; } catch (e) {}
  var em = ''; try { em = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}
  var u = arr(crm().users).filter(function(x){ return em && low(x.email) === em; })[0], role = low(u && u.role);
  if (!u || /assistant|(^|[^a-z])apm([^a-z]|$)|super/.test(role) || !(/project\s*manager/.test(role) || /(^|[^a-z])pm([^a-z]|$)/.test(role))) return false;
  try { return arr(W._gcMyProjects()).some(function(p){ return s(p.id) === s(pid); }); } catch (e) {}
  var p = proj(pid) || {}; return [p.pm, p.pmEmail].some(function(v){ v = low(v); return !!v && (v === em || v === low(u.name)); });
}
function r2(n){ return Math.round(num(n) * 100) / 100; }
function usd(n){ return '$' + r2(n).toLocaleString('en-US', { minimumFractionDigits: r2(n) % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
/* a line's number: what was typed for it, else our cost on the estimate (never the sell price); none = empty, never made up */
function costs(e){
  var by = {}; arr(e && e.lines).forEach(function(l, i){ if (!l || typeof l !== 'object') return; var q = num(l.qty) || 1, uc = l.uc != null && s(l.uc) !== '' ? num(l.uc) : l.unitCost != null && s(l.unitCost) !== '' ? num(l.unitCost) : num(l.cost);
    by[lineKey(l, i)] = r2(num(l.totalCost) || num(l.extCost) || uc * q || 0); });
  return by;
}
function lineAmt(S, by, id){ return S.lp && S.lp[id] != null ? r2(S.lp[id]) : r2(by[id]); }
function sums(S, C, P){ var by = costs(C.e), o = { by: by, sum: 0, none: 0, cost: 0 }; P.forEach(function(l){ var a = lineAmt(S, by, l.id); if (a > 0) o.sum += a; else o.none++; o.cost += num(by[l.id]); }); o.sum = r2(o.sum); o.cost = r2(o.cost); return o; }
function later(host){ Promise.resolve().then(function(){ W.requestAnimationFrame(function(){ if (host.isConnected && !host.contains(D.activeElement)) paint(host); }); }); }   /* a number typed: the words follow once the person leaves the boxes */
function pricing(S){ return S.price === 'budget' && canBudget(S.pid); }
function priceHtml(S, C, P){
  if (!canBudget(S.pid)) return '';
  var nm = 'gcss-price-' + S.uid, k = sums(S, C, P); if (S.price === 'budget' && !S.amtT) S.amt = k.sum ? String(k.sum) : '';
  var box = function(v, a, b){ return '<label class="gcss-mode' + ((S.price || '') === v ? ' on' : '') + '"><input type="radio" name="' + nm + '" value="' + v + '" data-gcss-price="' + v + '"' + ((S.price || '') === v ? ' checked' : '') + '><span style="min-width:0"><b>' + a + '</b><span>' + b + '</span></span></label>'; };
  return '<div class="gcss-h" style="margin-top:10px">Price</div><div class="gcss-modes" role="radiogroup" aria-label="Price">' + box('', 'No price', 'They give us their price') + box('budget', 'With a budget', 'You set the price') + '</div>'
    + (S.price === 'budget' ? '<div class="gcss-bud"><label for="gcss-amt-' + S.uid + '"><b>' + (S.mode === 'job' || !P.length ? 'Budget' : 'Total') + ' $</b></label> <input id="gcss-amt-' + S.uid + '" data-gcss-amt inputmode="decimal" autocomplete="off" value="' + esc(S.amt) + '" placeholder="0">'
      + '<div class="gcss-m" data-gcss-cost="' + k.cost + '">' + (S.amtT && S.mode !== 'job' && P.length ? 'One total for all of it. Type a price on a line to go back to line prices.' : k.cost ? 'Starts at our cost on the estimate' + (k.none ? ' · ' + k.none + ' line' + (k.none === 1 ? ' has' : 's have') + ' no price yet' : '') + '.' : 'No cost on the estimate for this — type it.') + '</div>'
      + '<label class="gcss-l" style="margin-left:0"><input type="checkbox" data-gcss-show' + (S.show ? ' checked' : '') + '><span class="gcss-d">Let the sub see this pricing</span></label></div>' : '');
}

/* ── who else has these lines (warn, never block) ── */"""),
("+ '.gcss-hist{margin-top:8px}", "+ '.gcss-bud{border-top:1px solid #eef1f5;padding-top:8px;margin-bottom:6px}.gcss input.gcss-lp{width:86px;min-height:36px;padding:4px 8px;border:1px solid #cbd5e1;border-radius:7px;font:600 14px Inter,-apple-system,sans-serif;text-align:right}.gcss-bud input[data-gcss-amt]{width:140px;max-width:60%;min-height:40px;padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px;font:700 15px Inter,-apple-system,sans-serif}'\n    + '.gcss-hist{margin-top:8px}"),
("S.touched = prev.touched; S.uid = prev.uid; }", "S.touched = prev.touched; S.uid = prev.uid; S.price = prev.price; S.amt = prev.amt; S.amtT = prev.amtT; S.show = prev.show; S.lp = prev.lp; }"),
("arr(cur.lineIds).forEach(function(id){ S.sel[s(id)] = true; }); S.touched = true; }", "arr(cur.lineIds).forEach(function(id){ S.sel[s(id)] = true; }); S.touched = true; if (num(cur.budget) > 0) { S.price = 'budget'; S.amt = String(num(cur.budget)); S.show = cur.budgetShow === true; S.lp = {}; var some = false; arr(cur.lines).forEach(function(l){ S.lp[s(l.id)] = num(l.budget) > 0 ? num(l.budget) : 0; if (num(l.budget) > 0) some = true; }); S.amtT = !some; if (!some) S.lp = {}; } }"),
("host.addEventListener('change', onChange);", "host.addEventListener('change', onChange); host.addEventListener('input', function(e){ var t = e.target; var S = host.__gcss; if (!S || !t || !t.hasAttribute) return; if (t.hasAttribute('data-gcss-amt')) { S.amt = t.value; S.amtT = true; } else if (t.hasAttribute('data-gcss-lp')) { (S.lp = S.lp || {})[t.getAttribute('data-gcss-lp')] = t.value; S.amtT = false; var C = ctx(S), k = sums(S, C, picked(S, C)), b = host.querySelector('[data-gcss-amt]'); S.amt = k.sum ? String(k.sum) : ''; if (b) b.value = S.amt; } });"),
(": 'Nothing ticked yet.') + '</div>';\n  h += '</div>';", ": 'Nothing ticked yet.') + '</div>';\n  h += priceHtml(S, C, P);   /* patch GIVESCOPE */\n  h += '</div>';"),
("(what shows in their portal — no prices)", "(shows in their portal)"),
("  if (t.hasAttribute('data-gcss-est'))", "  if (t.hasAttribute('data-gcss-price')) { S.price = t.value === 'budget' ? 'budget' : ''; if (!S.price) { S.amtT = false; S.show = false; S.lp = {}; } return paint(host); }   /* patch GIVESCOPE */\n  if (t.hasAttribute('data-gcss-amt')) { S.amt = t.value; S.amtT = true; return later(host); }\n  if (t.hasAttribute('data-gcss-lp')) return later(host);\n  if (t.hasAttribute('data-gcss-show')) { S.show = !!t.checked; return paint(host); }\n  if (t.hasAttribute('data-gcss-est'))"),
('''<span class="gcss-q">' + esc(qtyText(l)) + '</span></label>'; }).join('') + '</div>';''', '''<span class="gcss-q">' + esc(qtyText(l)) + '</span>' + (pricing(S) && S.sel[l.id] ? '<span class="gcss-q">$ <input class="gcss-lp" data-gcss-lp="' + esc(l.id) + '" inputmode="decimal" autocomplete="off" aria-label="Price for ' + esc(l.desc.slice(0, 60)) + '" value="' + (S.amtT ? '' : esc(lineAmt(S, LC, l.id) || '')) + '"></span>' : '') + '</label>'; }).join('') + '</div>';'''),
("  var G = byTrade(C.L), estId = C.e ? s(C.e.id) : '';", "  var G = byTrade(C.L), estId = C.e ? s(C.e.id) : '', LC = pricing(S) ? costs(C.e) : {};"),
# from "Entire job", Pick line items starts with their own trade ticked (or nothing) — the person clicks what the sub does
("if (m === 'lines' && S.mode === 'job') { S.sel = {}; C.L.forEach(function(l){ S.sel[l.id] = true; }); }", "if (m === 'lines' && S.mode === 'job') { S.sel = {}; C.L.forEach(function(l){ if (C.match[l.id]) S.sel[l.id] = true; }); }"),
("  return { v: 1, mode: mode, trades: trades,", "  var bud = {}, lb = {}, cur = S.cur, ids = P.map(function(l){ return l.id; }).sort().join('|');   /* patch GIVESCOPE */\n  if (canBudget(S.pid)) { var K = S.price === 'budget' ? sums(S, C, P) : null, amt = K ? (S.amtT ? r2(S.amt) : K.sum) : 0; if (amt > 0) { bud = { budget: amt, budgetShow: S.show === true }; if (!S.amtT) P.forEach(function(l){ var a = lineAmt(S, K.by, l.id); if (a > 0) lb[l.id] = a; }); } }\n  else if (cur && num(cur.budget) > 0) bud = { budget: num(cur.budget), budgetShow: cur.budgetShow === true && cur.mode === mode && arr(cur.lineIds).map(s).sort().join('|') === ids }, arr(cur.lines).forEach(function(l){ if (num(l.budget) > 0) lb[s(l.id)] = num(l.budget); });   /* a role that can't see it changed the lines: kept for us, no longer shown to the sub */\n  return Object.assign({ v: 1, mode: mode, trades: trades,"),
("return { id: l.id, trade: l.trade, desc: l.desc, qty: l.qty, unit: l.unit }; }),", "return Object.assign({ id: l.id, trade: l.trade, desc: l.desc, qty: l.qty, unit: l.unit }, lb[l.id] ? { budget: lb[l.id] } : {}); }),"),
("subTrades: mode === 'trades' ? C.T.slice() : [] };", "subTrades: mode === 'trades' ? C.T.slice() : [] }, bud);"),
("function sameScope(a, b){ if (!a || !b) return false;", "function sameScope(a, b){ if (!a || !b) return false; if (num(a.budget) !== num(b.budget) || (a.budgetShow === true) !== (b.budgetShow === true)) return false;"),
("not picked yet') + '</b>'", "not picked yet') + '</b>' + (sc && num(sc.budget) > 0 && canBudget(pid) ? ' · Budget <b>' + usd(sc.budget) + '</b> <span class=\"gcss-m\">(' + (sc.budgetShow === true ? 'they see it' : 'only we see it') + ')</span>' : '')"),
("others: others, canStaff: canStaff,", "others: others, canStaff: canStaff, canBudget: canBudget, needsAmt: function(host){ var S = host && host.__gcss; return !!(S && pricing(S) && !num((valueOf(host) || {}).budget)); },"),
]
GIVE = [
("'<p style=\"margin:8px 0 0;color:#4b5563\">The job goes in <b>their sub portal as their job</b> — it is <b>not</b> put on the bid portal and no other sub sees it.</p>' +\n    ", ""),
("placeholder=\"e.g. Plumbing\">' +", "placeholder=\"e.g. Plumbing\"><div id=\"gcss-host\"></div>' +"),
("  ov.querySelector('[data-gs=q]').addEventListener('input', drawList);", "  ov.querySelector('[data-gs=q]').addEventListener('input', drawList);\n  ov.querySelector('[data-gs=trade]').addEventListener('input', function(){ drawScope(false); });   /* patch GIVESCOPE */"),
("function drawFiles(){\n", "/* patch GIVESCOPE (owner 12/22): the whole job, their trades or single line items; no price or with a budget — the same picker as the Subs tab */\nfunction SC(){ return W._gcSubScope && W._gcSubScope.canStaff && W._gcSubScope.canStaff() ? W._gcSubScope : null; }\nfunction scopeHost(){ return M && M.ov.querySelector('#gcss-host'); }\nfunction drawScope(fresh){ if (!M || !M.sub || !SC()) return; SC().mount(scopeHost(), M.pid, s(M.sub.id), { trade: function(){ return M ? M.ov.querySelector('[data-gs=trade]').value : ''; }, reset: !!fresh }); }\nfunction drawFiles(){\n"),
("  var sb = SJ().subById(id); if (!sb) return;\n  M.sub = sb;", "  var sb = SJ().subById(id); if (!sb) return;\n  var fresh = !M.sub || s(M.sub.id) !== s(sb.id);\n  M.sub = sb;"),
("  drawList(); drawFiles();\n}\nfunction say", "  drawList(); drawFiles(); drawScope(fresh);\n}\nfunction say"),
("if (!trade) { say('Give the trade.'); return; }", "if (!trade) { say('Give the trade.'); return; }\n  var sc = null; if (SC()) { sc = SC().valueOf(scopeHost()); if (!sc) { say('Tick what they do, or choose Entire job.'); return; } if (SC().needsAmt(scopeHost())) { say('Type the price, or choose No price.'); return; } }   /* patch GIVESCOPE */"),
("{ via: '🤝 give to sub', status: 'Awarded', by: undefined }", "{ via: '🤝 give to sub', status: 'Awarded', by: undefined, scope: sc }"),
]
SRV = [
("      const o = lineOut(l, p); if (!o.desc) return;", "      const o = lineOut(l, p); if (!o.desc) return;\n      if (r.scope.budgetShow === true && num(l.budget) > 0) o.price = Math.round(num(l.budget) * 100) / 100;   /* patch GIVESCOPE */"),
("  return {\n    mode: job ? 'job'", "  /* patch GIVESCOPE: our budget reaches the sub only when staff ticked \"Let the sub see this pricing\" */\n  const bud = mine.reduce(function(t, r){ return t + (r.scope.budgetShow === true ? Math.max(0, num(r.scope.budget)) : 0); }, 0);\n  return Object.assign(bud > 0 ? { budget: Math.round(bud * 100) / 100 } : {}, {\n    mode: job ? 'job'"),
("(already their agreement in the portal) */\n  };", "(already their agreement in the portal) */\n  });"),
]
PORT = [
("q ? h('span', { class: 'muted', text: ' — ' + q }) : null]); })))); });", "q ? h('span', { class: 'muted', text: ' — ' + q }) : null, l.price ? h('b', { 'data-as-lp': '1', text: ' · ' + usd(l.price) }) : null]); })))); });"),
("asPrice: 'Your agreed price (your bid)'", "asPrice: 'Your agreed price (your bid)', asBudget: 'Budget for this work'"),
("asPrice: 'Su precio acordado (su oferta)'", "asPrice: 'Su precio acordado (su oferta)', asBudget: 'Presupuesto para este trabajo'"),
("  if (a.price) kids.push(", "  if (a.budget) kids.push(h('div', { class: 'row total', 'data-as-budget': '1' }, [h('span', { class: 'muted', text: t('asBudget') }), h('b', { text: usd(a.budget) })]));   /* patch GIVESCOPE */\n  if (a.price) kids.push("),
]
n = rep(['tools/subscope_tail.js', 'index.html'], SCOPE, 'function canBudget(pid){', 'gc-patch-subscope')
n += rep(['tools/givesub.js', 'index.html'], GIVE, 'function drawScope(fresh){', 'gc-patch-givesub')
n += rep(['netlify/functions/_lib/subscope.js'], SRV, 'patch GIVESCOPE')
n += rep(['portal-app.js'], PORT, 'patch GIVESCOPE')
print('GIVESCOPE patched (%d)' % n if n else 'GIVESCOPE already patched')
