#!/bin/bash
# Pod job v4: Phase 4 diagnostics on the RTX 5090 pod (48 vCPU).
#  1. N2 CAS(10e,12o) development bonds: same-size refinement grid (5 bonds x 5 seeds, 80/160/240).
#  2. Real IBM-hardware samples (AlainChance/SQD_Alain, MIT): rebuild Hamiltonians, FCI,
#     then the same grid on development and held-out runs (PREREGISTRATION_V4.md, Part 1).
# Results go to the HF dataset under runs/rtx5090-2026-12-17-v4 after each stage.
set -x
cd /workspace 2>/dev/null || cd /root
rm -rf ritzrl-sqd && git clone --depth 1 -b ${BRANCH:-main} https://github.com/AdarshJ173/ritzrl-sqd && cd ritzrl-sqd
git log -1 --format=%H
pip install -q 'pyscf==2.*' ffsim huggingface_hub 2>&1 | tail -2
push() {  # never prints the token
  [ -n "${HF_TOKEN:+set}" ] || { echo 'push: no HF_TOKEN'; return; }
  python - "$1" <<'PY'
import sys
from huggingface_hub import HfApi
HfApi().upload_folder(folder_path='results/v4', repo_id='AAJ007/ritzrl-sqd-benchmarks', repo_type='dataset',
                      path_in_repo='runs/rtx5090-2026-12-17-v4', commit_message='v4: ' + sys.argv[1])
print('push ok:', sys.argv[1], flush=True)
PY
}
mkdir -p results/v4/raw data
NP=$(python -c 'import os;print(len(os.sched_getaffinity(0)))')
U=/workspace/SQD_Alain
[ -d $U ] || git clone -q --depth 1 https://github.com/AlainChance/SQD_Alain $U
git -C $U log -1 --format=%H
# --- data: N2 development bonds (simulated samples, as v3) and hardware runs (FCI), in parallel
export OMP_NUM_THREADS=4 MKL_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4
python - <<'PY' &
from multiprocessing import Pool
import sys; sys.path.insert(0, 'scripts'); sys.argv = ['x']
from run_matrix import build_one
with Pool(5) as P:
    print(P.map(build_one, [('N2', r, [0.05]) for r in (1.15, 1.45, 1.75, 2.05, 2.4)]), flush=True)
PY
b() { python scripts/v4_realdata_build.py $U/$1 $2 $3 --scf-ref $4 --fci-ref $5 > results/v4/raw/build_$2.log 2>&1; }
b H2O/H2O_6-31g_ibm_fez_manual HW-H2O-631G-fezm 0 -75.9697009626036 -76.11242114621436 &
b CH2_Singlet/CH2_Singlet_6-31g_ibm_fez_manual HW-CH2S-631G-fezm 0 -38.8527162545444 -38.94146998243073 &
b CO2/CO2_sto-6g_ibm_fez HW-CO2-STO6G-fez 0 -186.851972849561 -187.0651727431678 &
b C2H4/C2H4_sto-6g_ibm_fez_manual HW-C2H4-STO6G-fezm 0 -77.8266321248745 -77.99234456141974 &
b C2H4/C2H4_sto-6g_ibm_fez HW-C2H4-STO6G-fez 0 -77.8266321248745 -77.99234456141971 &
export OMP_NUM_THREADS=12 MKL_NUM_THREADS=12 OPENBLAS_NUM_THREADS=12
b N2/N2_6-31g_ibm_fez_manual HW-N2-631G-fezm 1.0 -108.835236570774 -109.04667177808028 &
b N2/N2_6-31g_ibm_fez HW-N2-631G-fez 1.0 -108.835236570774 -109.0466717780803 &
wait
ls -la data
grep -h "E_FCI\|upstream" results/v4/raw/build_*.log
export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
# --- stage 1: N2 development grid and hardware development runs, together
python scripts/v4_swapgrid.py --rs 1.15,1.45,1.75,2.05,2.4 --seeds 0,1,2,3,4 --checks 80,160,240 \
  --workers 25 --out results/v4/raw/swapgrid_n2dev.json > results/v4/raw/swapgrid_n2dev.log 2>&1 &
python scripts/v4_swapgrid.py --systems HW-H2O-631G-fezm:0,HW-CH2S-631G-fezm:0 --p hw --seeds 0,1,2,3,4 \
  --checks 80,160,240 --workers 10 --out results/v4/raw/hw_dev.json > results/v4/raw/hw_dev.log 2>&1 &
# --- stage 2: hardware held-out runs (methods frozen at this commit, see PREREGISTRATION_V4.md)
python scripts/v4_swapgrid.py --systems HW-CO2-STO6G-fez:0,HW-C2H4-STO6G-fezm:0,HW-C2H4-STO6G-fez:0 --p hw \
  --seeds 0,1,2,3,4 --checks 80,160,240 --workers 13 --out results/v4/raw/hw_heldout_small.json \
  > results/v4/raw/hw_heldout_small.log 2>&1 &
wait
push "n2 dev grid, hw dev, hw held-out co2/c2h4"
python scripts/v4_swapgrid.py --systems HW-N2-631G-fezm:1.0,HW-N2-631G-fez:1.0 --p hw --seeds 0,1,2,3,4 \
  --checks 80,160,240 --workers 10 --out results/v4/raw/hw_heldout_n2.json > results/v4/raw/hw_heldout_n2.log 2>&1
push "hw held-out n2 6-31g"
echo POD_V4_DONE
