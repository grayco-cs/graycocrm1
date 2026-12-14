/* jobloc-ui.js — patch JOBLOC (staff only): the job's site address check on the CRM job header, the job page and the
   🔧 Sub portal sheet. Rules: /jobloc-core.js (window.GCJobLoc, the same file as netlify/functions/_lib/jobloc.js).
     window._gcJobLoc.warn(job)        → { kind, other? } | null
     window._gcJobLoc.text(job)        → '' | "Add the job site address (✏️ Edit Project → Address) …" | "Site address matches <job> — correct?"
     window._gcJobLoc.rowHtml(job)     → a small amber line (HTML) for the plain-HTML pages, '' when nothing to say
   Nothing is saved or sent; it only reads the open job list (window._crm.projects). */
(function(W){
  if (W._gcJobLoc) return;
  function jobs(){ try { var c = W._crm || {}; return Array.isArray(c.projects) ? c.projects : []; } catch (e) { return []; } }
  function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(ch){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function warn(job){ var L = W.GCJobLoc; if (!L || !job) return null; try { return L.warnOf(job, jobs()); } catch (e) { return null; } }
  function text(job){ var L = W.GCJobLoc, w = warn(job); return w && L ? L.warnText(w) : ''; }
  function rowHtml(job){
    var t = text(job); if (!t) return '';
    return '<div class="gc-jobloc" data-jobloc="1" role="note" style="margin:4px 0;padding:4px 10px;border-radius:8px;background:#fef3c7;color:#92400e;font-weight:600;font-size:12.5px;line-height:1.35">⚠ ' + esc(t) + '</div>';
  }
  W._gcJobLoc = { warn: warn, text: text, rowHtml: rowHtml };
})(window);
