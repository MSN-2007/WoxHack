# Phase 5 confirmatory scoreboard (results/v5/raw/confirm.json)

N2 geometries 6, zero-shot geometries 6, draws per geometry [5]

## N2 (confirmatory bonds)

### All methods at 240 strings

| Method | mean error mHa | mean lookups | mean solves | mean wall s |
|---|---|---|---|---|
| sqd | 7.150 | 0 | 3.0 | 13.2 |
| pt2 | 1.479 | 12,545,280 | 21.0 | 31.6 |
| pt2+swap_pt2 | 1.468 | 16,037,050 | 26.6 | 42.1 |
| attain | 1.487 | 24,045,120 | 51.3 | 103.5 |
| hb | 2.435 | 319,200 | 21.0 | 16.4 |
| hb+asci | 1.481 | 2,305,536 | 24.2 | 24.1 |
| hb+swap_hb | 2.362 | 411,768 | 26.8 | 20.9 |
| hb+swap_pt2 | 1.476 | 5,337,312 | 29.0 | 32.2 |
| natorb+pt2 | 1.158 | 15,054,336 | 26.0 | 35.2 |
| control+pt2 | 1.479 | 15,054,336 | 26.0 | 32.0 |
| natorb+hb | 1.593 | 383,040 | 26.0 | 18.6 |
| natorb+hb+asci | 1.146 | 2,808,461 | 29.3 | 24.4 |
| control+hb | 2.435 | 383,040 | 26.0 | 17.3 |
| control+hb+asci | 1.481 | 2,369,376 | 29.2 | 23.1 |
| Q:pt2 | 1.566 | 12,545,280 | 21.0 | 27.7 |
| Q:natorb+hb | 1.719 | 383,040 | 26.0 | 12.8 |
| Q:natorb+hb+asci | 1.249 | 2,578,464 | 29.0 | 17.5 |

### All methods at 80 strings

| Method | mean error mHa | mean lookups | mean solves | mean wall s |
|---|---|---|---|---|
| sqd | 20.607 | 0 | 3.0 | 2.3 |
| pt2 | 11.250 | 2,509,056 | 5.0 | 4.1 |
| pt2+swap_pt2 | 9.885 | 6,732,634 | 11.7 | 10.3 |
| attain | 9.880 | 8,823,514 | 19.1 | 15.6 |
| hb | 13.921 | 63,840 | 5.0 | 1.4 |
| hb+asci | 10.162 | 1,924,723 | 7.5 | 4.1 |
| hb+swap_hb | 11.368 | 185,668 | 12.6 | 3.4 |
| hb+swap_pt2 | 9.900 | 4,851,955 | 12.6 | 8.0 |
| natorb+pt2 | 9.309 | 5,018,112 | 10.0 | 13.6 |
| control+pt2 | 11.216 | 5,018,112 | 10.0 | 10.6 |
| natorb+hb | 12.133 | 127,680 | 10.0 | 7.7 |
| natorb+hb+asci | 8.133 | 2,302,195 | 13.4 | 10.2 |
| control+hb | 13.873 | 127,680 | 10.0 | 5.9 |
| control+hb+asci | 10.170 | 1,967,654 | 12.6 | 8.0 |
| Q:pt2 | 12.695 | 2,509,056 | 5.0 | 3.1 |
| Q:natorb+hb | 11.385 | 127,680 | 10.0 | 2.2 |
| Q:natorb+hb+asci | 8.596 | 2,427,648 | 13.3 | 4.8 |

### All methods at 160 strings

