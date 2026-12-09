<script id="gc-patch-subauto">
/* __GC_PATCH_SUBAUTO__ — patch SUBAUTO (owner approved 12/9): the sub autopilot for expiring documents, the CRM side.
   The server (netlify/functions/_lib/subauto.js, sub-doc-expiry-scheduled.js) e-mails the SUB (30 / 14 / 3 / 0 days, weekly after);
   nothing here sends anything and nothing texts staff. Here:
     · Subs tab: "⚠ Expired papers" — every sub / supplier record whose insurance, workers' comp, license or W-9 date has passed (the
       office sees who to chase), with the last reminder the sub got;
     · a sub's record: "Expiry reminders sent: …" (the server's log, gc_kv gc_sub_doc_expiry — read only, every 10 minutes at most).
   window._gcSubAuto = { listHtml(subs), line(sub), expired(subs), load(force), state() } */
(function(W){
'use strict';
var D = W.document, KEY = 'gc_sub_doc_expiry', ST = { v: null, at: 0, busy: false };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function ymd(v){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? m[0] : ''; }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function md(d){ d = ymd(d); if (!d) return ''; try { return new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' }); } catch (e) { return d; } }
/* the same dated papers the server reads (_lib/care11.js PAPERS) */
var PAPERS = [
  { k: 'coi', l: 'insurance (COI)', exp: function(v){ return ymd(v.coiExp || v.insExp || v.insuranceExp || v.coiExpiration); } },
  { k: 'wc', l: 'workers’ comp', exp: function(v){ return v.wcExempt === true ? '' : ymd(v.wcExp || v.wcExpiration); } },
  { k: 'license', l: 'license', exp: function(v){ return ymd(v.licenseExp || v.licExpiration); } },
  { k: 'w9', l: 'W-9', exp: function(v){ return ymd(v.w9Exp || v.w9Expires || v.w9ExpDate || v.w9Expiration); } }
];
function label(k){ var p = PAPERS.filter(function(x){ return x.k === k; })[0]; return p ? p.l : k; }
function stepL(st){ return st === 'd30' ? '30 days before' : st === 'd14' ? '14 days before' : st === 'd3' ? '3 days before' : st === 'd0' ? 'on the day' : /^w\d+$/.test(s(st)) ? 'expired, week ' + s(st).slice(1) : s(st); }
function isTrade(v){ return !!(v && (v.isSub === true || /^sub|supplier|material/i.test(s(v.cat)) || /subcontract|supplier/i.test(s(v.type)))) && v.isCustomer !== true && v.deleted !== true && v.archived !== true && !s(v.mergedInto); }
function subsAll(L){ return arr(L).length ? arr(L) : arr(W._crm && W._crm.subs).concat(arr(W._crm && W._crm.vendors)); }
function expired(L){
  var t = today(), seen = {}, out = [];
  subsAll(L).forEach(function(v){
    if (!isTrade(v) || seen[s(v.id) || low(v.name)]) return; seen[s(v.id) || low(v.name)] = 1;
    var bad = PAPERS.map(function(p){ var e = p.exp(v); return e && e < t ? { k: p.k, l: p.l, exp: e } : null; }).filter(Boolean);
    if (bad.length) out.push({ id: s(v.id), name: s(v.company || v.name || v.contact) || '(no name)', bad: bad });
  });
  return out.sort(function(a, b){ return a.bad[0].exp.localeCompare(b.bad[0].exp); });
}
function logOf(id){ var v = ST.v && ST.v.log; return arr(v && v[s(id)]); }
function lastSent(id){ var l = logOf(id); return l.length ? l[l.length - 1] : null; }
function listHtml(L){
  load(false);
  var x = expired(L); if (!x.length) return '';
  return '<div data-subauto-list="1" style="border:1px solid #FCA5A5;background:#FFF5F5;border-radius:8px;padding:10px 12px;margin:8px 0 10px;font:13px Inter,Arial,sans-serif;color:#1f2937">'
    + '<div style="font-weight:700;color:#991B1B;margin-bottom:6px">⚠ Expired papers — ' + x.length + ' sub' + (x.length === 1 ? '' : 's') + '</div>'
    + '<div style="font-size:12px;color:#6b7280;margin-bottom:6px">The sub is e-mailed by itself (once a week while it stays expired) with a link to upload the new one on the bid portal. A sub with an expired COI on an active job puts a To-Do on its PM and the office.</div>'
    + x.map(function(r){ var ls = lastSent(r.id);
      return '<div data-subauto-row="' + esc(r.id) + '" style="display:flex;flex-wrap:wrap;gap:4px 10px;padding:4px 0;border-top:1px solid #FEE2E2"><b style="min-width:180px">' + esc(r.name) + '</b><span>'
        + r.bad.map(function(b){ return esc(b.l) + ' expired ' + esc(md(b.exp)); }).join(' · ') + '</span><span style="color:#6b7280">' + (ls ? 'last reminder ' + esc(md(ls.at)) : 'no reminder sent yet') + '</span></div>'; }).join('')
    + '</div>';
}
function line(v){
  load(false);
  if (!v) return '';
  var l = logOf(v.id), t = today(), soon = PAPERS.some(function(p){ var e = p.exp(v); if (!e) return false; var d = Math.round((Date.parse(e + 'T12:00:00Z') - Date.parse(t + 'T12:00:00Z')) / 864e5); return d <= 30; });
  if (!l.length && !soon) return '';
  return '<div data-subauto-line="' + esc(v.id) + '" style="font:12px Inter,Arial,sans-serif;color:#374151;margin:6px 0;padding:6px 10px;border:1px solid #E5E7EB;border-radius:6px;background:#fff">'
    + '<b>Expiry reminders sent:</b> ' + (l.length ? l.slice(-6).reverse().map(function(x){ return esc(md(x.at)) + ' (' + arr(x.papers).map(function(p){ return esc(label(p.paper) + ', ' + stepL(p.step)); }).join('; ') + ')'; }).join(' · ') : 'none yet') + '</div>';
}
function repaint(){
  try {
    arr(D.querySelectorAll('[data-subauto-host="line"]')).forEach(function(h){ var id = h.getAttribute('data-sub-id'), v = subsAll().filter(function(x){ return x && s(x.id) === id; })[0]; var html = line(v); if (h.__h !== html) { h.__h = html; h.innerHTML = html; } });
    arr(D.querySelectorAll('[data-subauto-row]')).forEach(function(r){ var ls = lastSent(r.getAttribute('data-subauto-row')), sp = r.lastElementChild; if (sp) sp.textContent = ls ? 'last reminder ' + md(ls.at) : 'no reminder sent yet'; });
  } catch (e) {}
}
function creds(){ var u = '', k = ''; try { u = localStorage.getItem('grayco_sb_url') || ''; k = localStorage.getItem('grayco_sb_key') || ''; } catch (e) {} return { u: u || 'https://ieeonhpfahmwwecizdut.supabase.co', k: k || s(W._GC_SB_KEY) }; }
function load(force){
  if (ST.busy || (!force && ST.at && Date.now() - ST.at < 600000)) return;
  var c = creds(); if (!c.k || typeof W.fetch !== 'function') return;
  ST.busy = true; ST.at = Date.now();
  Promise.resolve().then(function(){ return W.fetch(c.u + '/rest/v1/gc_kv?key=eq.' + KEY + '&select=value', { headers: { apikey: c.k, Authorization: 'Bearer ' + c.k }, cache: 'no-store' }); })
    .then(function(r){ return r && r.ok ? r.json() : null; })
    .then(function(rows){ ST.busy = false; if (!Array.isArray(rows)) return; var v = rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } ST.v = v && typeof v === 'object' ? v : {}; repaint(); },
      function(){ ST.busy = false; });
}
W._gcSubAuto = { listHtml: listHtml, line: line, expired: expired, load: function(f){ load(f !== false); }, state: function(){ return ST.v; }, _set: function(v){ ST.v = v; ST.at = Date.now(); repaint(); } };
try { console.log('[GC] patch SUBAUTO: sub document expiry — Subs → ⚠ Expired papers, "Expiry reminders sent" on the sub record — _gcSubAuto'); } catch (e) {}
})(window);
</script>
