/* ══ 5b. patch DUPGROUP (owner 12/10, "Why so many notifs?" — twelve pair cards for ONE house): one card per cluster ══
   The pairs above (the same address / phone / e-mail / name rules) are grouped with union-find. ONE card per cluster: the keeper (a
   job before a lead, then the earliest) and the others, each ticked, each with "Not the same" (remembered for that pair, as before);
   "Merge selected" merges each ticked one into the keeper with merge() — archived "merged into", never purged, the history kept; one
   that fails never stops the others and the card says which. "None are the same" remembers every pair on the card. The count is the
   number of clusters. The count line names the duplicates only when a cluster is new to this person (kept on this computer): one
   quiet line, never one per pair, never again for a cluster already shown or dismissed. */
function dgId(x){ return x.kind + ':' + s(x.rec.id); }
function dgBorn(x){ return PT.bornAt(x.rec) || ms(x.rec.createdAt) || 9e15; }
function dgRank(a, b){ return ((a.kind === 'job' ? 0 : 1) - (b.kind === 'job' ? 0 : 1)) || (dgBorn(a) - dgBorn(b)) || (s(a.rec.id) < s(b.rec.id) ? -1 : 1); }
function dgNot(a, b){ return arr(a.notDup).indexOf(s(b.id)) >= 0 || arr(b.notDup).indexOf(s(a.id)) >= 0; }
function dupClusters(){
  var pairs = dupPairs(), node = {}, par = {}, E = {}, out = [];
  function root(k){ while (par[k] !== k) { par[k] = par[par[k]]; k = par[k]; } return k; }
  pairs.forEach(function(p){
    var a = dgId(p.keep), b = dgId(p.other);
    if (!node[a]) { node[a] = p.keep; par[a] = a; } if (!node[b]) { node[b] = p.other; par[b] = b; }
    E[a + '>' + b] = E[b + '>' + a] = 1;
    var ra = root(a), rb = root(b); if (ra !== rb) par[rb] = ra;
  });
  function comps(list){
    var by = {}, seen = {}, res = []; list.forEach(function(x){ by[dgId(x)] = x; });
    list.forEach(function(x){
      var k0 = dgId(x); if (seen[k0]) return; seen[k0] = 1; var c = [], st = [k0];
      while (st.length) { var k = st.pop(); c.push(by[k]); Object.keys(by).forEach(function(j){ if (!seen[j] && E[k + '>' + j]) { seen[j] = 1; st.push(j); } }); }
      res.push(c);
    });
    return res;
  }
  /* the keeper, then everyone reachable through the ones already in — never one said "not the same" as any of them; the rest
     (e.g. another unit at that address) is grouped again on its own */
  function split(list){
    if (list.length < 2) return;
    list = list.slice().sort(dgRank);
    var keep = list[0], inC = {}, items = [], grew = true; inC[dgId(keep)] = 1;
    while (grew) {
      grew = false;
      list.forEach(function(x){
        var k = dgId(x); if (inC[k]) return;
        if (!Object.keys(inC).some(function(c){ return E[c + '>' + k]; })) return;
        if ([keep].concat(items).some(function(y){ return dgNot(x.rec, y.rec); })) return;
        inC[k] = 1; items.push(x); grew = true;
      });
    }
    if (items.length) out.push({ keep: keep, items: items.sort(function(a, b){ return dgBorn(a) - dgBorn(b); }), key: 'dupg:' + dgId(keep) });
    comps(list.filter(function(x){ return !inC[dgId(x)]; })).forEach(split);
  }
  var G = {}; Object.keys(node).forEach(function(k){ var r = root(k); (G[r] = G[r] || []).push(node[k]); });
  Object.keys(G).forEach(function(r){ split(G[r]); });
  return out.sort(function(a, b){ return dgBorn(a.keep) - dgBorn(b.keep); });
}
function dgName(x){ return s(x.rec.client || x.rec.contactName || x.rec.name) || s(x.rec.id); }
function dgLabel(x){ return title(x) + ' ' + (ymd(dgBorn(x)) || ''); }
/* merge the ticked ones (ids) into the keeper, the earliest first; each one on its own (a failure never stops the others);
   one already merged into the keeper counts as done (a second tap changes nothing) */
