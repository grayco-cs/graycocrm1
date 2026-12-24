// roomchoiceui.js — patch ROOMDESIGN: "Use these choices" (owner 12/24: "they can pick their colors and designs based off the 3d rendering"). The job's 🧊 3D
// design sheet opens the plan with ?choice=<id>: what the customer sent goes on the plan as a new look, first in the list; ours stays as its own look.
// Their own colors, pictures and products (roomchoices.js) are kept with the plan (P.own) and are "price needed". One undo takes it all back.
import * as R from './room-core.js';
import * as C from './roomchoices.js';
import { OWN } from './tilelook.js';

const arr = v => Array.isArray(v) ? v : [];
export function installRoomChoices(app, U) {
  const api = () => { const look = w => { try { return w && w !== window && w._gcDesign3D && w._gcDesign3D.pages && w._gcDesign3D.pages.choices ? w._gcDesign3D.pages : null; } catch (e) { return null; } }; return look(window.parent) || look(window.opener) || null; };
  const pic = async (w, blob) => { if (!blob || OWN.has(w.id)) return; const u = URL.createObjectURL(blob); await new Promise(res => { const i = new Image(); i.onload = () => { try { C.ownPicture(w.id, i); } catch (e) { /* no picture: its color stays */ } res(); }; i.onerror = res; i.src = u; }); URL.revokeObjectURL(u); };
  const pics = async (own, A) => { for (const w of arr(own)) if (w.kind === 'photo' && w.ref && !OWN.has(w.id) && A) { try { await pic(w, await A.file(w.ref)); } catch (e) { /* no signal: its color stays */ } } arr(own).forEach(w => { if (OWN.has(w.id)) w.pic = 1; }); };
  /* a plan with the customer's own picks: they are in this browser's list before anything is drawn or counted, and the pictures come after */
  const open0 = app.open.bind(app); app.open = function (p, isNew) { if (p && arr(p.own).length) C.addOwn(app.catalog, p.own); const r = open0(p, isNew), P = app.project, W = arr(P.own).filter(w => w.kind === 'photo' && !OWN.has(w.id)); if (W.length) pics(W, api()).then(() => { if (app.project !== P || !W.some(w => OWN.has(w.id))) return; C.addOwn(app.catalog, P.own); if (app.view3d && app.view3d.visible) app.view3d.rebuild(); }); return r; };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /* sent: { id, v, name, rooms, own, allow } → the plan. Returns the rooms that changed */
  U.useChoice = (sent, find) => {
    const P = app.project, ours = R.takeLook(P); P.own = arr(P.own).filter(w => !arr(sent.own).some(x => x.id === w.id)).concat(arr(sent.own)); if (!P.own.length) delete P.own;
    C.applyAll(P, app.catalog, sent, { allow: sent.allow, find }); const now = R.takeLook(P); if (same(now, ours)) { return 0; }
    let K = arr(P.looks).filter(k => !k.cust); if (!K.some(k => same(k.L, ours)) && !arr(P.looks).some(k => k.cust && same(k.L, ours))) K = [{ id: R.rid('lk'), name: K.length ? 'Ours, ' + new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Our look', L: ours }, ...K];
    P.looks = [{ id: R.rid('lk'), name: 'Customer’s choices', cust: sent.id, L: now }, ...K]; U.lookOn = 0; U.lookLast = 0; app.commit('Customer’s choices are on the plan'); return Object.keys(sent.rooms || {}).length;
  };
  /* from the job's sheet: ?choice=<id> */
  app.useCustomerChoice = async (planId, pid, id) => {
    const A = api(); if (!A) { app.toast('Open this from the job’s 3D design in the CRM, so the choices can be read.', 7000); return false; }
    const G = await A.choices(pid, planId), q = G && arr(G.sent).find(x => x.id === id); if (!q) { app.toast('The customer’s choices could not be read. Close this tab and try again.', 7000); return false; }
    await pics(q.own, A); const n = U.useChoice(q, U.styles ? U.styles.get : null); if (app.view === 'plan' || app.view === 'estimate') await app.setView('split'); app.select(null); app.toast(n ? 'The customer’s choices are on the plan. Your own look is kept in the list. Undo takes it back.' : 'These choices are on the plan already.', 7000);
    A.used(pid, id); return true;
  };
}
