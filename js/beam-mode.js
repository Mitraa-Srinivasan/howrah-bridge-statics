/** Standalone beam mode: presets, draggable loads and supports. */
import { ST } from "./state.js";
import { fmt, solveBeam } from "./core.js";
import { el, txt, clear, hoverable, drawPin, drawRoller, arrow } from "./draw.js";
import { drawDiagram } from "./diagrams.js";


/* ===================================================================
   BEAM MODE  (standalone beam with draggable loads)
   =================================================================== */
const BEAM_PRESETS = {
  suspended: { name: "Suspended span of the bridge", L: 172, kind: "simple",
    sup: [0, 172], pl: [], ud: [{ x1: 0, x2: 172, w: 150 }], mo: [],
    note: "The 172 m drop-in span, simply supported on the two cantilever tips, under its own weight + deck + traffic (150 kN/m per truss)." },
  cantilever: { name: "Cantilever arm of the bridge", L: 143, kind: "cant",
    sup: [0], pl: [{ x: 143, P: 12884 }], ud: [{ x1: 0, x2: 143, w: 150 }], mo: [],
    note: "The 143 m cantilever arm, fixed at the tower, carrying the suspended span's end reaction at its tip." },
  ss_point: { name: "Simply supported, central point load", L: 12, kind: "simple",
    sup: [0, 12], pl: [{ x: 6, P: 100 }], ud: [], mo: [],
    note: "Textbook case: the largest moment is PL/4, at midspan, and the shear is ±P/2." },
  ss_udl: { name: "Simply supported, full UDL", L: 12, kind: "simple",
    sup: [0, 12], pl: [], ud: [{ x1: 0, x2: 12, w: 20 }], mo: [],
    note: "Textbook case: the largest moment is wL²/8, at midspan. The moment diagram is a parabola and the shear diagram a straight line." },
  cant_udl: { name: "Cantilever, UDL", L: 10, kind: "cant",
    sup: [0], pl: [], ud: [{ x1: 0, x2: 10, w: 20 }], mo: [],
    note: "Textbook case: the moment at the fixed end is −wL²/2, and the beam hogs along its whole length." },
  overhang: { name: "Overhanging beam, UDL", L: 14, kind: "simple",
    sup: [3, 11], pl: [], ud: [{ x1: 0, x2: 14, w: 20 }], mo: [],
    note: "Both hogging and sagging appear. Drag the supports: the most efficient layout is the position that makes the two peak moments equal." }
};
function loadBeamPreset(key) {
  const p = BEAM_PRESETS[key];
  ST.beam = { key, L: p.L, kind: p.kind, sup: p.sup.slice(),
    pl: p.pl.map(o => ({ ...o })), ud: p.ud.map(o => ({ ...o })), mo: p.mo.map(o => ({ ...o })),
    note: p.note, name: p.name };
}
function solveBeamState() {
  const b = ST.beam;
  const sup = b.kind === "cant" ? [{ x: b.sup[0], type: "fixed" }]
                                : b.sup.map(x => ({ x, type: "roller" }));
  return solveBeam(b.L, sup, b.pl, b.ud, b.mo, 901);
}
function drawBeamMode() {
  const b = ST.beam, r = solveBeamState();
  ST.beamResult = r;
  const svg = document.getElementById("svgBeam"); clear(svg);
  const VW = 1180, VH = 190; svg.setAttribute("viewBox", `0 0 ${VW} ${VH}`);
  const padL = 72, padR = 50, bx = 118;
  const X = x => padL + x / b.L * (VW - padL - padR);
  const g = el("g", {}, svg);

  // UDLs
  b.ud.forEach((u, idx) => {
    const x1 = X(u.x1), x2 = X(u.x2), h = 30;
    el("rect", { x: x1, y: bx - h - 10, width: x2 - x1, height: h,
      fill: "var(--accent)", opacity: .12 }, g);
    el("line", { x1, y1: bx - h - 10, x2, y2: bx - h - 10, stroke: "var(--accent)", "stroke-width": 1.6 }, g);
    const nA = Math.max(2, Math.round((x2 - x1) / 26));
    for (let i = 0; i <= nA; i++) {
      const xx = x1 + (x2 - x1) * i / nA;
      el("line", { x1: xx, y1: bx - h - 10, x2: xx, y2: bx - 12, stroke: "var(--accent)", "stroke-width": 1 }, g);
      el("path", { d: `M${xx} ${bx - 10} l-2.8 -5 l2.8 1.8 l2.8 -1.8 Z`, fill: "var(--accent)" }, g);
    }
    txt(g, (x1 + x2) / 2, bx - h - 17, `w = ${fmt(u.w, 0)} kN/m`,
      { size: 10, mono: 1, fill: "var(--accent)", weight: 620 });
  });
  // beam
  el("line", { x1: X(0), y1: bx, x2: X(b.L), y2: bx, stroke: "var(--ink)", "stroke-width": 5,
    "stroke-linecap": "round" }, g);
  // point loads (draggable)
  b.pl.forEach((p, idx) => {
    const xx = X(p.x);
    arrow(g, xx, bx - 62, 54, "var(--bad)", null);
    txt(g, xx, bx - 68, `${fmt(p.P, 0)} kN`, { size: 10, mono: 1, fill: "var(--bad)", weight: 650 });
    const h = el("circle", { cx: xx, cy: bx - 62, r: 11, fill: "transparent" }, g);
    h.style.cursor = "ew-resize";
    makeDraggable(h, svg, VW, nx => { p.x = clamp((nx - padL) / (VW - padL - padR) * b.L, 0, b.L); render(); });
    hoverable(h, `point load ${fmt(p.P)} kN at x = ${p.x.toFixed(2)} m\ndrag to move`);
  });
  // applied moments
  b.mo.forEach(m => {
    const xx = X(m.x);
    el("path", { d: `M${xx - 15} ${bx} a15 15 0 1 ${m.M > 0 ? 1 : 0} 30 0`, fill: "none",
      stroke: "var(--good)", "stroke-width": 2 }, g);
    txt(g, xx, bx - 24, `${fmt(m.M, 0)} kN·m`, { size: 9.5, mono: 1, fill: "var(--good)", weight: 620 });
  });
  // supports (draggable) + reactions
  const supList = b.kind === "cant" ? [b.sup[0]] : b.sup;
  supList.forEach((sx, i) => {
    if (b.kind === "cant") {
      el("rect", { x: X(sx) - 11, y: bx - 34, width: 11, height: 68, fill: "#efe9dd",
        stroke: "var(--ink)", "stroke-width": 1.4 }, g);
      for (let k = 0; k < 7; k++) el("line", { x1: X(sx) - 11, y1: bx - 32 + k * 10, x2: X(sx) - 19,
        y2: bx - 26 + k * 10, stroke: "var(--ink3)", "stroke-width": .9 }, g);
      txt(g, X(sx) + 2, bx + 48, "fixed", { size: 10, anchor: "start", fill: "var(--ink3)" });
    } else if (i === 0) drawPin(g, X(sx), bx + 2, 10, "pin");
    else drawRoller(g, X(sx), bx + 2, 10, "roller");
    const Rv = r.R.get(sx) || 0;
    txt(g, X(sx), bx + 68, `${fmt(Rv, 1)} kN`, { size: 10, mono: 1,
      fill: Rv < 0 ? "var(--bad)" : "var(--good)", weight: 650 });
    if (b.kind !== "cant") {
      const h = el("circle", { cx: X(sx), cy: bx + 14, r: 13, fill: "transparent" }, g);
      h.style.cursor = "ew-resize";
      makeDraggable(h, svg, VW, nx => {
        b.sup[i] = clamp((nx - padL) / (VW - padL - padR) * b.L, 0, b.L);
        if (Math.abs(b.sup[0] - b.sup[1]) < b.L * .06) b.sup[i] = sx;
        render();
      });
      hoverable(h, `support at x = ${sx.toFixed(2)} m\nreaction ${fmt(Rv, 1)} kN\ndrag to move`);
    }
  });
  if (b.kind === "cant") txt(g, X(b.sup[0]) + 2, bx + 62,
    `fixed-end moment ${fmt(r.Mfix, 0)} kN·m`, { size: 10, mono: 1, anchor: "start",
     fill: "var(--compression)", weight: 650 });
  // dimension
  el("line", { x1: X(0), y1: VH - 10, x2: X(b.L), y2: VH - 10, stroke: "var(--rule2)", "stroke-width": 1 }, g);
  txt(g, (X(0) + X(b.L)) / 2, VH - 14, `L = ${b.L} m`, { size: 9.5, mono: 1, fill: "var(--ink3)" });

  const xt = [[0, "0"]].concat(supList.map(sx => [sx, sx.toFixed(0)])).concat([[b.L, b.L.toFixed(0)]]);
  drawDiagram("svgSFD", r.xs, r.V, { unit: "V (kN)", sym: "V", unit2: "kN", dp: 0, dp2: 1, xticks: xt,
    marks: [{ x: r.xVmax, v: r.Vmax, label: `largest shear ${fmt(r.Vmax, 1)} kN`, above: r.Vmax < 0 }]
      .concat(r.zeros.slice(0, 3).map(z => ({ x: z, v: 0, label: "shear zero", above: true, color: "var(--accent)" }))) });
  drawDiagram("svgBMD", r.xs, r.M, { unit: "M (kN·m)", sym: "M", unit2: "kN·m", dp: 0, dp2: 1,
    xticks: xt, flip: true,
    marks: [{ x: r.xMmax, v: r.Mmax, label: `${r.Mmax >= 0 ? "largest moment (sagging)" : "largest moment (hogging)"} ${fmt(r.Mmax, 0)} kN·m`,
      above: r.Mmax > 0 }] });
  document.getElementById("beamNote").textContent = b.name;
  document.getElementById("sfdNote").textContent =
    `largest shear ${fmt(r.Vmax, 1)} kN at x = ${r.xVmax.toFixed(1)} m`;
  document.getElementById("bmdNote").textContent =
    `largest moment ${fmt(Math.abs(r.Mmax), 0)} kN·m at x = ${r.xMmax.toFixed(1)} m`
    + (r.zeros.length ? `, shear zero at x = ${r.zeros.map(z => z.toFixed(1)).join(", ")} m` : "");
}
function makeDraggable(handle, svg, VW, cb) {
  let dragging = false;
  const toSvgX = ev => { const bb = svg.getBoundingClientRect();
    return (ev.clientX - bb.left) / bb.width * VW; };
  handle.addEventListener("pointerdown", ev => { dragging = true; handle.setPointerCapture(ev.pointerId); ev.stopPropagation(); });
  handle.addEventListener("pointermove", ev => { if (dragging) { cb(toSvgX(ev)); } });
  handle.addEventListener("pointerup", ev => { dragging = false; handle.releasePointerCapture(ev.pointerId); });
  handle.addEventListener("pointercancel", () => { dragging = false; });
}

export { BEAM_PRESETS, loadBeamPreset, solveBeamState, drawBeamMode, makeDraggable };
