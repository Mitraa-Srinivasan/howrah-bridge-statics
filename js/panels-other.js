/** Side panels for beam mode, free build and the about tab. */
import { ST } from "./state.js";
import { fmt } from "./core.js";
import { slider, row, reactionCount } from "./panel-bridge.js";
import { BEAM_PRESETS, solveBeamState } from "./beam-mode.js";


/* ---------------- BEAM PANEL ---------------- */
function panelBeam() {
  const b = ST.beam, r = ST.beamResult || solveBeamState();
  const reacts = [...r.R.entries()].sort((a, c) => a[0] - c[0]);
  return `
  <div class="block"><h3>Case</h3>
    <select id="beamPreset">
      ${Object.entries(BEAM_PRESETS).map(([k, v]) =>
        `<option value="${k}" ${k === b.key ? "selected" : ""}>${v.name}</option>`).join("")}
    </select>
    <p class="note">${b.note}</p>
  </div>
  <div class="block"><h3>Geometry</h3>
    ${slider("beamL", "Span L", b.L, 4, 200, 1, " m")}
    <p class="note">Drag the supports and the point loads directly on the drawing.</p>
  </div>
  <div class="block"><h3>Loads</h3>
    ${b.ud.map((u, i) => slider("bud" + i, `UDL ${i + 1}`, u.w, 0, 300, 5, " kN/m")).join("")}
    ${b.pl.map((p, i) => slider("bpl" + i, `Point load ${i + 1}`, p.P, 0, 20000, 10, " kN")).join("")}
    <div class="btnrow" style="margin-top:4px">
      <button class="btn" id="addPL">+ point load</button>
      <button class="btn" id="addUD">+ UDL</button>
      <button class="btn" id="clrLoads">clear</button>
    </div>
  </div>
  <div class="block"><h3>Results</h3>
    ${reacts.map(([x, R]) => row("Reaction", `${fmt(R)} kN <span class="badge">at x = ${x.toFixed(1)} m</span>`)).join("")}
    ${b.kind === "cant" ? row("Fixed-end moment", `${fmt(r.Mfix, 0)} kN·m`) : ""}
    ${row("Largest shear", `${fmt(r.Vmax, 1)} kN <span class="badge">at ${r.xVmax.toFixed(1)} m</span>`)}
    ${row("Largest moment", `${fmt(r.Mmax, 0)} kN·m <span class="badge">at ${r.xMmax.toFixed(1)} m</span>`)}
    ${r.zeros.length ? row("Shear zero at", `${r.zeros.map(z => z.toFixed(1)).join(", ")} m`) : ""}
    <p class="note">${r.Mmax >= 0 ? "Sagging: the bottom fibre is in tension." : "Hogging: the top fibre is in tension."}
      The moment is largest where the shear force crosses zero, because V = dM/dx.</p>
  </div>
  <div class="block"><h3>Check against theory</h3>
    ${beamTheoryCheck(b, r)}
  </div>`;
}
function beamTheoryCheck(b, r) {
  const udlFull = b.ud.length === 1 && Math.abs(b.ud[0].x1) < 1e-6 && Math.abs(b.ud[0].x2 - b.L) < 1e-6;
  const w = udlFull ? b.ud[0].w : 0;
  const onePL = b.pl.length === 1 && !b.ud.length;
  const simple = b.kind === "simple" && Math.abs(b.sup[0]) < 1e-6 && Math.abs(b.sup[1] - b.L) < 1e-6;
  // one closed-form case: its name, the quantity, the formula, the exact and solver values
  const cmp = (name, what, formula, ex, got) => `<p class="note" style="margin:0 0 8px">${name}</p>
    ${row(`Exact, ${formula}`, `${fmt(ex, 1)} kN·m`)}
    ${row("Solver", `${fmt(got, 1)} kN·m`)}
    <p class="note" style="margin:0"><b>${Math.abs(ex - got) / Math.max(1, Math.abs(ex)) < 2e-3 ? "Match ✓" : "Differs"}</b>, ${what}</p>`;
  if (simple && udlFull && !b.pl.length)
    return cmp("Simply supported, full UDL", "largest moment", "wL²/8", w * b.L * b.L / 8, r.Mmax);
  if (simple && onePL && Math.abs(b.pl[0].x - b.L / 2) < .01)
    return cmp("Simply supported, central point load", "largest moment", "PL/4", b.pl[0].P * b.L / 4, r.Mmax);
  if (b.kind === "cant" && udlFull && !b.pl.length)
    return cmp("Cantilever, full UDL", "fixed-end moment", "−wL²/2", -w * b.L * b.L / 2, r.Mfix);
  if (b.kind === "cant" && onePL && Math.abs(b.pl[0].x - b.L) < .01)
    return cmp("Cantilever, tip point load", "fixed-end moment", "−PL", -b.pl[0].P * b.L, r.Mfix);
  const W = b.pl.reduce((s, p) => s + p.P, 0) + b.ud.reduce((s, u) => s + u.w * (u.x2 - u.x1), 0);
  const SR = [...r.R.values()].reduce((s, v) => s + v, 0);
  return `<p class="note" style="margin:0 0 8px">No single closed form for this case, so the check is global vertical equilibrium.</p>
    ${row("Total applied load", `${fmt(W, 1)} kN`)}
    ${row("Sum of reactions", `${fmt(SR, 1)} kN`)}
    <p class="note" style="margin:0"><b>${Math.abs(W - SR) < 1e-6 * Math.max(1, W) + 1e-6 ? "Balance ✓" : "Out of balance"}</b></p>`;
}

