# Verification

The solver in `js/` was not trusted until it reproduced results obtained
independently. Three levels of check live here, and all of them run in CI.

## Level 1: Python reference, against hand calculations

`truss.py` is a reference implementation of the same method of joints, written
independently in Python/NumPy. `test_solver.py` checks it against three trusses
solved by hand first:

| Case | Checked by | Expected |
| --- | --- | --- |
| 3-member triangle, 10 kN at apex | joint equilibrium | AB = +3.333 kN, AC = −6.009 kN |
| 2-panel cantilever truss, 20 kN at tip | hand calculation | bottom chord −40 kN, top chord +20 kN |
| 4-panel truss, 20 kN at interior joints | hand calculation | B1–B2 = +45 kN, T1–T2 = −60 kN |

```bash
pip install -r requirements.txt
python3 test_solver.py
```

## Level 2: beam engine against closed-form solutions

`beam.py` checks the shear/moment engine against five standard results:
`PL/4`, `wL²/8`, `−PL`, `−wL²/2`, and an overhanging beam.

```bash
python3 beam.py
```

## Level 3: the shipped JavaScript against the Python reference

`verify.mjs` **imports the actual ES modules the page loads** (`../js/core.js`
and `../js/geometry.js`) rather than a copy, so this check cannot drift from the
code that runs in the browser. It re-runs the hand-checked cases, compares every
one of the 61 arm member forces and 29 suspended-span forces against
`reference.json`, and confirms the mechanism/indeterminacy detection.

```bash
node verify.mjs
```

Agreement is to a relative 1e-7, which is the ordinary double-precision difference between
NumPy's LU factorisation and the Gaussian elimination in `core.js`. The stronger
evidence is the residual: every joint equilibrium equation closes to about
1e-11 kN, and global ΣFx, ΣFy and ΣM (computed without reference to the member
forces) close to the same order.

## Regenerating the reference

`reference.json` is produced by `export_ref.py`. `calibrate2.py` is the load
study behind the default loading, including the comparison with the bridge's
published foundation loads.

```bash
python3 export_ref.py
```
