import numpy as np, bridge as BR
g=9.81
real_pier = 30000.0/2*g/2   # kN per truss
real_anch = 13500.0/2*g/2

def run(w_deck,w_live,steel_t_truss,w_cw=0.0,tower_direct=0.0):
    """steel_t_truss = tonnes of main-truss steel per truss, spread uniformly over 656 m."""
    # total truss weight per truss, kN
    W_truss = steel_t_truss*g
    Lfull = 2*(BR.ANCHOR_ARM+BR.CANTILEVER_ARM)+BR.SUSPENDED
    # --- suspended span ---
    xs_s=[i*BR.SUSPENDED/BR.N_SUSP for i in range(BR.N_SUSP+1)]
    ts,Bs,Ts=BR.build_n_span(xs_s,BR.DEPTH_TIP)
    ts.add_support(Bs[0],True,True); ts.add_support(Bs[-1],False,True)
    # uniform self weight per metre
    wsf=W_truss/Lfull
    for i in range(len(xs_s)):
        ts.add_load(Bs[i],0,-(w_deck+w_live+wsf)*BR.tributary(xs_s,i,0,BR.SUSPENDED))
    Fs,Rs,reps=ts.solve(); tip=Rs[Bs[0]][1]
    # --- arm ---
    xs_a=BR.stations(); ta,Ba,Ta=BR.build_k_arm(xs_a,BR.depth_arm)
    it,ip=BR.N_ANCHOR,len(xs_a)-1
    ta.add_support(Ba[it],True,True); ta.add_support(Ba[0],False,True)
    for i in range(len(xs_a)):
        Ls=BR.tributary(xs_a,i,0,BR.ANCHOR_ARM+BR.CANTILEVER_ARM)
        Ld=BR.tributary(xs_a,i,BR.ANCHOR_ARM,BR.ANCHOR_ARM+BR.CANTILEVER_ARM)
        Lc=BR.tributary(xs_a,i,0,BR.ANCHOR_ARM)
        ta.add_load(Ba[i],0,-(wsf*Ls+(w_deck+w_live)*Ld+w_cw*Lc))
    ta.add_load(Ba[ip],0,-tip)
    Fa,Ra,repa=ta.solve()
    pier=Ra[Ba[it]][1]+tower_direct
    return tip,pier,Ra[Ba[0]][1],wsf,Fa,Fs,repa,reps

if __name__ == "__main__":
    print(f"TARGET per truss: pier {real_pier:,.0f} kN, anchorage uplift -{real_anch:,.0f} kN\n")
    print(f"{'steel t/truss':>13}{'w_self kN/m':>12}{'tower kN':>10} | {'tip':>9}{'pier':>10}{'anch':>10}  {'pier err':>9}{'anch err':>9}")
    for st in range(3000,6501,500):
        tip,pier,anch,wsf,*_=run(70,20,st,0,6500)
        print(f"{st:>13}{wsf:>12.1f}{6500:>10} | {tip:>9,.0f}{pier:>10,.0f}{anch:>10,.0f}"
              f"  {100*(pier/real_pier-1):>8.0f}%{100*(abs(anch)/real_anch-1):>8.0f}%")
    print("\nDefault: 4000 t of truss steel per truss, the tonnage that balances the")
    print("pier and anchorage errors (about +6% and -6%) with a uniform self weight.")
