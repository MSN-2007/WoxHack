---
title: RitzRL-SQD
emoji: ⚛️
colorFrom: indigo
colorTo: gray
sdk: static
app_file: index.html
pinned: false
short_description: Learned vs heat-bath selection in quantum diagonalization
---

# RitzRL-SQD

The interactive explorer for a pre-registered test of learned configuration
selection in sample-based quantum diagonalization (SQD). This is a free static
Space with no Gradio or Streamlit; it shows the explorer published from the
public GitHub repository.

- Code, paper and raw runs: https://github.com/AdarshJ173/ritzrl-sqd
- Site: https://adarshj173.github.io/ritzrl-sqd/
- Model: https://huggingface.co/AAJ007/ritzrl-sqd-selector
- Dataset: https://huggingface.co/datasets/AAJ007/ritzrl-sqd-benchmarks

A JSON API over every raw run is in the repository under `space/` and runs
locally with Docker:

```
docker build -t ritzrl-sqd space && docker run -p 7860:7860 ritzrl-sqd
```
