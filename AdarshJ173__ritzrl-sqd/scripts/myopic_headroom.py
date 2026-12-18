import sys; sys.path.insert(0,'.')
import os; os.environ['OMP_NUM_THREADS']='1'
import numpy as np, time
from multiprocessing import Pool
from ritzrl.methods import start, load
from ritzrl.pt2 import solve, set_scores
R=float(sys.argv[1])
def en(s): return solve(load("N2",R)["space"], s)[0]
if __name__=='__main__':
    space,e,strs,occ,_=start("N2",R,0.05,0)
    e,c,strs,occ=solve(space,strs)
    pool,s1,hd,pair=set_scores(space,e,c,strs)
    t=time.time()
    with Pool(4) as P: ex=np.array(P.map(en,[np.union1d(strs,[s]) for s in pool]))
    drop=(e-ex)*1000
    a=np.argsort(-s1)[:10]; b=np.argsort(-drop)[:10]
    print(R,'secs',round(time.time()-t),'overlap PT2 vs exact-drop top10',len(set(a)&set(b)),
      'spearman-ish corr',np.corrcoef(np.argsort(np.argsort(s1)),np.argsort(np.argsort(drop)))[0,1].round(3))
    ea=solve(space,np.union1d(strs,pool[a]))[0]; eb=solve(space,np.union1d(strs,pool[b]))[0]
    print('round drop mHa: PT2 %.3f  exact-single-drop greedy %.3f'%((e-ea)*1000,(e-eb)*1000))
