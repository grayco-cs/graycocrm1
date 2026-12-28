#!/usr/bin/env python3
"""patch PIECESEND (12/25): a big list kept in pieces (above 3.5 million characters: <key>__chunkN + <key>__manifest) reaches the office whole or not at all.
On a phone whose last tap was more than 3 seconds ago only the first piece went up: its answer cleared the "a person changed this" mark, the other pieces and the
manifest were kept back, and nobody could read the list any more. Now
(1) sbWriteChunked sends every piece and the manifest in ONE upload (the database takes it in one step: all or nothing, so the old copy stays readable until then);
    only when the database refuses it for its size or time, piece by piece as before;
(2) the phone's guard decides once per set, at the first piece, and the mark goes only with the manifest: never half a set, never more than the first piece was allowed;
(3) SAMEKV never takes single pieces out of a set (another phone may just have written them) and names in the manifest the pieces as they really go up;
(4) an upload in pieces that failed counts as not sent, so it is tried again;
(5) a set that is already broken is made whole by the next save, and a list that goes into pieces for the first time does not wait for pieces that do not exist.
Idempotent (index.html, tools/fieldguard_block.html, tools/pmjan_block.js). Usage: python3 tools/patch_PIECESEND.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def go(name, pairs):
    P = os.path.join(R, name)
    if not os.path.exists(P): return
    t = open(P, encoding='utf-8', newline='').read()
    if 'patch PIECESEND' in t: print(name + ': already patched'); return
    for a, b in pairs:
        assert t.count(a) == 1, (name, t.count(a), a[:110]); t = t.replace(a, b)
    open(P, 'w', encoding='utf-8', newline='').write(t); print(name + ': patched')
GUARD = [
("  var sentOk = function(keys, at){ var ch = false; keys.forEach(function(k){ var b = base(k); note(b, 'ok'); if (",
 """  /* patch PIECESEND: a list in pieces goes up as one set. Decided at its first piece; the others and the manifest follow that decision */
  var SETS = {}, setGo = function(k, a){ var m = /__(?:chunk(\\d+)|manifest)$/.exec(k); if (!m) return a; var b = base(k), g = SETS[b]; if (m[1] === '0') g = SETS[b] = { a: a }; if (!g || g.t && now() - g.t > 1200000) return a; g.t = now(); if (!m[1]) delete SETS[b]; return g.a; };
  var sentOk = function(keys, at){ var ch = false; keys.forEach(function(k){ var b = base(k); note(b, 'ok'); if (/__chunk\\d+$/.test(k)) return;   /* one piece is not the list */ if ("""),
("if (allowed(k)) keep.push(r); else hold(k); });", "if (setGo(k, allowed(k))) keep.push(r); else hold(k); });"),
]
JAN = ("      rows.forEach(function(r){\n        if (!r || typeof r !== 'object' || !r.key || !('value' in r) || NOSKIP.test(s(r.key))) {",
 "      var set = rows.some(function(r){ return r && /__manifest$/.test(s(r.key)); });   /* patch PIECESEND: the pieces of one set go together */\n      rows.forEach(function(r){\n        if (set || !r || typeof r !== 'object' || !r.key || !('value' in r) || NOSKIP.test(s(r.key))) {")
go('index.html', GUARD + [
("        if(Array.isArray(_v)){ try{ await sbWriteChunked(_k, _v); _n++; if(_sig) _idbSnapshot[_k] = _sig; }catch(e){",
 "        if(Array.isArray(_v)){ try{ if((await sbWriteChunked(_k, _v)) === false){ _gcsvFail(_k, 'pieces: not sent'); continue; } if(_gcsvBad[_k]) _gcsvOk(_k); _n++; if(_sig) _idbSnapshot[_k] = _sig; }catch(e){"),
("        try{ await sbWriteChunked(key, val); _idbSnapshot[key] = snap; }catch(e){}",
 "        try{ if((await sbWriteChunked(key, val)) === false) _gcsvFail(key, 'pieces: not sent'); else { if(_gcsvBad[key]) _gcsvOk(key); _idbSnapshot[key] = snap; } }catch(e){}"),
("async function sbWriteChunked(key, arr){\n",
 """/* patch PIECESEND: the pieces of a list and its manifest in one upload: the database takes all rows in one step or none. true = there, false = not sent
   (tried again), null = refused as too much at once (then piece by piece) */
async function sbWriteSet(key, rows){
  try{ if(window._gcStaleGate && typeof window._gcStaleGate.holdJobs === 'function' && window._gcStaleGate.holdJobs(key)) return false; }catch(e){}
  try{
    var at = new Date().toISOString(), body = JSON.stringify(rows.map(function(r){ return { key: r.key, value: r.value, updated_at: at }; }));
    if(body.length > 11000000) return null;   /* above that the delete and old-copy rules on the way out do not read it */
    var tmo = Math.min(300000, 30000 + Math.round(body.length / 20000) * 1000), q = key + '__set', st = _sbwQ[q] || (_sbwQ[q] = { busy: null, next: null });
    var mine = new Promise(function(res){ if(st.next){ st.next.body = body; st.next.value = rows; st.next.tmo = tmo; st.next.done.push(res); } else st.next = { body: body, value: rows, tmo: tmo, done: [res] }; });
    _sbwPump(q);
    var r = await Promise.race([mine, new Promise(function(res){ (window.__GC_NATIVE_SETTIMEOUT__ || setTimeout).call(window, function(){ res(null); }, tmo); })]);
    sbWrite.lastStatus = r ? r.status : 0;
    if(r && r.ok) return true;
    return r && /^(400|413|500|504)$/.test(String(r.status)) ? null : false;
  }catch(e){ return false; }
}
async function sbWriteChunked(key, arr){
"""),
("    for(var ci=0; ci<chunks.length; ci++){ if(!(await sbWrite(key+'__chunk'+ci, chunks[ci]))){",
 """    var _set = chunks.map(function(c, i){ return { key: key+'__chunk'+i, value: c }; });
    for(var _l0=chunks.length; _l0<_oldN; _l0++) _set.push({ key: key+'__chunk'+_l0, value: [] });   /* an older, longer generation's leftovers are emptied */
    _set.push({ key: key+'__manifest', value: { chunked:true, count:chunks.length, total:arr.length, at:new Date().toISOString(), gen:(Date.now().toString(36)+Math.random().toString(36).slice(2,7)), sig:(window._gcChunkSig ? chunks.map(window._gcChunkSig) : undefined) } });
    var _one = await sbWriteSet(key, _set);
    if(_one === false){ console.warn('[GC Sync] "'+key+'" did not go up — the cloud keeps its last complete set'); return false; }
    if(_one){ console.log('[GC Sync] "'+key+'" synced in '+chunks.length+' chunks ('+arr.length+' records).'); return true; }
    for(var ci=0; ci<chunks.length; ci++){ if(!(await sbWrite(key+'__chunk'+ci, chunks[ci]))){"""),
("    await sbWrite(key+'__manifest', { chunked:true,", "    if(!(await sbWrite(key+'__manifest', { chunked:true,"),
("sig:(window._gcChunkSig ? chunks.map(window._gcChunkSig) : undefined) });   /* patch PJX: the manifest names its chunks */", "sig:(window._gcChunkSig ? chunks.map(window._gcChunkSig) : undefined) }))) return false;   /* patch PJX: the manifest names its chunks */"),
("      var self = this, args = arguments, pref = ''; try { pref = String(new Headers(init.headers || undefined).get('Prefer') || ''); } catch (e) {}\n      var cand",
 """      /* patch PIECESEND: signed here, below every rule that corrects a record on its way out (a deleted job, an older contract entry): the fingerprints name the pieces as they go */
      try { rows.forEach(function(r){ if (!r || !/__manifest$/.test(String(r.key)) || !r.value || !r.value.chunked || !r.value.sig || !W._gcChunkSig) return; var b0 = String(r.key).slice(0, -10), pcs = [];
        for (var i = 0; i < r.value.count; i++) { var p = rows.filter(function(x){ return x && x.key === b0 + '__chunk' + i; })[0]; if (!p || !Array.isArray(p.value)) return; pcs.push(p.value); }
        var sg = pcs.map(W._gcChunkSig), n = pcs.reduce(function(a, x){ return a + x.length; }, 0); if (n === r.value.total && String(sg) === String(r.value.sig)) return;
        r.value = Object.assign({}, r.value, { total: n, sig: sg }); init = Object.assign({}, init, { body: JSON.stringify(b) }); }); } catch (e) {}
      var self = this, args = [input, init], pref = ''; try { pref = String(new Headers(init.headers || undefined).get('Prefer') || ''); } catch (e) {}
      var cand"""),
("      if (!cand.length) return send(rows, info);\n", "      if (!cand.length || cand.some(function(x){ return /__manifest$/.test(x.key); })) return send(rows, info);   /* patch PIECESEND: the pieces of one set go together */\n"),
JAN,
("window._gcSbReadChunked = sbReadChunked;\n\nasync function pullAll(force){",
 """window._gcSbReadChunked = sbReadChunked;
/* patch PIECESEND: before a list goes up it is joined with the office's. No pieces there yet = nothing to join (not "could not be read"). Pieces that do not fit
   together and that nobody has written for 5 minutes = a save that broke off: what is there is joined, so the next save makes the set whole again. null = wait */
window._gcSbReadLoose = async function(key){
  try{
    var get = async function(q){ var r = await fetch(SB_URL+'/rest/v1/gc_kv?key='+q+'&select=key,value,updated_at', {headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY}, cache:'no-store'}); if(!r || !r.ok) throw new Error('read'); var l = await r.json(); if(!Array.isArray(l)) throw new Error('read'); return l; };
    var m = (await get('eq.'+encodeURIComponent(key+'__manifest')))[0], v = m && m.value; if(typeof v === 'string') v = JSON.parse(v);
    if(!m || !v || !v.chunked) return [];
    var ks = []; for(var i = 0; i < (v.count||0); i++) ks.push(key+'__chunk'+i);
    var l = ks.length ? await get('in.('+ks.map(encodeURIComponent).join(',')+')') : [];
    if(l.concat([m]).some(function(x){ return Math.abs(Date.now() - Date.parse(x.updated_at)) < 300000; })) return null;
    var at = {}, out = [], st = function(x){ return String(x.updatedAt || x.updated_at || x.savedAt || ''); };
    l.forEach(function(x){ var a = x.value; if(typeof a === 'string') a = JSON.parse(a); (Array.isArray(a) ? a : []).forEach(function(y){ var id = y && y.id; if(id == null){ out.push(y); return; } if(!(id in at)){ at[id] = out.length; out.push(y); } else if(st(y) > st(out[at[id]])) out[at[id]] = y; }); });
    if(!out.length) return null;
    console.warn('[GC Sync] "'+key+'": the pieces in the cloud did not fit together — joined, and written whole again'); return out;
  }catch(e){ return null; }
};

async function pullAll(force){"""),
("      if(ch === null) throw busyErr(", "      if(ch === null && window._gcSbReadLoose) ch = await window._gcSbReadLoose(key);   /* patch PIECESEND */\n      if(ch === null) throw busyErr("),
])
go('tools/fieldguard_block.html', GUARD)
go('tools/pmjan_block.js', [JAN])
