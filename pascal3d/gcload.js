/* patch GCLOAD: the GrayCo loading logo stays until the 3D editor (or its sign-in / message) is there */
(function () {
  var c = document.getElementById('gcload'), r = document.getElementById('root'); if (!c || !r) return;
  var wait = function () { var t = (r.textContent || '').trim(); return !t || /Loading the 3D editor|Opening the 3D model/.test(t); };
  var see = function () { c.style.display = wait() ? 'grid' : 'none'; };
  new MutationObserver(see).observe(r, { childList: true, subtree: true, characterData: true }); see();
  setTimeout(function () { c.remove(); }, 60000);
})();
