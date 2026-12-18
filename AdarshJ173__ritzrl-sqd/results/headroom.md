# How much room is there to beat PT2 at 80 strings? (2026-12-17)

N2/cc-pVDZ CAS(10e,12o), noise 5%, seed 0. Errors vs exact FCI in mHa.

## Oracle check at a training bond length, 1.9 A (`scripts/oracle_headroom.py 1.9`)
| selection | error (mHa) |
|---|---|
| 80 strings with the largest exact FCI weight, no quantum start | 16.49 |
| quantum start 40 + 40 largest-FCI-weight outside strings | 16.58 |
| quantum start + PT2, 4 rounds of 10 | 16.37 |
| quantum start + PT2, 40 rounds of 1 | 16.18 |
| 40 largest-FCI-weight start + PT2, 4 rounds of 10 | 16.15 |

## One-round check at 2.05 A (`scripts/myopic_headroom.py 2.05`)
Held-out bond length, looked at once for this diagnostic only (not a test).
- PT2 top 10 vs top 10 by exact single-string energy drop: 9 of 10 shared, rank correlation 0.986.
- Round energy drop: PT2 14.36 mHa, exact-drop greedy 14.10 mHa.

## Pairwise terms
Adding strings a and b together also creates (a,b) and (b,a). Their Epstein-Nesbet
terms (`ritzrl/pt2.set_scores`) change the greedy set's energy by less than
0.08 mHa in all 12 rounds checked (1.75, 2.05, 2.4 A x 4 rounds).

## Reading
At 80 strings the error is set by the number of strings, not by which strings are
picked: even an exact-FCI oracle lands within about 0.3 mHa of PT2. A learned
selector cannot beat PT2 by a meaningful margin at this size and budget.