function mergeCluster(c, ids){
  var m = me(); if (!m.priv) return { ok: false, error: 'Only the office or an admin merges records.' };
  if (!c || !c.keep) return { ok: false, error: 'Nothing to merge.' };
  var want = {}; arr(ids).forEach(function(id){ want[s(id)] = 1; });
  var K = c.keep, kid = s(K.rec.id), keeper = find(K.kind, kid) || K.rec, res = [];
  if (gone(keeper)) return { ok: false, error: 'The record to keep is no longer open.' };
  c.items.filter(function(x){ return want[s(x.rec.id)]; }).sort(function(a, b){ return dgBorn(a) - dgBorn(b); }).forEach(function(x){
    var id = s(x.rec.id), r;
    try {
      var cur = find(x.kind, id);
      if (!cur) r = { ok: false, error: 'not found' };
      else if (s(cur.mergedInto) === kid) r = { ok: true, already: true };
      else if (s(cur.mergedInto)) r = { ok: false, error: 'already merged into ' + s(cur.mergedIntoPO || cur.mergedInto) };
      else if (cur.deleted === true) r = { ok: false, error: 'deleted' };
      else r = merge(cur, x.kind, keeper, K.kind, { how: 'same job (one card, ' + c.items.length + ' with it)' });
    } catch (e) { r = { ok: false, error: s(e && e.message) || 'could not merge' }; }
    res.push({ id: id, kind: x.kind, label: dgLabel(x), ok: !!(r && r.ok), error: r && !r.ok ? s(r.error) : '' });
  });
  var bad = res.filter(function(z){ return !z.ok; });
  return { ok: !bad.length, merged: res.length - bad.length, failed: bad, results: res, error: bad.map(function(z){ return z.label + ' — ' + z.error; }).join(' · ') };
}
/* "None are the same": every pair on the card remembered (on each record, the way "Not the same job" is) */
function noneSame(c){
  var m = me(); if (!m.priv) return { ok: false, error: 'Office / admins only.' };
  var all = [c.keep].concat(c.items);
  all.forEach(function(x){
    var others = all.filter(function(y){ return y !== x; }).map(function(y){ return s(y.rec.id); });
    save(x.kind, x.rec.id, function(q){ var nd = arr(q.notDup).slice(), n0 = nd.length; others.forEach(function(id){ if (nd.indexOf(id) < 0) nd.push(id); }); if (nd.length === n0) return false; q.notDup = nd; return q; }, { by: m.name, why: 'None are the same job' });
  });
  dgMarkSeen([c.key]);
  return { ok: true };
}
/* the clusters this person was already told about (this computer) */
function dgSeenKey(){ return 'gc_dupgroup_seen__' + low(me().name || 'me').replace(/[^a-z0-9]+/g, '_'); }
function dgSeen(){ try { var o = JSON.parse(localStorage.getItem(dgSeenKey()) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function dgMarkSeen(keys){
  try {
    var o = dgSeen(), t = Date.now(), n = 0; arr(keys).forEach(function(k){ if (k && !o[k]) { o[k] = t; n++; } }); if (!n) return;
    var ks = Object.keys(o); if (ks.length > 400) ks.sort(function(a, b){ return o[a] - o[b]; }).slice(0, ks.length - 400).forEach(function(k){ delete o[k]; });
    localStorage.setItem(dgSeenKey(), JSON.stringify(o));
  } catch (e) {}
}
var DGLINE = false, DGFAIL = {};
function dgSummary(c){
  var kinds = {}, names = [], by = {};
  c.items.forEach(function(x){ kinds[x.kind] = (kinds[x.kind] || 0) + 1; var n = dgName(x); if (!by[n]) { by[n] = []; names.push(n); } by[n].push(ymd(dgBorn(x)) || '—'); });
  return { what: ['job', 'lead'].filter(function(k){ return kinds[k]; }).map(function(k){ return kinds[k] + ' ' + k + (kinds[k] === 1 ? '' : 's'); }).join(' and '),
    list: names.map(function(n){ return n + ' ' + by[n].join(', '); }).join('; ') };
}
function dgCard(c, i){
  var sm = dgSummary(c), early = c.items.every(function(x){ return dgBorn(c.keep) <= dgBorn(x); }), ka = s(c.keep.rec.address || c.keep.rec.jobAddress);
  return '<div class="gcls2-row" data-d="' + i + '" data-dg="' + esc(c.key) + '">Keep <b>' + esc(title(c.keep)) + '</b> <span class="gcls2-mut">(' + (early ? 'earliest' : 'the job') + ')</span> — merge ' + esc(sm.what) + ' into it: ' + esc(sm.list) +
    '<div class="gcls2-mut">' + esc(ka) + (ka ? ' · ' : '') + 'made ' + esc(ymd(dgBorn(c.keep)) || '—') + ' by ' + esc(who(c.keep.rec) || '—') + '</div>' +
    c.items.map(function(x, j){ var xa = s(x.rec.address || x.rec.jobAddress);
      return '<div class="gcls2-it" data-dg-it="' + j + '"><label><input type="checkbox" data-dg-i="' + j + '" checked> <b>' + esc(title(x)) + '</b> <span class="gcls2-mut">' + esc(ymd(dgBorn(x)) || '—') + ' · ' + esc(who(x.rec) || '—') + (xa && xa !== ka ? ' · ' + esc(xa) : '') + '</span></label>' +
        '<button type="button" class="gcls2-b sm" data-a="notsame" data-i="' + j + '">Not the same</button></div>'; }).join('') +
    (DGFAIL[c.key] ? '<div data-dg-fail style="color:#b91c1c;font-weight:700;margin-top:4px">' + esc(DGFAIL[c.key]) + '</div>' : '') +
    '<button type="button" class="gcls2-b go" data-a="merge">Merge selected</button><button type="button" class="gcls2-b" data-a="none">None are the same</button></div>';
}
/* a card that went away with a failure still on it (the others merged, the failed one is no longer a duplicate): said once */
function dgOrphans(P){
  var have = {}; P.forEach(function(c){ have[c.key] = 1; });
  var h = Object.keys(DGFAIL).filter(function(k){ return !have[k]; }).map(function(k){ return '<div class="gcls2-row" data-dg-fail style="color:#b91c1c;font-weight:700">' + esc(DGFAIL[k]) + '</div>'; }).join('');
  Object.keys(DGFAIL).forEach(function(k){ if (!have[k]) delete DGFAIL[k]; });
  return h;
}
