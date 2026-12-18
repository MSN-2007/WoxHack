import sys; sys.path.insert(0,'.')
import numpy as np, time
from pyscf import fci
from ritzrl.methods import start, load, grow
from ritzrl.pt2 import solve, string_scores
from ritzrl.sqd import all_strings
R=float(sys.argv[1])
a=load("N2",R)["space"]
s=fci.direct_spin1.FCI(); s.conv_tol=1e-10
e0,v=s.kernel(a.h1,a.h2,a.norb,a.nelec,ecore=a.ecore); v=np.asarray(v)
w=0.5*((v**2).sum(1)+(v**2).sum(0)); full=all_strings(a.norb,a.nelec[0])
mh=lambda e:(e-e0)*1000
print('R',R)
print('oracle top-80 by FCI weight (no start): %.2f mHa'%mh(solve(a,full[np.argsort(-w)[:80]])[0]))
sp,e,strs,occ,_=start("N2",R,0.05,0)
outside=[i for i in np.argsort(-w) if full[i] not in set(strs.tolist())][:40]
print('quantum start 40 + oracle 40: %.2f'%mh(solve(a,np.union1d(strs,full[outside]))[0]))
# pt2 4 rounds
e,c,S,occ=solve(a,strs)
for k in range(4):
    pool,sc,_=string_scores(a,e,c,S); e,c,S,occ=solve(a,np.union1d(S,pool[np.argsort(-sc)[:10]]))
print('quantum start + PT2 4x10: %.2f'%mh(e))
# pt2 from oracle-ish start: top-40 FCI-weight start then pt2
e,c,S,occ=solve(a,full[np.argsort(-w)[:40]])
for k in range(4):
    pool,sc,_=string_scores(a,e,c,S); e,c,S,occ=solve(a,np.union1d(S,pool[np.argsort(-sc)[:10]]))
print('oracle start 40 + PT2 4x10: %.2f'%mh(e))
# PT2 with 1 per round (finest granularity), 40 rounds
e,c,S,occ=solve(a,strs)
for k in range(40):
    pool,sc,_=string_scores(a,e,c,S); e,c,S,occ=solve(a,np.union1d(S,pool[np.argsort(-sc)[:1]]))
print('quantum start + PT2 40x1: %.2f'%mh(e))
