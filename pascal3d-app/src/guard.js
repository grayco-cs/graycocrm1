// patch PASCAL3D: local only. The page may talk to our own site and to the CRM's Supabase project — nothing else (no Pascal account,
// hosted MCP, Architect / AI runs, credits, telemetry, CDNs or remote furniture). This runs before anything else is loaded; the
// page's Content-Security-Policy (index.html + netlify.toml) enforces the same list in the browser itself.
export const SUPABASE = 'https://ieeonhpfahmwwecizdut.supabase.co';
const blocked = (window.__p3dBlocked = window.__p3dBlocked || []);

export function allowedUrl(u) {
  try {
    const x = new URL(String(u && u.url ? u.url : u), location.href);
    if (x.protocol === 'data:' || x.protocol === 'blob:') return true;
    return x.origin === location.origin || x.origin === SUPABASE;
  } catch (e) { return false; }
}
function refuse(kind, u) {
  let host = ''; try { host = new URL(String(u && u.url ? u.url : u), location.href).host; } catch (e) { host = String(u).slice(0, 80); }
  blocked.push({ kind, host, at: Date.now() });
  try { console.warn('[pascal3d] blocked a ' + kind + ' to ' + host + ' (this page only talks to GrayCo)'); } catch (e) { /* ignore */ }
}

const F = window.fetch && window.fetch.bind(window);
if (F) window.fetch = function (input, init) {
  if (!allowedUrl(input)) { refuse('fetch', input); return Promise.reject(new TypeError('blocked: this page only talks to GrayCo')); }
  return F(input, init);
};
const XO = XMLHttpRequest.prototype.open;
XMLHttpRequest.prototype.open = function (method, url) {
  if (!allowedUrl(url)) { refuse('xhr', url); throw new TypeError('blocked: this page only talks to GrayCo'); }
  return XO.apply(this, arguments);
};
if (navigator.sendBeacon) { const SB = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = function (url, data) { if (!allowedUrl(url)) { refuse('beacon', url); return false; } return SB(url, data); }; }
['WebSocket', 'EventSource'].forEach(function (k) {
  const C = window[k]; if (!C) return;
  const W = function (url, a) { if (!allowedUrl(String(url).replace(/^ws/, 'http'))) { refuse(k, url); throw new TypeError('blocked: this page only talks to GrayCo'); } return a === undefined ? new C(url) : new C(url, a); };
  W.prototype = C.prototype; Object.keys(C).forEach(function (s) { try { W[s] = C[s]; } catch (e) { /* ignore */ } });
  window[k] = W;
});
/* a link Pascal shows to its own website opens nothing from here */
const WO = window.open && window.open.bind(window);
window.open = function (url) { if (url && !allowedUrl(url)) { refuse('window', url); return null; } return WO ? WO.apply(window, arguments) : null; };
