#!/usr/bin/env python3
# patch FORMBOX (code check 12/26, fault 15): the shared pencil form (change orders, daily logs, warranties, expenses, leads …) saved the
# whole record as it was when the form opened. A change order approved or signed meanwhile either went back to pending, or the approval
# won and the new description was silently lost. Now Save puts only the boxes that were changed on top of the record as it is now,
# stamped now. A change order decided while the form was open keeps the decision and its amount, and the person is told. The same when
# the approval reaches this computer only after the save (the merge and the live upload carry the decision over).
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(P, encoding='utf-8').read()
if 'patch FORMBOX' in s: print('FORMBOX: already patched'); sys.exit(0)
def rep(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:90])
    s = s.replace(a, b)
rep('<script id="gc-patch-schedpick-core">\n', r"""<script id="gc-patch-formbox">
/* patch FORMBOX: Save in the shared pencil form = the changed boxes on top of the record as it is now (never the old copy of the whole record) */
(function(){
function s(v){ return v == null ? '' : String(v); }
function ts(v){ var t = Date.parse(s(v)); return isNaN(t) ? 0 : t; }
function decided(c){ return !!c && (/^(approved|declined|signed)$/i.test(s(c.status)) || !!c.signedAt || c.customerSigned === true); }
function decKey(k){ return k === 'status' || /sign|approv|declin/i.test(k); }
/* the decision of a change order (status, who, when, signature) from the copy that has it */
function carry(to, from){ var o = Object.assign({}, to); Object.keys(from).forEach(function(k){ if (decKey(k)) o[k] = from[k]; }); if (from.amt != null) o.amt = from.amt; return o; }
/* open = the record when the pencil was pressed, form = the boxes now, fields = the form's boxes. Returns {list, note} */
window._gcFormSave = function(fid, list, open, form, fields){
  var note = '', found = false, now = new Date().toISOString();
  var out = (Array.isArray(list) ? list : []).map(function(cur){
    if (!cur || cur.id !== open.id) return cur; found = true;
    var o = Object.assign({}, cur), f = [];
    fields.forEach(function(d){
      var k = d.k, was = open[k] || d.def || '', v = form[k];
      if (k === 'amt') { if ((parseFloat(v) || 0) !== (parseFloat(was) || 0)) { o.amt = parseFloat(v) || 0; f.push(k); } return; }
      if (s(v) !== s(was)) { o[k] = v; f.push(k); } else if ((cur[k] == null || cur[k] === '') && s(v) !== '' && s(open[k]) === '') o[k] = v;
    });
    if (Array.isArray(form.files) && form.files.length) { o.files = (Array.isArray(cur.files) ? cur.files : []).concat(form.files); f.push('files'); }
    if (fid === 'CO' && decided(cur) && !decided(open)) {
      var lost = f.filter(function(k){ return k === 'amt' || k === 'status'; });
      o = carry(o, cur); f = f.filter(function(k){ return lost.indexOf(k) < 0; });
      note = 'This change order was ' + (cur.signedAt || cur.customerSigned === true ? 'signed' : s(cur.status).toLowerCase()) + ' while you were editing. That stays' + (lost.indexOf('amt') >= 0 ? '; for a new amount add a new change order' : '') + (f.length ? '. Your other changes are saved.' : '.');
    }
    if (f.length) { if (ts(cur.updatedAt) >= ts(now)) now = new Date(ts(cur.updatedAt) + 1).toISOString(); o._form = { at: now, f: f, on: s(cur.updatedAt) }; o.updatedAt = now; }
    return o;
  });
  return { list: out, note: note || (found ? 'Updated' : 'This was removed on another computer — not saved') };
};
/* two copies of a change order meet: one edited in the form (status box not touched), the other decided after the copy that edit was made on */
function keepOne(o, other){
  if (!o || !other || !o._form || !Array.isArray(o._form.f) || o._form.f.indexOf('status') >= 0 || /^(approved|declined|signed)$/i.test(s(o.status)) || !decided(other)) return o;
  return ts(other.updatedAt) > ts(o._form.on) ? carry(o, other) : o;
}
window._gcFormKeep = keepOne;
window._gcFormKeepList = function(key, out, a, b){
  if (key !== 'cos' || !Array.isArray(out) || !out.some(function(o){ return o && o._form; })) return out;
  var by = {}; [a, b].forEach(function(l){ (Array.isArray(l) ? l : []).forEach(function(r){ if (r && r.id != null && decided(r)) by[r.id] = r; }); });
  return out.map(function(o){ return o && by[o.id] ? keepOne(o, by[o.id]) : o; });
};
})();
</script>
<script id="gc-patch-schedpick-core">
""")
rep('if(E){const Ee={...E,...z};z.amt!=null&&(Ee.amt=parseFloat(z.amt)||0),_(L?Je=>Je.map(W=>W.id===E.id?Ee:W):Je=>Je.map(W=>W.id===E.id?Ee:W)),q(null),De(ke),w(!1),se("Updated")}',
    'if(E){/* patch FORMBOX */const _fs=window._gcFormSave(Q,H,E,z,y);_(Je=>window._gcFormSave(Q,Je,E,z,y).list),q(null),De(ke),w(!1),se(_fs.note)}')
rep("    try{ if(window._gcxFieldMerge) __out = window._gcxFieldMerge(key, __out, a, b); }catch(e){}\n",
    "    try{ if(window._gcxFieldMerge) __out = window._gcxFieldMerge(key, __out, a, b); }catch(e){}\n    try{ if(window._gcFormKeepList) __out = window._gcFormKeepList(key, __out, a, b); }catch(e){}   /* patch FORMBOX */\n")
rep("      UL.edit.push(id); out[at[id]] = Object.assign({}, c, r);           /* edited here: newest wins */\n",
    "      UL.edit.push(id); out[at[id]] = Object.assign({}, c, r);           /* edited here: newest wins */\n      if(k === 'cos' && window._gcFormKeep) out[at[id]] = window._gcFormKeep(out[at[id]], c);   /* patch FORMBOX */\n")
open(P, 'w', encoding='utf-8').write(s); print('FORMBOX: patched')
