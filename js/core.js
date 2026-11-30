/**
 * Solver engines: a planar truss solver and a beam shear/moment engine.
 *
 * Ported 1:1 from a Python reference (verification/) that was checked against
 * hand calculations and closed-form results. See verification/README.
 */



/* ===================================================================
   HOWRAH BRIDGE STATICS WORKBENCH
   Core engines, ported 1:1 from a Python reference that was verified
   against hand calculations (triangle, cantilever truss, 4-panel truss)
   and five closed-form beam cases.
   =================================================================== */

const fmt = (v, d = 0) => (Math.abs(v) < 5e-4 ? 0 : v).toLocaleString("en-US",
  { minimumFractionDigits: d, maximumFractionDigits: d });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- dense linear solver: Gauss elimination, partial pivoting ---------- */
function solveLinear(Ain, bin) {
  const n = bin.length, m = Ain[0].length;
  const A = Ain.map((r, i) => r.concat([bin[i]]));
  const piv = [];                        // pivot column per processed row
  let r = 0;
  for (let c = 0; c < m && r < n; c++) {
    let best = r, bv = Math.abs(A[r][c]);
    for (let i = r + 1; i < n; i++) if (Math.abs(A[i][c]) > bv) { bv = Math.abs(A[i][c]); best = i; }
    if (bv < 1e-9) continue;             // no pivot in this column
    [A[r], A[best]] = [A[best], A[r]];
    for (let i = 0; i < n; i++) {
      if (i === r) continue;
      const f = A[i][c] / A[r][c];
      if (f === 0) continue;
      for (let k = c; k <= m; k++) A[i][k] -= f * A[r][k];
    }
    piv.push([r, c]); r++;
  }
  const rank = piv.length;
  const x = new Float64Array(m);
  for (const [row, col] of piv) x[col] = A[row][m] / A[row][col];
  // residual of rows with no pivot -> inconsistency (mechanism under this load)
  let inconsistent = 0;
  for (let i = rank; i < n; i++) inconsistent = Math.max(inconsistent, Math.abs(A[i][m]));
  return { x, rank, inconsistent };
}

/* ========================== TRUSS ========================== */
class Truss {
  constructor() { this.joints = []; this.members = []; this.supports = new Map(); this.loads = new Map(); }
  addJoint(x, y, name) { this.joints.push({ x, y, name: name || "J" + this.joints.length }); return this.joints.length - 1; }
  addMember(i, j, tag) { this.members.push({ i, j, tag: tag || "" }); return this.members.length - 1; }
  addSupport(j, rx, ry) { this.supports.set(j, { rx: !!rx, ry: !!ry }); }
  addLoad(j, fx, fy) { const p = this.loads.get(j) || { fx: 0, fy: 0 }; this.loads.set(j, { fx: p.fx + fx, fy: p.fy + fy }); }
  len(k) { const { i, j } = this.members[k], a = this.joints[i], b = this.joints[j];
           return Math.hypot(b.x - a.x, b.y - a.y); }
  dir(k) { const { i, j } = this.members[k], a = this.joints[i], b = this.joints[j];
           const L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { cx: (b.x - a.x) / L, cy: (b.y - a.y) / L, L }; }

  reactionDofs() {
    const out = [];
    [...this.supports.keys()].sort((a, b) => a - b).forEach(j => {
      const s = this.supports.get(j);
      if (s.rx) out.push([j, 0]);
      if (s.ry) out.push([j, 1]);
    });
    return out;
  }

  solve() {
    const nj = this.joints.length, nm = this.members.length;
    const rd = this.reactionDofs(), nr = rd.length;
    const neq = 2 * nj, nunk = nm + nr;
    if (nj === 0) return null;
    const A = Array.from({ length: neq }, () => new Array(nunk).fill(0));
    const b = new Array(neq).fill(0);
    // unknown = axial force, +ve = TENSION (pulls each end toward the other end)
    for (let k = 0; k < nm; k++) {
      const { i, j } = this.members[k], { cx, cy } = this.dir(k);
      A[2 * i][k] += cx;  A[2 * i + 1][k] += cy;
      A[2 * j][k] -= cx;  A[2 * j + 1][k] -= cy;
    }
    rd.forEach(([j, ax], q) => { A[2 * j + ax][nm + q] = 1; });
    this.loads.forEach((p, j) => { b[2 * j] -= p.fx; b[2 * j + 1] -= p.fy; });

    const { x, rank, inconsistent } = solveLinear(A, b);
    const forces = Array.from(x.slice(0, nm));
    const reactions = new Map();
    rd.forEach(([j, ax], q) => {
      const cur = reactions.get(j) || { rx: 0, ry: 0 };
      if (ax === 0) cur.rx = x[nm + q]; else cur.ry = x[nm + q];
      reactions.set(j, cur);
    });
    // residual of every joint equation (independent check)
    let maxRes = 0;
    for (let i = 0; i < neq; i++) {
      let s = -b[i];
      for (let k = 0; k < nunk; k++) s += A[i][k] * x[k];
      maxRes = Math.max(maxRes, Math.abs(s));
    }
    const degree = nunk - neq;
    return {
      forces, reactions, nj, nm, nr, neq, nunk, rank, degree, maxRes, inconsistent,
      determinate: degree === 0 && rank === neq,
      deficient: rank < Math.min(neq, nunk),
      verdict: degree === 0 && rank === neq ? "determinate"
             : degree > 0 ? "indeterminate"
             : rank < neq ? "unstable" : "unstable"
    };
  }

