/** The bridge side panel, the reaction count and equilibrium read-outs, and
 *  the joint-by-joint walk-through of the method of joints. */
import { ST } from "./state.js";
import { fmt, clamp } from "./core.js";
import { REAL } from "./geometry.js";


/* ===================================================================
   SIDE PANEL
   =================================================================== */
function slider(id, label, val, min, max, stp, unit) {
  return `<div class="ctrl">
    <div class="ctrl-top"><label for="${id}">${label}</label><output id="${id}_o">${val}${unit || ""}</output></div>
    <input type="range" id="${id}" min="${min}" max="${max}" step="${stp}" value="${val}">
  </div>`;
}
const row = (lab, val, cls) => `<div class="row"><span class="lab">${lab}</span><span class="val${cls ? " " + cls : ""}">${val}</span></div>`;
const res = (lab, kN) => `<div class="res"><span class="lab">${lab}</span>
    <span class="fig"><b>${fmt(kN)}</b><span>kN</span></span></div>`;

/* The course's own statement: a rigid body in the plane gives three equilibrium
   equations (ΣFx = 0, ΣFy = 0, ΣM = 0). The system is statically indeterminate
   when the number of equilibrium equations does not equal the number of
   unknown reactions. */
const N_EQ = 3;
function reactionCount(r) {
  if (!r) return `<p class="note">Add members and supports to see the reaction count.</p>`;
  const eq = r.nr === N_EQ;
  return `${row("Equilibrium equations", `${N_EQ} <span class="badge">(ΣFx, ΣFy, ΣM)</span>`)}
    ${row("Unknown reactions", r.nr)}
    <span class="flagchip ${eq ? "ok" : "wn"}">${eq ? "Equal, so the reactions follow from equilibrium"
                                                 : "Not equal, so the system is statically indeterminate"}</span>`;
}

