"""Howrah Bridge simplified 2D model generator (half-bridge symmetry + suspended span)."""
import numpy as np
from truss import Truss

# ---- REAL GEOMETRY (verified from sources) -------------------------------
ANCHOR_ARM     = 99.0    # m, each
CANTILEVER_ARM = 143.0   # m, each
SUSPENDED      = 172.0   # m   (99+143+172+143+99 = 656 m; main span 458 m)
DEPTH_ANCHORAGE= 9.0     # m, truss depth at anchorage
DEPTH_TOWER    = 72.0    # m, truss depth at tower (towers 82 m above monoliths)
DEPTH_TIP      = 21.0    # m, truss depth at cantilever tip
N_ANCHOR, N_CANT, N_SUSP = 4, 6, 7      # panels

def depth_arm(x):
    """Top-chord height above lower chord, along one arm. x measured from anchorage."""
    if x <= ANCHOR_ARM:                     # rises from anchorage to tower
        t = x / ANCHOR_ARM
        return DEPTH_ANCHORAGE + (DEPTH_TOWER - DEPTH_ANCHORAGE) * t**1.6
    t = (x - ANCHOR_ARM) / CANTILEVER_ARM   # falls from tower to tip
    return DEPTH_TOWER + (DEPTH_TIP - DEPTH_TOWER) * t**0.75

def build_k_arm(xs, depth_fn):
    """Arm truss along stations xs: split verticals at stations 0..n-1,
       full vertical at station n, diagonals M_i->T_i+1 and M_i->B_i+1."""
    t = Truss(); n = len(xs) - 1
    B = [t.add_joint(x, 0.0, f"B{i}") for i, x in enumerate(xs)]
    T = [t.add_joint(x, depth_fn(x), f"T{i}") for i, x in enumerate(xs)]
    M = {}
    for i in range(n):                                     # mid joints, stations 0..n-1
        M[i] = t.add_joint(xs[i], depth_fn(xs[i]) / 2.0, f"M{i}")
    for i in range(n):
        t.add_member(B[i], B[i+1]); t.add_member(T[i], T[i+1])   # chords
    for i in range(n):
        t.add_member(B[i], M[i]); t.add_member(M[i], T[i])       # split verticals
    t.add_member(B[n], T[n])                                     # full end vertical
    for i in range(n):
        t.add_member(M[i], T[i+1]); t.add_member(M[i], B[i+1])   # K diagonals
    return t, B, T

def build_n_span(xs, depth):
    """Parallel-chord span truss: verticals at every station, one diagonal
       per panel sloping down toward midspan."""
    t = Truss(); n = len(xs) - 1
    B = [t.add_joint(x, 0.0, f"B{i}") for i, x in enumerate(xs)]
    T = [t.add_joint(x, depth, f"T{i}") for i, x in enumerate(xs)]
    for i in range(n):
        t.add_member(B[i], B[i+1]); t.add_member(T[i], T[i+1])
    for i in range(n+1):
        t.add_member(B[i], T[i])
    mid = n / 2.0
    for i in range(n):
        if i + 0.5 < mid: t.add_member(T[i], B[i+1])   # left half: down toward centre
        else:             t.add_member(B[i], T[i+1])   # right half
    return t, B, T

def stations():
    a  = [i * ANCHOR_ARM / N_ANCHOR for i in range(N_ANCHOR + 1)]
    c  = [ANCHOR_ARM + i * CANTILEVER_ARM / N_CANT for i in range(1, N_CANT + 1)]
    return a + c                                       # 0 .. 242, tower at index N_ANCHOR

def tributary(xs, i, lo, hi):
    """Tributary length at station i, counting only the part inside [lo,hi]."""
    L = 0.0
    if i > 0:   L += max(0.0, min(xs[i], hi) - max((xs[i-1]+xs[i])/2, lo))
    if i < len(xs)-1: L += max(0.0, min((xs[i]+xs[i+1])/2, hi) - max(xs[i], lo))
    return L

