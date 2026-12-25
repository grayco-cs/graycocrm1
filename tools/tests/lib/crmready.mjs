// The CRM is really open: the person is known, no sign-in screen is up, and it stayed so for 6 s. On a slow computer the first sign-in loads the page once more
// ("Opening the CRM as …", patch SIGNIN) after the people list came down; a test that starts before that loses its page.
export async function crmReady(A, ms = 150000){
  const t0 = Date.now(); let since = 0, loads = 0, alive = false;
  while (Date.now() - t0 < ms) {
    let r = null; try { r = await A.ev(() => { const was = !!window.__crmReady; window.__crmReady = 1; const e = document.querySelector('input[type=email][placeholder="you@grayco-cs.com"]'), late = document.getElementById('gc-signin-late'); return { was, open: !!window._gcMeNow && !(e && e.getClientRects().length) && !late && !!(window._crm && (window._crm.users || []).length) }; }); } catch (e) {}
    if (!r || !r.was) { if (r) loads++; since = 0; }
    if (r && r.open) { since = since || Date.now(); if (Date.now() - since > 6000) return loads; } else since = 0;
    await new Promise(x => setTimeout(x, 500));
  }
  return 0;
}