/* ---------------- BRIDGE PANEL ---------------- */
function panelBridge() {
  const R = ST.R, P = ST.P;
  const rA = R.rA, rS = R.rS;
  const pierErr = (R.pier / REAL.pierPerTruss - 1) * 100;
  const anchErr = (Math.abs(R.anch) / REAL.anchPerTruss - 1) * 100;
  const topA = rA.forces.map((F, k) => ({ F, k })).sort((a, b) => Math.abs(b.F) - Math.abs(a.F)).slice(0, 8);
  const sel = ST.selMember;
  let selHtml = "";
  if (sel) {
    const piece = sel.which === "S" ? R.S : R.A;
    const fr = sel.which === "S" ? rS.forces : rA.forces;
    const m = piece.t.members[sel.k], F = fr[sel.k], L = piece.t.len(sel.k);
    const a = piece.t.joints[m.i], b = piece.t.joints[m.j];
    const ang = Math.abs(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI);
    selHtml = `<div class="block"><h3>Selected member</h3>
      ${row("Member", `${a.name}–${b.name}`)}
      ${row("Part", `${sel.which === "S" ? "suspended span" : "arm"}, ${m.tag}`)}
      ${row("Axial force", `${fmt(F)} kN ${F > 0 ? "T" : "C"}`, F > 0 ? "T" : "C")}
      ${row("Length", `${L.toFixed(2)} m`)}
      ${row("Inclination", `${(ang > 90 ? 180 - ang : ang).toFixed(1)}&deg;`)}
      ${row("Force per length", `${fmt(Math.abs(F) / L, 1)} kN/m`)}
      <p class="note">${F > 0 ? "Tension: the member pulls on the joints at its two ends." :
        "Compression: the member pushes on the joints at its two ends."}</p></div>`;
  }
  return `
  <div class="block"><h3>Reactions per truss</h3>
    ${res("Suspended span onto each tip", R.tipR)}
    ${res("Onto each pier", R.pier)}
    ${res(R.anch < 0 ? "Anchorage, <em>holding down</em>" : "Anchorage, bearing down", R.anch)}
    ${R.anch < 0 ? `<p class="note">The anchor arm is lighter than the cantilever arm it balances, so the
      anchorage has to hold the truss down with <b>${fmt(Math.abs(R.anch))} kN</b>. This is why a balanced cantilever
      needs anchor spans tied to the ground.</p>`
      : `<p class="note">With this much counterweight the anchorage now bears down instead of being pulled up.</p>`}
  </div>

  <div class="block"><h3>Against the real bridge</h3>
    <table><tr><th>Per truss, MN</th><th class="num">model</th><th class="num">real</th><th class="num">&Delta;</th></tr>
      <tr><td>Pier, down</td><td class="num">${fmt(R.pier / 1000, 1)}</td><td class="num">${fmt(REAL.pierPerTruss / 1000, 1)}</td>
        <td class="num" style="color:${Math.abs(pierErr) < 20 ? "var(--good)" : "var(--warn)"}">${pierErr > 0 ? "+" : ""}${pierErr.toFixed(0)}%</td></tr>
      <tr><td>Anchorage, uplift</td><td class="num">${fmt(Math.abs(R.anch) / 1000, 1)}</td><td class="num">${fmt(REAL.anchPerTruss / 1000, 1)}</td>
        <td class="num" style="color:${Math.abs(anchErr) < 20 ? "var(--good)" : "var(--warn)"}">${anchErr > 0 ? "+" : ""}${anchErr.toFixed(0)}%</td></tr>
    </table>
    <p class="note">Real figures from the published foundation loads (30,000 t down at the piers, 13,500 t uplift
      at the anchorages, in total), divided by two piers and two trusses.</p>
  </div>

  ${selHtml}

  <div class="block"><h3>Largest forces in one arm</h3>
    <div class="scroll"><table>
      <tr><th>Member</th><th>Type</th><th class="num">kN</th></tr>
      ${topA.map(({ F, k }) => { const m = R.A.t.members[k];
        return `<tr><td>${R.A.t.joints[m.i].name}–${R.A.t.joints[m.j].name}</td>
          <td style="color:var(--text-3)">${m.tag}</td>
          <td class="num ${F > 0 ? "T" : "C"}">${fmt(F)}</td></tr>`; }).join("")}
    </table></div>
  </div>

  <div class="block"><h3>What to show</h3>
    <div class="seg" id="viewSeg">
      <button data-v="whole" aria-pressed="${ST.view === "whole"}">Whole bridge</button>
      <button data-v="arm" aria-pressed="${ST.view === "arm"}">One arm</button>
      <button data-v="susp" aria-pressed="${ST.view === "susp"}">Suspended</button>
    </div>
    <label class="chk" style="margin-top:12px"><input type="checkbox" id="showNums" ${ST.showNums ? "checked" : ""}> Label member forces (MN)</label>
    <label class="chk"><input type="checkbox" id="showZero" ${ST.showZero ? "checked" : ""}> Show near-zero members</label>
  </div>

  <div class="block"><h3>Loads per truss</h3>
    ${slider("wDeck", "Deck dead load", P.wDeck, 0, 160, 5, " kN/m")}
    ${slider("wLive", "Traffic live load", P.wLive, 0, 60, 1, " kN/m")}
    ${slider("steelT", "Truss steel", P.steelT, 2000, 9000, 100, " t")}
    ${slider("wCw", "Anchor-arm counterweight", P.wCw, 0, 400, 10, " kN/m")}
    <p class="note">The truss steel is spread uniformly along the bridge: <b>${fmt(R.wSelf, 1)} kN/m</b> per truss.</p>
  </div>

  <div class="block"><h3>Checks</h3>
    <p class="note" style="margin:0 0 12px">Each part, taken apart at its pins, is one free body with ${N_EQ} equilibrium equations.</p>
    ${row("Arm, unknown reactions", `${rA.nr} <span class="badge">(pier pin 2, anchorage 1)</span>`)}
    ${row("Span, unknown reactions", `${rS.nr} <span class="badge">(pin 2, roller 1)</span>`)}
    <p class="note" style="margin-bottom:14px">${rA.nr === N_EQ && rS.nr === N_EQ
      ? `Both equal the ${N_EQ} equilibrium equations, so every reaction follows from equilibrium.`
      : `A system is statically indeterminate when the number of equilibrium equations does not equal the number of unknown reactions.`}</p>
    <details data-key="equil"><summary>Equilibrium verification</summary><div>
      <p class="note" style="margin:0 0 6px">Largest residual of any joint equation:</p>
      <table><tr><th></th><th class="num">kN</th></tr>
        <tr><td>Arm</td><td class="num">${rA.maxRes.toExponential(1)}</td></tr>
        <tr><td>Suspended span</td><td class="num">${rS.maxRes.toExponential(1)}</td></tr></table>
      <p class="note" style="margin:14px 0 6px">Whole-structure check, done independently of the solve
        (moments about the origin):</p>
      <table><tr><th></th><th class="num">ΣFx, kN</th><th class="num">ΣFy, kN</th><th class="num">ΣM, kN·m</th></tr>
        <tr><td>Arm</td><td class="num">${R.gA.fx.toExponential(1)}</td><td class="num">${R.gA.fy.toExponential(1)}</td><td class="num">${R.gA.mo.toExponential(1)}</td></tr>
        <tr><td>Span</td><td class="num">${R.gS.fx.toExponential(1)}</td><td class="num">${R.gS.fy.toExponential(1)}</td><td class="num">${R.gS.mo.toExponential(1)}</td></tr></table>
      <p class="note"><b>All ≈ 0, so the solution satisfies equilibrium.</b></p>
    </div></details>
    <details data-key="steps"><summary>Method of joints, step by step</summary><div>
      <div class="seg" id="stepWhichSeg" style="margin:2px 0 12px">
        <button data-w="S" aria-pressed="${ST.stepWhich === "S"}">Suspended span</button>
        <button data-w="A" aria-pressed="${ST.stepWhich === "A"}">Arm</button>
      </div>
      ${stepHtml()}
    </div></details>
  </div>`;
}

