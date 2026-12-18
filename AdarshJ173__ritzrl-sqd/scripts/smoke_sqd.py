import time, numpy as np, sys
sys.path.insert(0,'.')
from ritzrl.chem import build
from ritzrl.sqd import *
a=build('N2',1.6)
st=lucj_state(a)
al,be=noisy_samples(a,10,0.0,state=st); print('noiseless popcounts',popcount(al),popcount(be))
for p in [0.0,0.02,0.05]:
    al,be=noisy_samples(a,20000,p,state=st,seed=1)
    for k in [40,80,150]:
        t=time.time(); e,s,o=sqd(a,al,be,k); print(p,k,len(s),(e-a.e_fci)*1000,'mHa',round(time.time()-t,1),'s')