| Method | mean error mHa | mean lookups | mean solves | mean wall s |
|---|---|---|---|---|
| sqd | 10.138 | 0 | 3.0 | 7.4 |
| pt2 | 3.982 | 7,527,168 | 13.0 | 14.4 |
| pt2+swap_pt2 | 3.670 | 11,081,664 | 18.7 | 23.0 |
| attain | 3.595 | 16,308,864 | 35.0 | 49.6 |
| hb | 4.815 | 191,520 | 13.0 | 6.4 |
| hb+asci | 3.653 | 2,052,403 | 15.9 | 10.6 |
| hb+swap_hb | 4.407 | 302,176 | 19.9 | 10.4 |
| hb+swap_pt2 | 3.610 | 5,063,270 | 20.8 | 16.5 |
| natorb+pt2 | 2.910 | 10,036,224 | 18.0 | 22.4 |
| control+pt2 | 3.994 | 10,036,224 | 18.0 | 18.8 |
| natorb+hb | 3.601 | 255,360 | 18.0 | 11.9 |
| natorb+hb+asci | 2.631 | 2,367,149 | 21.2 | 15.3 |
| control+hb | 4.804 | 255,360 | 18.0 | 9.9 |
| control+hb+asci | 3.652 | 2,137,152 | 21.0 | 13.1 |
| Q:pt2 | 4.171 | 7,527,168 | 13.0 | 13.2 |
| Q:natorb+hb | 3.480 | 255,360 | 18.0 | 6.4 |
| Q:natorb+hb+asci | 2.854 | 2,032,608 | 20.7 | 9.2 |

### T1 fixed K (vs pt2)

- B=80: natorb+hb+asci 8.133 vs pt2 11.250 mHa; geometries passing 6/6 -> PASS; mean paired gain +3.116 [95% CI +1.971, +4.185]
  - N2 1.220: +0.719 (5/5 lower, sign p=0.031) PASS
  - N2 1.520: +2.518 (5/5 lower, sign p=0.031) PASS
  - N2 1.820: +3.611 (5/5 lower, sign p=0.031) PASS
  - N2 2.120: +3.369 (5/5 lower, sign p=0.031) PASS
  - N2 2.480: +5.267 (5/5 lower, sign p=0.031) PASS
  - N2 3.200: +3.214 (5/5 lower, sign p=0.031) PASS
- B=160: natorb+hb+asci 2.631 vs pt2 3.982 mHa; geometries passing 6/6 -> PASS; mean paired gain +1.351 [95% CI +0.640, +2.101]
  - N2 1.220: +0.242 (5/5 lower, sign p=0.031) PASS
  - N2 1.520: +0.841 (5/5 lower, sign p=0.031) PASS
  - N2 1.820: +0.944 (5/5 lower, sign p=0.031) PASS
  - N2 2.120: +0.727 (5/5 lower, sign p=0.031) PASS
  - N2 2.480: +2.735 (5/5 lower, sign p=0.031) PASS
  - N2 3.200: +2.617 (5/5 lower, sign p=0.031) PASS
- B=240: natorb+hb+asci 1.146 vs pt2 1.479 mHa; geometries passing 5/6 -> PASS; mean paired gain +0.333 [95% CI +0.198, +0.457]
  - N2 1.220: +0.073 (5/5 lower, sign p=0.031)
  - N2 1.520: +0.351 (5/5 lower, sign p=0.031) PASS
  - N2 1.820: +0.476 (5/5 lower, sign p=0.031) PASS
  - N2 2.120: +0.388 (5/5 lower, sign p=0.031) PASS
  - N2 2.480: +0.519 (5/5 lower, sign p=0.031) PASS
  - N2 3.200: +0.191 (5/5 lower, sign p=0.031) PASS
- B=80: natorb+pt2 9.309 vs pt2 11.250 mHa; geometries passing 6/6 -> PASS; mean paired gain +1.941 [95% CI +1.291, +2.493]
  - N2 1.220: +0.623 (5/5 lower, sign p=0.031) PASS
  - N2 1.520: +2.199 (5/5 lower, sign p=0.031) PASS
  - N2 1.820: +1.301 (5/5 lower, sign p=0.031) PASS
  - N2 2.120: +2.723 (5/5 lower, sign p=0.031) PASS
  - N2 2.480: +2.541 (5/5 lower, sign p=0.031) PASS
  - N2 3.200: +2.260 (5/5 lower, sign p=0.031) PASS
- B=160: natorb+pt2 2.910 vs pt2 3.982 mHa; geometries passing 6/6 -> PASS; mean paired gain +1.072 [95% CI +0.671, +1.527]
  - N2 1.220: +0.269 (5/5 lower, sign p=0.031) PASS
  - N2 1.520: +0.860 (5/5 lower, sign p=0.031) PASS
  - N2 1.820: +0.911 (5/5 lower, sign p=0.031) PASS
  - N2 2.120: +0.914 (5/5 lower, sign p=0.031) PASS
  - N2 2.480: +1.975 (5/5 lower, sign p=0.031) PASS
  - N2 3.200: +1.503 (5/5 lower, sign p=0.031) PASS
