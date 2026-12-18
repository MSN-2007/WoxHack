#!/bin/bash
# Pod job, version 5: Amendment 3 (PREREGISTRATION.md). PT2-free proposer (rl3) vs equal-cost
# heat-bath (hb), with pt2, sci and more_shots as references. Every stage is uploaded to HF
# (dataset runs/rtx5090-2026-12-17-amend3, model amendment3/) and printed to the log.
set -x
cd /workspace 2>/dev/null || cd /root
git clone --depth 1 -b ${BRANCH:-main} https://github.com/AdarshJ173/ritzrl-sqd && cd ritzrl-sqd
git log -1 --format=%H
pip install -q 'pyscf==2.*' ffsim huggingface_hub 2>&1 | tail -2
push() {  # never prints the token
  [ -n "${HF_TOKEN:+set}" ] || { echo 'push: no HF_TOKEN, log dump only'; return; }
  python - "$1" <<'PY'
import sys, os
from huggingface_hub import HfApi
api = HfApi()
api.upload_folder(folder_path='out', repo_id='AAJ007/ritzrl-sqd-benchmarks', repo_type='dataset',
                  path_in_repo='runs/rtx5090-2026-12-17-amend3', commit_message='amendment 3: ' + sys.argv[1])
if os.path.exists('out/rl3_n2/model.pt'):
    api.upload_folder(folder_path='out/rl3_n2', repo_id='AAJ007/ritzrl-sqd-selector', repo_type='model',
                      path_in_repo='amendment3_rl3', commit_message='rl3 checkpoint: ' + sys.argv[1])
print('push ok:', sys.argv[1], flush=True)
PY
}
export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
mkdir -p out
NP=$(python -c 'import os;print(len(os.sched_getaffinity(0)))')
echo "@@NP $NP"
TRAIN=1.0,1.3,1.6,1.9,2.2
HELD=1.15,1.45,1.75,2.05,2.4
# 1. data for train + held bonds, and the classical hb arm on training bonds (sanity)
python scripts/run_matrix.py --mol N2 --rs $TRAIN,$HELD --noise 0.02,0.05 --seeds 0 --methods hb --workers $NP --out out/hb_build.json
push build
# 2. train rl3 (train bonds only, final-step checkpoint)
python scripts/train_rl3.py --steps 120 --B 6 --G 8 --workers $NP --seed 0 --out out/rl3_n2 2>&1 | grep '@@RL3'
push train
# 3. pre-registered test: held-out bonds, 80 strings
export RL3_CKPT=out/rl3_n2/model.pt
python scripts/run_matrix.py --mol N2 --rs $HELD --noise 0.02,0.05 --seeds 0,1,2,3,4 \
  --methods hb,rl3,pt2,sci,more_shots --workers $NP --out out/a3_n2_80.json
python scripts/a3_verdict.py out/a3_n2_80.json
python scripts/slim_dump.py out/a3_n2_80.json A3
push test3
# 4. budget sweep (secondary)
for B in 40,8,10 40,12,10 40,20,10; do
  python scripts/run_matrix.py --mol N2 --rs $HELD --noise 0.05 --seeds 0,1,2,3,4 \
    --methods hb,rl3,pt2,more_shots --budget $B --workers $NP --out out/a3_budget_${B//,/_}.json
  python scripts/a3_verdict.py out/a3_budget_${B//,/_}.json
  push budget_$B
done
# 5. zero-shot size transfer: N2 cc-pVDZ CAS(10e,16o), 4368 strings per spin, exact FCI reference
OMP_NUM_THREADS=16 python scripts/run_matrix.py --mol N2_16 --rs 1.15,1.75,2.4 --noise 0.05 --seeds 0,1,2 \
  --methods hb,rl3,pt2 --workers 3 --out out/a3_n2_16.json
python scripts/a3_verdict.py out/a3_n2_16.json
push n2_16
echo "ALL_DONE"
sleep infinity
