// Feature switches. One place to turn a whole part of PlanBuilder off while it is not ready.
//   mitigation: water / fire damage jobs (restoration): the job types and templates, damage marking, the drying log,
//   moisture map, equipment, the 💧 Drying & repairs customer view, "Show damage" in 3D and the claim fields.
//   Owner 12/7: hidden until it is good. The code stays; nothing is deleted. A tester (or the owner, to try it) can turn
//   it on in one browser with localStorage pb.feature.mitigation = '1'.
export const FEATURES = { mitigation: false };
try { if (localStorage.getItem('pb.feature.mitigation') === '1') FEATURES.mitigation = true; } catch (e) { /* storage blocked */ }
