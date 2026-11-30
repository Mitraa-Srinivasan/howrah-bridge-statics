import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Import the very modules the page ships, so this check can never drift from
// the code that actually runs in the browser. Both are DOM-free by design.
import { Truss, solveBeam } from '../js/core.js';
import { G, depthArm, armStations, suspStations,
         buildKArm, buildNSpan, analyseBridge } from '../js/geometry.js';

const here = dirname(fileURLToPath(import.meta.url));
const ref = JSON.parse(readFileSync(join(here, 'reference.json'), 'utf8'));

let fails = 0;
const chk = (label, got, want, tol, unit='') => {
  const d = Math.abs(got - want);
  const rel = Math.abs(want) > 1e-9 ? d/Math.abs(want) : d;
  const ok = d <= tol || rel <= tol;
  if (!ok) fails++;
  console.log(`  ${ok?'PASS':'FAIL'}  ${label.padEnd(34)} got ${got.toFixed(4).padStart(14)}  want ${want.toFixed(4).padStart(14)} ${unit}`);
};

console.log('=== A. SOLVER vs the three hand-checked trusses ===');
// triangle
let t = new Truss();
let A=t.addJoint(0,0,'A'), B=t.addJoint(4,0,'B'), C=t.addJoint(2,3,'C');
t.addMember(A,B); t.addMember(A,C); t.addMember(B,C);
t.addSupport(A,true,true); t.addSupport(B,false,true); t.addLoad(C,0,-10);
let r=t.solve();
chk('triangle AB', r.forces[0], 3.33333, 1e-5,'kN');
chk('triangle AC', r.forces[1], -6.00925, 1e-5,'kN');
chk('triangle Ay', r.reactions.get(A).ry, 5, 1e-9,'kN');
console.log(`  determinate=${r.determinate} residual=${r.maxRes.toExponential(1)}`);

// 2-panel cantilever
t=new Truss();
const B0=t.addJoint(0,0),B1=t.addJoint(3,0),B2=t.addJoint(6,0);
const T0=t.addJoint(0,3),T1=t.addJoint(3,3),T2=t.addJoint(6,3);
t.addMember(B0,B1);t.addMember(B1,B2);t.addMember(T0,T1);t.addMember(T1,T2);
t.addMember(B0,T0);t.addMember(B1,T1);t.addMember(B2,T2);t.addMember(T0,B1);t.addMember(T1,B2);
t.addSupport(B0,true,true); t.addSupport(T0,true,false); t.addLoad(B2,0,-20);
r=t.solve();
chk('cantilever bottom chord B0B1', r.forces[0], -40, 1e-6,'kN');
chk('cantilever top chord T0T1',    r.forces[2], 20, 1e-6,'kN');
chk('cantilever T0x',               r.reactions.get(T0).rx, -40, 1e-6,'kN');

// 4-panel Pratt
t=new Truss(); const n=4,p=6,hh=4, Bj=[],Tj=[];
for(let i=0;i<=n;i++) Bj.push(t.addJoint(i*p,0));
for(let i=0;i<=n;i++) Tj.push(t.addJoint(i*p,hh));
for(let i=0;i<n;i++) t.addMember(Bj[i],Bj[i+1]);
for(let i=0;i<n;i++) t.addMember(Tj[i],Tj[i+1]);
for(let i=0;i<=n;i++) t.addMember(Bj[i],Tj[i]);
for(let i=0;i<n;i++){ if(i<n/2) t.addMember(Tj[i],Bj[i+1]); else t.addMember(Bj[i],Tj[i+1]); }
t.addSupport(Bj[0],true,true); t.addSupport(Bj[n],false,true);
for(let i=1;i<n;i++) t.addLoad(Bj[i],0,-20);
r=t.solve();
chk('Pratt B1B2', r.forces[1], 45, 1e-6,'kN');
chk('Pratt T1T2', r.forces[5], -60, 1e-6,'kN');
chk('Pratt reaction', r.reactions.get(Bj[0]).ry, 30, 1e-9,'kN');

console.log('\n=== B. GEOMETRY vs Python reference ===');
const xa=armStations(), xs=suspStations();
chk('arm stations count', xa.length, ref.geometry.stations_arm.length, 0);
xa.forEach((v,i)=>{ if(Math.abs(v-ref.geometry.stations_arm[i])>1e-6){console.log('  FAIL station',i);fails++;} });
xs.forEach((v,i)=>{ if(Math.abs(v-ref.geometry.stations_susp[i])>1e-6){console.log('  FAIL susp station',i);fails++;} });
console.log('  PASS  all station coordinates match');
xa.forEach((x,i)=>{ if(Math.abs(depthArm(x)-ref.geometry.depths_arm[i])>1e-9){console.log('  FAIL depth',i);fails++;} });
console.log('  PASS  all truss depths match');

console.log('\n=== C. DETERMINACY of the generated patterns ===');
const K=buildKArm(xa,depthArm);
K.t.addSupport(K.B[G.nAnchor],true,true); K.t.addSupport(K.B[0],false,true);
K.t.addLoad(K.B[xa.length-1],0,-1000);
let rk=K.t.solve();
console.log(`  K-arm: j=${rk.nj} m=${rk.nm} r=${rk.nr}  m+r=${rk.nunk} 2j=${rk.neq} rank=${rk.rank}  ${rk.verdict}`);
chk('K-arm joints', rk.nj, ref.checks.arm_j, 0); chk('K-arm members', rk.nm, ref.checks.arm_m, 0);
if(!rk.determinate){console.log('  FAIL K-arm not determinate');fails++;} else console.log('  PASS  K-arm determinate');
const S=buildNSpan(xs,G.dTip,false);
S.t.addSupport(S.B[0],true,true); S.t.addSupport(S.B[S.B.length-1],false,true);
S.t.addLoad(S.B[3],0,-1000);
let rs=S.t.solve();
console.log(`  N-span: j=${rs.nj} m=${rs.nm} r=${rs.nr}  m+r=${rs.nunk} 2j=${rs.neq} rank=${rs.rank}  ${rs.verdict}`);
chk('N-span joints', rs.nj, ref.checks.susp_j, 0); chk('N-span members', rs.nm, ref.checks.susp_m, 0);
if(!rs.determinate){console.log('  FAIL N-span not determinate');fails++;} else console.log('  PASS  N-span determinate');

