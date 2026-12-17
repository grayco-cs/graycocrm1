#!/usr/bin/env python3
"""patch COMMDEF15 — owner correction 12/17: the company default for a PM's OWN (self-generated) leads is 15 % overhead and a 50 %
PM share. 12.5 % was one PM's personal rate, not the default. GrayCo leads stay 15 % / 40 %.
  · every "no rate saved → use the default" fallback for own leads says 15 (commission engine defaults(), the pay matrix's default
    cell, the user pay fields, the pay-rule resolver, the source-structure defaults, the new-hire structure seed, the two-split template).
  · NOTHING STORED IS CHANGED: a PM with a saved structure / saved own-lead rate keeps it (e.g. one PM at 12.5).
  · ⚙ Commission structure (admin): every PM's rates in one table, each marked "Uses company default" or "Own rate", and
    "Use company default" for the PM shown (the old structure is kept on the record — archived, never deleted).
  · the page's built-in self-test fixtures (a made-up test PM at 12.5) are left as they are.
Idempotent: marker __GC_PATCH_COMMDEF15__; prints "already patched" on rerun.
Usage: python3 tools/patch_COMMDEF15.py [index.html]"""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_COMMDEF15__'
if MARK in src:
    print('COMMDEF15: already patched'); sys.exit(0)

def rep(old, new, count=1):
    global src
    n = src.count(old)
    if n != count:
        print('COMMDEF15: anchor found %d times (want %d): %r' % (n, count, old[:100])); sys.exit(1)
    src = src.replace(old, new)

# 1 · the commission engine (gc_commission_structures)
rep("""     PM-SOURCED JOB (the PM brought the lead)
        12.5% overhead to GrayCo, then a 50/50 split of what is left.""",
    """     PM-SOURCED JOB (the PM brought the lead)
        15% overhead to GrayCo, then a 50/50 split of what is left (the company default — patch COMMDEF15, owner 12/17;
        a PM can carry their own rate, e.g. 12.5%).""")
rep("""      self:  { overhead:12.5, pmShare:50 },              // PM brought the lead""",
    """      self:  { overhead:15,   pmShare:50 },              // PM brought the lead (patch COMMDEF15: the company default is 15 / 50) __GC_PATCH_COMMDEF15__""")
rep("""    var s=all[pmName];
    if(!s) return defaults();""",
    """    var s=all[pmName];
    if(!s || s.useDefault) return defaults();   /* patch COMMDEF15: "Use company default" */""")

# 2 · the ⚙ editor: who uses the default, who has an own rate
rep("""  window._gcEditCommissionStructure = async function(pmName){""",
    """  /* patch COMMDEF15: "Uses company default" vs "Own rate" (by the saved record, never by name) */
  function rateKind(name){
    var s=loadAll()[name];
    if(!s || s.useDefault) return { own:false, label:'Uses company default' };
    return { own:true, label: s.seeded ? 'Own rate (copied when hired)' : 'Own rate' };
  }
  window._gcCommissionRateKind = rateKind;
  function chip(k){ return '<span data-cs-kind="'+(k.own?'own':'default')+'" style="display:inline-block;padding:2px 7px;border-radius:10px;font-size:10.5px;font-weight:700;'+(k.own?'background:#fef3c7;color:#92400e;':'background:#ecfdf5;color:#065f46;')+'">'+esc(k.label)+'</span>'; }
  function ratesTable(users){
    var all=loadAll(), d=defaults(), seen={}, names=[];
    users.forEach(function(u){ if(u && u.name && (/\\b(pm|apm)\\b|project manager|manager|admin|owner/i.test(String(u.role||'')+' '+String(u.title||'')) || all[u.name]) && !seen[u.name]){ seen[u.name]=1; names.push(u.name); } });
    Object.keys(all).forEach(function(k){ if(!seen[k] && k.charAt(0)!=='_'){ seen[k]=1; names.push(k); } });
    var td='padding:5px 6px;border-bottom:1px solid #eee;';
    return '<div style="border:1px solid #dde;border-radius:9px;padding:10px 12px;margin-bottom:12px">'
      +'<div style="font-weight:800;font-size:13px">Every PM’s rates</div>'
      +'<div style="font-size:11px;color:#667;margin:2px 0 6px">Company default: own leads '+d.self.overhead+'% overhead / '+d.self.pmShare+'% to the PM · GrayCo leads '+d.gray.overhead+'% / '+d.gray.pmShare+'%.</div>'
      +'<div style="overflow-x:auto"><table data-cs-rates="1" style="width:100%;border-collapse:collapse;font-size:12px"><tr style="text-align:left;color:#556"><th style="'+td+'">PM</th><th style="'+td+'">Own leads</th><th style="'+td+'">GrayCo leads</th><th style="'+td+'"></th></tr>'
      +names.map(function(nm){ var st=window._gcStructureFor(nm), k=rateKind(nm);
        return '<tr data-cs-row="'+esc(nm)+'"><td style="'+td+'">'+esc(nm)+'</td><td style="'+td+'white-space:nowrap">'+st.self.overhead+'% / '+st.self.pmShare+'%</td><td style="'+td+'white-space:nowrap">'+st.gray.overhead+'% / '+st.gray.pmShare+'%</td><td style="'+td+'">'+chip(k)+'</td></tr>'; }).join('')
      +'</table></div></div>';
  }
  window._gcEditCommissionStructure = async function(pmName){""")
