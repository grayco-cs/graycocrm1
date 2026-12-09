/* gc-address.js — GrayCo's company address with its scheduled move (patch ADDR2, dated by patch ADDRDATE).
   Owner (12/9): "we do not move until the END OF JANUARY 2027". Until the move day every page shows 4007 Broadway Rd;
   from the move day on (a Central-time day, default 2027-02-01) 5792 Ferguson Rd — by itself, no deploy needed.
   ONE setting (gc_kv "gc_company_address" = { current, next, switchOn, v: 2, sig }) — only the Owner changes it, in
   ⚙ Admin → 🏢 Company address (it is saved through /.netlify/functions/company-address, which signs it). A setting
   without the server's signature (an older save, a hand edit) is ignored: the defaults below apply.
   The server has the same rule (netlify/functions/_lib/brand.js companyAddress()); the CRM page inlines this file.
     window._gcCompanyAddress(when?)   → "4007 Broadway Rd, Bartlett, TN 38135" (before the move day)
     window._gcCompanyStreet(when?)    → "4007 Broadway Rd"
     window._gcCompanyAddress.cityLine(when?) → "Bartlett, TN 38135"
     window._gcCompanyAddress.rewrite(text, when?) → text with any GrayCo office address replaced by the one of that day
     window._gcCompanyAddress.config() → { current, next, switchOn, v }
   Static pages: <span data-gc-addr>…</span> / <span data-gc-street>…</span> are filled in. */
(function(){
  if (window._gcCompanyAddress) return;
  var DEF = { current: '4007 Broadway Rd, Bartlett, TN 38135', next: '5792 Ferguson Rd, Bartlett, TN 38134', switchOn: '2027-02-01' };   /* patch ADDRDATE */
  var LK = 'gc_company_address_ok';   /* patch ADDRDATE: only the server's checked answer is kept here (the raw gc_kv copy is never trusted) */
  /* every way GrayCo's office has been written (old and new): "4007 Broadway Rd, Bartlett, TN 38135", "5792 Ferguson Road, Bartlett TN 38134" … */
  var ANY = /\b(?:40(?:07|14)\s+Broadway|579[26]\s+Ferguson)\s+R(?:oa)?d\b\.?,?\s+Bartlett,?\s+TN\s+3813[45]\b/g;
  function s(v){ return v == null ? '' : String(v).trim(); }
  function merge(v){
    var c = { current: DEF.current, next: DEF.next, switchOn: DEF.switchOn, v: 2 };
    if (v && typeof v === 'object' && +v.v >= 2) {
      if (s(v.current)) c.current = s(v.current);
      if (s(v.next)) c.next = s(v.next);
      if (/^\d{4}-\d{2}-\d{2}$/.test(s(v.switchOn))) c.switchOn = s(v.switchOn); else if (v.switchOn === '') c.switchOn = '';
    }
    return c;
  }
  function stored(){ try { return JSON.parse(localStorage.getItem(LK) || 'null'); } catch (e) { return null; } }
  function cfg(){ return merge(stored()); }
  function centralDay(d){
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); }
    catch (e) { return new Date(d.getTime() - 6 * 3600e3).toISOString().slice(0, 10); }
  }
  function addr(when){
    var c = cfg(); if (!c.next || !c.switchOn) return c.current;
    var d = when ? new Date(when) : new Date(); if (isNaN(d.getTime())) d = new Date();
    return centralDay(d) >= c.switchOn ? c.next : c.current;
  }
  function street(when){ return addr(when).split(',')[0].trim(); }
  function cityLine(when){ return addr(when).split(',').slice(1).join(',').trim(); }
  function rewrite(t, when){ if (typeof t !== 'string' || !ANY.test(t)) { ANY.lastIndex = 0; return t; } ANY.lastIndex = 0; var a = addr(when); return t.replace(ANY, a); }
  function fill(){
    try {
      var a = addr(), st = street();
      document.querySelectorAll('[data-gc-addr]').forEach(function(e){ if (e.textContent !== a) e.textContent = a; });
      document.querySelectorAll('[data-gc-street]').forEach(function(e){ if (e.textContent !== st) e.textContent = st; });
    } catch (e) {}
  }
  addr.config = cfg; addr.defaults = DEF; addr.street = street; addr.cityLine = cityLine; addr.rewrite = rewrite; addr.fill = fill; addr.centralDay = centralDay; addr.merge = merge;
  /* set(v): the server's answer (mkt-public ?company=1 / company-address) — it already checked the Owner's signature */
  addr.set = function(v){ var c = merge(v); try { localStorage.setItem(LK, JSON.stringify(c)); } catch (e) {} fill(); return c; };
  window._gcCompanyAddress = addr; window._gcCompanyStreet = street;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fill); else fill();
  /* the saved setting, through the CRM's public door (the CRM page asks in ⚙ Admin → 🏢 Company address instead) */
  if (window.__GC_ADDR_NO_FETCH__ || !window.fetch || !/^https?:$/.test(location.protocol)) return;
  try { setInterval(fill, 10 * 60e3); } catch (e) {}   /* a public page left open overnight switches at the move */
  try {
    fetch('/.netlify/functions/mkt-public?company=1', { cache: 'no-store' }).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){
      if (j && j.ok && j.config) { addr.set(j.config); }
    }).catch(function(){});
  } catch (e) {}
})();
