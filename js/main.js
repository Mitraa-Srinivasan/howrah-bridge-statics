/**
 * Entry point: builds the about tab, wires every control, and boots the app.
 *
 * Loaded as an ES module, so it needs to be served over http(s).
 * Opening index.html straight off disk will not work - see README.
 */
import { ST } from "./state.js";
import { setRenderer, setPanelRenderer } from "./refresh.js";
import { analyseBridge } from "./geometry.js";
import { drawBridge } from "./bridge-view.js";
import { bridgeEquivalentBeam, drawBridgeBeam } from "./diagrams.js";
import { BEAM_PRESETS, loadBeamPreset, drawBeamMode } from "./beam-mode.js";
import { loadBuildPreset, drawBuild } from "./build-mode.js";
import { panelBridge } from "./panel-bridge.js";
import { panelBeam, panelBuild, panelAbout } from "./panels-other.js";


/* ===================================================================
   ABOUT PROSE
   =================================================================== */
function fillAbout() {
  document.getElementById("aboutProse").innerHTML = `
<h3>The real bridge</h3>
<p>Rabindra Setu, still universally called the Howrah Bridge, opened in 1943 across the Hooghly at Kolkata.
It is a <b>suspension-type balanced cantilever</b>: 705 m long overall, with a main span of 457 m between the
tower centres and no pier anywhere in the navigable channel. From each tower a 143 m cantilever arm reaches
out over the water, balanced by a 99 m anchor arm tied down on land behind it. The two arms stop short of
meeting, and a 172 m <b>suspended span</b> is hung between their tips. It used 26,500 tons of steel, of which
23,000 tons was Tata Steel's Tiscrom high-tensile alloy.</p>
<p>The arms are deep trusses whose verticals are split at mid-height by an extra joint; the suspended span is a
shallower truss with a vertical at every panel point and one diagonal per panel. The deck does not sit on top: it hangs from the lower-chord panel points on 39 pairs of hangers, and the road beyond
each tower rests on the ground, so the anchor arms carry no deck load at all.</p>

<h3>How it is analysed: frames and machines</h3>
<p>The suspended span is not continuous with the arms. At each end it is connected to a cantilever tip by a
<b>pin</b> (the expansion joint). That makes the bridge a structure of several parts joined by pins, which is
exactly the situation covered under <i>frames and machines</i>: take the structure apart at its pin
connections, draw a free-body diagram of each part, and apply equilibrium to each part in turn. Here that
gives three parts:</p>
<ul>
<li>the <b>suspended span</b>, simply supported on the two cantilever tips. Its free-body diagram has three
unknown reactions, which the three equilibrium equations give directly;</li>
<li>at each pin, the force the tip exerts on the span is equal and opposite to the force the span exerts on the
tip, so the span's end reactions act on the tips as <b>downward point loads</b>;</li>
<li>each <b>arm</b> sits on its pier and its anchorage, again with three unknown reactions, and carries that
tip load along with its own loads.</li>
</ul>
<p>With the reactions on each part known, the member forces in each truss follow from the method of joints.</p>

<h3>What this model simplifies</h3>
<table>
<tr><th>Real bridge</th><th>This model</th><th>Why it is acceptable</th></tr>
<tr><td>Two main trusses braced together in 3D, plus wind bracing and portals</td>
    <td>One planar truss carrying half of everything</td>
    <td>Gravity load splits almost equally between the two trusses. Wind needs the 3D model.</td></tr>
<tr><td>39 pairs of hangers, panels about 12 m</td>
    <td>17 panels across the main span, about 24 m each</td>
    <td>Each model panel point carries the load of two real ones. The total load, and so the reactions, are unchanged.</td></tr>
<tr><td>Riveted gusset plates, members continuous over several panels</td>
    <td>Frictionless pins, every member axial only</td>
    <td>The standard truss idealisation. It ignores secondary bending, typically a few per cent.</td></tr>
<tr><td>Towers are built-up posts with internal bracing and a road portal</td>
    <td>A single deep vertical at the tower station, with the tower's own weight added at the pier</td>
    <td>The tower's job here is to carry the truss reaction straight down into the monolith.</td></tr>
<tr><td>Truss depth varies continuously; steel section changes member by member</td>
    <td>Depth 9 m at the anchorage, 72 m at the tower, 21 m at the tip; truss self weight spread uniformly, a single value per metre</td>
    <td>Keeps the distinctive profile, and a uniform load is easy to check by hand.</td></tr>
<tr><td>Live load from 6 lanes, trams, and up to 150,000 pedestrians a day</td>
    <td>A uniform line load you set, over the whole main span</td>
    <td>Gives the reactions and member forces for the deck fully loaded.</td></tr>
</table>

<h3>How close does it get?</h3>
<p>The published foundation loads give an independent check that has nothing to do with the truss analysis:
30,000 tons bearing down at the main piers and 13,500 tons of <i>uplift</i> at the anchorages, in total. Divided
by two piers and two trusses, that is about 73.6 MN down per truss at a pier and 33.1 MN of uplift per truss at
an anchorage. Load estimates are built from first principles: a 130 mm deck slab, a steel floor system,
traffic, and 4,000 t of truss steel per truss spread uniformly along its length (about 60 kN/m). With these, the
model lands within roughly 6% on both the pier load and the uplift. For a planar model with 24 m panels and pinned joints, that is about as close as it
is reasonable to expect.</p>
<p>The uplift is the result worth dwelling on. The anchor arm is shorter and shallower than the cantilever arm
it balances, so it loses the moment contest: the anchorage has to hold the truss <i>down</i>. Turn the
counterweight slider up in Bridge mode and watch the uplift fall to zero. That is exactly why real
balanced cantilevers are built with heavy anchor spans tied into the ground.</p>

<h3>Sources for the geometry</h3>
<p>Span lengths, tower height, truss types, hanger count, steel tonnage and foundation loads were taken from
published descriptions of the bridge and cross-checked between sources where they disagreed. The suspended span
appears as both 564 ft and 171&ndash;172 m, which agree (564 ft = 171.9 m); the arms as 325 ft / 99 m and
468 ft / 142&ndash;143 m. The arm lengths and suspended span sum to the stated 457 m main span, which is a useful
consistency check. Panel counts and truss depths are not published member by member, so the profile here is
proportioned to match the bridge's published elevation and overall dimensions. It is a faithful
simplification, not the 1943 drawing.</p>`;
}


