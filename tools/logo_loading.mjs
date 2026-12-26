/* The GrayCo loading logo: the roof draws itself, then GRAYCO, without "Construction Services" (owner 12/25).
   One small piece of page with its own movement, traced from img/grayco-logo-white.png, so every loading screen shows the same thing.
   Only whole layers slide and fade (each roof line is uncovered from left to right, each letter rises), so the graphics chip moves it
   and it keeps running while the page itself is too busy to draw.
   node tools/logo_loading.mjs          writes tools/logo_loading_white.html and tools/logo_loading_dark.html (tools/patch_GCLOAD.py puts them in)
   People who asked their phone for less movement see the still logo. */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const W = 10.6;
const ROOF = [['a', 'M82.5 158.5 317 8 550 158.5'], ['b', 'M163.2 105V38.6H205.6V74'], ['c', 'M368.5 41 416 10.8 637 155.5']];
const LET = ['M100.4 199.5V199A20.7 20.7 0 0 0 79.7 178.3H28.2A20.7 20.7 0 0 0 7.5 199V233.4A20.7 20.7 0 0 0 28.2 254.1H79.7A20.7 20.7 0 0 0 100.4 233.4V220.3H54',
  'M132.4 259.6V178.3H209.5A16 16 0 0 1 225.5 194.3V205.7A16 16 0 0 1 209.5 221.7H132.4M209.5 221.7A16 16 0 0 1 225.5 237.7V259.6',
  'M244.4 265.6 308.8 168M361.4 265.6 296.6 168M271 234.2H334',
  'M369 167.4 424.6 214 480 167.4M424.6 212V259.6',
  'M591 199.5V199A20.7 20.7 0 0 0 570.3 178.3H518.5A20.7 20.7 0 0 0 497.8 199V233.4A20.7 20.7 0 0 0 518.5 254.1H570.3A20.7 20.7 0 0 0 591 233.4V232.4',
  'M666 178.3H640.4A20.7 20.7 0 0 0 619.7 199V233.4A20.7 20.7 0 0 0 640.4 254.1H691.9A20.7 20.7 0 0 0 712.6 233.4V199A20.7 20.7 0 0 0 691.9 178.3H666'];
const svg = (d, c, cap) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -2 728 266" fill="none" stroke="${c}" stroke-width="${W}"${cap ? ' stroke-linecap="round" stroke-linejoin="round"' : ''}><path d="${d}"/></svg>`;
export function logo(color) {
  const roof = ROOF.map(([, d], i) => `<i class="gclr" style="animation-delay:${[0, 0.25, 0.18][i]}s"><b style="animation-delay:${[0, 0.25, 0.18][i]}s">${svg(d, color, true)}</b></i>`).join('');
  const let_ = LET.map((d, i) => `<i class="gcll" style="animation-delay:${(0.2 + i * 0.06).toFixed(2)}s">${svg(d, color)}</i>`).join('');
  return `<div class="gclogo" role="img" aria-label="GrayCo"><style>.gclogo{position:relative;width:100%;aspect-ratio:728/266}.gclogo i,.gclogo b{position:absolute;inset:0;display:block;margin:0;font-style:normal}.gclogo svg{position:absolute;inset:0;width:100%;height:100%;display:block}.gclogo .gclr{overflow:hidden;animation:gclr 3s cubic-bezier(.6,.05,.25,1) infinite both;will-change:transform,opacity}.gclogo .gclr b{animation:gclb 3s cubic-bezier(.6,.05,.25,1) infinite both;will-change:transform}.gclogo .gcll{clip-path:inset(0 0 1.7% 0);animation:gcll 3s ease-out infinite both;will-change:transform,opacity}@keyframes gclr{0%{transform:translateX(-100%);opacity:1}22%,78%{transform:none;opacity:1}88%,100%{transform:none;opacity:0}}@keyframes gclb{0%{transform:translateX(100%)}22%,100%{transform:none}}@keyframes gcll{0%{opacity:0;transform:translateY(7%)}12%,70%{opacity:1;transform:none}80%,100%{opacity:0;transform:none}}@media(prefers-reduced-motion:reduce){.gclogo .gclr,.gclogo .gclr b,.gclogo .gcll{animation:none}}</style>${roof}${let_}</div>\n`;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  for (const [n, c] of [['white', '#fff'], ['dark', '#23272e']]) { const s = logo(c); fs.writeFileSync(path.join(dir, `logo_loading_${n}.html`), s); console.log(`tools/logo_loading_${n}.html`, s.length, 'bytes'); }
}
