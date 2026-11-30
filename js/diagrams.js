/** The bridge as an equivalent beam, and the shared SFD/BMD renderer. */
import { ST } from "./state.js";
import { fmt, clamp, solveBeam } from "./core.js";
import { G } from "./geometry.js";
import { NS, el, txt, clear, tipEl } from "./draw.js";


/* ===================================================================
   THE DECK AS A BEAM
   Supports at the two towers, hold-downs at the two anchorages, and a pin at
   each cantilever tip where the suspended span is connected. As in the truss
   analysis, the beam is taken apart at those pins and each of the three parts
   is solved from its own free-body diagram. A pin transmits no moment, so
   M = 0 there.
   =================================================================== */
function bridgeEquivalentBeam(P, wSelf, tipR) {
  const N = 1401, xs = new Float64Array(N), V = new Float64Array(N), M = new Float64Array(N);
  const w = x => {                                   // total line load at x, per truss
    const xa = Math.min(x, G.total - x);             // distance from the nearer anchorage
    const onMain = x >= G.anchorArm && x <= G.total - G.anchorArm;
    return wSelf + (onMain ? P.wDeck + P.wLive : 0) + (xa < G.anchorArm ? P.wCw : 0);
  };
  // --- integrate loads piecewise with fine steps, then solve each segment ---
  const seg = (a, b, sup, extra) => {
    const n = 500, pl = (extra || []).slice(), ud = [];
    for (let i = 0; i < n; i++) {
      const x1 = a + (b - a) * i / n, x2 = a + (b - a) * (i + 1) / n;
      ud.push({ x1: x1 - a, x2: x2 - a, w: w((x1 + x2) / 2) });
    }
    return solveBeam(b - a, sup.map(s => ({ x: s - a, type: "roller" })), pl, ud, [], 701);
  };
  const L = seg(0, G.armLen, [0, G.anchorArm], [{ x: G.armLen, P: tipR }]);
  const S = seg(G.armLen, G.armLen + G.susp, [G.armLen, G.armLen + G.susp], []);
  const Rr = seg(G.armLen + G.susp, G.total, [G.total - G.anchorArm, G.total],
                 [{ x: 0, P: tipR }]);
  const sample = (r, off, x) => {
    const t = (x - off) / (r.xs[r.xs.length - 1] || 1) * (r.xs.length - 1);
    const i = clamp(Math.floor(t), 0, r.xs.length - 2), f = t - i;
    return { v: r.V[i] + f * (r.V[i + 1] - r.V[i]), m: r.M[i] + f * (r.M[i + 1] - r.M[i]) };
  };
  for (let k = 0; k < N; k++) {
    const x = G.total * k / (N - 1); xs[k] = x;
    let o;
    if (x <= G.armLen) o = sample(L, 0, x);
    else if (x <= G.armLen + G.susp) o = sample(S, G.armLen, x);
    else o = sample(Rr, G.armLen + G.susp, x);
    V[k] = o.v; M[k] = o.m;
  }
  let iM = 0, iV = 0;
  for (let k = 1; k < N; k++) { if (Math.abs(M[k]) > Math.abs(M[iM])) iM = k;
                                if (Math.abs(V[k]) > Math.abs(V[iV])) iV = k; }
  return { xs, V, M, Mmax: M[iM], xMmax: xs[iM], Vmax: V[iV], xVmax: xs[iV],
           pins: [G.armLen, G.armLen + G.susp], towers: [G.anchorArm, G.total - G.anchorArm] };
}

/* ===================================================================
   DIAGRAM RENDERER (shared by bridge mode and beam mode)
   One measure per chart, one axis, recessive grid, crosshair + tooltip.
   =================================================================== */
