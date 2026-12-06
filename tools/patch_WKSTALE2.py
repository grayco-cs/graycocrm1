#!/usr/bin/env python3
"""patch WKSTALE2 (weekly-sweep follow-up, found by test_ESTPDF): a PDF drawn by html2pdf (html2canvas) never finished — the
  📘 5-page proposal and the job-type estimate templates (ESTFLOW: the default design of a new estimate) stayed on "Making the
  PDF…" and nothing was sent. html2canvas copies the page into a hidden iframe, then waits for it with a 50 ms setInterval:
  1. the page's timer governors took that poller for decorative background work: the slow-down raised it to 2.5 s, which put it
     into the paced / held lane (no tick while a form such as 📤 Send estimate is open, or while the page is idle-paced), so it
     never fired. A poller that only waits for a document to finish loading ("complete" + its first child) and clears itself
     now runs on the browser's own timer (the tagged native one patches use to stay out of the governors).
  2. the 2-second notice sweep took the iframe (inline position:fixed, no text) for a floating notice and removed it; on the
     full CRM the copy takes longer than 2 s. An IFRAME is never a notice: the sweep leaves it alone.
  3. html2pdf's own promise library schedules each step with a MutationObserver made while the library loads; the page's
     observer governors coalesce every observer (250 ms, then held while the mouse moved in the last 1.5 s), so each of the
     PDF's steps waited and could wait for good. An observer made by the html2pdf / html2canvas / jsPDF script itself (while
     that script is loading) is made without the governors.
  4. Once it finished, the 📘 5-page / template PDF was ONE BLANK page: html2pdf copies the element it is given WITH its inline
     style, and the estimate's off-screen holder was itself position:fixed, so html2pdf's frame had no height (816 x 0). The
     estimate PDFs (_gcEstPdf viaFrame / viaHtml2pdf) now hand html2pdf an in-flow page inside the off-screen box.
  5. Every CRM estimate send ended in a ReferenceError ("docId is not defined": the job-file id lives in afterSent, the
     answer is built in send). The e-mail HAD gone, but the send window then showed that error in red and the call answered
     ok:false — an invitation to send the customer the same estimate again. afterSent keeps the id for send's answer.
  Nothing else changes: every other timer and page watcher is governed exactly as before.
Idempotent: each anchor once; "already patched" on a re-run.   Usage: python3 tools/patch_WKSTALE2.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
M1 = "/* WKSTALE2: an iframe (html2canvas's copy of the page) is never a notice */"
M2 = "/* WKSTALE2: a poller waiting for a document to load runs on the browser's own timer */"
M3 = "/* WKSTALE2: the PDF library's own promise scheduler is not coalesced */"
M4 = "/* WKSTALE2: html2pdf gets an in-flow page (a fixed holder drew 816 x 0 = one blank page) */"
M5 = "/* WKSTALE2: html2pdf gets an in-flow page (the simple design) */"
M6 = "/* WKSTALE2: send's answer reads the job-file id afterSent kept (it was a ReferenceError after the e-mail went) */"
MS = [M1, M2, M3, M4, M5, M6]
if any(m in src for m in MS):
    assert all(src.count(m) == 1 for m in MS), ('marker counts', [src.count(m) for m in MS])
    print('already patched'); sys.exit(0)
A1 = """        if(el.style && el.style.position==='fixed' && el.tagName!=='BUTTON'
           && !/Ov$|Overlay|Modal|Dialog/.test(el.id||'')"""
assert src.count(A1) == 1, ('notice-sweep anchor', src.count(A1))
src = src.replace(A1, """        if(el.style && el.style.position==='fixed' && el.tagName!=='BUTTON' && el.tagName!=='IFRAME' """ + M1 + """
           && !/Ov$|Overlay|Modal|Dialog/.test(el.id||'')""")
A2 = """  var src=''; try{ src=fn.toString(); }catch(e){}

  // Data-critical work keeps its own pace: syncing, saving, backups, recovery.
  var critical=/sync|Sync|push|Push|pull|Pull|backup|Backup|snapshot|save|Save|recover|Recover|flush|Flush/.test(src);"""
assert src.count(A2) == 1, ('slow-down anchor', src.count(A2))
src = src.replace(A2, """  var src=''; try{ src=fn.toString(); }catch(e){}
  """ + M2 + """
  if(ms>0 && ms<1000 && /childNodes/.test(src) && /["']complete["']\\s*===|readyState\\s*===\\s*["']complete["']/.test(src) && /clearInterval/.test(src)){
    var nat = window.__GC_NATIVE_SETINTERVAL__ || _origSetInterval; return nat.apply(window, arguments);
  }

  // Data-critical work keeps its own pace: syncing, saving, backups, recovery.
  var critical=/sync|Sync|push|Push|pull|Pull|backup|Backup|snapshot|save|Save|recover|Recover|flush|Flush/.test(src);""")
A3 = """  function Governed(cb){
    var self = this;"""
assert src.count(A3) == 1, ('observer-governor anchor', src.count(A3))
src = src.replace(A3, """  var Bare = (Native.prototype && typeof Native.prototype.constructor === 'function' && Native.prototype.constructor !== Object) ? Native.prototype.constructor : Native;
  function Governed(cb){
    """ + M3 + """
    var cs = document.currentScript; if (cs && /html2pdf|html2canvas|jspdf/i.test(cs.src || '')) return new Bare(cb);
    var self = this;""")
A4 = """    var holder = D.createElement('div'); holder.className = 'gcp5'; holder.setAttribute('aria-hidden', 'true');
    holder.style.cssText = 'position:fixed;left:-99999px;top:0;width:8.5in;background:#fff';
    holder.innerHTML = '<style>' + scopeCss(css, '.gcp5') + '</style>' + body;
    D.body.appendChild(holder);
    return W.html2pdf().set({ margin: 0, image: { type: 'jpeg', quality: 0.9 }, html2canvas: { scale: 1.5, useCORS: true, backgroundColor: null }, pagebreak: { mode: ['css'] }, jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' } })
      .from(holder).toPdf().get('pdf').then(function(pdf){ holder.remove(); return pdf.output('blob'); }, function(err){ holder.remove(); warn(err); return null; });"""
assert src.count(A4) == 1, ('viaFrame anchor', src.count(A4))
src = src.replace(A4, """    """ + M4 + """
    var box = D.createElement('div'); box.setAttribute('aria-hidden', 'true'); box.setAttribute('data-gc-keep', '1'); box.style.cssText = 'position:fixed;left:-99999px;top:0;width:8.5in';
    var holder = D.createElement('div'); holder.className = 'gcp5';
    holder.style.cssText = 'width:8.5in;background:#fff';
    holder.innerHTML = '<style>' + scopeCss(css, '.gcp5') + '</style>' + body;
    box.appendChild(holder); D.body.appendChild(box);
    return W.html2pdf().set({ margin: 0, image: { type: 'jpeg', quality: 0.9 }, html2canvas: { scale: 1.5, useCORS: true, backgroundColor: null }, pagebreak: { mode: ['css'] }, jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' } })
      .from(holder).toPdf().get('pdf').then(function(pdf){ box.remove(); return pdf.output('blob'); }, function(err){ box.remove(); warn(err); return null; });""")
A5 = """    var holder = D.createElement('div'); holder.style.cssText = 'position:fixed;left:-99999px;top:0;width:816px;background:#fff'; holder.className = 'gc-pdfh'; holder.innerHTML = W._gcPdfHolderHtml(html, '.gc-pdfh'); D.body.appendChild(holder);   /* patch DESKFRAME */
    return W.html2pdf().set({ margin: 0, image: { type: 'jpeg', quality: 0.92 }, html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' }, jsPDF: { unit: 'pt', format: 'letter', orientation: 'portrait' } })
      .from(holder).toPdf().get('pdf').then(function(pdf){ holder.remove(); return pdf.output('blob'); }, function(){ holder.remove(); return null; });"""
assert src.count(A5) == 1, ('viaHtml2pdf anchor', src.count(A5))
src = src.replace(A5, """    var box = D.createElement('div'); box.setAttribute('aria-hidden', 'true'); box.setAttribute('data-gc-keep', '1'); box.style.cssText = 'position:fixed;left:-99999px;top:0;width:816px';   """ + M5 + """
    var holder = D.createElement('div'); holder.style.cssText = 'width:816px;background:#fff'; holder.className = 'gc-pdfh'; holder.innerHTML = W._gcPdfHolderHtml(html, '.gc-pdfh'); box.appendChild(holder); D.body.appendChild(box);   /* patch DESKFRAME */
    return W.html2pdf().set({ margin: 0, image: { type: 'jpeg', quality: 0.92 }, html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' }, jsPDF: { unit: 'pt', format: 'letter', orientation: 'portrait' } })
      .from(holder).toPdf().get('pdf').then(function(pdf){ box.remove(); return pdf.output('blob'); }, function(){ box.remove(); return null; });""")
A6 = "docId: docId, portal: pr };"
assert src.count(A6) == 1, ('send answer anchor', src.count(A6))
src = src.replace(A6, "docId: s(S.lastDocId), portal: pr };   " + M6)
A7 = "  var docId = p ? fileDoc(e, p, row, true) : '';\n"
assert src.count(A7) == 1, ('afterSent anchor', src.count(A7))
src = src.replace(A7, "  var docId = p ? fileDoc(e, p, row, true) : ''; S.lastDocId = docId;\n")
assert all(src.count(m) == 1 for m in [M1, M2, M3, M4, M5, M6])
open(path, 'w', encoding='utf-8').write(src)
print('patched: html2pdf / html2canvas PDFs finish (load poller + promise scheduler not governed; the notice sweep leaves iframes alone) and the estimate PDFs are drawn from an in-flow page')