- B=240: natorb+pt2 1.158 vs pt2 1.479 mHa; geometries passing 5/6 -> PASS; mean paired gain +0.320 [95% CI +0.204, +0.420]
  - N2 1.220: +0.093 (5/5 lower, sign p=0.031)
  - N2 1.520: +0.378 (5/5 lower, sign p=0.031) PASS
  - N2 1.820: +0.398 (5/5 lower, sign p=0.031) PASS
  - N2 2.120: +0.450 (5/5 lower, sign p=0.031) PASS
  - N2 2.480: +0.416 (5/5 lower, sign p=0.031) PASS
  - N2 3.200: +0.189 (5/5 lower, sign p=0.031) PASS
- B=80: attain 9.880 vs pt2 11.250 mHa; geometries passing 5/6 -> PASS; mean paired gain +1.370 [95% CI +0.272, +2.756]
  - N2 1.220: +0.046 (4/5 lower, sign p=0.188)
  - N2 1.520: +0.235 (5/5 lower, sign p=0.031) PASS
  - N2 1.820: +0.280 (5/5 lower, sign p=0.031) PASS
  - N2 2.120: +0.837 (5/5 lower, sign p=0.031) PASS
  - N2 2.480: +4.552 (5/5 lower, sign p=0.031) PASS
  - N2 3.200: +2.270 (5/5 lower, sign p=0.031) PASS
- B=160: attain 3.595 vs pt2 3.982 mHa; geometries passing 2/6 -> FAIL; mean paired gain +0.387 [95% CI -0.006, +0.796]
  - N2 1.220: -0.015 (0/5 lower, sign p=1.000)
  - N2 1.520: +0.001 (5/5 lower, sign p=0.031)
  - N2 1.820: -0.032 (0/5 lower, sign p=1.000)
  - N2 2.120: +0.044 (5/5 lower, sign p=0.031)
  - N2 2.480: +1.120 (5/5 lower, sign p=0.031) PASS
  - N2 3.200: +1.203 (5/5 lower, sign p=0.031) PASS
- B=240: attain 1.487 vs pt2 1.479 mHa; geometries passing 0/6 -> FAIL; mean paired gain -0.008 [95% CI -0.030, +0.006]
  - N2 1.220: -0.003 (0/5 lower, sign p=1.000)
  - N2 1.520: -0.001 (0/5 lower, sign p=1.000)
  - N2 1.820: -0.005 (0/5 lower, sign p=1.000)
  - N2 2.120: -0.060 (0/5 lower, sign p=1.000)
  - N2 2.480: +0.007 (5/5 lower, sign p=0.031)
  - N2 3.200: +0.011 (5/5 lower, sign p=0.031)
- Stretch (natorb+hb+asci mean <= 1.60 mHa at 240): 1.146 -> PASS

### T3 screening cost (240 strings)

- natorb+hb: lookups 383,040 = 3.05% of pt2 (12,545,280); error 1.593 vs 1.479 (diff +0.114) -> PASS
- hb: lookups 319,200 = 2.54% of pt2 (12,545,280); error 2.435 vs 1.479 (diff +0.956) -> FAIL

### T4 wall-clock (240 strings)

- natorb+hb: geometries passing 1/6 -> FAIL
  - N2 1.220: 14.2s vs 20.1s (0.71x), error 0.510 vs 0.388
  - N2 1.520: 18.5s vs 23.2s (0.80x), error 0.957 vs 0.907
  - N2 1.820: 20.7s vs 31.5s (0.66x), error 1.952 vs 1.904
  - N2 2.120: 20.9s vs 39.5s (0.53x), error 3.778 vs 2.853
  - N2 2.480: 17.9s vs 45.0s (0.40x), error 2.295 vs 2.600 PASS
  - N2 3.200: 19.6s vs 30.1s (0.65x), error 0.065 vs 0.221

