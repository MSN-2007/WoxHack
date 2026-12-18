#!/bin/bash
# Full pod job: main matrix (N2, H2O), subspace-budget sweep, and one exploratory selector run.
# Every results file is printed to the log in compact gzip+base64 chunks; read back with decode_dump.py.
# The exploratory selector is NOT the pre-registered test-2 checkpoint; it is reported separately.
set -x
cd /workspace 2>/dev/null || cd /root
git clone --depth 1 -b ${BRANCH:-main} https://github.com/AdarshJ173/ritzrl-sqd && cd ritzrl-sqd
pip install -q 'pyscf==2.*' ffsim 2>&1 | tail -2
export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
mkdir -p out && (cd out && nohup python -m http.server 8000 >/dev/null 2>&1 &)
N2_RS=0.9,1.0,1.15,1.3,1.45,1.6,1.75,1.9,2.05,2.2,2.4,2.6,2.8,3.0
python scripts/run_matrix.py --mol N2 --rs $N2_RS --noise 0,0.005,0.01,0.02,0.03,0.05 --seeds 0,1,2,3,4 \
  --methods more_shots,pt2,selector,pt2_diag,pt2_random,sci --out out/matrix_n2.json --dump N2
python scripts/run_matrix.py --mol H2O --rs 0.8,0.96,1.2,1.5,1.8,2.1 --noise 0,0.01,0.02,0.05 --seeds 0,1,2,3,4 \
  --methods more_shots,pt2,selector,pt2_diag,pt2_random,sci --out out/matrix_h2o.json --dump H2O
M=more_shots,pt2,selector,pt2_diag,sci
for B in 20,2,10 40,8,10 40,12,10; do
  python scripts/run_matrix.py --mol N2 --rs $N2_RS --noise 0.02,0.05 --seeds 0,1,2,3,4 --methods $M \
    --budget $B --out out/budget_n2_${B//,/_}.json --dump BN2_${B//,/_}
done
for B in 10,4,5 20,4,5; do
  python scripts/run_matrix.py --mol H2O --rs 0.8,0.96,1.2,1.5,1.8,2.1 --noise 0.02,0.05 --seeds 0,1,2,3,4 --methods $M \
    --budget $B --out out/budget_h2o_${B//,/_}.json --dump BH2O_${B//,/_}
done
python scripts/train_selector.py --steps 300 --B 16 --G 8 --workers $(nproc) --seed 1 --out out/selector_n2_x 2>&1 | grep -v Warning
python - <<'PY'
import base64, gzip
for f, t in [("out/selector_n2_x/model.pt", "XMODEL"), ("out/selector_n2_x/train_log.jsonl", "XLOG")]:
    raw = base64.b64encode(gzip.compress(open(f, "rb").read(), 9)).decode()
    parts = [raw[i:i + 3000] for i in range(0, len(raw), 3000)]
    for i, x in enumerate(parts):
        print(f"@@{t} {i}/{len(parts)} {x}", flush=True)
    print(f"@@{t} END {len(parts)}", flush=True)
PY
python scripts/run_matrix.py --mol N2 --rs 1.15,1.45,1.75,2.05,2.4 --noise 0.02,0.05 --seeds 0,1,2,3,4 --methods selector \
  --selector out/selector_n2_x/model.pt --out out/eval_selector_x.json --dump XEVAL
echo "ALL_DONE"
sleep infinity
