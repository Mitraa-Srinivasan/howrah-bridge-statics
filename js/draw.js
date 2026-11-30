/** Small SVG drawing helpers shared by every view. */


/* ===================================================================
   SVG HELPERS
   =================================================================== */
const NS = "http://www.w3.org/2000/svg";
function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
function txt(parent, x, y, s, o) {
  o = o || {};
  const t = el("text", { x, y, "font-size": o.size || 10.5, "font-family": o.mono ? "var(--mono)" : "var(--sans)",
    fill: o.fill || "var(--ink2)", "text-anchor": o.anchor || "middle", "font-weight": o.weight || 400,
    transform: o.rot ? `rotate(${o.rot} ${x} ${y})` : null,
    "letter-spacing": o.ls || null, opacity: o.op || null }, parent);
  t.textContent = s; return t;
}
const clear = n => { while (n.firstChild) n.removeChild(n.firstChild); };

/* force -> colour + stroke width (diverging: warm tension / cool compression / neutral zero) */
function forceColor(F, Fmax) {
  if (Math.abs(F) < Math.max(1e-6, Fmax * 0.004)) return "var(--neutral)";
  return F > 0 ? "var(--tension)" : "var(--compression)";
}
function forceWidth(F, Fmax, lo, hi) {
  lo = lo || 1.1; hi = hi || 6.4;
  if (!Fmax) return lo;
  return lo + (hi - lo) * Math.sqrt(Math.min(1, Math.abs(F) / Fmax));
}
const tipEl = () => document.getElementById("tip");
function hoverable(node, label) {
  node.style.cursor = "pointer";
  node.addEventListener("pointerenter", ev => {
    const t = tipEl(); t.textContent = label; t.classList.add("on");
    t.style.left = (ev.clientX + 13) + "px"; t.style.top = (ev.clientY - 10) + "px";
  });
  node.addEventListener("pointermove", ev => {
    const t = tipEl();
    t.style.left = Math.min(window.innerWidth - 220, ev.clientX + 13) + "px";
    t.style.top = (ev.clientY - 10) + "px";
  });
  node.addEventListener("pointerleave", () => tipEl().classList.remove("on"));
}

/* support glyphs */
function drawPin(g, x, y, s, label) {
  s = s || 11;
  el("path", { d: `M${x} ${y} L${x - s} ${y + s * 1.5} L${x + s} ${y + s * 1.5} Z`,
    fill: "none", stroke: "var(--ink)", "stroke-width": 1.5 }, g);
  for (let i = -2; i <= 2; i++)
    el("line", { x1: x + i * s / 2.2, y1: y + s * 1.5, x2: x + i * s / 2.2 - 4, y2: y + s * 1.5 + 5,
      stroke: "var(--ink3)", "stroke-width": 1 }, g);
  el("line", { x1: x - s * 1.25, y1: y + s * 1.5, x2: x + s * 1.25, y2: y + s * 1.5,
    stroke: "var(--ink)", "stroke-width": 1.5 }, g);
  if (label) txt(g, x, y + s * 1.5 + 17, label, { size: 10, fill: "var(--ink3)" });
}
function drawRoller(g, x, y, s, label) {
  s = s || 11;
  el("path", { d: `M${x} ${y} L${x - s} ${y + s * 1.2} L${x + s} ${y + s * 1.2} Z`,
    fill: "none", stroke: "var(--ink)", "stroke-width": 1.5 }, g);
  [-1, 0, 1].forEach(i => el("circle", { cx: x + i * s * 0.6, cy: y + s * 1.2 + 3.2, r: 3.1,
    fill: "none", stroke: "var(--ink)", "stroke-width": 1.2 }, g));
  el("line", { x1: x - s * 1.25, y1: y + s * 1.2 + 6.6, x2: x + s * 1.25, y2: y + s * 1.2 + 6.6,
    stroke: "var(--ink)", "stroke-width": 1.5 }, g);
  if (label) txt(g, x, y + s * 1.2 + 21, label, { size: 10, fill: "var(--ink3)" });
}
/* anchorage: a tie-down block (resists uplift) */
function drawAnchorage(g, x, y, up, label) {
  const w = 15, h = 20;
  el("rect", { x: x - w, y: y, width: 2 * w, height: h, rx: 2,
    fill: "#efe9dd", stroke: "var(--ink)", "stroke-width": 1.4 }, g);
  for (let i = 0; i < 5; i++) el("line", { x1: x - w + 3 + i * 6, y1: y + 2, x2: x - w + i * 6, y2: y + h - 2,
    stroke: "var(--ink3)", "stroke-width": .8 }, g);
  if (label) txt(g, x, y + h + 13, label, { size: 10, fill: "var(--ink3)" });
  return y + h;
}
/* arrow for a force; dy<0 points up */
function arrow(g, x, y, len, color, label, side) {
  const up = len < 0, L = Math.abs(len), y2 = up ? y - L : y + L;
  el("line", { x1: x, y1: y, x2: x, y2: y2, stroke: color, "stroke-width": 2, "stroke-linecap": "round" }, g);
  const hy = up ? y2 : y2, s = up ? 1 : -1;
  el("path", { d: `M${x} ${hy} l-4.2 ${s * 7} l4.2 -2.4 l4.2 2.4 Z`, fill: color }, g);
  if (label) txt(g, x + (side === "left" ? -7 : 7), (y + y2) / 2 + 3.5, label,
    { size: 9.5, mono: 1, fill: color, weight: 620, anchor: side === "left" ? "end" : "start" });
}

export { NS, el, txt, clear, forceColor, forceWidth, tipEl, hoverable,
          drawPin, drawRoller, drawAnchorage, arrow };