### T5 representation (240 strings): canonical vs identity control vs natural orbitals

| Method | mean error mHa | mean lookups | mean solves | mean wall s |
|---|---|---|---|---|
| pt2 | 1.479 | 12,545,280 | 21.0 | 31.6 |
| control+pt2 | 1.479 | 15,054,336 | 26.0 | 32.0 |
| natorb+pt2 | 1.158 | 15,054,336 | 26.0 | 35.2 |
| hb | 2.435 | 319,200 | 21.0 | 16.4 |
| control+hb | 2.435 | 383,040 | 26.0 | 17.3 |
| natorb+hb | 1.593 | 383,040 | 26.0 | 18.6 |
| hb+asci | 1.481 | 2,305,536 | 24.2 | 24.1 |
| control+hb+asci | 1.481 | 2,369,376 | 29.2 | 23.1 |
| natorb+hb+asci | 1.146 | 2,808,461 | 29.3 | 24.4 |

### Q quantum value (240 strings)

- natorb+hb+asci vs Q:natorb+hb+asci: quantum start helps on 2/6 geometries
  - N2 1.220: natorb+hb+asci 0.314 vs Q:natorb+hb+asci 0.370
  - N2 1.520: natorb+hb+asci 0.556 vs Q:natorb+hb+asci 0.549
  - N2 1.820: natorb+hb+asci 1.428 vs Q:natorb+hb+asci 1.663
  - N2 2.120: natorb+hb+asci 2.466 vs Q:natorb+hb+asci 2.366
  - N2 2.480: natorb+hb+asci 2.081 vs Q:natorb+hb+asci 2.457
  - N2 3.200: natorb+hb+asci 0.031 vs Q:natorb+hb+asci 0.090
- pt2 vs Q:pt2: quantum start helps on 1/6 geometries
  - N2 1.220: pt2 0.388 vs Q:pt2 0.388
  - N2 1.520: pt2 0.907 vs Q:pt2 0.907
  - N2 1.820: pt2 1.904 vs Q:pt2 1.904
  - N2 2.120: pt2 2.853 vs Q:pt2 2.889
  - N2 2.480: pt2 2.600 vs Q:pt2 2.627
  - N2 3.200: pt2 0.221 vs Q:pt2 0.683

## HF and CO (zero-shot, T6)

### All methods at 240 strings

| Method | mean error mHa | mean lookups | mean solves | mean wall s |
|---|---|---|---|---|
| sqd | 6.353 | 0 | 3.0 | 3.0 |
| pt2 | 0.221 | 8,722,890 | 21.0 | 17.0 |
| pt2+swap_pt2 | 0.221 | 10,758,231 | 25.7 | 21.5 |
| attain | 0.222 | 16,927,960 | 51.7 | 47.0 |
| hb | 0.706 | 288,880 | 21.0 | 7.6 |
| hb+asci | 0.227 | 1,492,770 | 23.2 | 10.5 |
| hb+swap_hb | 0.691 | 387,381 | 27.9 | 10.7 |
| hb+swap_pt2 | 0.222 | 3,737,198 | 28.8 | 16.2 |
| natorb+pt2 | 0.098 | 10,467,468 | 26.0 | 21.1 |
| control+pt2 | 0.221 | 10,467,468 | 26.0 | 18.3 |
| natorb+hb | 0.441 | 346,656 | 26.0 | 10.2 |
| natorb+hb+asci | 0.103 | 1,643,328 | 28.3 | 12.8 |
| control+hb | 0.706 | 346,656 | 26.0 | 8.8 |
| control+hb+asci | 0.227 | 1,550,546 | 28.2 | 11.2 |
| Q:pt2 | 0.222 | 8,722,890 | 21.0 | 13.2 |
| Q:natorb+hb | 0.459 | 346,656 | 26.0 | 6.5 |
| Q:natorb+hb+asci | 0.097 | 1,614,252 | 28.2 | 8.9 |

### All methods at 80 strings