rep("""        +pms.map(function(p){ return '<option'+(p===who?' selected':'')+'>'+esc(p)+'</option>'; }).join('')
      +'</select>'""",
    """        +pms.map(function(p){ return '<option'+(p===who?' selected':'')+'>'+esc(p)+'</option>'; }).join('')
      +'</select>'
      +'<div style="margin:-8px 0 12px;font-size:12px">'+esc(who)+': '+chip(rateKind(who))+'</div>'   /* patch COMMDEF15 */
      +ratesTable(users)""")
rep("""        +'<button id="_cs_cancel" style="background:#e5e7eb;border:none;border-radius:8px;padding:11px 18px;font-weight:700;cursor:pointer">Cancel</button>'""",
    """        +(rateKind(who).own ? '<button id="_cs_def" style="background:#fff;border:1px solid #d1d5db;border-radius:8px;padding:11px 14px;font-weight:700;cursor:pointer">Use company default</button>' : '')   /* patch COMMDEF15 */
        +'<button id="_cs_cancel" style="background:#e5e7eb;border:none;border-radius:8px;padding:11px 18px;font-weight:700;cursor:pointer">Cancel</button>'""")
rep("""    document.getElementById('_cs_cancel').onclick=function(){ ov.remove(); };""",
    """    document.getElementById('_cs_cancel').onclick=function(){ ov.remove(); };
    /* patch COMMDEF15: back to the company default — the old structure stays on the record (archived, never deleted) */
    var _csDef=document.getElementById('_cs_def');
    if(_csDef) _csDef.onclick=async function(){
      var name=document.getElementById('_cs_pm').value, all=loadAll(), was=all[name];
      all[name]={ useDefault:true, archived: was ? [Object.assign({ archivedAt:new Date().toISOString() }, was)].concat((was && was.archived) || []).slice(0,10) : [], updatedAt:new Date().toISOString() };
      await saveAll(all);
      ov.remove(); window._gcEditCommissionStructure(name);
    };""")

# 3 · every other "nothing saved → the default" for a PM's own leads
n0 = len(re.findall(r'\b(\w+)\.ownOverhead!=null\?\1\.ownOverhead:12\.5', src))
if n0 != 9:
    print('COMMDEF15: expected 9 own-lead fallbacks, found %d' % n0); sys.exit(1)
src = re.sub(r'\b(\w+)\.ownOverhead!=null\?\1\.ownOverhead:12\.5', lambda m: m.group(1) + '.ownOverhead!=null?' + m.group(1) + '.ownOverhead:15', src)
rep("""      return { model:'split', overhead:12.5, split:50, commPct:'', baseSalary:'', threshold:'' };""",
    """      return { model:'split', overhead:15, split:50, commPct:'', baseSalary:'', threshold:'' };   /* patch COMMDEF15 */""")
rep("""  //       -> 12.5% overhead, 50/50 split""", """  //       -> 15% overhead, 50/50 split (the company default — patch COMMDEF15; a PM's own saved rate wins)""")
rep("""      overhead:15, split:40, ownOverhead:12.5, ownSplit:50,""", """      overhead:15, split:40, ownOverhead:15, ownSplit:50,   /* patch COMMDEF15 */""")
rep("""      set('._psOwnOH','ownOverhead',12.5); set('._psOwnSplit','ownSplit',50);""", """      set('._psOwnOH','ownOverhead',15); set('._psOwnSplit','ownSplit',50);   /* patch COMMDEF15 */""")
rep("""    pm:        {label:'PM brought it in',     overhead:12.5, pmShare:50, threshold:false},""",
    """    pm:        {label:'PM brought it in',     overhead:15,   pmShare:50, threshold:false},   /* patch COMMDEF15 */""")
rep("""cs[s(one.name)] = { self: { overhead: 12.5, pmShare: 50 }, gray: { overhead: 15, pmShare: 40 },""",
    """cs[s(one.name)] = { self: { overhead: 15, pmShare: 50 }, gray: { overhead: 15, pmShare: 40 },""")

open(path, 'w', encoding='utf-8').write(src)
print('COMMDEF15: patched')
