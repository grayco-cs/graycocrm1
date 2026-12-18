// patch PASCAL3D: the CRM's own sign-in (localStorage "gc_auth_v1" on this same site — the CRM keeps the token fresh) and the
// one server door, /.netlify/functions/pascal3d (staff + PM / APM / estimator / office / admin only; it decides, not this page).
export function session() {
  try {
    const j = JSON.parse(localStorage.getItem('gc_auth_v1') || 'null');
    if (j && j.access_token && j.email) return j;
  } catch (e) { /* ignore */ }
  return null;
}
export function sessionExpired(s) { return !!(s && s.expires_at && s.expires_at * 1000 < Date.now()); }

export async function api(op, body) {
  const s = session();
  if (!s) return { ok: false, status: 401, error: 'Sign in to the GrayCo CRM first.' };
  let r;
  try {
    r = await fetch('/.netlify/functions/pascal3d', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token }, body: JSON.stringify(Object.assign({ op }, body || {})) });
  } catch (e) { return { ok: false, status: 0, offline: true, error: 'No connection. Your work is kept on this screen and saved when the connection is back.' }; }
  let j = {}; try { j = await r.json(); } catch (e) { j = {}; }
  return Object.assign({ status: r.status }, j, { ok: r.ok && j.ok !== false });
}