| Method | mean error mHa | mean lookups | mean solves | mean wall s |
|---|---|---|---|---|
| sqd | 12.166 | 0 | 3.0 | 1.0 |
| pt2 | 4.112 | 1,744,578 | 5.0 | 2.5 |
| pt2+swap_pt2 | 3.826 | 4,403,263 | 11.1 | 6.1 |
| attain | 3.873 | 6,192,598 | 18.8 | 9.8 |
| hb | 5.483 | 57,776 | 5.0 | 0.6 |
| hb+asci | 3.931 | 1,179,990 | 6.7 | 2.1 |
| hb+swap_hb | 4.774 | 157,942 | 11.8 | 1.9 |
| hb+swap_pt2 | 3.858 | 2,978,147 | 11.7 | 4.6 |
| natorb+pt2 | 2.071 | 3,489,156 | 10.0 | 8.6 |
| control+pt2 | 4.096 | 3,489,156 | 10.0 | 6.5 |
| natorb+hb | 2.985 | 115,552 | 10.0 | 4.7 |
| natorb+hb+asci | 1.931 | 1,174,060 | 12.2 | 5.9 |
| control+hb | 5.488 | 115,552 | 10.0 | 3.2 |
| control+hb+asci | 3.932 | 1,221,432 | 11.6 | 4.4 |
| Q:pt2 | 4.515 | 1,744,578 | 5.0 | 1.9 |
| Q:natorb+hb | 2.913 | 115,552 | 10.0 | 1.2 |
| Q:natorb+hb+asci | 1.886 | 987,841 | 11.5 | 2.1 |

### All methods at 160 strings

| Method | mean error mHa | mean lookups | mean solves | mean wall s |
|---|---|---|---|---|
| sqd | 6.921 | 0 | 3.0 | 2.3 |
| pt2 | 0.796 | 5,233,734 | 13.0 | 8.7 |
| pt2+swap_pt2 | 0.773 | 7,769,906 | 18.6 | 13.4 |
| attain | 0.774 | 11,130,669 | 34.7 | 25.0 |
| hb | 1.246 | 173,328 | 13.0 | 3.2 |
| hb+asci | 0.779 | 1,295,542 | 14.8 | 5.1 |
| hb+swap_hb | 1.153 | 276,846 | 20.2 | 5.5 |
| hb+swap_pt2 | 0.775 | 3,380,869 | 20.3 | 8.9 |
| natorb+pt2 | 0.486 | 6,978,312 | 18.0 | 14.0 |
| control+pt2 | 0.796 | 6,978,312 | 18.0 | 11.7 |
| natorb+hb | 0.659 | 231,104 | 18.0 | 7.0 |
| natorb+hb+asci | 0.401 | 1,440,547 | 19.9 | 8.7 |
| control+hb | 1.243 | 231,104 | 18.0 | 5.3 |
| control+hb+asci | 0.779 | 1,353,318 | 19.8 | 6.9 |
| Q:pt2 | 0.786 | 5,233,734 | 13.0 | 6.8 |
| Q:natorb+hb | 0.717 | 231,104 | 18.0 | 3.3 |
| Q:natorb+hb+asci | 0.378 | 1,394,156 | 20.0 | 4.8 |

### T1 fixed K (vs pt2)

- B=80: natorb+hb+asci 1.931 vs pt2 4.112 mHa; geometries passing 6/6 -> PASS; mean paired gain +2.180 [95% CI +1.458, +3.001]
  - CO 1.128: +1.420 (5/5 lower, sign p=0.031) PASS
  - CO 1.692: +3.916 (5/5 lower, sign p=0.031) PASS
  - CO 2.256: +3.137 (5/5 lower, sign p=0.031) PASS
  - HF 0.917: +1.542 (5/5 lower, sign p=0.031) PASS
  - HF 1.376: +1.262 (5/5 lower, sign p=0.031) PASS
  - HF 1.834: +1.804 (5/5 lower, sign p=0.031) PASS
- B=160: natorb+hb+asci 0.401 vs pt2 0.796 mHa; geometries passing 6/6 -> PASS; mean paired gain +0.394 [95% CI +0.245, +0.620]
  - CO 1.128: +0.394 (5/5 lower, sign p=0.031) PASS
  - CO 1.692: +0.944 (5/5 lower, sign p=0.031) PASS
  - CO 2.256: +0.270 (5/5 lower, sign p=0.031) PASS
  - HF 0.917: +0.316 (5/5 lower, sign p=0.031) PASS
  - HF 1.376: +0.238 (5/5 lower, sign p=0.031) PASS
  - HF 1.834: +0.206 (5/5 lower, sign p=0.031) PASS