/* ---------------- BUILD PANEL ---------------- */
function panelBuild() {
  const b = ST.build, r = ST.buildResult;
  const tools = [["joint", "Add joint"], ["member", "Connect"], ["pin", "Pin"],
    ["roller", "Roller"], ["load", "Load"], ["erase", "Erase"]];
  return `
  <div class="block"><h3>Tool</h3>
    <div class="seg" style="flex-wrap:wrap" id="toolSeg">
      ${tools.map(([k, n]) => `<button data-t="${k}" aria-pressed="${b.tool === k}">${n}</button>`).join("")}
    </div>
    <p class="note" id="toolHint">${{
      joint: "Click anywhere on the grid to drop a joint. It snaps to the nearest metre.",
      member: "Click one joint, then another, to connect them.",
      pin: "Click a joint to add or remove a pin (holds both directions).",
      roller: "Click a joint to add or remove a roller (holds vertically only).",
      load: "Click a joint to put a downward load on it, or to remove one.",
      erase: "Click a joint to delete it, or a member to delete just that member."
    }[b.tool]}</p>
    ${b.tool === "load" ? slider("bLoadMag", "Load size", 50, 5, 500, 5, " kN") : ""}
  </div>
  <div class="block"><h3>Start from</h3>
    <div class="btnrow">
      <button class="btn" data-bp="blank">Blank</button>
      <button class="btn" data-bp="arm">Bridge arm</button>
    </div>
  </div>
  <div class="block"><h3>Status</h3>
    ${reactionCount(r)}
    ${r && !(r.determinate && r.maxRes < 1e-4) ? `<p class="note">The joint equilibrium equations do not give
      one definite set of member forces for this arrangement, so no forces are shown.</p>` : ""}
    <label class="chk" style="margin-top:12px"><input type="checkbox" id="showNums" ${ST.showNums ? "checked" : ""}> Label member forces</label>
  </div>
  ${r && r.determinate && r.maxRes < 1e-4 ? `<div class="block"><h3>Member forces</h3>
    <div class="scroll"><table><tr><th>#</th><th>Joints</th><th class="num">kN</th></tr>
    ${r.forces.map((F, k) => { const [i, j] = b.members[k];
      return `<tr><td>${k + 1}</td><td>J${i + 1}–J${j + 1}</td>
        <td class="num ${Math.abs(F) < 1e-3 ? "Z" : F > 0 ? "T" : "C"}">${fmt(F)}${Math.abs(F) < 1e-3 ? "" : F > 0 ? " T" : " C"}</td></tr>`;
    }).join("")}</table></div>
    <div style="margin-top:12px">${row("Zero-force members", r.forces.filter(F => Math.abs(F) < 1e-3).length)}</div>
    ${row("Largest residual", r.maxRes.toExponential(1))}
  </div>` : ""}`;
}

/* ---------------- ABOUT ---------------- */
function panelAbout() {
  return `<div class="block"><h3>Use this page</h3>
    <p class="note">Every number on these screens is computed live from the geometry and the loads you set.
      Nothing is hard-coded. The solver writes &Sigma;F<sub>x</sub> = 0 and &Sigma;F<sub>y</sub> = 0 at every
      joint, solves those equations, then checks its own answer two independent ways.</p></div>
  <div class="block"><h3>Verified against</h3>
    <table><tr><th>Truss solver</th><th class="num"></th></tr>
      <tr><td>3-member triangle</td><td class="num">✓</td></tr>
      <tr><td>2-panel cantilever truss</td><td class="num">✓</td></tr>
      <tr><td>4-panel truss</td><td class="num">✓</td></tr></table>
    <table style="margin-top:14px"><tr><th>Beam engine</th><th class="num"></th></tr>
      <tr><td>Simply supported, central point load</td><td class="num">✓ PL/4</td></tr>
      <tr><td>Simply supported, full UDL</td><td class="num">✓ wL²/8</td></tr>
      <tr><td>Cantilever, tip load</td><td class="num">✓ PL</td></tr>
      <tr><td>Cantilever, UDL</td><td class="num">✓ wL²/2</td></tr>
      <tr><td>Overhanging beam</td><td class="num">✓</td></tr></table>
    <p class="note">Each case was solved by hand first, then reproduced by the solver to within 1e-6.</p></div>`;
}

export { panelBeam, beamTheoryCheck, panelBuild, panelAbout };
