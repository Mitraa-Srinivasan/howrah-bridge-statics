# Howrah Bridge: A Statics Workbench

Interactive statics tool built on a simplified planar model of the Howrah Bridge
(Rabindra Setu, Kolkata, 1943). It solves the truss by the method of joints,
draws shear force and bending moment diagrams, and compares its results with the
bridge's published foundation loads.

**[Open the live version](https://Mitraa-Srinivasan.github.io/howrah-bridge-statics/)**

![Bridge elevation with member forces, above the shear force and bending moment diagrams](assets/screenshot-bridge.png)

Static files only. No build step, no framework, no runtime dependencies.

## 1. The structure

The bridge spans 457 m between tower centres with no pier in the river. It is a
balanced cantilever: a 143 m cantilever arm reaches out from each tower,
balanced by a 99 m anchor arm tied down on land, with a 172 m suspended span
hung between the two cantilever tips.

It is statically determinate, which is unusual at this scale. Expansion joints
at both ends of the suspended span carry no moment and therefore act as pins, so
the structure separates into three parts solved in sequence:

1. The suspended span is simply supported on the two cantilever tips.
2. Its end reactions apply as downward point loads at those tips.
3. Each arm is then a determinate truss on its pier and its anchorage.

This is the dismemberment method used for frames and machines: separate the
structure at its pin connections, draw a free body diagram of each part, and
apply equilibrium to each.

## 2. Solution method

Each member force is one unknown, positive in tension. For member *k* joining
joints *i* and *j*, with direction cosines (cx, cy) measured from *i* toward
*j*, a tensile force contributes +cx, +cy at joint *i* and -cx, -cy at joint
*j*. Each reaction is one further unknown. With *j* joints this gives 2*j*
equations in *m* + *r* unknowns, solved by Gaussian elimination with partial
pivoting.

Counting equations is not sufficient, since *m* + *r* = 2*j* can still describe
a mechanism if the members are badly arranged. The solver also computes the rank
of the coefficient matrix and suppresses the member forces when the system is
rank deficient.

Four tabs: **Bridge** (full elevation, members coloured by tension or
compression with stroke weight proportional to force), **Beam** (draggable loads
and supports, each textbook preset checked live against its closed-form result),
**Free build** (place joints and members, reports whether the arrangement is
solvable), **Model** (simplifications and reasoning).

## 3. The model

| Real bridge | Model | Reasoning |
|---|---|---|
| Two trusses braced in three dimensions | One planar truss carrying half the load | Gravity load divides almost equally. Wind needs the 3D model and is out of scope. |
| Riveted gussets, chords continuous over several panels | Frictionless pins, axial force only | Standard idealisation. Omits secondary bending, a few per cent of axial stress. |
| 39 pairs of hangers, panels of about 12 m | 17 panels across the main span | Chord forces follow the overall bending moment, not the panel count. |
| Built-up tower posts with K-bracing | One deep vertical at the tower, tower weight applied at the pier | The tower here delivers the truss reaction to the monolith. |
| Depth varies continuously | 9 m at the anchorage, 72 m at the tower, 21 m at the tip | Reproduces the published elevation. |

Web patterns follow the real bridge: K-type on the arms, N-type on the suspended
span. Both are generated so that *m* + *r* = 2*j*, with full matrix rank
confirmed by the solver.

Loads per truss: deck dead load 70 kN/m (130 mm RCC slab over the 21.6 m
carriageway, plus footpaths and steel floor system, halved between trusses);
traffic 20 kN/m; truss self weight 4,000 t per truss, about 60 kN/m (calibrated,
see section 5); tower self weight 6,500 kN applied at the pier.

The anchor arms carry no deck load, since the roadway beyond each tower rests on
the ground. This assumption governs the uplift result below.

## 4. Results

| Per truss | Value |
|---|---|
| Suspended span reaction onto each cantilever tip | 12,884 kN |
| Pier reaction, downward | 77,852 kN |
| Anchorage reaction | -31,122 kN (uplift) |
| Largest tension in the arm | +69,651 kN, top chord adjacent to the tower |
| Largest compression in the arm | -72,678 kN, the tower post |

**The chords reverse sign over the tower.** In a simply supported span the top
chord is in compression; over the pier it carries 69,651 kN of tension. The
structure hogs over its support and the chord forces follow.

**The anchorage is in uplift.** The anchor arm is shorter, shallower and carries
no deck load, so taking moments about the pier leaves the anchorage holding the
truss down rather than bearing on it. This is the defining behaviour of a
balanced cantilever and the reason anchor spans are tied into heavy anchorages.
The counterweight slider reduces the uplift to zero.

## 5. Verification

All checks run in CI on every push. See [`verification/`](verification/).

**Hand calculations.** A three-member triangle, a two-panel cantilever truss and
a four-panel truss, each solved by hand first (joint equilibrium and method of
sections), then reproduced to within 1e-6.

**Closed-form beam solutions.** PL/4, wL²/8, -PL, -wL²/2, and an overhanging
beam under uniform load.

**Runtime self-checking.** Every solve reports the residual of all 2*j* joint
equations, about 1e-11 kN, and global ΣFx, ΣFy and ΣM computed from the applied
loads and reactions without reference to the member forces.

The Node check imports the same ES modules the page loads, so it cannot diverge
from the code running in the browser.

### Comparison with the published foundation loads

| Per truss | Model | Published | Difference |
|---|---|---|---|
| Pier reaction, down | 77.9 MN | 73.6 MN | +6% |
| Anchorage, uplift | 31.1 MN | 33.1 MN | -6% |

Published figures are 30,000 t bearing down at the main piers and 13,500 t of
uplift at the anchorages, in total, divided between two piers, two anchorages
and two trusses per pier.

**This comparison is a calibration, not an independent test.** The truss steel
tonnage cannot be determined from published data: the 26,500 t total covers
trusses, towers, floor system, bracing and approaches without a breakdown. It
was fitted against these foundation loads. `verification/calibrate2.py`
reproduces the sweep, in which 4,000 t per truss balances the two errors at
about ±6%. One free parameter cannot drive both to zero, since raising the
tonnage increases the pier reaction and the uplift together. The independent
evidence for the solver is the hand calculations and closed-form cases above.

## 6. Limitations

- Planar model. Wind, which governed much of the real bracing design, is not
  assessed.
- Pinned joints. Real riveted connections carry secondary bending that an
  axial-only model omits.
- Seventeen panels against roughly 39 in reality. Chord forces are little
  affected; local web member forces are more sensitive.
- Statics only. No member sizing, stress check, buckling calculation,
  deflection, fatigue or temperature effects.
- The K-bracing is a determinate K-type pattern proportioned to the published
  elevation, not taken from the 1943 drawings.

## 7. Running locally

The page loads as an ES module and must be served over HTTP. Opening
`index.html` from the file system will not work; the page detects this and says
so.

```bash
git clone https://github.com/Mitraa-Srinivasan/howrah-bridge-statics.git
cd howrah-bridge-statics
python3 serve.py 8000
```

`serve.py` sends `Cache-Control: no-store`, which prevents the browser from
serving a stale module after an edit.

Verification:

```bash
pip install -r verification/requirements.txt
python3 verification/test_solver.py
python3 verification/beam.py
cd verification && node verify.mjs
```

## 8. Publishing to GitHub Pages

Static files at the repository root, so there is nothing to build. Push to
GitHub, then under Settings, Pages, set Source to GitHub Actions. The included
workflow deploys on every push to `main`. To deploy from a branch instead, set
Source to "Deploy from a branch", select `main` and `/ (root)`, and delete
`.github/workflows/pages.yml`.

## 9. Layout

`js/core.js` holds the truss solver and beam engine, `js/geometry.js` the bridge
geometry and three-part analysis. Neither contains DOM references, which is what
allows the verification suite to import and test them directly in Node. The
remaining modules under `js/` handle rendering and the interface,
`verification/` holds the Python reference and cross-checks, and
`.github/workflows/` the CI and deployment.

## 10. Sources

Geometry and foundation loads were cross-checked between sources. Imperial and
metric figures agree (564 ft = 171.9 m, 325 ft = 99 m, 468 ft = 142.6 m), and
the arm lengths sum to the published 457 m main span.

- [Howrah Bridge, Wikipedia](https://en.wikipedia.org/wiki/Howrah_Bridge)
- [The Constructor, Howrah Bridge case study](https://theconstructor.org/case-study/howrah-bridge-construction/183059/)
- [Road Traffic Technology, Howrah Bridge](https://roadtraffic-technology.com/?p=4495)
- [Structurae, Howrah Bridge](https://structurae.net/en/structures/howrah-bridge)

Panel counts, member layouts and intermediate truss depths are not published in
detail. The profile used here is proportioned to the published elevation and
overall dimensions.

## License

[MIT](LICENSE)
