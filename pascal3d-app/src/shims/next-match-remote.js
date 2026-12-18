// patch PASCAL3D: stand-in for Next's remote-image check — nothing remote is allowed on this page anyway
export function hasRemoteMatch() { return false; }
export function matchRemotePattern() { return false; }
