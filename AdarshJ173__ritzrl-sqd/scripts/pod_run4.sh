#!/bin/bash
# Pod job, version 4: as pod_run3.sh, and when HF_TOKEN is set (a RunPod secret) every stage's
# output folder is also uploaded to the Hugging Face dataset and the trained selector to the model repo.
# Pod job, readback version 3: same runs as pod_run2.sh, but each results file is printed to the
# log with slim_dump.py (final error per run + seed-mean error per round, crc per chunk), and the
# pre-registered test-2 numbers are printed as plain text first. Order: most important first.
set -x
cd /workspace 2>/dev/null || cd /root
git clone --depth 1 -b ${BRANCH:-main} https://github.com/AdarshJ173/ritzrl-sqd && cd ritzrl-sqd
pip install -q 'pyscf==2.*' ffsim huggingface_hub 2>&1 | tail -2
push() {  # back up out/ to the HF dataset after each stage; never prints the token
  [ -n "${HF_TOKEN:+set}" ] || { echo 'push: no HF_TOKEN, log dump only'; return; }
  python - "$1" <<'PY'
import sys
from huggingface_hub import HfApi
api = HfApi()
api.upload_folder(folder_path='out', repo_id='AAJ007/ritzrl-sqd-benchmarks', repo_type='dataset',
                  path_in_repo='runs/rtx5090-2026-12-17', commit_message='pod run: ' + sys.argv[1])
import os
if os.path.exists('out/selector_n2_x/model.pt'):
    api.upload_folder(folder_path='out/selector_n2_x', repo_id='AAJ007/ritzrl-sqd-selector', repo_type='model',
                      path_in_repo='exploratory_300step', commit_message='exploratory selector')
print('push ok:', sys.argv[1], flush=True)
PY
}
export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
mkdir -p out
# nproc honours OMP_NUM_THREADS=1 and returned 1 in run 3; count the CPUs this container may use
NP=$(python -c 'import os;print(len(os.sched_getaffinity(0)))')
echo "@@NP $NP"
# check the upload path on a tiny file before any long work
echo "pod start $(date -u +%FT%TZ)" > out/pod_started.txt
push START
HELD=1.15,1.45,1.75,2.05,2.4
N2_RS=0.9,1.0,1.15,1.3,1.45,1.6,1.75,1.9,2.05,2.2,2.4,2.6,2.8,3.0
H2O_RS=0.8,0.96,1.2,1.5,1.8,2.1
M6=more_shots,pt2,selector,pt2_diag,pt2_random,sci
python scripts/run_matrix.py --mol N2 --rs $N2_RS --noise 0,0.005,0.01,0.02,0.03,0.05 --seeds 0,1,2,3,4 \
  --methods $M6 --out out/matrix_n2.json
python scripts/stats.py out/matrix_n2.json --held $HELD --out out/stats_n2.json
python scripts/headline.py out/stats_n2.json 0.05
python scripts/headline.py out/stats_n2.json 0.0
python scripts/slim_dump.py out/matrix_n2.json N2
push N2
python scripts/run_matrix.py --mol H2O --rs $H2O_RS --noise 0,0.01,0.02,0.05 --seeds 0,1,2,3,4 \
  --methods $M6 --out out/matrix_h2o.json
python scripts/slim_dump.py out/matrix_h2o.json H2O
push H2O
python scripts/train_selector.py --steps 300 --B 16 --G 8 --workers $NP --seed 1 --out out/selector_n2_x 2>&1 | grep -v Warning | tail -3
python scripts/run_matrix.py --mol N2 --rs $HELD --noise 0.02,0.05 --seeds 0,1,2,3,4 --methods selector \
  --selector out/selector_n2_x/model.pt --out out/eval_selector_x.json
python scripts/slim_dump.py out/eval_selector_x.json XEVAL
push XEVAL
M=more_shots,pt2,selector,pt2_diag,sci
for B in 20,2,10 40,8,10 40,12,10; do
  python scripts/run_matrix.py --mol N2 --rs $N2_RS --noise 0.02,0.05 --seeds 0,1,2,3,4 --methods $M \
    --budget $B --out out/budget_n2_${B//,/_}.json
  python scripts/slim_dump.py out/budget_n2_${B//,/_}.json BN2_${B//,/_}
done
for B in 10,4,5 20,4,5; do
  python scripts/run_matrix.py --mol H2O --rs $H2O_RS --noise 0.02,0.05 --seeds 0,1,2,3,4 --methods $M \
    --budget $B --out out/budget_h2o_${B//,/_}.json
  python scripts/slim_dump.py out/budget_h2o_${B//,/_}.json BH2O_${B//,/_}
done
push budgets
echo "ALL_DONE"
sleep infinity