function drawDiagram(svgId, xs, Yv, opt) {
  const svg = document.getElementById(svgId); clear(svg);
  const VW = 1180, VH = opt.VH || 215;
  svg.setAttribute("viewBox", `0 0 ${VW} ${VH}`);
  const padL = 72, padR = 34, padT = 26, padB = 34;
  const n = xs.length, L = xs[n - 1] || 1;
  const flip = opt.flip ? -1 : 1;        // BMD is drawn on the tension face
  // Work in PLOTTED space (values already flipped) so the axis always contains the curve.
  let vmin = 0, vmax = 0;
  for (let i = 0; i < n; i++) { const p = flip * Yv[i];
    vmin = Math.min(vmin, p); vmax = Math.max(vmax, p); }
  if (vmax - vmin < 1e-9) { vmax = 1; vmin = -1; }
  const pad = (vmax - vmin) * 0.14; vmax += pad; vmin -= pad;
  const X = x => padL + x / L * (VW - padL - padR);
  const Y = v => padT + (vmax - v) / (vmax - vmin) * (VH - padT - padB);
  const g = el("g", {}, svg);
  const Yf = v => Y(flip * v);           // takes a TRUE value, returns screen y

  // grid + y ticks
  const nice = (r) => { const p = Math.pow(10, Math.floor(Math.log10(r))); const q = r / p;
    return (q < 1.5 ? 1 : q < 3 ? 2 : q < 7 ? 5 : 10) * p; };
  const step = nice((vmax - vmin) / 4.5);
  for (let pv = Math.ceil(vmin / step) * step; pv <= vmax; pv += step) {
    const yy = Y(pv), trueV = pv * flip;          // undo the flip for the label
    el("line", { x1: padL, y1: yy, x2: VW - padR, y2: yy,
      stroke: Math.abs(pv) < 1e-9 ? "var(--rule2)" : "var(--rule)", "stroke-width": 1 }, g);
    txt(g, padL - 8, yy + 3.4, fmt(trueV / (opt.div || 1), opt.dp || 0),
      { size: 9.5, mono: 1, anchor: "end", fill: "var(--ink3)" });
  }
  // filled area
  let dPos = `M${X(0)} ${Y(0)}`, dNeg = `M${X(0)} ${Y(0)}`;
  for (let i = 0; i < n; i++) { const p = flip * Yv[i];
    dPos += ` L${X(xs[i])} ${Y(Math.max(0, p))}`;
    dNeg += ` L${X(xs[i])} ${Y(Math.min(0, p))}`; }
  dPos += ` L${X(L)} ${Y(0)} Z`; dNeg += ` L${X(L)} ${Y(0)} Z`;
  el("path", { d: dPos, fill: opt.cPos || "var(--tension)", opacity: .16 }, g);
  el("path", { d: dNeg, fill: opt.cNeg || "var(--compression)", opacity: .16 }, g);
  // outline
  let d = `M${X(xs[0])} ${Yf(Yv[0])}`;
  for (let i = 1; i < n; i++) d += ` L${X(xs[i])} ${Yf(Yv[i])}`;   // Yf takes true values
  el("path", { d, fill: "none", stroke: "var(--ink)", "stroke-width": 2,
    "stroke-linejoin": "round" }, g);
  el("line", { x1: padL, y1: Y(0), x2: VW - padR, y2: Y(0), stroke: "var(--ink2)", "stroke-width": 1.3 }, g);

  // x axis ticks
  (opt.xticks || []).forEach(([x, lab]) => {
    el("line", { x1: X(x), y1: padT, x2: X(x), y2: VH - padB,
      stroke: "var(--rule2)", "stroke-width": 1, "stroke-dasharray": "4 4" }, g);
    txt(g, X(x), VH - padB + 14, lab, { size: 9, mono: 1, fill: "var(--ink3)" });
  });
  // markers
  (opt.marks || []).forEach(mk => {
    el("circle", { cx: X(mk.x), cy: Yf(mk.v), r: 4.4, fill: mk.color || "var(--ink)",
      stroke: "var(--panel)", "stroke-width": 2 }, g);
    txt(g, clamp(X(mk.x), padL + 62, VW - padR - 62), Yf(mk.v) + (mk.above ? -12 : 17), mk.label,
      { size: 9.8, mono: 1, weight: 650, fill: mk.color || "var(--ink)" });
  });
  txt(g, padL - 8, padT - 10, opt.unit || "", { size: 9, anchor: "end", fill: "var(--ink3)", ls: ".05em" });
  txt(g, VW - padR, VH - padB + 26, "x (m)", { size: 9, anchor: "end", fill: "var(--ink3)", op: .85 });

  // crosshair + tooltip
  const cross = el("line", { x1: 0, y1: padT, x2: 0, y2: VH - padB, stroke: "var(--ink)",
    "stroke-width": 1, opacity: 0 }, g);
  const dot = el("circle", { r: 3.6, fill: "var(--ink)", opacity: 0 }, g);
  const hit = el("rect", { x: padL, y: padT, width: VW - padL - padR, height: VH - padT - padB,
    fill: "transparent" }, g);
  hit.style.cursor = "crosshair";
  hit.addEventListener("pointermove", ev => {
    const bb = svg.getBoundingClientRect();
    const sx = (ev.clientX - bb.left) / bb.width * VW;
    const xm = clamp((sx - padL) / (VW - padL - padR) * L, 0, L);
    const i = clamp(Math.round(xm / L * (n - 1)), 0, n - 1);
    cross.setAttribute("x1", X(xs[i])); cross.setAttribute("x2", X(xs[i]));
    cross.setAttribute("opacity", .32);
    dot.setAttribute("cx", X(xs[i])); dot.setAttribute("cy", Yf(Yv[i])); dot.setAttribute("opacity", 1);
    const t = tipEl();
    t.textContent = `x = ${xs[i].toFixed(1)} m\n${opt.sym || "y"} = ${fmt(Yv[i] / (opt.div || 1), opt.dp2 ?? 1)} ${opt.unit2 || ""}`;
    t.classList.add("on");
    t.style.left = Math.min(window.innerWidth - 170, ev.clientX + 13) + "px";
    t.style.top = (ev.clientY - 10) + "px";
  });
  hit.addEventListener("pointerleave", () => {
    cross.setAttribute("opacity", 0); dot.setAttribute("opacity", 0); tipEl().classList.remove("on");
  });
}

