#!/usr/bin/env python3
"""patch BIDBOOT (owner 12/15): if the bid site's app file fails to load on a sub's phone (a bad signal, a deploy
in progress), the page quietly reloads itself once, fresh, instead of staying blank. Once per 10 minutes per tab."""
import pathlib, sys
p = pathlib.Path(__file__).resolve().parent.parent / 'subportal' / 'index.html'
s = p.read_text()
TAG = '<!-- patch BIDBOOT'
if TAG in s:
    print('BIDBOOT: already patched'); sys.exit(0)
anchor = '<script type="module" crossorigin src="./assets/index-'
i = s.find(anchor)
if i < 0:
    print('BIDBOOT: anchor not found'); sys.exit(1)
js = ('<script>' + TAG.replace('<!-- ', '/* ') + ': the app file did not load -> reload once, fresh */'
      '(function(){addEventListener("error",function(e){var t=e.target;if(!t||t.tagName!=="SCRIPT")return;'
      'var src=String(t.getAttribute("src")||"");if(!/\\/assets\\/index-/.test(src))return;'
      'try{var k="gcBidBoot",n=Date.now(),l=+sessionStorage.getItem(k)||0;if(n-l<600000)return;sessionStorage.setItem(k,String(n));}catch(x){return;}'
      'var u=new URL(location.href);u.searchParams.set("r",String(Date.now()));setTimeout(function(){location.replace(u.toString());},1500);},true);})();'
      '</script>' + TAG + ': reload once if the app file did not load -->\n    ')
s = s[:i] + js + s[i:]
p.write_text(s); print('BIDBOOT: patched')
