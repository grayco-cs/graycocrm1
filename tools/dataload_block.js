/* ── 3. a big row is downloaded again only when it changed (patch DATALOAD, owner 12/23: "we shouldn't be … redownloading things 77
   times; we should have a safeguard for that"; tools/patch_DATALOAD.py) ─────────────────────────────
   Every reader of the page asks for the same few big lists in its own words (value only, with the stamp, several lists at once …).
   The copies are kept by KEY, not by address: once a version of a list is on this page, no reader downloads that version again.
     · a named read of rows with their values (key=eq. / key=in., nothing else) asks for the rows' stamps first (key + updated_at, a
       few bytes); rows whose stamp is the kept one are answered from the kept copy, only the others are downloaded;
     · the stamps are asked on EVERY read of a list kept here, so an answer is never older than the database;
     · a list that is on its way down is waited for (a few seconds at most), not started a second time beside it;
     · what the live feed brings (a whole row with its stamp) counts as downloaded;
     · a write that carries its stamp needs no clean-up here (the stamp in the cloud is a new one then); a write without one drops the copy;
       rows under 50 KB are not kept; a copy in memory is never older than 6 hours.
   THE SAFEGUARD: M counts the full downloads of each list and the megabytes of the last hour. Over CAP_N downloads of one list or
   CAP_MB in an hour, the background pulls (not a save, not a screen's own read) take that list at most once a minute, over twice
   the cap once every 3 minutes — other people's saves still come over the live feed at once — and ONE quiet problem report goes to 🩺 App problems (counts only). */
