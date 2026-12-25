#!/usr/bin/env python3
"""patch SENTTRUTH: "sent" is said only when it went. 1) Job → Invoices & Payments: the status box starts on Draft; "Deductible" without an amount on the job is typed
in the form (no browser box). 2) Phone → Invoices: Download PDF and Text it mark nothing; Send opens the CRM's Send window (invsend.js). 3) The old "1-day auto-post"
switch marked drafts "Sent" while nothing went out: retired (netlify/functions/_lib/automations.js, then tools/patch_AUTOREGSYNC.py). 4) Invoices page → ⋯ More: "Create & Send Invoice" is a fixed line (tools/pagemore.js); the button a 10-second timer put on the page is gone.
A second run prints "already patched"."""
import os
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read()
def span(a, z):
    i = t.index(a); return t[i:t.index(z, i)]
E = [
 ("""<option value="sent">Sent</option><option value="draft">Draft</option><option value="paid">Paid</option></select></div>',""",
  """<option value="draft">Draft</option><option value="sent">They already have it</option><option value="paid">Paid</option></select></div>',   /* patch SENTTRUTH: "Send" is what sends it */"""),
 ("""      '<div id="gc-pi-err" style="color:#dc2626;font-size:11px;margin-bottom:6px;"></div>',""",
  """      '<div id="gc-pi-note" style="color:#fbbf24;font-size:12px;font-weight:600;margin-bottom:6px;"></div>',
      '<div id="gc-pi-err" style="color:#dc2626;font-size:11px;margin-bottom:6px;"></div>',"""),
 ("""var status = (document.getElementById('gc-pi-status')||{}).value||'sent';""", """var status = (document.getElementById('gc-pi-status')||{}).value||'draft';"""),
 ("""    if(!typeEl || !amtEl) return;
    if(typeEl.value === 'Deductible'){""", """    var noteEl = document.getElementById('gc-pi-note');
    if(!typeEl || !amtEl) return;
    if(noteEl) noteEl.textContent = '';
    if(typeEl.value === 'Deductible'){"""),
 ("""      else { var manual = prompt('No deductible amount is on file for this job — enter it:'); if(manual && !isNaN(parseFloat(manual))) amtEl.value = parseFloat(manual).toFixed(2); }""",
  """      else { amtEl.value = ''; if(noteEl) noteEl.textContent = 'No deductible is saved on this job yet. Type the amount.'; amtEl.focus(); }   /* patch SENTTRUTH */"""),
 ("""'<div style="color:#8fa8c4;font-size:13px;margin-bottom:16px;">Open, download the PDF, or text it to the customer.</div>';""",
  """'<div style="color:#8fa8c4;font-size:13px;margin-bottom:16px;">Send goes out from the CRM. Gave it to them yourself? Tap Send, then \\u201cI already gave it to them another way\\u201d.</div>';   /* patch SENTTRUTH */
    var IS=window._gcInvSend, toSend=function(x){ return !!(IS&&x&&IS.can(x)&&/^(draft|pending|pm_review|)$/i.test(String(x.status||''))); };"""),
 ("""'+(iv.desc||iv.drawType||'Invoice')+' \\u2022 <span style="color:'+stColor+';">'+st+'</span></div>'+
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">'+
          '<button class="_fiPdf" style="padding:11px;border-radius:9px;border:none;background:#2563eb;color:#fff;font-weight:700;font-size:13px;cursor:pointer;">\\uD83D\\uDCC4 Download PDF</button>'+
          '<button class="_fiText" style="padding:11px;border-radius:9px;border:none;background:#16a34a;color:#fff;font-weight:700;font-size:13px;cursor:pointer;">\\uD83D\\uDCF2 Text It</button>'+""",
  """'+(iv.desc||iv.drawType||'Invoice')+' \\u2022 <span class="_fiSt" style="color:'+stColor+';">'+st+'</span></div>'+
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">'+
          (toSend(iv)?'<button class="_fiSend" style="grid-column:1/-1;min-height:48px;padding:12px;border-radius:9px;border:none;background:#15803d;color:#fff;font-weight:700;font-size:15px;cursor:pointer;">Send to customer</button>':'')+
          '<button class="_fiPdf" style="min-height:44px;padding:11px;border-radius:9px;border:1px solid #cbd5e1;background:#fff;color:#111827;font-weight:700;font-size:13px;cursor:pointer;">\\uD83D\\uDCC4 Download PDF</button>'+
          '<button class="_fiText" style="min-height:44px;padding:11px;border-radius:9px;border:1px solid #cbd5e1;background:#fff;color:#111827;font-weight:700;font-size:13px;cursor:pointer;">\\uD83D\\uDCF2 Text it</button>'+"""),
 ("""      row.querySelector('._fiPdf').onclick=function(){
        this.textContent='\\u2026'; var btn=this;""", """      var snd=row.querySelector('._fiSend'); if(snd) snd.onclick=function(){ IS.ask(id); };
      row.querySelector('._fiPdf').onclick=function(){   /* patch SENTTRUTH: a download is not a send */
        this.textContent='\\u2026'; var btn=this;"""),
 ("""          if(window._gcMarkInvoiceSentFromField) window._gcMarkInvoiceSentFromField(iv.id);
          btn.textContent='\\u2713 Sent';
        }).catch(function(){ (window._gcNbAlert || alert)('Could not build PDF.'); btn.textContent='\\uD83D\\uDCC4 Download PDF'; });""",
  """          btn.textContent='\\uD83D\\uDCC4 Download PDF';
        }).catch(function(){ btn.textContent='No PDF. Try again'; });"""),
 ("""          if(window._gcMarkInvoiceSentFromField) window._gcMarkInvoiceSentFromField(iv.id);
          var phone=""", """          var phone="""),
 (""" \\u2014 '+amt+'. The PDF just downloaded to your phone; please attach it. Thank you!';""", """ \\u2014 '+amt+'. Thank you!';"""),
 ("""          setTimeout(function(){ window.location.href=sms; btn.textContent='\\uD83D\\uDCF2 Text It'; }, 600);
        }).catch(function(){ (window._gcNbAlert || alert)('Could not build PDF.'); btn.textContent='\\uD83D\\uDCF2 Text It'; });
      };
    });
""", """          setTimeout(function(){ window.location.href=sms; btn.textContent='\\uD83D\\uDCF2 Text it'; if(window._gcToast) window._gcToast('The PDF is on your phone. Attach it to the text.'); }, 600);
        }).catch(function(){ btn.textContent='No PDF. Try again'; });
      };
    });
    var fresh=function(){   /* after the Send window: what the list says now */
      if(!ov.isConnected){ document.removeEventListener('gc:inv-sent',fresh); return; }
      Array.prototype.forEach.call(card.querySelectorAll('[data-inv]'),function(row){ var x=((window._crm&&window._crm.invoices)||[]).find(function(v){return v&&v.id===row.getAttribute('data-inv');}); if(!x) return;
        var a=row.querySelector('._fiSt'), b=row.querySelector('._fiSend'); if(a) a.textContent=x.status||'draft'; if(b) b.style.display=toSend(x)?'':'none'; });
    };
    document.addEventListener('gc:inv-sent',fresh);
"""),
]
# 3 the sweep: only tidies its own list now
A = "  // The 1-day auto-post sweep\n"; Z = "  setTimeout(autoPostSweep, 20000);"
NEW = """  // The approvals list on this computer: a line whose invoice was sent, paid or deleted since is done. (patch SENTTRUTH: this pass used to mark a draft
  // "Sent" after a day; nothing went to the customer. A draft now stays a draft until a person sends it, or from Feb 1 the CRM's own send, invsend.js.)
  function autoPostSweep(){
    if(window.__GC_IS_TYPING__) return;
    var q=[]; try{ q=JSON.parse(localStorage.getItem('gc_invoice_approvals')||'[]'); }catch(e){ return; }
    var now=Date.now(), changed=false, invs=(window._crm&&window._crm.invoices)||[];
    if(!invs.length) return;
    q.forEach(function(a){
      if(!a || a.status!=='pending' || (now-(+a.createdAt||0)) < DAY_MS) return;
      var iv=invs.find(function(x){return x&&x.id===a.invId;});
      if(!iv || !(iv.status==='draft'||iv.status==='pm_review'||iv.status==='pending')){ a.status='resolved'; changed=true; }
    });
    if(changed){ try{ localStorage.setItem('gc_invoice_approvals', JSON.stringify(q)); }catch(e){} }
  }
"""
# 4 the line in ⋯ More
B = "\n// Inject a \"📄 Create & Send Invoice\" button when the Invoices tab is visible\nfunction _gcInjectCreateInvoiceBtn(){"; BZ = "\nfunction injectInvoicePDFButtons(){"
M = [("inv: '[data-pgh=inv],#gc-create-inv-btn,div:has", "inv: '[data-pgh=inv],div:has"),
 ("function items(k){ return make(D.querySelectorAll(LIST[k] || '#none')); }", "/* lines that are always there, whatever is on the page (patch SENTTRUTH) */\nvar FIXED = { inv: [{ name: '📄 Create & Send Invoice', title: '', off: false, run: function(){ if (W.gcCreateInvoice) W.gcCreateInvoice(); } }] };\nfunction items(k){ return (FIXED[k] || []).concat(make(D.querySelectorAll(LIST[k] || '#none'))); }")]
if 'id="gc-pi-note"' in t: print('index.html: already patched')
else:
    for a, b in E:
        assert t.count(a) == 1, (t.count(a), a[:110]); t = t.replace(a, b)
    old = span(A, Z); assert t.count(old) == 1; t = t.replace(old, NEW)
    old = span(B, BZ); assert t.count(old) == 1; t = t.replace(old, '')
    for a, b in M:
        assert t.count(a) == 1, (t.count(a), a[:110]); t = t.replace(a, b)
    open(p, 'w', encoding='utf-8', newline='').write(t); print('index.html: patched')
