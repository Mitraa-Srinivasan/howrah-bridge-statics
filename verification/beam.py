"""Reference beam SFD/BMD by section cuts. Verified against closed-form cases."""
import numpy as np

def analyse_beam(L, supports, point_loads=(), udls=(), moments=(), n=1201):
    """supports: list of x for simple supports (2 of them) OR ('cantilever', x_fixed).
       point_loads: [(x, P)] P downward positive.
       udls: [(x1, x2, w)] w downward positive.
       moments: [(x, M)] applied couple, anticlockwise positive.
       Returns x, V, M, reactions."""
    def total_W():    return sum(P for _,P in point_loads) + sum(w*(b-a) for a,b,w in udls)
    def moment_about(x0):
        s = sum(P*(x-x0) for x,P in point_loads)
        s += sum(w*(b-a)*((a+b)/2 - x0) for a,b,w in udls)
        s -= sum(M for _,M in moments)
        return s
    if supports[0] == 'cantilever':
        xf = supports[1]
        R = {xf: total_W()}
        Mfix = -moment_about(xf)
    else:
        a, b = sorted(supports)
        Rb = moment_about(a) / (b - a)
        Ra = total_W() - Rb
        R = {a: Ra, b: Rb}
    xs = np.linspace(0, L, n); V = np.zeros(n); M = np.zeros(n)
    for k, x in enumerate(xs):
        # left free body, just to the LEFT of x -> V = sum of upward forces left
        v = 0.0; m = 0.0
        for sx, Rv in R.items():
            if sx <= x + 1e-12: v += Rv; m += Rv * (x - sx)
        for px, P in point_loads:
            if px <= x - 1e-9: v -= P; m -= P * (x - px)
        for a2, b2, w in udls:
            if a2 < x:
                e = min(b2, x); ln = e - a2
                v -= w * ln; m -= w * ln * (x - (a2 + e) / 2)
        for mx, Mv in moments:
            if mx <= x - 1e-9: m += Mv
        if supports[0] == 'cantilever' and supports[1] <= x + 1e-12: m += Mfix
        V[k] = v; M[k] = m
    return xs, V, M, R

if __name__ == "__main__":
    ok = True
    # 1. Simply supported, central point load: Vmax=P/2, Mmax=PL/4
    L,P = 10.0, 100.0
    x,V,M,R = analyse_beam(L,[0,L],point_loads=[(L/2,P)])
    print(f"1. SS central P: Mmax={M.max():.3f} (exact {P*L/4:.3f})  Vmax={abs(V).max():.3f} (exact {P/2:.3f})")
    ok &= abs(M.max()-P*L/4)<1e-6 and abs(abs(V).max()-P/2)<1e-9
    # 2. Simply supported UDL: Mmax=wL^2/8, Vmax=wL/2
    w=20.0
    x,V,M,R = analyse_beam(L,[0,L],udls=[(0,L,w)])
    print(f"2. SS full UDL : Mmax={M.max():.4f} (exact {w*L*L/8:.4f})  Vmax={abs(V).max():.3f} (exact {w*L/2:.3f})")
    ok &= abs(M.max()-w*L*L/8)<2e-3 and abs(abs(V).max()-w*L/2)<1e-9
    # 3. Cantilever tip load: Mfix=-PL, Vmax=P
    x,V,M,R = analyse_beam(L,['cantilever',0],point_loads=[(L,P)])
    print(f"3. Cant tip P  : M(0)={M[0]:.3f} (exact {-P*L:.3f})  Vmax={abs(V).max():.3f} (exact {P:.3f})")
    ok &= abs(M[0]+P*L)<1e-6
    # 4. Cantilever UDL: Mfix=-wL^2/2
    x,V,M,R = analyse_beam(L,['cantilever',0],udls=[(0,L,w)])
    print(f"4. Cant UDL    : M(0)={M[0]:.3f} (exact {-w*L*L/2:.3f})")
    ok &= abs(M[0]+w*L*L/2)<1e-6
    # 5. Overhanging beam, checks sign change / hogging
    x,V,M,R = analyse_beam(12.0,[2,10],udls=[(0,12,10)])
    print(f"5. Overhang UDL: M at support x=2 -> {np.interp(2,x,M):.3f} (exact {-10*2*2/2:.3f}, hogging)")
    ok &= abs(np.interp(2,x,M)+20)<0.3
    print("ALL BEAM CASES PASS" if ok else "FAIL")
    raise SystemExit(0 if ok else 1)