  /* independent global equilibrium check: sum Fx, Fy, M about origin */
  globalCheck(reactions) {
    let fx = 0, fy = 0, mo = 0;
    this.loads.forEach((p, j) => { const J = this.joints[j];
      fx += p.fx; fy += p.fy; mo += J.x * p.fy - J.y * p.fx; });
    reactions.forEach((r, j) => { const J = this.joints[j];
      fx += r.rx; fy += r.ry; mo += J.x * r.ry - J.y * r.rx; });
    return { fx, fy, mo };
  }

  /* Classic method-of-joints ordering. The reactions are found first from global
     equilibrium (as you would by hand), so only unknown MEMBER forces are counted:
     repeatedly take a joint with <=2 unknown members. On some trusses (the
     bridge arm is one) this stalls partway; the solve() above still finds every
     force because it satisfies all the joint equations together. */
  jointOrder() {
    const known = new Array(this.members.length).fill(false);
    const atJoint = this.joints.map(() => []);
    this.members.forEach((m, k) => { atJoint[m.i].push(k); atJoint[m.j].push(k); });
    const done = new Array(this.joints.length).fill(false);
    const order = [];
    for (let guard = 0; guard < this.joints.length + 2; guard++) {
      let pick = -1, unk = null;
      for (let j = 0; j < this.joints.length; j++) {
        if (done[j]) continue;
        const u = atJoint[j].filter(k => !known[k]);
        if (u.length <= 2) { pick = j; unk = u; break; }
      }
      if (pick < 0) break;
      order.push({ joint: pick, solves: unk.slice() });
      unk.forEach(k => known[k] = true);
      done[pick] = true;
    }
    const stalled = order.length < this.joints.length;
    return { order, stalled, solvedAll: known.every(Boolean) };
  }
}

/* ========================== BEAM ========================== */
/* supports: [{x, type:'pin'|'roller'|'fixed'}]  (fixed => cantilever)
   point loads P downward positive; udls {x1,x2,w} w downward positive;
   moments {x, M} anticlockwise positive. */
function solveBeam(L, supports, pointLoads, udls, moments, N) {
  N = N || 901;
  const totalW = () => pointLoads.reduce((s, p) => s + p.P, 0)
                      + udls.reduce((s, u) => s + u.w * (u.x2 - u.x1), 0);
  const momAbout = x0 => pointLoads.reduce((s, p) => s + p.P * (p.x - x0), 0)
                       + udls.reduce((s, u) => s + u.w * (u.x2 - u.x1) * ((u.x1 + u.x2) / 2 - x0), 0)
                       - moments.reduce((s, m) => s + m.M, 0);
  const fixed = supports.find(s => s.type === "fixed");
  const R = new Map(); let Mfix = 0, ok = true;
  if (fixed) {
    R.set(fixed.x, totalW()); Mfix = -momAbout(fixed.x);
  } else {
    const ss = supports.filter(s => s.type !== "fixed").sort((a, b) => a.x - b.x);
    if (ss.length !== 2 || Math.abs(ss[1].x - ss[0].x) < 1e-9) { ok = false; }
    else {
      const a = ss[0].x, b = ss[1].x;
      const Rb = momAbout(a) / (b - a);
      R.set(a, totalW() - Rb); R.set(b, Rb);
    }
  }
  const xs = new Float64Array(N), V = new Float64Array(N), M = new Float64Array(N);
  if (ok) for (let k = 0; k < N; k++) {
    const x = L * k / (N - 1); xs[k] = x;
    let v = 0, m = 0;
    R.forEach((Rv, sx) => { if (sx <= x + 1e-12) { v += Rv; m += Rv * (x - sx); } });
    for (const p of pointLoads) if (p.x <= x - 1e-9) { v -= p.P; m -= p.P * (x - p.x); }
    for (const u of udls) if (u.x1 < x) {
      const e = Math.min(u.x2, x), ln = e - u.x1;
      if (ln > 0) { v -= u.w * ln; m -= u.w * ln * (x - (u.x1 + e) / 2); }
    }
    for (const mm of moments) if (mm.x <= x - 1e-9) m += mm.M;
    if (fixed && fixed.x <= x + 1e-12) m += Mfix;
    V[k] = v; M[k] = m;
  } else for (let k = 0; k < N; k++) xs[k] = L * k / (N - 1);
  // zero-shear crossings (where |M| peaks)
  const zeros = [];
  for (let k = 1; k < N - 1; k++) if (V[k - 1] * V[k] < 0) {
    const t = V[k - 1] / (V[k - 1] - V[k] || 1);
    const zx = xs[k - 1] + t * (xs[k] - xs[k - 1]);
    // ignore the beam ends: V necessarily returns to zero there, which is not a peak
    if (zx > L * 0.004 && zx < L * 0.996) zeros.push(zx);
  }
  let iMx = 0; for (let k = 1; k < N; k++) if (Math.abs(M[k]) > Math.abs(M[iMx])) iMx = k;
  let iVx = 0; for (let k = 1; k < N; k++) if (Math.abs(V[k]) > Math.abs(V[iVx])) iVx = k;
  return { xs, V, M, R, Mfix, ok, zeros,
           Mmax: M[iMx], xMmax: xs[iMx], Vmax: V[iVx], xVmax: xs[iVx] };
}

export { fmt, clamp, solveLinear, Truss, solveBeam };
