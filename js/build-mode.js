/** Free-build canvas: place joints, connect members, add supports and loads. */
import { ST } from "./state.js";
import { render } from "./refresh.js";
import { fmt } from "./core.js";
import { Truss } from "./core.js";
import { G, depthArm, armStations, buildKArm } from "./geometry.js";
import { el, txt, clear, forceColor, forceWidth, hoverable, drawPin, drawRoller } from "./draw.js";


/* ===================================================================
   FREE BUILD
   =================================================================== */
const GRIDm = 1;                       // snap, in model metres
function newBuild() {
  return { joints: [], members: [], sup: new Map(), loads: new Map(),
           pending: null, tool: "joint", L: 24, H: 4 };
}
function buildToTruss(b) {
  const t = new Truss();
  b.joints.forEach((j, i) => t.addJoint(j.x, j.y, "J" + (i + 1)));
  b.members.forEach(([i, j]) => t.addMember(i, j, ""));
  b.sup.forEach((s, j) => t.addSupport(j, s.rx, s.ry));
  b.loads.forEach((p, j) => t.addLoad(j, p.fx, p.fy));
  return t;
}
function drawBuild() {
  const b = ST.build, svg = document.getElementById("svgBuild"); clear(svg);
  const VW = 1180, VH = 470; svg.setAttribute("viewBox", `0 0 ${VW} ${VH}`);
  const padL = 60, padR = 60, padT = 54;
  const spanM = Math.max(b.L, 12), hM = Math.max(b.H, 4);
  const s = Math.min((VW - padL - padR) / spanM, (VH - padT - 96) / Math.max(hM * 1.35, 6));
  // centre what is actually drawn, so a shallow truss is not stranded at the bottom
  const used = hM * s, baseY = Math.min(VH - 86, padT + used + (VH - padT - 86 - used) / 2 + used * .08);
  const X = x => padL + x * s, Y = y => baseY - y * s;
  const iX = px => (px - padL) / s, iY = py => (baseY - py) / s;
  const g = el("g", {}, svg), gm = el("g", {}, svg), gj = el("g", {}, svg), ga = el("g", {}, svg);

  // grid
  for (let x = 0; x <= spanM + .001; x += GRIDm * (spanM > 40 ? 4 : 2))
    el("line", { x1: X(x), y1: Math.max(padT, Y(hM * 1.25)), x2: X(x), y2: Y(0),
      stroke: "var(--rule)", "stroke-width": x % 10 === 0 ? 1 : .5 }, g);
  for (let y = 0; y <= hM * 1.25; y += GRIDm * (hM > 12 ? 4 : 2))
    el("line", { x1: padL, y1: Y(y), x2: VW - padR, y2: Y(y), stroke: "var(--rule)", "stroke-width": y % 10 === 0 ? 1 : .5 }, g);
  el("line", { x1: padL, y1: Y(0), x2: VW - padR, y2: Y(0), stroke: "var(--rule2)", "stroke-width": 1.3 }, g);

  const t = buildToTruss(b);
  const r = b.members.length && b.sup.size ? t.solve() : null;
  ST.buildResult = r;
  const Fmax = r ? Math.max(...r.forces.map(Math.abs), 1) : 1;
  const solvable = r && r.determinate && r.maxRes < 1e-4;

  b.members.forEach(([i, j], k) => {
    const a = b.joints[i], c = b.joints[j];
    const F = r ? r.forces[k] : 0;
    const col = solvable ? forceColor(F, Fmax) : "var(--ink3)";
    const ln = el("line", { x1: X(a.x), y1: Y(a.y), x2: X(c.x), y2: Y(c.y), stroke: col,
      "stroke-width": solvable ? forceWidth(F, Fmax, 1.4, 7) : 2,
      "stroke-linecap": "round", "stroke-dasharray": solvable ? null : "5 4" }, gm);
    const L = Math.hypot(c.x - a.x, c.y - a.y);
    hoverable(ln, `member ${k + 1}: J${i + 1}–J${j + 1}\nlength ${L.toFixed(2)} m`
      + (solvable ? `\nforce ${fmt(F, 1)} kN ${F > 0 ? "tension" : F < 0 ? "compression" : ""}` : "\n(not solvable yet)"));
    ln.addEventListener("click", ev => {
      ev.stopPropagation();
      if (b.tool === "erase") { b.members.splice(k, 1); render(); }
    });
    if (ST.showNums && solvable && Math.abs(F) > Fmax * .03)
      txt(ga, (X(a.x) + X(c.x)) / 2, (Y(a.y) + Y(c.y)) / 2 - 4, fmt(F, 0),
        { size: 9, mono: 1, weight: 620, fill: forceColor(F, Fmax) });
  });

  b.joints.forEach((j, i) => {
    const sup = b.sup.get(i);
    if (sup) { if (sup.rx && sup.ry) drawPin(ga, X(j.x), Y(j.y), 9); else drawRoller(ga, X(j.x), Y(j.y), 9); }
    const ld = b.loads.get(i);
    if (ld) {
      const mag = Math.hypot(ld.fx, ld.fy) || 1, Ls = 42;
      const ex = X(j.x) - ld.fx / mag * Ls, ey = Y(j.y) + ld.fy / mag * Ls;
      el("line", { x1: ex, y1: ey, x2: X(j.x), y2: Y(j.y), stroke: "var(--bad)", "stroke-width": 2 }, ga);
      const ang = Math.atan2(Y(j.y) - ey, X(j.x) - ex);
      el("path", { d: `M${X(j.x)} ${Y(j.y)} l${-8 * Math.cos(ang - .4)} ${-8 * Math.sin(ang - .4)} l${-8 * Math.cos(ang + .4) + 8 * Math.cos(ang - .4)} ${-8 * Math.sin(ang + .4) + 8 * Math.sin(ang - .4)} Z`, fill: "var(--bad)" }, ga);
      txt(ga, ex, ey - 5, `${fmt(mag, 0)} kN`, { size: 9.5, mono: 1, fill: "var(--bad)", weight: 620 });
    }
    const sel = b.pending === i;
    const c = el("circle", { cx: X(j.x), cy: Y(j.y), r: sel ? 7 : 4.6,
      fill: sel ? "var(--accent)" : "var(--panel)", stroke: "var(--ink)", "stroke-width": 1.4 }, gj);
    c.style.cursor = "pointer";
    hoverable(c, `J${i + 1}  (${j.x.toFixed(1)}, ${j.y.toFixed(1)}) m`
      + (sup ? `\n${sup.rx && sup.ry ? "pin" : "roller"} support` : "")
      + (r && r.reactions.get(i) ? `\nreaction  Rx ${fmt(r.reactions.get(i).rx, 1)}  Ry ${fmt(r.reactions.get(i).ry, 1)} kN` : "")
      + `\n${b.tool === "member" ? "click to connect" : b.tool === "pin" ? "click to toggle pin" : b.tool === "roller" ? "click to toggle roller" : b.tool === "load" ? "click to put a load here" : b.tool === "erase" ? "click to delete" : ""}`);
    c.addEventListener("click", ev => { ev.stopPropagation(); onJointClick(i); });
    const below = j.y < 1e-9 && b.loads.has(i);
    txt(gj, X(j.x), Y(j.y) + (below ? 18 : -11), "J" + (i + 1), { size: 8.5, mono: 1, fill: "var(--ink3)" });
  });

  // click empty space -> new joint
  const bg = el("rect", { x: 0, y: 0, width: VW, height: VH, fill: "transparent" }, svg);
  svg.insertBefore(bg, g);
  bg.addEventListener("click", ev => {
    if (b.tool !== "joint") { b.pending = null; render(); return; }
    const bb = svg.getBoundingClientRect();
    const px = (ev.clientX - bb.left) / bb.width * VW, py = (ev.clientY - bb.top) / bb.height * VH;
    const x = Math.round(iX(px) / GRIDm) * GRIDm, y = Math.round(iY(py) / GRIDm) * GRIDm;
    if (x < -2 || y < -1) return;
    b.joints.push({ x: Math.max(0, x), y: Math.max(0, y) });
    b.L = Math.max(b.L, x + 4); b.H = Math.max(b.H, y + 2);
    render();
  });
  document.getElementById("buildNote").textContent =
    `${b.joints.length} joints, ${b.members.length} members` + (r ? `, ${r.nr} unknown reactions` : "");
}
function onJointClick(i) {
  const b = ST.build;
  if (b.tool === "member") {
    if (b.pending === null) b.pending = i;
    else if (b.pending === i) b.pending = null;
    else {
      const dup = b.members.some(([a, c]) => (a === b.pending && c === i) || (a === i && c === b.pending));
      if (!dup) b.members.push([b.pending, i]);
      b.pending = null;
    }
  } else if (b.tool === "pin") {
    const s = b.sup.get(i);
    if (s && s.rx && s.ry) b.sup.delete(i); else b.sup.set(i, { rx: true, ry: true });
  } else if (b.tool === "roller") {
    const s = b.sup.get(i);
    if (s && !s.rx) b.sup.delete(i); else b.sup.set(i, { rx: false, ry: true });
  } else if (b.tool === "load") {
    if (b.loads.has(i)) b.loads.delete(i);
    else b.loads.set(i, { fx: 0, fy: -Number(document.getElementById("bLoadMag")?.value || 50) });
  } else if (b.tool === "erase") {
    b.members = b.members.filter(([a, c]) => a !== i && c !== i)
      .map(([a, c]) => [a > i ? a - 1 : a, c > i ? c - 1 : c]);
    const ns = new Map(), nl = new Map();
    b.sup.forEach((v, k) => { if (k !== i) ns.set(k > i ? k - 1 : k, v); });
    b.loads.forEach((v, k) => { if (k !== i) nl.set(k > i ? k - 1 : k, v); });
    b.sup = ns; b.loads = nl;
    b.joints.splice(i, 1);
  }
  render();
}
function loadBuildPreset(kind) {
  const b = newBuild();
  if (kind === "blank") { b.L = 24; b.H = 6; ST.build = b; ST.build.tool = "joint"; return; }
  if (kind === "arm") {
    const xs = armStations(), K = buildKArm(xs, depthArm);
    b.joints = K.t.joints.map(j => ({ x: j.x, y: j.y }));
    b.members = K.t.members.map(m => [m.i, m.j]);
    b.sup.set(K.B[G.nAnchor], { rx: true, ry: true });
    b.sup.set(K.B[0], { rx: false, ry: true });
    b.loads.set(K.B[xs.length - 1], { fx: 0, fy: -12000 });
    b.L = G.armLen; b.H = G.dTower; b.tool = "member";
    ST.build = b; return;
  }
  throw new Error(`unknown build preset "${kind}"`);
}

export { newBuild, buildToTruss, drawBuild, onJointClick, loadBuildPreset };
