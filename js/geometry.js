/** Howrah Bridge geometry and the three-part analysis (dismembered at the pins). */
import { Truss } from "./core.js";


/* ===================================================================
   HOWRAH BRIDGE GEOMETRY  (verified figures)
   total length 705 m, main span 457 m between tower centres
   anchor arm 99 m, cantilever arm 143 m, suspended span 172 m
   towers 82 m above the monoliths, 39 pairs of hangers
   arms: verticals split at mid-height; suspended span: one diagonal per panel
   =================================================================== */
const G = {
  anchorArm: 99, cantArm: 143, susp: 172,
  dAnchorage: 9, dTower: 72, dTip: 21,
  nAnchor: 4, nCant: 6, nSusp: 7,
  get armLen() { return this.anchorArm + this.cantArm; },
  get total() { return 2 * this.armLen + this.susp; }        // 656 m modelled
};
/* real published foundation loads, reduced to one truss
   (30,000 t down at the main piers and 13,500 t uplift at the anchorages, in total;
    each pier/anchorage carries half, and each pier supports two main trusses) */
const REAL = { pierPerTruss: 30000 / 2 * 9.81 / 2, anchPerTruss: 13500 / 2 * 9.81 / 2 };

/* top-chord height above the lower chord, along one arm (x from the anchorage) */
function depthArm(x) {
  if (x <= G.anchorArm) {
    const t = x / G.anchorArm;
    return G.dAnchorage + (G.dTower - G.dAnchorage) * Math.pow(t, 1.6);
  }
  const t = (x - G.anchorArm) / G.cantArm;
  return G.dTower + (G.dTip - G.dTower) * Math.pow(t, 0.75);
}
function armStations() {
  const a = [], c = [];
  for (let i = 0; i <= G.nAnchor; i++) a.push(i * G.anchorArm / G.nAnchor);
  for (let i = 1; i <= G.nCant; i++) c.push(G.anchorArm + i * G.cantArm / G.nCant);
  return a.concat(c);                                  // tower at index G.nAnchor
}
function suspStations() {
  const s = []; for (let i = 0; i <= G.nSusp; i++) s.push(i * G.susp / G.nSusp); return s;
}
/* tributary length at station i, counting only the part inside [lo,hi] */
function tributary(xs, i, lo, hi) {
  let L = 0;
  if (i > 0) L += Math.max(0, Math.min(xs[i], hi) - Math.max((xs[i - 1] + xs[i]) / 2, lo));
  if (i < xs.length - 1) L += Math.max(0, Math.min((xs[i] + xs[i + 1]) / 2, hi) - Math.max(xs[i], lo));
  return L;
}

/* ---- arm truss: verticals split by a mid joint at stations 0..n-1, a full
       vertical at station n, and two diagonals from each mid joint M_i, one to
       T_i+1 and one to B_i+1. ---- */
function buildKArm(xs, depthFn) {
  const t = new Truss(), n = xs.length - 1, B = [], T = [], M = [];
  xs.forEach((x, i) => B.push(t.addJoint(x, 0, "B" + i)));
  xs.forEach((x, i) => T.push(t.addJoint(x, depthFn(x), "T" + i)));
  for (let i = 0; i < n; i++) M.push(t.addJoint(xs[i], depthFn(xs[i]) / 2, "M" + i));
  for (let i = 0; i < n; i++) { t.addMember(B[i], B[i + 1], "bottom chord"); t.addMember(T[i], T[i + 1], "top chord"); }
  for (let i = 0; i < n; i++) { t.addMember(B[i], M[i], "vertical"); t.addMember(M[i], T[i], "vertical"); }
  t.addMember(B[n], T[n], "end vertical");
  for (let i = 0; i < n; i++) { t.addMember(M[i], T[i + 1], "diagonal"); t.addMember(M[i], B[i + 1], "diagonal"); }
  return { t, B, T, M };
}
/* ---- suspended-span truss: verticals at every station and one diagonal per
       panel, sloping down toward midspan. ---- */
function buildNSpan(xs, depth) {
  const t = new Truss(), n = xs.length - 1, B = [], T = [];
  xs.forEach((x, i) => B.push(t.addJoint(x, 0, "B" + i)));
  xs.forEach((x, i) => T.push(t.addJoint(x, depth, "T" + i)));
  for (let i = 0; i < n; i++) { t.addMember(B[i], B[i + 1], "bottom chord"); t.addMember(T[i], T[i + 1], "top chord"); }
  for (let i = 0; i <= n; i++) t.addMember(B[i], T[i], "vertical");
  const mid = n / 2;
  for (let i = 0; i < n; i++) {
    const leftHalf = i + 0.5 < mid;
    if (leftHalf) t.addMember(T[i], B[i + 1], "diagonal");
    else          t.addMember(B[i], T[i + 1], "diagonal");
  }
  return { t, B, T };
}

/* ===================================================================
   FULL BRIDGE ANALYSIS  (frames and machines: dismember at the pins)
   The suspended span is pin-connected to the two cantilever tips. Taking the
   structure apart at those pins gives three parts, each with its own free-body
   diagram, solved in turn by equilibrium:
     1. the suspended span, simply supported on the cantilever tips;
     2. its end reactions act back on the tips as equal and opposite
        (downward) point loads;
     3. each arm, on its pier and its anchorage, carrying that tip load.
   =================================================================== */
function analyseBridge(P) {
  const xs_s = suspStations(), xs_a = armStations();
  const iTower = G.nAnchor, iTip = xs_a.length - 1;

  // --- self weight: the truss steel spread uniformly along the 656 m ---
  const wSelf = P.steelT * 9.81 / G.total;           // kN/m per truss

  // --- 1. suspended span ---
  const S = buildNSpan(xs_s, G.dTip);
  S.t.addSupport(S.B[0], true, true);
  S.t.addSupport(S.B[S.B.length - 1], false, true);
  const wS = P.wDeck + P.wLive + wSelf;
  xs_s.forEach((x, i) => S.t.addLoad(S.B[i], 0, -wS * tributary(xs_s, i, 0, G.susp)));
  const rS = S.t.solve();
  const tipR = rS.reactions.get(S.B[0]).ry;          // what each tip must carry

  // --- 2. one arm (modelled as the LEFT arm; the right is its mirror) ---
  const A = buildKArm(xs_a, depthArm);
  A.t.addSupport(A.B[iTower], true, true);           // main pier: pin
  A.t.addSupport(A.B[0], false, true);               // anchorage: vertical hold-down
  xs_a.forEach((x, i) => {
    const Ls = tributary(xs_a, i, 0, G.armLen);
    const Ld = tributary(xs_a, i, G.anchorArm, G.armLen);   // deck only on the main span
    const Lc = tributary(xs_a, i, 0, G.anchorArm);          // counterweight on anchor arm
    A.t.addLoad(A.B[i], 0, -(wSelf * Ls + (P.wDeck + P.wLive) * Ld + P.wCw * Lc));
  });
  A.t.addLoad(A.B[iTip], 0, -tipR);                  // equal and opposite to the span's support reaction
  const rA = A.t.solve();

  const pier = rA.reactions.get(A.B[iTower]).ry + P.towerDirect;
  const anch = rA.reactions.get(A.B[0]).ry;
  return { S, A, rS, rA, xs_s, xs_a, iTower, iTip, tipR, pier, anch, wSelf,
           gS: S.t.globalCheck(rS.reactions), gA: A.t.globalCheck(rA.reactions) };
}
export { G, REAL, depthArm, armStations, suspStations, tributary,
          buildKArm, buildNSpan, analyseBridge };