def analyse(w_deck=70.0, w_self=140.0, w_live=20.0, verbose=True):
    """Per-truss line loads in kN/m. Deck+live act only on the main span (x>=99)."""
    # ---- 1. SUSPENDED SPAN: simply supported on the two cantilever tips ----
    xs_s = [i * SUSPENDED / N_SUSP for i in range(N_SUSP + 1)]
    ts, Bs, Ts = build_n_span(xs_s, DEPTH_TIP)
    ts.add_support(Bs[0], True, True); ts.add_support(Bs[-1], False, True)
    w_s = w_deck + w_self + w_live
    for i in range(len(xs_s)):
        ts.add_load(Bs[i], 0.0, -w_s * tributary(xs_s, i, 0.0, SUSPENDED))
    Fs, Rs, rep_s = ts.solve()
    tip_reaction = Rs[Bs[0]][1]        # upward force the tip gives the span

    # ---- 2. ONE ARM: anchorage -> tower -> cantilever tip ----
    xs_a = stations()
    ta, Ba, Ta = build_k_arm(xs_a, depth_arm)
    i_tower, i_tip = N_ANCHOR, len(xs_a) - 1
    ta.add_support(Ba[i_tower], True, True)     # main pier: pin
    ta.add_support(Ba[0], False, True)          # anchorage: vertical hold-down only
    for i in range(len(xs_a)):
        Lself = tributary(xs_a, i, 0.0, ANCHOR_ARM + CANTILEVER_ARM)
        Ldeck = tributary(xs_a, i, ANCHOR_ARM, ANCHOR_ARM + CANTILEVER_ARM)
        ta.add_load(Ba[i], 0.0, -(w_self * Lself + (w_deck + w_live) * Ldeck))
    ta.add_load(Ba[i_tip], 0.0, -tip_reaction)  # drop-in span hands over its reaction
    Fa, Ra, rep_a = ta.solve()
    return dict(susp=(ts,Fs,Rs,rep_s,Bs,Ts,xs_s), arm=(ta,Fa,Ra,rep_a,Ba,Ta,xs_a),
                tip_reaction=tip_reaction, i_tower=i_tower, i_tip=i_tip)

if __name__ == "__main__":
    r = analyse()
    ts,Fs,Rs,rep_s,Bs,Ts,xs_s = r["susp"]
    ta,Fa,Ra,rep_a,Ba,Ta,xs_a = r["arm"]
    print("SUSPENDED SPAN (simply supported)")
    print("  ", {k:rep_s[k] for k in ('joints','members','reactions','degree','determinate','rank_deficient')})
    print(f"   max residual {rep_s['max_residual']:.2e}  global eq {[f'{v:+.2e}' for v in ts.check_global_equilibrium(Rs)]}")
    print(f"   end reaction (tip load) = {r['tip_reaction']:,.0f} kN")
    print(f"   max tension  {Fs.max():+,.0f} kN   max compression {Fs.min():+,.0f} kN")
    print()
    print("ARM (anchorage + tower + cantilever)")
    print("  ", {k:rep_a[k] for k in ('joints','members','reactions','degree','determinate','rank_deficient')})
    print(f"   max residual {rep_a['max_residual']:.2e}  global eq {[f'{v:+.2e}' for v in ta.check_global_equilibrium(Ra)]}")
    print(f"   TOWER reaction    Ry = {Ra[Ba[r['i_tower']]][1]:+,.0f} kN   Rx = {Ra[Ba[r['i_tower']]][0]:+,.0f} kN")
    print(f"   ANCHORAGE reaction Ry = {Ra[Ba[0]][1]:+,.0f} kN  ({'UPLIFT - anchorage must hold down' if Ra[Ba[0]][1]<0 else 'bearing down'})")
    print(f"   max tension  {Fa.max():+,.0f} kN   max compression {Fa.min():+,.0f} kN")