var PHONE = false; try { PHONE = /iPhone|iPod|Android.+Mobile/i.test(String(navigator.userAgent || '')); } catch (e) {}
var VC = new Map(), VC_TTL = 6 * 3600e3, VC_MIN = 50000, VC_MAX = PHONE ? 16e6 : 40e6, vcBytes = 0, SMALL = {}, BATCH = [], FL = {};
var HOUR = 3600e3, CAP_N = 20, CAP_MB = 60, M = { n: 0, mb: 0, total: 0, by: {}, log: [], slowed: 0, told: false };
function mPrune(){ var t = Date.now() - HOUR; while (M.log.length && M.log[0][0] < t) M.log.shift(); }
function mNote(ks, bytes){
  M.n++; M.total += bytes; M.log.push([Date.now(), ks, bytes]); if (M.log.length > 4000) M.log.shift();
  ks.forEach(function(k){ M.by[k] = (M.by[k] || 0) + 1; });
}
function mHour(k){ mPrune(); var n = 0, b = 0, last = 0; for (var i = 0; i < M.log.length; i++) { var x = M.log[i]; b += x[2]; if (k && x[1].indexOf(k) >= 0 && (x[1].length === 1 || !SMALL[k])) { n++; last = x[0]; } } return { n: n, mb: b / 1e6, last: last }; }
/* may a background pull take this list now? (the sync asks; a list it leaves out stays "changed" and is taken at the next pull) */
function mSlow(k, n0){
  try {
    if (SMALL[k]) return false;
    var h = mHour(k), over = Math.max(h.n / CAP_N, h.mb / CAP_MB); if (over < 1 || !h.last) return false;
    if (!M.told) { M.told = true; try { if (W._gcFieldWatch && W._gcFieldWatch.add) W._gcFieldWatch.add({ k: 'slow', m: 'data: ' + (h.n >= CAP_N ? 'one list read whole ' + CAP_N + '+ times in an hour (' + String(k).replace(/[^A-Za-z_]/g, '').slice(0, 24) + ')' : 'over ' + CAP_MB + ' MB of lists in an hour'), ms: 0 }); } catch (e) {} }
    if (Date.now() - h.last < (over >= 2 ? 180e3 : 60e3)) { M.slowed++; return true; }
  } catch (e) {}
  return false;
}
/* a plain read of named rows with their values — { base, keys, cols, eq } — or null (left alone) */
function kvAsk(u){
  var i = u.indexOf('?'); if (i < 0) return null;
  var ps = u.slice(i + 1).split('&'), keys = null, cols = null, eq = false, ex = [];
  for (var a = 0; a < ps.length; a++) {
    if (!ps[a]) continue; var j = ps[a].indexOf('='), n = ps[a].slice(0, j), v = dec(ps[a].slice(j + 1));
    if (n === 'select' && !cols) { cols = v.split(','); if (cols.indexOf('value') < 0 || cols.some(function(c){ return c !== 'key' && c !== 'value' && c !== 'updated_at'; })) return null; }
    else if (n === 'key' && v.indexOf('not.') === 0) {   /* what an outer layer keeps out (cash records, old pieces): those keys are taken off the list here */
      var w = /^not\.(eq|in|like)\.(.*)$/.exec(v); if (!w) return null;
      if (w[1] === 'in') { if (!/^\(.*\)$/.test(w[2])) return null; w[2].slice(1, -1).split(',').forEach(function(x){ ex.push([x.replace(/^"|"$/g, ''), false]); }); }
      else if (w[1] === 'eq') ex.push([w[2].replace(/^"|"$/g, ''), false]);
      else { if (!/^[^*%\\]+[*%]$/.test(w[2])) return null; ex.push([w[2].slice(0, -1), true]); }
    }
    else if (n === 'key' && !keys) {
      if (v.indexOf('eq.') === 0) { keys = [v.slice(3).replace(/^"|"$/g, '')]; eq = true; }
      else { var m = /^in\.\((.*)\)$/.exec(v); if (!m) return null; keys = m[1].split(',').map(function(x){ return x.replace(/^"|"$/g, ''); }); }
      if (keys.some(function(k){ return !k || /["\\()]/.test(k); })) return null;
    } else return null;
  }
  if (keys && ex.length) { keys = keys.filter(function(k){ return !ex.some(function(x){ return x[1] ? new RegExp('^' + x[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/_/g, '.')).test(k) : x[0] === k; }); }); if (!keys.length) return null; }
  return keys && cols ? { base: u.slice(0, i), keys: keys, cols: cols, eq: eq } : null;
}
function kvUrl(q, keys, sel){ return q.base + (q.eq ? '?key=eq.' + encodeURIComponent(keys[0]) : '?key=in.(' + keys.map(function(k){ return '"' + encodeURIComponent(k) + '"'; }).join(',') + ')') + '&select=' + sel; }
function kvReq(input, u2){ if (typeof input === 'string') return u2; try { return new Request(u2, input); } catch (e) { return u2; } }
function kvRow(cols, k, val, at){ return '{' + cols.map(function(c){ return '"' + c + '":' + (c === 'key' ? JSON.stringify(k) : c === 'value' ? val : JSON.stringify(at)); }).join(',') + '}'; }
function kvAns(body, r){ var hh = { 'content-type': 'application/json' }; if (body.length < 20000) hh['content-length'] = String(body.length); try { var cr = r && r.headers.get('content-range'); if (cr) hh['content-range'] = cr; } catch (e) {} return new Response(body, { status: 200, headers: hh }); }
/* the same moment, however it is written (REST, the live feed) — to the microsecond */
function tsN(t){ return String(t == null ? '' : t).replace(' ', 'T').replace(/(Z|\+00(:?00)?)$/, '').replace(/(\.\d+)?$/, function(f){ return (f + (f ? '' : '.') + '000000').slice(0, 7); }); }
/* ── the kept lists stay on the device (IndexedDB "gc_kept_lists"), so a page opened again downloads only what changed ("not reloading stuff
   that's already been loaded, just new stuff"). A copy from the disk is used like one from memory: only when the row's stamp in the cloud,
   asked at that moment, is the copy's own. Only the working lists below (all of them already on the device in the CRM's own store), only for
   the same signed-in person, at most 20 hours old; written once a minute at most, and when the page is put away. No disk = as before. ── */
var PL = /^(projects|leads|schedule|customers|subs|vendors|expenses|estimates|invs|gcAcctRegister|projectDocs|timesheets|gc_office_tasks|gc_lead_keep)$/;
var P_TTL = 20 * 3600e3, PDB = null, PK = null, PRD = null, PW = {}, PAT = {}, PP = {}, PT = 0, PN = 0;
function pWho(){ try { return String(localStorage.getItem('gc_auth_last_email') || '').toLowerCase(); } catch (e) { return ''; } }
function pStore(mode){ return PDB.transaction('k', mode).objectStore('k'); }
try { if (typeof indexedDB !== 'undefined' && indexedDB && indexedDB.open) PRD = new Promise(function(res){
  var q = indexedDB.open('gc_kept_lists', 1);
  q.onupgradeneeded = function(){ try { q.result.createObjectStore('k'); } catch (e) {} };
  q.onerror = q.onblocked = function(){ res(null); };
  q.onsuccess = function(){ try { PDB = q.result; PDB.onversionchange = function(){ try { PDB.close(); } catch (e) {} PDB = null; };
    var g = pStore('readonly').getAllKeys(); g.onerror = function(){ res(null); }; g.onsuccess = function(){ PK = new Set(g.result || []); res(1); }; } catch (e) { PDB = null; res(null); } };
}).then(null, function(){ return null; }); } catch (e) { PRD = null; }
/* the disk's copies of these lists into memory, once per page; never waited for longer than 0.8 s */
function pNeed(ks){ return !PRD ? [] : ks.filter(function(k){ return PL.test(k) && !holds(k) && !SMALL[k] && !(DROPAT[k] > 0) && (PP[k] || !PK || PK.has(k)); }); }
function pOne(k){
  return PP[k] || (PP[k] = PRD.then(function(){
    if (!PDB || !PK || !PK.has(k)) return; PK['delete'](k);
    return new Promise(function(res){ try { var g = pStore('readonly').get(k); g.onerror = function(){ res(); };
      g.onsuccess = function(){ try { var x = g.result; if (x && x.who !== pWho()) pDel(null); else if (x && typeof x.val === 'string' && Date.now() - x.t < P_TTL && Date.now() >= x.t - 6e4 && !holds(k) && !(DROPAT[k] > 0)) { PAT[k] = x.at; vcPut(k, x.at, x.val); S.fromDisk = (S.fromDisk || 0) + 1; } } catch (e) {} res(); }; } catch (e) { res(); } });
  }).then(function(){ delete PP[k]; }, function(){ delete PP[k]; }));
}
function pLoad(ks){ return Promise.race([Promise.all(ks.map(pOne)), new Promise(function(res){ NST.call(W, function(){ res(); }, 800); })]); }
function pMark(k, at){ if (!PRD || !PL.test(k) || (at && PAT[k] === tsN(at))) return; PW[k] = 1; if (!PT) PT = NST.call(W, function(){ PT = 0; pFlush(false); }, PN++ ? 60000 : 15000); }
function pPut(k){
  try {
    delete PW[k]; for (var i = 0; i < BATCH.length; i++) if (BATCH[i].keys.indexOf(k) >= 0) { var b = BATCH.splice(i--, 1)[0]; vcBytes -= b.text.length; batchSplit(b); }
    var c = VC.get(k); if (!c || !PDB || c.n > 8e6 || PAT[k] === c.at) return;
    if (c.val == null) { c.val = JSON.stringify(c.obj); c.obj = null; }
    pStore('readwrite').put({ at: c.at, t: Date.now(), who: pWho(), val: c.val }, k); PAT[k] = c.at; if (PK) PK['delete'](k);
  } catch (e) {}
}
/* one list at a time, between other work; all at once when the page is put away */
function pFlush(now){ var ks = Object.keys(PW); if (!ks.length || !PDB) return; if (now) { ks.forEach(pPut); return; } pPut(ks[0]); if (ks.length > 1) NST.call(W, function(){ pFlush(false); }, 200); }
function pDel(ks){ if (!PRD || (ks && !ks.length)) return; (ks || Object.keys(PAT)).forEach(function(k){ delete PW[k]; delete PAT[k]; if (PK) PK['delete'](k); }); if (!ks) PK = PK && new Set();
  PRD.then(function(){ try { if (!PDB) return; var st = pStore('readwrite'); if (!ks) st.clear(); else ks.forEach(function(k){ if (PL.test(k)) st['delete'](k); }); } catch (e) {} }); }
try { document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'hidden') pFlush(true); }, true); } catch (e) {}
try { W.addEventListener('pagehide', function(){ pFlush(true); }, true); } catch (e) {}
function vcDel(k){ var c = VC.get(k); if (c) { vcBytes -= c.n; VC['delete'](k); } }
function vcRoom(n){ while (vcBytes + n > VC_MAX && BATCH.length) vcBytes -= BATCH.shift().text.length; while (vcBytes + n > VC_MAX && VC.size) vcDel(VC.keys().next().value); }
function vcPut(k, at, val, obj, n){
  vcDel(k); n = val != null ? val.length : n; if (!at) return;
  if (n < VC_MIN) { SMALL[k] = 1; return; } delete SMALL[k]; if (n > VC_MAX / 2) return;
  vcRoom(n); VC.set(k, { at: tsN(at), val: val, obj: obj, n: n, t: Date.now() }); vcBytes += n; pMark(k, at);
}
/* several rows in one answer: taken apart only when a second reader asks for one of them. Cut where a row starts ({"key":"…","value":)
   and checked (each piece ends with its stamp, every asked key once); anything unusual is parsed instead */
function batchSplit(b){
  var t = b.text.trim(), re = /\{"key":"([^"\\]{1,120})","value":/g, m, cut = [], seen = {}, good = t.charAt(0) === '[' && t.charAt(t.length - 1) === ']';
  while (good && (m = re.exec(t))) { if (b.keys.indexOf(m[1]) < 0) continue; if (seen[m[1]]) good = false; seen[m[1]] = 1; cut.push([m.index, re.lastIndex, m[1]]); }
  var rows = [];
  for (var i = 0; good && i < cut.length; i++) {
    var end = i + 1 < cut.length ? cut[i + 1][0] : t.length - 1, tail = /,"updated_at":"([^"\\]{10,40})"\}\s*,?\s*$/.exec(t.slice(Math.max(cut[i][1], end - 90), end));
    if (!tail || (i === 0 && t.slice(1, cut[0][0]).trim())) { good = false; break; }
    var e2 = end - (t.slice(Math.max(cut[i][1], end - 90), end).length - tail.index); rows.push([cut[i][2], tail[1], t.slice(cut[i][1], e2)]);
  }
  if (!good) { rows = []; try { JSON.parse(t).forEach(function(x){ if (x && x.key != null && x.updated_at && 'value' in x) rows.push([String(x.key), x.updated_at, JSON.stringify(x.value)]); }); } catch (e) { rows = []; } }
  S.splits = (S.splits || 0) + 1;
  rows.forEach(function(x){ var c = VC.get(x[0]); if (!(c && c.t > b.t)) vcPut(x[0], x[1], x[2]); });
}
function kept(k, at){
  for (var i = 0; i < BATCH.length; i++) if (BATCH[i].keys.indexOf(k) >= 0) { var b = BATCH.splice(i--, 1)[0]; vcBytes -= b.text.length; batchSplit(b); }
  var c = VC.get(k); if (!c || Date.now() - c.t > VC_TTL || c.at !== tsN(at)) return null;
  if (c.val == null) { try { c.val = JSON.stringify(c.obj); } catch (e) { vcDel(k); return null; } c.obj = null; }
  return c.val;
}
function holds(k){ if (VC.has(k)) return true; for (var i = 0; i < BATCH.length; i++) if (BATCH[i].keys.indexOf(k) >= 0) return true; return false; }
function valueRead(u){ return !!kvAsk(u); }
function vcDrop(keys){
  if (!keys) { VC.clear(); BATCH = []; vcBytes = 0; pDel(null); return; }
  if (keys.length) pDel(keys.filter(function(k){ return PL.test(k); }));
  keys.forEach(function(k){ vcDel(k); BATCH.forEach(function(b){ var i = b.keys.indexOf(k); if (i >= 0) b.keys.splice(i, 1); }); W.__gcDL = W.__gcDL || {}; DROPAT[k] = Date.now(); });
}
var DROPAT = {};
function keysOfUrl(u){
  var q = qs(u), m = /(?:^|&)key=eq\.([^&]*)/.exec(q); if (m) return [dec(m[1]).replace(/^"|"$/g, '')];
  m = /(?:^|&)key=in\.\(([^&]*)\)/.exec(q); return m ? dec(m[1]).split(',').map(function(x){ return x.replace(/^"|"$/g, ''); }) : [];
}
function writtenKeys(u, init){
  if (init && typeof init.body === 'string' && /"updated_at"\s*:\s*"\d{4}-/.test(init.body.length < 400000 ? init.body : init.body.slice(0, 200) + init.body.slice(-200))) return [];
  var ks = keysOfUrl(u), b = init && init.body;
  if (typeof b === 'string') { var re = /"key"\s*:\s*"([^"]+)"/g, m; while ((m = re.exec(b.slice(0, 200000)))) ks.push(m[1]); }
  return ks.length ? ks : null;
}
/* the rows' stamps now: [{ key, updated_at }], or null when they cannot be read */
function stampsNow(input, init, q){
  return NET(kvReq(input, kvUrl(q, q.keys, 'key,updated_at')), init).then(function(r){ return r && r.ok ? r.json().then(function(x){ return Array.isArray(x) && x.every(function(y){ return y && y.key != null && y.updated_at; }) ? x : null; }, function(){ return null; }) : null; }, function(){ return null; });
}
/* the download itself: what comes down is counted and kept (a copy a write of this page overtook meanwhile is not) */
function down(input, init, q, keys){
  var t0 = Date.now(), sel = q.eq ? 'value,updated_at' : 'key,value,updated_at', done, fl = { at: t0, p: new Promise(function(res){ done = res; }) };
  keys.forEach(function(k){ FL[k] = fl; });
  var end = function(){ keys.forEach(function(k){ if (FL[k] === fl) delete FL[k]; }); done(); };
  return NET(kvReq(input, kvUrl(q, keys, sel)), init).then(function(r){
    if (!r || !r.ok || r.status !== 200) { end(); return { r: r }; }
    return r.text().then(function(t){
      mNote(keys, t.length); keys = keys.filter(function(k){ return !(DROPAT[k] >= t0); });
      try {
        if (q.eq) {
          var tl = /,"updated_at":("[^"\\]{10,40}"|null)\}\]\s*$/.exec(t.slice(-120)), hd = t.slice(0, 10) === '[{"value":', x = null;
          if (hd && tl) x = { v: t.slice(10, t.length - (t.slice(-120).length - tl.index)), at: JSON.parse(tl[1]) };
          else { var js = JSON.parse(t); if (Array.isArray(js) && js[0] && 'value' in js[0]) x = { v: JSON.stringify(js[0].value), at: js[0].updated_at }; }
          if (x && keys.length) vcPut(keys[0], x.at, x.v);
          end(); return { r: r, one: x };
        }
        if (t.length >= VC_MIN && t.length <= VC_MAX / 2 && keys.length) { keys.forEach(vcDel); vcRoom(t.length); BATCH.push({ text: t, keys: keys.slice(), t: Date.now() }); vcBytes += t.length; keys.forEach(function(k){ pMark(k); }); while (BATCH.length > 4) vcBytes -= BATCH.shift().text.length; }
      } catch (e) { S.internalErr++; }
      end(); return { r: r, t: t };
    }, function(e){ end(); throw { __gcNet: true, err: e }; });
  }, function(e){ end(); throw e; });
}
function valueFetch(input, init, u){
  var q = kvAsk(u); if (!q) return NET(input, init);
  var shape = function(o, rows){   /* rows: kept ones as text; o: what was downloaded */
    if (o && (!o.r || !o.r.ok || o.r.status !== 200)) return o.r;
    if (o && q.eq) return kvAns(o.one ? '[' + kvRow(q.cols, q.keys[0], o.one.v, o.one.at) + ']' : '[]', o.r);
    var inner = o ? o.t.trim().slice(1, -1).trim() : ''; return kvAns('[' + rows.concat(inner ? [inner] : []).join(',') + ']', o && o.r);
  };
  var busy = function(ks){ return ks.filter(function(k){ return FL[k] && Date.now() - FL[k].at < 20000 && !SMALL[k]; }); };
  /* on its way down for another reader: wait for that (a few seconds at most), then look again — its stamp is asked like always */
  var after = function(ks, n){ S.waited = (S.waited || 0) + 1; return Promise.race([Promise.all(ks.map(function(k){ return FL[k].p; })), new Promise(function(res){ NST.call(W, res, 5000); })]).then(function(){ return go(n + 1); }); };
  var go = function(n){
    var b = n < 2 ? busy(q.keys) : []; if (b.length) return after(b, n);
    if (!q.keys.some(holds)) return down(input, init, q, q.keys).then(function(o){ return shape(o, []); });
    return stampsNow(input, init, q).then(function(st){
      if (!st) return NET(input, init);
      var rows = [], need = [];
      st.forEach(function(x){ var k = String(x.key), v = kept(k, x.updated_at); if (v == null) need.push(k); else { S.validated++; S.savedBytes += v.length; rows.push(kvRow(q.eq ? q.cols : ['key', 'value', 'updated_at'], k, v, x.updated_at)); } });
      if (!need.length) return kvAns('[' + rows.join(',') + ']');
      var b2 = n < 2 ? busy(need) : []; if (b2.length) return after(b2, n);
      return down(input, init, q, need).then(function(o){ return shape(o, rows); });
    });
  };
  var pn = pNeed(q.keys); return pn.length ? pLoad(pn).then(function(){ return go(0); }) : go(0);
}