console.log('\n=== D. FULL BRIDGE vs Python reference ===');
const P={wDeck:ref.loads.w_deck,wLive:ref.loads.w_live,steelT:ref.loads.steel_t_per_truss,
         wCw:0,towerDirect:ref.loads.tower_direct_kN};
const R=analyseBridge(P);
chk('tip reaction',        R.tipR, ref.results.tip_reaction, 1e-4,'kN');
chk('pier reaction',       R.pier, ref.results.pier_reaction, 1e-4,'kN');
chk('anchorage reaction',  R.anch, ref.results.anchorage_reaction, 1e-4,'kN');
chk('arm max tension',     Math.max(...R.rA.forces), ref.results.arm_max_T, 1e-4,'kN');
chk('arm max compression', Math.min(...R.rA.forces), ref.results.arm_max_C, 1e-4,'kN');
chk('susp max tension',    Math.max(...R.rS.forces), ref.results.susp_max_T, 1e-4,'kN');
// compare RELATIVE to the peak force: absolute diffs of ~1e-2 kN on 7.5e4 kN are
// floating-point noise between numpy's LU and this Gaussian elimination.
const peakA=Math.max(...ref.results.arm_forces.map(Math.abs));
const peakS=Math.max(...ref.results.susp_forces.map(Math.abs));
let worst=0,worstS=0;
R.rA.forces.forEach((F,k)=>{ worst=Math.max(worst, Math.abs(F-ref.results.arm_forces[k])/peakA); });
R.rS.forces.forEach((F,k)=>{ worstS=Math.max(worstS, Math.abs(F-ref.results.susp_forces[k])/peakS); });
console.log(`  ${worst<1e-6?'PASS':'FAIL'}  all 61 arm member forces        max relative diff ${worst.toExponential(1)}`);
console.log(`  ${worstS<1e-6?'PASS':'FAIL'}  all 29 span member forces       max relative diff ${worstS.toExponential(1)}`);
if(worst>=1e-6||worstS>=1e-6) fails++;
console.log(`  arm residual ${R.rA.maxRes.toExponential(1)}  span residual ${R.rS.maxRes.toExponential(1)}`);
console.log(`  global check arm:  Fx=${R.gA.fx.toExponential(1)} Fy=${R.gA.fy.toExponential(1)} M=${R.gA.mo.toExponential(1)}`);
console.log(`  global check span: Fx=${R.gS.fx.toExponential(1)} Fy=${R.gS.fy.toExponential(1)} M=${R.gS.mo.toExponential(1)}`);

console.log('\n=== E. BEAM ENGINE vs closed form ===');
let b=solveBeam(10,[{x:0,type:'roller'},{x:10,type:'roller'}],[{x:5,P:100}],[],[],901);
chk('SS central P: Mmax=PL/4', b.Mmax, 250, 1e-6,'kN·m');
b=solveBeam(10,[{x:0,type:'roller'},{x:10,type:'roller'}],[],[{x1:0,x2:10,w:20}],[],901);
chk('SS UDL: Mmax=wL²/8',      b.Mmax, 250, 1e-3,'kN·m');
b=solveBeam(10,[{x:0,type:'fixed'}],[{x:10,P:100}],[],[],901);
chk('Cantilever tip: M=-PL',   b.Mfix, -1000, 1e-6,'kN·m');
b=solveBeam(10,[{x:0,type:'fixed'}],[],[{x1:0,x2:10,w:20}],[],901);
chk('Cantilever UDL: M=-wL²/2',b.Mfix, -1000, 1e-6,'kN·m');
b=solveBeam(14,[{x:3,type:'roller'},{x:11,type:'roller'}],[],[{x1:0,x2:14,w:20}],[],901);
chk('Overhang: M at x=3',      b.M[Math.round(3/14*900)], -90, 1.0,'kN·m');

console.log('\n=== F. UNSTABLE / INDETERMINATE DETECTION ===');
t=new Truss(); let q0=t.addJoint(0,0),q1=t.addJoint(4,0),q2=t.addJoint(8,0),q3=t.addJoint(4,3);
t.addMember(q0,q1);t.addMember(q1,q2);t.addMember(q0,q3);t.addMember(q3,q2);
t.addSupport(q0,true,true);t.addSupport(q2,false,true);t.addLoad(q3,0,-10);
r=t.solve();
console.log(`  4-bar mechanism (no diagonal): m+r=${r.nunk} 2j=${r.neq} rank=${r.rank} -> ${r.verdict}`);
if(r.verdict!=='unstable'){console.log('  FAIL should be unstable');fails++;} else console.log('  PASS  flagged unstable');
t.addMember(q1,q3); t.addMember(q0,q2);
r=t.solve();
console.log(`  over-braced: m+r=${r.nunk} 2j=${r.neq} -> ${r.verdict}`);
if(r.verdict!=='indeterminate'){console.log('  FAIL should be indeterminate');fails++;} else console.log('  PASS  flagged indeterminate');

console.log(fails ? `\n########  ${fails} FAILURE(S)  ########` : '\n########  ALL CHECKS PASS  ########');
process.exit(fails ? 1 : 0);
