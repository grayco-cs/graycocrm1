/* GrayCo website — the holidays that do not have their own version yet (Memorial Day, 4th of July, Labor Day, Halloween,
   Veterans Day, Thanksgiving, Christmas): exactly what they showed before — a mark by the logo and in the banner, and one
   gentle pass of falling symbols per visit. Each of them gets its own drawn version in its own file; then it leaves here. */
(function(w, d){
  'use strict';
  var G = w.GCHoliday; if (!G || !G.day) return;
  var k = G.active();
  var LOOK = {
    christmas:    { fall: '❄', n: 14, badge: '🎄' },
    july4:        { fall: '★', n: 12, badge: '🇺🇸', colors: ['#b22234', '#0a3161', '#93c5fd'] },
    halloween:    { fall: '🦇', n: 8, badge: '🎃' },
    thanksgiving: { fall: '🍂', n: 12, badge: '🦃' },
    memorial:     { badge: '🇺🇸' }, labor: { badge: '🇺🇸' }, veterans: { badge: '🇺🇸' }
  };
  var L = LOOK[k]; if (!L) return;
  function fall(){
    if (!L.fall || !d.body) return;
    var box = d.createElement('div'); box.id = 'gcFall'; box.className = 'gc-hd'; box.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < L.n; i++) {
      var s = d.createElement('span'); s.textContent = L.fall;
      s.style.left = Math.round(Math.random() * 98) + 'vw'; s.style.fontSize = (12 + Math.round(Math.random() * 14)) + 'px';
      s.style.animationDuration = (6 + Math.random() * 6).toFixed(1) + 's'; s.style.animationDelay = (Math.random() * 4).toFixed(1) + 's';
      s.style.color = L.colors ? L.colors[i % L.colors.length] : (k === 'christmas' ? '#e0f2fe' : '');
      if (k === 'christmas') s.style.textShadow = '0 0 2px rgba(20,83,45,.6)';
      box.appendChild(s);
    }
    d.body.appendChild(box);
    setTimeout(function(){ if (box.parentNode) box.parentNode.removeChild(box); }, 16000);   /* one gentle pass, then gone */
    return null;
  }
  G.day(k, {
    css: '#gcHoliday::before{content:"' + L.badge + ' "}' +
      'header .brand::after,header.top a[aria-label]::after{content:"' + L.badge + '";display:inline-block;margin-left:6px;font-size:22px;vertical-align:middle;line-height:1}' +
      '#gcFall{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:2147483000}' +
      '#gcFall span{position:absolute;top:-40px;animation:gcFall linear forwards;opacity:.9;will-change:transform}' +
      '@keyframes gcFall{to{transform:translateY(110vh) rotate(260deg)}}',
    opening: fall
  });
})(window, document);