- B=240: natorb+hb+asci 0.103 vs pt2 0.221 mHa; geometries passing 2/6 -> FAIL; mean paired gain +0.118 [95% CI +0.051, +0.216]
  - CO 1.128: +0.135 (5/5 lower, sign p=0.031) PASS
  - CO 1.692: +0.354 (5/5 lower, sign p=0.031) PASS
  - CO 2.256: +0.051 (5/5 lower, sign p=0.031)
  - HF 0.917: +0.076 (5/5 lower, sign p=0.031)
  - HF 1.376: +0.048 (5/5 lower, sign p=0.031)
  - HF 1.834: +0.043 (5/5 lower, sign p=0.031)
- B=80: natorb+pt2 2.071 vs pt2 4.112 mHa; geometries passing 6/6 -> PASS; mean paired gain +2.041 [95% CI +1.464, +2.783]
  - CO 1.128: +1.573 (5/5 lower, sign p=0.031) PASS
  - CO 1.692: +3.730 (5/5 lower, sign p=0.031) PASS
  - CO 2.256: +2.426 (5/5 lower, sign p=0.031) PASS
  - HF 0.917: +1.590 (5/5 lower, sign p=0.031) PASS
  - HF 1.376: +1.128 (5/5 lower, sign p=0.031) PASS
  - HF 1.834: +1.796 (5/5 lower, sign p=0.031) PASS
- B=160: natorb+pt2 0.486 vs pt2 0.796 mHa; geometries passing 5/6 -> PASS; mean paired gain +0.310 [95% CI -0.004, +0.625]
  - CO 1.128: +0.439 (5/5 lower, sign p=0.031) PASS
  - CO 1.692: +0.967 (5/5 lower, sign p=0.031) PASS
  - CO 2.256: -0.308 (0/5 lower, sign p=1.000)
  - HF 0.917: +0.324 (5/5 lower, sign p=0.031) PASS
  - HF 1.376: +0.229 (5/5 lower, sign p=0.031) PASS
  - HF 1.834: +0.209 (5/5 lower, sign p=0.031) PASS
- B=240: natorb+pt2 0.098 vs pt2 0.221 mHa; geometries passing 2/6 -> FAIL; mean paired gain +0.123 [95% CI +0.054, +0.223]
  - CO 1.128: +0.148 (5/5 lower, sign p=0.031) PASS
  - CO 1.692: +0.360 (5/5 lower, sign p=0.031) PASS
  - CO 2.256: +0.062 (5/5 lower, sign p=0.031)
  - HF 0.917: +0.078 (5/5 lower, sign p=0.031)
  - HF 1.376: +0.046 (5/5 lower, sign p=0.031)
  - HF 1.834: +0.044 (5/5 lower, sign p=0.031)
- B=80: attain 3.873 vs pt2 4.112 mHa; geometries passing 2/6 -> FAIL; mean paired gain +0.239 [95% CI +0.017, +0.624]
  - CO 1.128: +0.016 (1/5 lower, sign p=0.969)
  - CO 1.692: +0.059 (5/5 lower, sign p=0.031)
  - CO 2.256: +1.179 (5/5 lower, sign p=0.031) PASS
  - HF 0.917: +0.005 (1/5 lower, sign p=0.969)
  - HF 1.376: +0.013 (3/5 lower, sign p=0.500)
  - HF 1.834: +0.162 (5/5 lower, sign p=0.031) PASS
- B=160: attain 0.774 vs pt2 0.796 mHa; geometries passing 1/6 -> FAIL; mean paired gain +0.022 [95% CI -0.001, +0.062]
  - CO 1.128: -0.000 (1/5 lower, sign p=0.969)
  - CO 1.692: +0.015 (5/5 lower, sign p=0.031)
  - CO 2.256: +0.119 (5/5 lower, sign p=0.031) PASS
  - HF 0.917: +0.006 (5/5 lower, sign p=0.031)
  - HF 1.376: -0.006 (0/5 lower, sign p=1.000)
  - HF 1.834: -0.000 (0/5 lower, sign p=1.000)