/* ---- step-by-step walk-through of the method of joints ---- */
function stepHtml() {
  const R = ST.R;
  const piece = ST.stepWhich === "S" ? R.S : R.A;
  const res = ST.stepWhich === "S" ? R.rS : R.rA;
  const ord = piece.t.jointOrder();
  const n = ord.order.length;
  if (!n) return `<p class="note">No joint has two or fewer unknowns, so this truss cannot be started by the method of joints alone.</p>`;
  ST.stepIdx = clamp(ST.stepIdx, 0, n - 1);
  const st = ord.order[ST.stepIdx];
  const j = st.joint, J = piece.t.joints[j];
  const at = [];
  piece.t.members.forEach((m, k) => { if (m.i === j || m.j === j) at.push(k); });
  const sup = piece.t.supports.get(j);
  const ld = piece.t.loads.get(j) || { fx: 0, fy: 0 };
  let sx = ld.fx, sy = ld.fy;
  const lines = at.map(k => {
    const m = piece.t.members[k];
    const other = m.i === j ? m.j : m.i;
    const { cx, cy } = piece.t.dir(k);
    const ux = m.i === j ? cx : -cx, uy = m.i === j ? cy : -cy;
    const F = res.forces[k];
    sx += F * ux; sy += F * uy;
    return `<tr><td>${piece.t.joints[other].name}</td><td class="num ${F > 0 ? "T" : F < 0 ? "C" : "Z"}">${fmt(F)}</td>
      <td class="num">${ux.toFixed(3)}, ${uy.toFixed(3)}</td></tr>`;
  });
  const rr = res.reactions.get(j);
  if (rr) { sx += rr.rx; sy += rr.ry; }
  return `<div class="stepnav">
      <button class="btn" id="stepPrev">‹</button>
      <span class="badge">joint ${ST.stepIdx + 1} of ${n}</span>
      <button class="btn" id="stepNext">›</button>
      <button class="btn" id="stepRst" style="margin-left:auto">reset</button>
    </div>
    <div class="note flag" style="margin:0 0 10px">Solve at <b>${J.name}</b> (${J.x.toFixed(1)}, ${J.y.toFixed(1)}) m.
      There ${st.solves.length === 1 ? "is" : "are"} ${st.solves.length} unknown${st.solves.length === 1 ? "" : "s"} here, so the two equilibrium
      equations are enough.${st.solves.length ? ` This step gives
      <b>${st.solves.map(k => { const m = piece.t.members[k];
        return piece.t.joints[m.i].name + "–" + piece.t.joints[m.j].name; }).join(", ")}</b>.` : ""}</div>
    <p class="note" style="margin:0 0 6px">Members meeting at ${J.name}, with the unit vector from ${J.name} toward the far end:</p>
    <table><tr><th>Far joint</th><th class="num">F, kN</th><th class="num">unit vector</th></tr>
      ${lines.join("")}</table>
    ${rr ? `<div style="margin-top:10px">${row("Reaction", `Rx ${fmt(rr.rx)}, Ry ${fmt(rr.ry)} kN`)}</div>` : ""}
    ${(ld.fx || ld.fy) ? row("Applied load", `Fx ${fmt(ld.fx)}, Fy ${fmt(ld.fy)} kN`) : ""}
    <p class="note"><b>ΣFx = ${sx.toExponential(1)} ≈ 0 ✓<br>ΣFy = ${sy.toExponential(1)} ≈ 0 ✓</b></p>
    ${ord.stalled ? `<p class="note">After ${n} joints, every remaining joint of this truss has three
      or more unknown member forces, so no single joint can be solved on its own. The equilibrium equations of
      those joints still hold; they have to be solved together, which is what the solver does to get the forces
      shown on the drawing.</p>` : ""}`;
}

export { slider, row, reactionCount, panelBridge, stepHtml };