/* ---- the two bridge diagrams stacked in one SVG ---- */
function drawBridgeBeam() {
  const B = ST.R.eqBeam;
  const svg = document.getElementById("svgBridgeBeam"); clear(svg);
  svg.setAttribute("viewBox", "0 0 1180 380");
  // two sub-SVGs via nested <g> would complicate the shared renderer, so draw into
  // temporary hosts and transplant
  const host = document.createElement("div");
  ["tmpSFD", "tmpBMD"].forEach(id => { const s = document.createElementNS(NS, "svg"); s.id = id; host.appendChild(s); });
  document.body.appendChild(host); host.style.display = "none";
  const xt = [[0, "0"], [G.anchorArm, "99"], [G.armLen, "242"], [G.armLen + G.susp, "414"],
              [G.total - G.anchorArm, "557"], [G.total, "656"]];
  drawDiagram("tmpSFD", B.xs, B.V, { VH: 190, unit: "V (MN)", div: 1000, dp: 0, dp2: 2,
    sym: "V", unit2: "MN", xticks: xt,
    marks: [{ x: B.xVmax, v: B.Vmax, label: `largest shear ${fmt(B.Vmax / 1000, 1)} MN`, above: B.Vmax < 0 }] });
  drawDiagram("tmpBMD", B.xs, B.M, { VH: 190, unit: "M (MN·m)", div: 1000, dp: 0, dp2: 1,
    sym: "M", unit2: "MN·m", xticks: xt, flip: true,
    marks: [{ x: B.xMmax, v: B.Mmax, label: `largest moment ${fmt(Math.abs(B.Mmax) / 1000, 0)} MN·m`, above: B.Mmax > 0 },
            { x: G.armLen, v: 0, label: "pin, moment zero", above: true, color: "var(--accent)" }] });
  const a = el("g", { transform: "translate(0,0)" }, svg);
  const b = el("g", { transform: "translate(0,190)" }, svg);
  [...document.getElementById("tmpSFD").childNodes].forEach(nd => a.appendChild(nd));
  [...document.getElementById("tmpBMD").childNodes].forEach(nd => b.appendChild(nd));
  host.remove();
  txt(svg, 90, 14, "Shear force", { size: 10.5, anchor: "start", weight: 600, fill: "var(--ink3)" });
  txt(svg, 90, 204, "Bending moment", { size: 10.5, anchor: "start", weight: 600, fill: "var(--ink3)" });
  document.getElementById("bridgeBeamNote").textContent =
    `hogging over the towers, zero at both pins, sagging in the suspended span`;
}

export { bridgeEquivalentBeam, drawDiagram, drawBridgeBeam };
