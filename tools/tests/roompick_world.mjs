// roompick_world.mjs — made-up plans for the "customer picks colors" tests: a kitchen with an island and a bath, as PlanBuilder draws them.
import path from 'path'; import { pathToFileURL } from 'url';
export async function make(build) {
  const imp = f => import(pathToFileURL(path.join(build, f)).href), M = await imp('planbuilder/js/model.js'), A = await imp('planbuilder/js/roomauto.js'), TH = await imp('planbuilder/js/roomthemes.js'), R = await imp('planbuilder/js/room-core.js'), CH = await imp('planbuilder/js/roomchoices.js'), { DEFAULT_CATALOG: CAT } = await imp('planbuilder/js/catalog.js');
  const SECRET = 'ZZSECRET';
  function house(id, pid) {
    const P = M.newProject(SECRET + ' plan', 'kitchenbath'), L = P.levels[0]; P.id = id; P.client = SECRET; P.notes = SECRET; P.crmJob = { pid, name: SECRET }; P.extraLines = [{ id: 'x', name: SECRET, qty: 4, price: 777 }];
    const add = (x, y, w, d, name) => { const q = M.rectPts(x, y, w + 0.375, d + 0.375), r = M.addRoom(L, q, { name: SECRET + name }); M.wallsForRoom(L, q, P.settings, false); return r; }; const K = add(0, 0, 16, 14, 'k'), B = add(0, 20, 11, 9, 'b');
    for (const [r, space, th] of [[K, 'kitchen', 'k-classic-shaker-and-subway'], [B, 'bath', 'b-modern-farmhouse']]) { const o = A.designRoom(P, L, r, CAT, { space }).options[0]; A.put(P, L, r, CAT, o); TH.applyTheme(P, L, TH.THEMES.find(t => t.id === th), CAT, { room: r }); }
    L.items.forEach(i => { i.label = SECRET; i.note = SECRET; }); L.runs.forEach(r => { r.note = SECRET; r.look.secret = SECRET + ' x'; }); return { P, K: K.id, B: B.id };
  }
  return { M, A, TH, R, CH, CAT, SECRET, house };
}
