import json, numpy as np, bridge as BR
from calibrate2 import run
STEEL_T = 4000.0   # default tonnes of truss steel per truss (matches js/state.js)
tip,pier,anch,wsf,Fa,Fs,repa,reps = run(70,20,STEEL_T,0.0,6500.0)
# rebuild to capture geometry alongside forces
xs_s=[i*BR.SUSPENDED/BR.N_SUSP for i in range(BR.N_SUSP+1)]
ts,Bs,Ts=BR.build_n_span(xs_s,BR.DEPTH_TIP)
xs_a=BR.stations(); ta,Ba,Ta=BR.build_k_arm(xs_a,BR.depth_arm)
ref = {
 "geometry":{"anchor_arm":BR.ANCHOR_ARM,"cantilever_arm":BR.CANTILEVER_ARM,
   "suspended":BR.SUSPENDED,"depth_anchorage":BR.DEPTH_ANCHORAGE,
   "depth_tower":BR.DEPTH_TOWER,"depth_tip":BR.DEPTH_TIP,
   "n_anchor":BR.N_ANCHOR,"n_cant":BR.N_CANT,"n_susp":BR.N_SUSP,
   "stations_arm":xs_a,"stations_susp":xs_s,
   "depths_arm":[BR.depth_arm(x) for x in xs_a]},
 "loads":{"w_deck":70.0,"w_live":20.0,"steel_t_per_truss":STEEL_T,
   "tower_direct_kN":6500.0,"w_self_kN_per_m":wsf},
 "results":{"tip_reaction":tip,"pier_reaction":pier,"anchorage_reaction":anch,
   "arm_max_T":float(Fa.max()),"arm_max_C":float(Fa.min()),
   "susp_max_T":float(Fs.max()),"susp_max_C":float(Fs.min()),
   "arm_forces":[float(v) for v in Fa],"susp_forces":[float(v) for v in Fs],
   "arm_members":[[int(i),int(j)] for i,j in ta.members],
   "susp_members":[[int(i),int(j)] for i,j in ts.members],
   "arm_joints":[[round(x,4),round(y,4)] for x,y in ta.joints],
   "susp_joints":[[round(x,4),round(y,4)] for x,y in ts.joints]},
 "checks":{"arm_determinate":bool(repa["determinate"]),"susp_determinate":bool(reps["determinate"]),
   "arm_residual":repa["max_residual"],"susp_residual":reps["max_residual"],
   "arm_j":repa["joints"],"arm_m":repa["members"],"susp_j":reps["joints"],"susp_m":reps["members"]},
 "real_world":{"pier_down_per_truss_kN":30000/2*9.81/2,"anchorage_up_per_truss_kN":13500/2*9.81/2},
}
json.dump(ref,open("reference.json","w"),indent=1)
print(f"ARM  j={repa['joints']} m={repa['members']} determinate={repa['determinate']}")
print(f"SUSP j={reps['joints']} m={reps['members']} determinate={reps['determinate']}")
print(f"tip={tip:,.1f}  pier={pier:,.1f}  anchorage={anch:,.1f}")
print(f"arm   maxT={Fa.max():,.0f}  maxC={Fa.min():,.0f}")
print(f"susp  maxT={Fs.max():,.0f}  maxC={Fs.min():,.0f}")
print("\nTop 6 arm members by magnitude:")
order=np.argsort(-np.abs(Fa))[:6]
for m in order:
    i,j=ta.members[m]
    print(f"  {ta.names.get(i,i):>4}-{ta.names.get(j,j):<4} {Fa[m]:+12,.0f} kN  ({'T' if Fa[m]>0 else 'C'})")
print("\nwrote reference.json")
