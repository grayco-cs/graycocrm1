(async function () {
  const q = new URLSearchParams(location.search), bare = q.get('bare') === '1';
  if (bare) document.getElementById('gcds').classList.add('is-designing'); // tools: the room only, no page chrome
  const ok = await Engine.init(document.getElementById('gl'));
  window.__gc = { Engine, Cat, Mat, STYLES, PARTS, FIN, UI, Photo, PhotoCore, ok };
  if (bare) { document.querySelectorAll('.gcds > *:not(main), .gcds main > *:not(.studio), .studio .hud, .studio .hint, .studio .mark').forEach((n) => { n.style.display = 'none'; }); document.getElementById('studio').style.cssText = 'position:fixed;inset:0;height:auto';
    if (!ok) return; const space = q.get('space') || 'kitchen', sel = Cat.styleSel(space, q.get('style') || 'scandi'); sel._space = space; if (q.get('shape')) sel.layout.shape = q.get('shape'); Engine.setEve(parseFloat(q.get('eve') || '0')); Engine.resize(); Engine.show(space, sel); }
  else { UI.init(ok); Photo.init(); if (ok && q.get('eve')) { Engine.setEve(parseFloat(q.get('eve'))); document.getElementById('eve').value = String(parseFloat(q.get('eve')) * 100); } }
  if (ok) { await Engine.ready(); Engine.invalidate(); }
  window.__gc.done = true;
})();
