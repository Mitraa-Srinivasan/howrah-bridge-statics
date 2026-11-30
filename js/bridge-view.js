/** The bridge elevation: members coloured by force, supports and reactions. */
import { ST } from "./state.js";
import { render } from "./refresh.js";
import { fmt, clamp } from "./core.js";
import { G, depthArm } from "./geometry.js";
import { el, txt, clear, forceColor, forceWidth, hoverable,
         drawPin, drawRoller, drawAnchorage, arrow } from "./draw.js";


/* ===================================================================
   BRIDGE ELEVATION
   =================================================================== */
function drawBridge() {
  const svg = document.getElementById("svgBridge");
  clear(svg);
  const R = ST.R;
  const VW = 1180, VH = 408;
  svg.setAttribute("viewBox", `0 0 ${VW} ${VH}`);

  // ---- choose the modelled extent for the current view ----
  let x0, x1, baseY, padL = 56, padR = 56;
  if (ST.view === "arm")       { x0 = -8; x1 = G.armLen + 8; }
  else if (ST.view === "susp") { x0 = G.armLen - 6; x1 = G.armLen + G.susp + 6; }
  else                         { x0 = -10; x1 = G.total + 10; }
  const s = (VW - padL - padR) / (x1 - x0);
  const X = mx => padL + (mx - x0) * s;
  baseY = ST.view === "whole" ? 252 : 330;
  const Y = my => baseY - my * s;

  const gGrid = el("g", {}, svg), gBack = el("g", {}, svg),
        gMem = el("g", {}, svg), gJ = el("g", {}, svg), gAnn = el("g", {}, svg);

  // ---- water + datum ----
  // the 40px strip must fit inside VH in every view (arm/span views keep baseY 330 for the 72 m tower)
  const waterY = baseY + (ST.view === "whole" ? 62 : 40);
  el("rect", { x: 0, y: waterY, width: VW, height: 40, fill: "#eef2f4" }, gGrid);   // a fixed strip, not a fill to the edge
  el("line", { x1: 0, y1: waterY, x2: VW, y2: waterY, stroke: "#b9c6ce", "stroke-width": 1.2 }, gGrid);
  for (let i = 0; i < 44; i++) {
    const wx = 14 + i * 27;
    el("path", { d: `M${wx} ${waterY + 11} q6 -3.4 12 0 t12 0`, fill: "none",
      stroke: "#cad7de", "stroke-width": 1 }, gGrid);
  }
  txt(gGrid, 18, waterY + 30, "Hooghly River", { size: 9.5, anchor: "start", fill: "#8fa3ad", ls: ".06em" });

  // ---- all three sub-structures, mapped into bridge coordinates ----
  const Fmax = Math.max(
    ...R.rA.forces.map(Math.abs), ...R.rS.forces.map(Math.abs), 1);

  // mapping helpers: model-x within a piece -> bridge-x
  const pieces = [
    { key: "A", lab: "left arm",       t: R.A.t, f: R.rA.forces, map: mx => mx,                  mirror: false },
    { key: "S", lab: "suspended span", t: R.S.t, f: R.rS.forces, map: mx => G.armLen + mx,       mirror: false },
    { key: "A2", lab: "right arm",     t: R.A.t, f: R.rA.forces, map: mx => G.total - mx,        mirror: true  }
  ];

  // deck + hangers first (behind the truss)
  const deckY = baseY + 17;
  el("line", { x1: X(G.anchorArm), y1: deckY, x2: X(G.total - G.anchorArm), y2: deckY,
    stroke: "var(--ink2)", "stroke-width": 3.4, "stroke-linecap": "round" }, gBack);
  el("line", { x1: X(G.anchorArm), y1: deckY + 4.6, x2: X(G.total - G.anchorArm), y2: deckY + 4.6,
    stroke: "var(--rule2)", "stroke-width": 1.6 }, gBack);
  // approach roads on the ground beyond the towers (anchor arms carry no deck load)
  [[0, G.anchorArm], [G.total - G.anchorArm, G.total]].forEach(([a, b]) => {
    el("line", { x1: X(a), y1: deckY, x2: X(b), y2: deckY, stroke: "var(--rule2)",
      "stroke-width": 2.4, "stroke-dasharray": "5 4" }, gBack);
  });
  // hangers at every lower-chord panel point of the main span
  pieces.forEach(p => {
    const xs = p.key === "S" ? R.xs_s : R.xs_a;
    xs.forEach(mx => {
      const bx = p.map(mx);
      if (bx < G.anchorArm - .5 || bx > G.total - G.anchorArm + .5) return;
      el("line", { x1: X(bx), y1: Y(0), x2: X(bx), y2: deckY, stroke: "var(--ink3)",
        "stroke-width": 1, opacity: .65 }, gBack);
    });
  });

  // ---- members ----
  const drawnPieces = pieces.filter(p =>
    ST.view === "whole" ? true : (ST.view === "arm" ? p.key === "A" : p.key === "S"));

  drawnPieces.forEach(p => {
    p.t.members.forEach((m, k) => {
      const a = p.t.joints[m.i], b = p.t.joints[m.j];
      const ax = X(p.map(a.x)), ay = Y(a.y), bx = X(p.map(b.x)), by = Y(b.y);
      const F = p.f[k];
      const isZero = Math.abs(F) < Fmax * 0.004;
      if (isZero && !ST.showZero) return;
      const sel = ST.selMember && ST.selMember.which === p.key && ST.selMember.k === k;
      const ln = el("line", { x1: ax, y1: ay, x2: bx, y2: by,
        stroke: sel ? "var(--ink)" : forceColor(F, Fmax),
        "stroke-width": sel ? forceWidth(F, Fmax) + 2.2 : forceWidth(F, Fmax),
        "stroke-linecap": "round",
        "stroke-dasharray": isZero ? "3 3" : null }, gMem);
      const L = p.t.len(k);
      hoverable(ln, `${p.lab}, ${m.tag}\n${p.t.joints[m.i].name}–${p.t.joints[m.j].name}`
        + `\nlength ${L.toFixed(1)} m\nforce ${fmt(F)} kN  ${F > 0 ? "tension" : F < 0 ? "compression" : "zero"}`);
      ln.addEventListener("click", e => {
        e.stopPropagation();
        ST.selMember = sel ? null : { which: p.key, k, piece: p.key === "S" ? "S" : "A" };
        render();
      });
      if (ST.showNums && Math.abs(F) > Fmax * 0.05) {
        const mxp = (ax + bx) / 2, myp = (ay + by) / 2;
        const ang = Math.atan2(by - ay, bx - ax) * 180 / Math.PI;
        txt(gAnn, mxp, myp - 3.2, fmt(Math.abs(F) / 1000, 1),
          { size: 8, mono: 1, fill: F > 0 ? "var(--tension)" : "var(--compression)",
            weight: 620, rot: Math.abs(ang) > 92 ? ang + 180 : ang });
      }
    });
    // joints
    p.t.joints.forEach(j => {
      el("circle", { cx: X(p.map(j.x)), cy: Y(j.y), r: ST.view === "whole" ? 1.7 : 2.6,
        fill: "var(--panel)", stroke: "var(--ink)", "stroke-width": 1 }, gJ);
    });
  });

  // ---- towers emphasised, piers, anchorages ----
  const towerXs = ST.view === "whole" ? [G.anchorArm, G.total - G.anchorArm]
                 : ST.view === "arm" ? [G.anchorArm] : [];
  towerXs.forEach(tx => {
    el("line", { x1: X(tx), y1: Y(0), x2: X(tx), y2: Y(G.dTower), stroke: "var(--ink)",
      "stroke-width": 2.6, opacity: .22 }, gBack);
    // pier down to the river bed
    el("rect", { x: X(tx) - 9, y: Y(0), width: 18, height: waterY - Y(0) + 34, rx: 2,
      fill: "#e8e2d6", stroke: "var(--ink2)", "stroke-width": 1.2 }, gBack);
    txt(gAnn, X(tx), Y(G.dTower) - 9, "tower", { size: 10, fill: "var(--ink3)" });
  });

  // ---- reactions ----
  const pierR = R.pier, anchR = R.anch;
  const Rscale = 42 / Math.max(Math.abs(pierR), Math.abs(anchR), 1);
  if (ST.view !== "susp") {
    const showX = ST.view === "whole" ? [G.anchorArm, G.total - G.anchorArm] : [G.anchorArm];
    showX.forEach(tx => arrow(gAnn, X(tx), waterY + 20, -Math.abs(pierR) * Rscale - 14,
      "var(--good)", fmt(pierR / 1000, 1) + " MN", "right"));
    const anchXs = ST.view === "whole" ? [0, G.total] : [0];
    anchXs.forEach(ax => {
      const yb = drawAnchorage(gAnn, X(ax), Y(0) + 4, anchR, "anchorage");
      // uplift means the anchorage pulls DOWN on the truss
      arrow(gAnn, X(ax), Y(0) - 2, anchR < 0 ? 34 : -34,
        anchR < 0 ? "var(--bad)" : "var(--good)",
        fmt(Math.abs(anchR) / 1000, 1) + " MN", "left");
    });
  } else {
    [G.armLen, G.armLen + G.susp].forEach(tx =>
      arrow(gAnn, X(tx), Y(0) + 62, -42,                       // below the support glyph, label clear of "on tip"
        "var(--good)", fmt(R.tipR / 1000, 1) + " MN", "right"));
    drawRoller(gAnn, X(G.armLen + G.susp), Y(0), 10, null);
    drawPin(gAnn, X(G.armLen), Y(0), 10, null);
    // labelled beside the glyph, so the reaction arrow below it stays clear of the text
    txt(gAnn, X(G.armLen) - 17, Y(0) + 6, "on tip", { size: 10, anchor: "end", fill: "var(--ink3)" });
    txt(gAnn, X(G.armLen + G.susp) + 17, Y(0) + 6, "on tip", { size: 10, anchor: "start", fill: "var(--ink3)" });
  }

  // ---- dimension line ----
  if (ST.view === "whole") {
    const dy = VH - 24;
    const marks = [[0, "0"], [G.anchorArm, "99"], [G.armLen, "242"],
      [G.armLen + G.susp, "414"], [G.total - G.anchorArm, "557"], [G.total, "656"]];
    el("line", { x1: X(0), y1: dy, x2: X(G.total), y2: dy, stroke: "var(--rule2)", "stroke-width": 1 }, gAnn);
    marks.forEach(([mx, lab]) => {
      el("line", { x1: X(mx), y1: dy - 4, x2: X(mx), y2: dy + 4, stroke: "var(--rule2)", "stroke-width": 1 }, gAnn);
      txt(gAnn, X(mx), dy - 8, lab, { size: 8.5, mono: 1, fill: "var(--ink3)" });
    });
    const seg = [[0, G.anchorArm, "anchor arm 99 m"], [G.anchorArm, G.armLen, "cantilever arm 143 m"],
      [G.armLen, G.armLen + G.susp, "suspended span 172 m"],
      [G.armLen + G.susp, G.total - G.anchorArm, "cantilever arm 143 m"],
      [G.total - G.anchorArm, G.total, "anchor arm 99 m"]];
    seg.forEach(([a, b, lab]) => {
      txt(gAnn, (X(a) + X(b)) / 2, dy + 14, lab, { size: 8.8, fill: "var(--ink3)" });
      el("line", { x1: X(a) + 2, y1: dy, x2: X(b) - 2, y2: dy, stroke: "var(--ink3)", "stroke-width": 1.6 }, gAnn);
    });
    txt(gAnn, (X(G.anchorArm) + X(G.total - G.anchorArm)) / 2, 22,
      "main span 457 m between tower centres, with no pier in the navigable channel",
      { size: 10, fill: "var(--ink3)", ls: ".02em" });
  } else {
    txt(gAnn, padL, 22, ST.view === "arm"
      ? "One arm, from the anchorage over the tower to the cantilever tip"
      : "Suspended span, simply supported on the two cantilever tips",
      { size: 10.5, fill: "var(--ink3)", anchor: "start" });
  }
  svg.addEventListener("click", () => { if (ST.selMember) { ST.selMember = null; render(); } });

  document.getElementById("bridgeTitle").textContent =
    ST.view === "whole" ? "Elevation, whole bridge"
    : ST.view === "arm" ? "Elevation, one arm" : "Elevation, suspended span";
  document.getElementById("bridgeNote").textContent =
    `largest force ${fmt(Fmax / 1000, 1)} MN`;
}

export { drawBridge };
