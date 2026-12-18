#!/bin/bash
# Self-starting job for a RunPod pod: needs no exec or SSH.
# Clones the public repo, installs, runs the full matrix on every core,
# prints results to the container log (gzip+base64 chunks), and serves them on port 8000.
set -x
cd /workspace 2>/dev/null || cd /root
nvidia-smi -L || true
echo "CPUS $(nproc)"
git clone --depth 1 https://github.com/AdarshJ173/ritzrl-sqd && cd ritzrl-sqd
pip install -q pyscf==2.* ffsim scipy numpy torch --extra-index-url https://download.pytorch.org/whl/cpu 2>&1 | tail -2
export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
mkdir -p out && (cd out && nohup python -m http.server 8000 >/dev/null 2>&1 &)
N2_RS=0.9,1.0,1.15,1.3,1.45,1.6,1.75,1.9,2.05,2.2,2.4,2.6,2.8,3.0
python scripts/run_matrix.py --mol N2 --rs $N2_RS --noise 0,0.005,0.01,0.02,0.03,0.05 --seeds 0,1,2,3,4 \
  --methods more_shots,pt2,selector,pt2_diag,pt2_random,sci --out out/matrix_n2.json --dump N2
python scripts/run_matrix.py --mol H2O --rs 0.8,0.96,1.2,1.5,1.8,2.1 --noise 0,0.01,0.02,0.05 --seeds 0,1,2,3,4 \
  --methods more_shots,pt2,selector,pt2_diag,pt2_random,sci --out out/matrix_h2o.json --dump H2O
echo "ALL_DONE"
sleep infinity