- B=240: attain 0.222 vs pt2 0.221 mHa; geometries passing 0/6 -> FAIL; mean paired gain -0.001 [95% CI -0.003, +0.000]
  - CO 1.128: -0.002 (0/5 lower, sign p=1.000)
  - CO 1.692: -0.005 (0/5 lower, sign p=1.000)
  - CO 2.256: +0.001 (5/5 lower, sign p=0.031)
  - HF 0.917: -0.000 (0/5 lower, sign p=1.000)
  - HF 1.376: -0.000 (0/5 lower, sign p=1.000)
  - HF 1.834: +0.000 (5/5 lower, sign p=0.031)

### T3 screening cost (240 strings)

- natorb+hb: lookups 346,656 = 3.97% of pt2 (8,722,890); error 0.441 vs 0.221 (diff +0.220) -> FAIL
- hb: lookups 288,880 = 3.31% of pt2 (8,722,890); error 0.706 vs 0.221 (diff +0.485) -> FAIL

### T4 wall-clock (240 strings)

- natorb+hb: geometries passing 0/6 -> FAIL
  - CO 1.128: 11.0s vs 19.7s (0.56x), error 0.148 vs 0.247
  - CO 1.692: 13.4s vs 24.7s (0.54x), error 0.413 vs 0.553
  - CO 2.256: 17.6s vs 29.8s (0.59x), error 1.989 vs 0.336
  - HF 0.917: 6.8s vs 9.2s (0.74x), error 0.058 vs 0.091
  - HF 1.376: 6.1s vs 9.1s (0.67x), error 0.023 vs 0.053
  - HF 1.834: 6.3s vs 9.1s (0.69x), error 0.015 vs 0.045

### T5 representation (240 strings): canonical vs identity control vs natural orbitals

| Method | mean error mHa | mean lookups | mean solves | mean wall s |
|---|---|---|---|---|
| pt2 | 0.221 | 8,722,890 | 21.0 | 17.0 |
| control+pt2 | 0.221 | 10,467,468 | 26.0 | 18.3 |
| natorb+pt2 | 0.098 | 10,467,468 | 26.0 | 21.1 |
| hb | 0.706 | 288,880 | 21.0 | 7.6 |
| control+hb | 0.706 | 346,656 | 26.0 | 8.8 |
| natorb+hb | 0.441 | 346,656 | 26.0 | 10.2 |
| hb+asci | 0.227 | 1,492,770 | 23.2 | 10.5 |
| control+hb+asci | 0.227 | 1,550,546 | 28.2 | 11.2 |
| natorb+hb+asci | 0.103 | 1,643,328 | 28.3 | 12.8 |

### Q quantum value (240 strings)

- natorb+hb+asci vs Q:natorb+hb+asci: quantum start helps on 0/6 geometries
  - CO 1.128: natorb+hb+asci 0.111 vs Q:natorb+hb+asci 0.102
  - CO 1.692: natorb+hb+asci 0.199 vs Q:natorb+hb+asci 0.199
  - CO 2.256: natorb+hb+asci 0.285 vs Q:natorb+hb+asci 0.251
  - HF 0.917: natorb+hb+asci 0.015 vs Q:natorb+hb+asci 0.020
  - HF 1.376: natorb+hb+asci 0.005 vs Q:natorb+hb+asci 0.009
  - HF 1.834: natorb+hb+asci 0.002 vs Q:natorb+hb+asci 0.001
- pt2 vs Q:pt2: quantum start helps on 0/6 geometries
  - CO 1.128: pt2 0.247 vs Q:pt2 0.247
  - CO 1.692: pt2 0.553 vs Q:pt2 0.553
  - CO 2.256: pt2 0.336 vs Q:pt2 0.336
  - HF 0.917: pt2 0.091 vs Q:pt2 0.095
  - HF 1.376: pt2 0.053 vs Q:pt2 0.056
  - HF 1.834: pt2 0.045 vs Q:pt2 0.047

