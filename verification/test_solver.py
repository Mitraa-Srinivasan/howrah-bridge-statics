import numpy as np
from truss import Truss

def show(t, label):
    F, R, rep = t.solve()
    print(f"--- {label} ---")
    print(f"  j={rep['joints']} m={rep['members']} r={rep['reactions']} "
          f"degree={rep['degree']} determinate={rep['determinate']} "
          f"rank_def={rep['rank_deficient']} resid={rep['max_residual']:.2e}")
    for m,(i,j) in enumerate(t.members):
        ni = t.names.get(i, i); nj = t.names.get(j, j)
        print(f"  {ni}-{nj}: {F[m]:+9.3f} ({'T' if F[m]>0 else 'C'})")
    for j,(rx,ry) in sorted(R.items()):
        print(f"  R@{t.names.get(j,j)}: Rx={rx:+.3f} Ry={ry:+.3f}")
    print("  global eq (Fx,Fy,M):", [f"{v:+.2e}" for v in t.check_global_equilibrium(R)])
    print()
    return F,R,rep

# TEST 1 -- simple triangle, hand-solvable
t = Truss()
A = t.add_joint(0,0,"A"); B = t.add_joint(4,0,"B"); C = t.add_joint(2,3,"C")
t.add_member(A,B); t.add_member(A,C); t.add_member(B,C)
t.add_support(A,True,True); t.add_support(B,False,True)
t.add_load(C,0,-10)
F,R,_ = show(t,"Triangle: 10 kN down at apex")
L = np.hypot(2,3)
print("  EXPECTED  AB=+3.333  AC=-6.009  BC=-6.009  Ay=5 By=5")
assert abs(F[0]-3.3333)<1e-3 and abs(F[1]+6.0093)<1e-3 and abs(F[2]+6.0093)<1e-3
assert abs(R[A][1]-5)<1e-9 and abs(R[B][1]-5)<1e-9
print("  PASS\n")

# TEST 2 -- cantilever truss, hand-solvable (key for Howrah cantilever arms)
# Two-panel cantilever: bottom chord fixed end at wall.
t = Truss()
# stations x=0,3,6 ; depth 3
B0=t.add_joint(0,0,"B0"); B1=t.add_joint(3,0,"B1"); B2=t.add_joint(6,0,"B2")
T0=t.add_joint(0,3,"T0"); T1=t.add_joint(3,3,"T1"); T2=t.add_joint(6,3,"T2")
t.add_member(B0,B1); t.add_member(B1,B2)
t.add_member(T0,T1); t.add_member(T1,T2)
t.add_member(B0,T0); t.add_member(B1,T1); t.add_member(B2,T2)
t.add_member(T0,B1); t.add_member(T1,B2)       # diagonals
t.add_support(B0,True,True); t.add_support(T0,True,False)   # wall: pin + horizontal restraint
t.add_load(B2,0,-20)
F,R,_=show(t,"2-panel cantilever truss, 20 kN at free end")
# Hand check: moment about T0 -> bottom chord B0B1 force.
# At the wall, couple = M/d = (20*6)/3 = 40 -> top chord tension 40, bottom chord comp 40
# By method of sections, cutting panel 0, right free body:
#   moments about T0 (where T0T1 and T0B1 intersect) -> B0B1 = -120/3 = -40 (C)
#   moments about B1 (where B0B1 and T0B1 intersect)  -> T0T1 = +60/3  = +20 (T)
print("  EXPECTED bottom chord B0B1=-40 (C), top chord T0T1=+20 (T), B0y=20, T0x=-40")
assert abs(F[0]+40)<1e-6, F[0]
assert abs(F[2]-20)<1e-6, F[2]
assert abs(R[B0][1]-20)<1e-9, R[B0]
assert abs(R[T0][0]+40)<1e-6, R[T0]
print("  PASS\n")

# TEST 3 -- 4-panel Pratt, span 24, h=4, 20 kN at each interior bottom joint
t=Truss()
n=4; p=6.0; h=4.0
Bj=[t.add_joint(i*p,0,f"B{i}") for i in range(n+1)]
Tj=[t.add_joint(i*p,h,f"T{i}") for i in range(n+1)]
for i in range(n): t.add_member(Bj[i],Bj[i+1])
for i in range(n): t.add_member(Tj[i],Tj[i+1])
for i in range(n+1): t.add_member(Bj[i],Tj[i])
# Pratt: diagonals slope down toward midspan
for i in range(n):
    if i < n//2: t.add_member(Tj[i],Bj[i+1])
    else:        t.add_member(Bj[i],Tj[i+1])
t.add_support(Bj[0],True,True); t.add_support(Bj[n],False,True)
for i in range(1,n): t.add_load(Bj[i],0,-20)
F,R,_=show(t,"4-panel Pratt, 20 kN at interior bottom joints")
# Reactions 30 each. Max bottom chord at midspan panel: M_mid/h
# M at midspan (x=12) = 30*12 - 20*6 = 240 ; /4 = 60 tension in bottom chord
# Chord forces = moment at the OPPOSITE panel point / depth:
#   bottom chord B1B2: moments about T1 -> M=30*6=180,         F=180/4=+45 (T)
#   top chord   T1T2: moments about B2 -> M=30*12-20*6=240,   F=-240/4=-60 (C)
print("  EXPECTED Ay=By=30 ; B1B2=+45 (T) ; T1T2=-60 (C)")
assert abs(R[Bj[0]][1]-30)<1e-9 and abs(R[Bj[n]][1]-30)<1e-9
assert abs(F[1]-45)<1e-6, F[1]      # B1-B2
assert abs(F[5]+60)<1e-6, F[5]      # T1-T2
# zero-force members at the unloaded end panels of a Pratt
assert abs(F[0])<1e-6 and abs(F[3])<1e-6
assert abs(F[10])<1e-6              # B2-T2 centre vertical, unloaded at top
print("  PASS")
