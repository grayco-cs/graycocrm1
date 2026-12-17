#!/usr/bin/env python3
"""patch CLOSEOUT2d — owner 12/17, two follow-ups on feat-closeout.
  1 · the phone's 🚚 Order from the estimate: the person's tap is the send. "Make the PO draft" saves a DRAFT (no ✅ Approvals card),
      then the same screen shows the items and "📨 Send to <supplier>" — one more tap → the server send (popaper.js 'send', the same as
      📨 Send on Proposals → Supplier orders: the PO PDF, every send guard, 7 PM–7 AM waits for 7 AM, sentBy = the person). "Later"
      leaves it a draft on Supplier orders.
  2 · ⚙ Commission structure: the COMPANY default (own leads overhead / PM share, GrayCo leads overhead / PM share) is one settings record
      (gc_commission_structures._companyDefault — the admin-only record the PM structures already live in). Admins only (by role) can
      change it; each change keeps who / when / from / to. PMs on "Uses company default" follow it. The code's 15 / 50 and 15 / 40 are
      only the fallback when nothing is saved.
Needs patches CLOSEOUT2b and COMMDEF15. Idempotent: marker __GC_PATCH_CLOSEOUT2d__; prints "already patched" on rerun.
Usage: python3 tools/patch_CLOSEOUT2d.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_CLOSEOUT2d__'
if MARK in src:
    print('CLOSEOUT2d: already patched'); sys.exit(0)
for need in ('__GC_PATCH_CLOSEOUT2b__', '__GC_PATCH_COMMDEF15__'):
    if need not in src:
        print('CLOSEOUT2d: needs ' + need); sys.exit(1)

def rep(old, new):
    global src
    n = src.count(old)
    if n != 1:
        print('CLOSEOUT2d: anchor found %d times: %r' % (n, old[:100])); sys.exit(1)
    src = src.replace(old, new)

# ── 1 · the phone order: a draft, then 📨 Send on the same screen ──
rep("""status: email ? 'waiting' : 'needs-supplier', createdAt: nowIso(), updatedAt: nowIso(), by: (s(o.by) || 'PM') + ' (phone order)'""",
    """status: email ? 'draft' : 'needs-supplier', createdAt: nowIso(), updatedAt: nowIso(), by: (s(o.by) || 'PM') + ' (phone order)'""")
rep("""  return savePos([po]).then(function(){ return email ? queuePo(po, p) : null; }).then(function(){""",
    """  return savePos([po]).then(function(){ return null; /* patch CLOSEOUT2d: a draft — the phone's 📨 Send step sends it (no ✅ Approvals card) */ }).then(function(){""")
rep("""    return { ok: true, po: { id: po.id, poNo: po.poNo, supplier: po.supplier, status: po.status, pid: po.pid, items: items.map(function(i){ return { desc: i.desc, qty: i.qty, unit: i.unit }; }) } };""",
    """    return { ok: true, po: { id: po.id, poNo: po.poNo, supplier: po.supplier, status: po.status, pid: po.pid, canSend: !!email, items: items.map(function(i){ return { desc: i.desc, qty: i.qty, unit: i.unit }; }) } };""")
rep("""phonePO: phonePO /* patch PMFIELD2 */,""", """phonePO: phonePO /* patch PMFIELD2 */, sendPo: sendDraftPo /* patch CLOSEOUT2d */,""")
rep("""'<div class="note">This makes a PO DRAFT. It waits in ✅ Approvals — nothing goes to the supplier until it is approved, and the supplier sees items and quantities only.</div>""",
    """'<div class="note">This makes a PO DRAFT. Next you see what goes out and tap 📨 Send — nothing goes to the supplier before that tap (no approval), and the supplier sees items and quantities only.</div>""")
rep("""      ST.saves.push('po'); toast('🚚 PO ' + r.po.poNo + ' draft made — it waits in ✅ Approvals.'); SHEETS.subs(proj(pid) || p, [r.po]); repaintSoon();""",
    """      ST.saves.push('po'); repaintSoon();
      if (!r.po.canSend || !E.sendPo) { toast('🚚 PO ' + r.po.poNo + ' draft made — the supplier has no order e-mail yet (Vendors).'); SHEETS.subs(proj(pid) || p, [r.po]); return; }
      /* patch CLOSEOUT2d __GC_PATCH_CLOSEOUT2d__: the send step — what goes out, then the person's tap sends it */
      var po1 = r.po, sh = frame('🚚 Send the order', p.name, '<div class="gc-pj-card" data-pj-sendpo="' + esc(po1.id) + '"><b>PO ' + esc(po1.poNo) + ' · ' + esc(po1.supplier) + '</b><div class="m" style="margin-top:6px;line-height:1.6">' +
        arr(po1.items).map(function(i){ return '• ' + esc(i.desc) + ' — ' + esc(i.qty) + ' ' + esc(i.unit); }).join('<br>') + '</div></div><div class="note">Tap 📨 Send and ' + esc(po1.supplier) + ' gets it now as a PDF (items and quantities only — no prices, no approval). Later keeps it a draft on Supplier orders.</div><div class="gc-pj-st" role="status"></div>',
        btn('sheet:subs', 'Later', pid) + '<button type="button" class="gc-pj-b pri" data-pj-send>📨 Send to ' + esc(po1.supplier) + '</button>');
      sh.querySelector('[data-pj-send]').addEventListener('click', function(){
        var b2 = this; b2.disabled = true; b2.textContent = 'Sending…';
        Promise.resolve(E.sendPo(po1.id)).then(function(r2){
          if (!r2 || !r2.ok) { b2.disabled = false; b2.textContent = '📨 Send to ' + po1.supplier; stat(sh, (r2 && r2.error) || 'Not sent — try again.', true); return; }
          toast(s(r2.msg) || ('✅ Sent to ' + po1.supplier)); SHEETS.subs(proj(pid) || p, [Object.assign({}, po1, { status: 'sent' })]); repaintSoon();
        }, function(e){ warn(e); b2.disabled = false; b2.textContent = '📨 Send to ' + po1.supplier; stat(sh, 'Not sent — try again.', true); });
      });""")

# ── 2 · the company default commission (one settings record, admins only, logged) ──
rep("""  // Default structure — what applies unless a PM is set up differently.
  function defaults(){""",
    """  /* patch CLOSEOUT2d: the company default is a settings record (gc_commission_structures._companyDefault, admin-only); the code
     numbers below are only the fallback when nothing is saved */
  function companyRec(){ var c=loadAll()._companyDefault; return c && typeof c==='object' ? c : null; }
  function defaults(){
    var d=codeDefaults(), c=companyRec(), ok=function(v){ return v!=null && v!=='' && isFinite(+v) && +v>=0 && +v<=100; };
    if(c){ ['self','gray'].forEach(function(k){ var x=c[k]||{}; if(ok(x.overhead)) d[k].overhead=+x.overhead; if(ok(x.pmShare)) d[k].pmShare=+x.pmShare; }); }
    return d;
  }
  window._gcCompanyCommissionDefault = function(){ return { rates: defaults(), saved: companyRec() }; };
  function isAdminNow(){   /* by role, never by name */
    try{ if(window.__GC_AUTH__ && window.__GC_AUTH__.isAdmin && window.__GC_AUTH__.isAdmin()) return true; }catch(e){}
    var em=''; try{ em=String(localStorage.getItem('grayco_user')||'').toLowerCase(); }catch(e){}
    var u=((window._crm&&window._crm.users)||[]).filter(function(x){ return x && em && String(x.email||'').toLowerCase()===em; })[0]||{};
    return u.admin===true || /^(admin|administrator|owner)/i.test(String(u.role||''));
  }
  function myLabel(){ var em=''; try{ em=String(localStorage.getItem('grayco_user')||'').toLowerCase(); }catch(e){} var u=((window._crm&&window._crm.users)||[]).filter(function(x){ return x && em && String(x.email||'').toLowerCase()===em; })[0]||{}; return { name: String(u.name||em||'admin'), email: em }; }
  /* → { ok, msg }; admins only; logs who / when / from / to */
  window._gcSaveCompanyCommissionDefault = async function(v){
    if(!isAdminNow()) return { ok:false, msg:'Only an admin can change the company default.' };
    var r=function(x){ var y=parseFloat(x); return isFinite(y) && y>=0 && y<=100 ? Math.round(y*100)/100 : null; };
    var to={ self:{ overhead:r(v&&v.self&&v.self.overhead), pmShare:r(v&&v.self&&v.self.pmShare) }, gray:{ overhead:r(v&&v.gray&&v.gray.overhead), pmShare:r(v&&v.gray&&v.gray.pmShare) } };
    if([to.self.overhead,to.self.pmShare,to.gray.overhead,to.gray.pmShare].some(function(x){ return x==null; })) return { ok:false, msg:'Type each rate as a number from 0 to 100.' };
    var all=loadAll(), was=defaults(), me=myLabel(), at=new Date().toISOString();
    var prev=all._companyDefault||{}, log=(Array.isArray(prev.log)?prev.log:[]).slice(0,49);
    log.unshift({ at:at, by:me.name, byEmail:me.email, from:{ self:was.self, gray:was.gray }, to:to });
    all._companyDefault={ self:to.self, gray:to.gray, updatedAt:at, updatedBy:me.name, updatedByEmail:me.email, log:log };
    await saveAll(all);
    return { ok:true, msg:'Company default saved — PMs on the company default use it now.' };
  };
  // Default structure (code) — the fallback when no company default is saved.
  function codeDefaults(){""")
rep("""    if(!s || s.useDefault) return defaults();   /* patch COMMDEF15: "Use company default" */""",
    """    if(!s || s.useDefault) return defaults();   /* patch COMMDEF15: "Use company default" (CLOSEOUT2d: the saved company default) */""")
rep("""    Object.keys(all).forEach(function(k){ if(!seen[k] && k.charAt(0)!=='_'){ seen[k]=1; names.push(k); } });""",
    """    Object.keys(all).forEach(function(k){ if(!seen[k] && k.charAt(0)!=='_'){ seen[k]=1; names.push(k); } });
    /* patch CLOSEOUT2d: the company default — editable by admins (by role), read-only for everyone else; last change shown */
    var cr=companyRec(), last=cr && Array.isArray(cr.log) && cr.log[0], inp=function(id,v,st){ return '<input id="'+id+'" type="number" step="'+st+'" value="'+v+'" style="width:100%;padding:7px;border:1px solid #ccd;border-radius:6px">'; };
    var cd='<div data-cs-company="1" style="border:1px solid #dde;border-radius:9px;padding:10px 12px;margin-bottom:12px">'
      +'<div style="font-weight:800;font-size:13px">Company default'+(cr?'':' <span style="font-weight:600;color:#667;font-size:11px">(built-in — nothing saved yet)</span>')+'</div>'
      +(isAdminNow()
        ? '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-top:6px">'
          +'<div><label style="font-size:11px">Own leads — overhead %</label>'+inp('_cs_cd_so',d.self.overhead,'0.1')+'</div>'
          +'<div><label style="font-size:11px">Own leads — PM share %</label>'+inp('_cs_cd_ss',d.self.pmShare,'1')+'</div>'
          +'<div><label style="font-size:11px">GrayCo leads — overhead %</label>'+inp('_cs_cd_go',d.gray.overhead,'0.1')+'</div>'
          +'<div><label style="font-size:11px">GrayCo leads — PM share %</label>'+inp('_cs_cd_gs',d.gray.pmShare,'1')+'</div></div>'
          +'<button id="_cs_cd_save" style="margin-top:8px;background:#166534;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-weight:800;cursor:pointer">Save company default</button>'
        : '<div style="font-size:12px;margin-top:4px">Own leads '+d.self.overhead+'% / '+d.self.pmShare+'% · GrayCo leads '+d.gray.overhead+'% / '+d.gray.pmShare+'% <span style="color:#667">(admins change this)</span></div>')
      +(last?'<div data-cs-company-last="1" style="font-size:11px;color:#667;margin-top:6px">Last changed by '+esc(last.by)+' on '+esc(String(last.at).slice(0,10))+'</div>':'')
      +'<div id="_cs_cd_msg" style="font-size:12px;margin-top:4px"></div></div>';""")
rep("""    return '<div style="border:1px solid #dde;border-radius:9px;padding:10px 12px;margin-bottom:12px">'
      +'<div style="font-weight:800;font-size:13px">Every PM’s rates</div>'""",
    """    return cd+'<div style="border:1px solid #dde;border-radius:9px;padding:10px 12px;margin-bottom:12px">'
      +'<div style="font-weight:800;font-size:13px">Every PM’s rates</div>'""")
rep("""    var _csDef=document.getElementById('_cs_def');""",
    """    /* patch CLOSEOUT2d: save the company default (admins; the core checks again) */
    var _csCd=document.getElementById('_cs_cd_save');
    if(_csCd) _csCd.onclick=async function(){
      var g=function(id){ return (document.getElementById(id)||{}).value; };
      var r=await window._gcSaveCompanyCommissionDefault({ self:{ overhead:g('_cs_cd_so'), pmShare:g('_cs_cd_ss') }, gray:{ overhead:g('_cs_cd_go'), pmShare:g('_cs_cd_gs') } });
      var m=document.getElementById('_cs_cd_msg'); if(m){ m.style.color=r.ok?'#166534':'#b45309'; m.textContent=r.msg; }
      if(r.ok){ var nm=(document.getElementById('_cs_pm')||{}).value; setTimeout(function(){ try{ ov.remove(); }catch(e){} window._gcEditCommissionStructure(nm); }, 700); }
    };
    var _csDef=document.getElementById('_cs_def');""")

open(path, 'w', encoding='utf-8').write(src)
print('CLOSEOUT2d: patched')