/* ---------------- side panel dispatcher ---------------- */
function renderPanel() {
  const side = document.getElementById("side");
  // the panel is rebuilt from scratch, so carry over which disclosures were open
  // (and the scroll position), or stepping through joints would keep closing them
  const open = new Set([...side.querySelectorAll("details[open][data-key]")].map(d => d.dataset.key));
  const scroll = side.scrollTop;
  if (ST.mode === "bridge")       side.innerHTML = panelBridge();
  else if (ST.mode === "beam")    side.innerHTML = panelBeam();
  else if (ST.mode === "build")   side.innerHTML = panelBuild();
  else if (ST.mode === "about")   side.innerHTML = panelAbout();
  side.querySelectorAll("details[data-key]").forEach(d => { if (open.has(d.dataset.key)) d.open = true; });
  side.scrollTop = scroll;
  wirePanel();
}

/* ===================================================================
   WIRING
   =================================================================== */
function recompute() {
  const R = analyseBridge(ST.P);
  R.eqBeam = bridgeEquivalentBeam(ST.P, R.wSelf, R.tipR);
  ST.R = R;
}
function render() {
  if (ST.mode === "bridge") { recompute(); drawBridge(); drawBridgeBeam(); }
  else if (ST.mode === "beam") drawBeamMode();
  else if (ST.mode === "build") drawBuild();
  renderPanel();
}
function wirePanel() {
  const on = (id, ev, fn) => { const e = document.getElementById(id); if (e) e.addEventListener(ev, fn); };
  // sliders that feed ST.P
  [["wDeck", v => ST.P.wDeck = v], ["wLive", v => ST.P.wLive = v],
   ["steelT", v => ST.P.steelT = v], ["wCw", v => ST.P.wCw = v]].forEach(([id, set]) => {
    const e = document.getElementById(id);
    if (!e) return;
    e.addEventListener("input", () => {
      set(Number(e.value));
      const o = document.getElementById(id + "_o");
      if (o) o.textContent = e.value + (o.textContent.match(/[a-zA-Z/·]+$/) || [""])[0].replace(/^[\d.]+/, "");
      softRender();
    });
  });
  on("showNums", "change", e => { ST.showNums = e.target.checked; render(); });
  on("showZero", "change", e => { ST.showZero = e.target.checked; render(); });
  const vs = document.getElementById("viewSeg");
  if (vs) vs.querySelectorAll("button").forEach(b =>
    b.addEventListener("click", () => { ST.view = b.dataset.v; ST.selMember = null; render(); }));
  const sw = document.getElementById("stepWhichSeg");
  if (sw) sw.querySelectorAll("button").forEach(b =>
    b.addEventListener("click", () => { ST.stepWhich = b.dataset.w; ST.stepIdx = 0; renderPanel(); }));
  on("stepPrev", "click", () => { ST.stepIdx = Math.max(0, ST.stepIdx - 1); renderPanel(); });
  on("stepNext", "click", () => { ST.stepIdx++; renderPanel(); });
  on("stepRst", "click", () => { ST.stepIdx = 0; renderPanel(); });

  // beam
  on("beamPreset", "change", e => { loadBeamPreset(e.target.value); render(); });
  on("beamL", "input", e => { const nl = Number(e.target.value), b = ST.beam, f = nl / b.L;
    b.sup = b.sup.map(s => s * f); b.pl.forEach(p => p.x *= f);
    b.ud.forEach(u => { u.x1 *= f; u.x2 *= f; }); b.L = nl; render(); });
  (ST.beam ? ST.beam.ud : []).forEach((u, i) => on("bud" + i, "input", e => { u.w = Number(e.target.value); render(); }));
  (ST.beam ? ST.beam.pl : []).forEach((p, i) => on("bpl" + i, "input", e => { p.P = Number(e.target.value); render(); }));
  on("addPL", "click", () => { ST.beam.pl.push({ x: ST.beam.L * .35, P: Math.round(ST.beam.L * 8) }); render(); });
  on("addUD", "click", () => { ST.beam.ud.push({ x1: 0, x2: ST.beam.L, w: 20 }); render(); });
  on("clrLoads", "click", () => { ST.beam.pl = []; ST.beam.ud = []; ST.beam.mo = []; render(); });

  // build
  const tg = document.getElementById("toolSeg");
  if (tg) tg.querySelectorAll("button").forEach(b =>
    b.addEventListener("click", () => { ST.build.tool = b.dataset.t; ST.build.pending = null; render(); }));
  document.querySelectorAll("[data-bp]").forEach(b =>
    b.addEventListener("click", () => { loadBuildPreset(b.dataset.bp); render(); }));
}
/* light-touch update while dragging a slider: redraw canvas, not the whole panel */
let softTimer = null;
function softRender() {
  if (ST.mode === "bridge") { recompute(); drawBridge(); drawBridgeBeam(); }
  else if (ST.mode === "beam") drawBeamMode();
  clearTimeout(softTimer);
  softTimer = setTimeout(renderPanel, 160);
}

/* ===================================================================
   BOOT
   =================================================================== */
setRenderer(render);
setPanelRenderer(renderPanel);

document.querySelectorAll(".tab").forEach(t => t.addEventListener("click", () => {
  ST.mode = t.dataset.mode;
  document.getElementById("side").scrollTop = 0;
  document.querySelectorAll(".tab").forEach(o => o.setAttribute("aria-selected", o === t));
  ["bridge", "beam", "build", "about"].forEach(m => {
    const sec = document.getElementById("m-" + m);
    if (sec) sec.classList.toggle("hidden", m !== ST.mode);   // a missing section must not break tab switching
  });
  render();
}));
loadBeamPreset("suspended");
loadBuildPreset("arm");
fillAbout();
render();
document.documentElement.setAttribute("data-booted", "1");
