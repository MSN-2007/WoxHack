---
title: RitzRL-SQD
emoji: ⚛️
colorFrom: indigo
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
short_description: Learned vs heat-bath selection in quantum diagonalization
---

# RitzRL-SQD

The interactive explorer for a pre-registered test of learned configuration
selection in sample-based quantum diagonalization (SQD), plus a read-only JSON
API over every raw run. The container uses only the Python standard library and
pulls the site and the run files from the public GitHub repository when it
builds, so what you see here is the same data as the repository.

## API

All errors are final SQD energy minus exact full CI, in mHa, computed from the
raw records when you call the endpoint.

| Endpoint | Returns |
|---|---|
| `/api` | the endpoint list |
| `/api/files` | run files and record counts |
| `/api/summary?file=a3_n2_80&p=0.05` | mean, sd, min and max error by molecule, method, geometry and noise |
| `/api/compare?file=a3_n2_80&a=hb&b=rl3&p=0.05` | seed-paired difference `b - a` per geometry |
| `/api/records?file=zs_c2h4&method=rl3&r=90&p=0.05` | raw records with full trajectories |

Filters: `method`, `mol`, `r` (bond length in Å or torsion in degrees), `p`
(noise; leave it empty for classical SCI).

## Links

- Code and paper: https://github.com/AdarshJ173/ritzrl-sqd
- Site: https://adarshj173.github.io/ritzrl-sqd/
- Model: https://huggingface.co/AAJ007/ritzrl-sqd-selector
- Dataset: https://huggingface.co/datasets/AAJ007/ritzrl-sqd-benchmarks
