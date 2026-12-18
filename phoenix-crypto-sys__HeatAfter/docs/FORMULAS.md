# HeatAfter Formulas & Model Assumptions (v2)

> **Transparency & Provenance:** All model parameters live in [backend/config.py](file:///d:/HeatAfter/backend/config.py). Every sensitivity and dependency coefficient is an **uncalibrated scenario assumption**, not an empirical outage forecast.

---

## 1. Baseline Canonical Formulas (Preserved at Baseline)

$$\text{risk\_direct} = \frac{\text{power\_stress} + \text{water\_stress} + \text{transport\_stress} + \text{hospital\_stress}}{4}$$

$$\text{risk\_score} = \text{risk\_direct} + 0.1 \times \text{cascade\_strength}$$

---

## 2. What-If Scenario Inputs (`heat_engine.py` & `impact_engine.py`)

### Temperature
- If `target_temp_c` is provided (`43°C`, `45°C`, `47°C`, or custom): $T_{\text{eff}} = T_{\text{target}}$ and $\Delta T = T_{\text{target}} - T_{\text{base}}$.
- If `delta_temp_c` is provided: $T_{\text{eff}} = T_{\text{base}} + \Delta T$.

### Direct Sector Stress (Bounded smoothly to `[0, 1]`)
For positive raw stress response $r > 0$, remaining headroom $(1 - S_{\text{base}})$ prevents abrupt threshold cliffs or values $>1$:

$$\Delta S = \min\big(1 - S_{\text{base}},\; r \cdot (1 - S_{\text{base}})\big)$$

1. **Electricity (`power`)**:
   - Heat surge: $r_{\text{heat}} = \Delta T \cdot 0.048 \cdot m_{\text{heat}} \cdot (0.6 + 0.4 \cdot S_{\text{power,base}})$
   - Grid capacity reduction shock (`grid_capacity_reduction_pct` $g \in [0, 100]$):
     $r_{\text{grid}} = (g / 100) \cdot 0.65 \cdot m_{\text{grid}}$
2. **Water (`water`)**:
   - Heat demand: $r_{\text{heat}} = \Delta T \cdot 0.032 \cdot m_{\text{heat}} \cdot (0.5 + 0.5 \cdot S_{\text{water,base}})$
   - Exogenous water disruption shock: `water_disruption_input` $\in [0, 1]$
3. **Transportation (`transport`)**:
   - Heat exposure + smooth high-heat ramp above $40^\circ\text{C}$ ($\phi(T, T_0) = \max(0, T - T_0)^{1.2}$):
     $r_{\text{heat}} = \Delta T \cdot 0.036 \cdot m_{\text{heat}} \cdot (0.5 + 0.5 \cdot S_{\text{trans,base}}) + 0.004 \cdot m_{\text{heat}} \cdot (\phi(T_{\text{eff}}, 40) - \phi(T_{\text{base}}, 40))$
   - Exogenous transport disruption shock: `transport_disruption_input` $\in [0, 1]$
4. **Healthcare (`hospital`)**:
   - Direct heat-illness demand + smooth ramp above $41^\circ\text{C}$:
     $r_{\text{heat}} = \Delta T \cdot 0.038 \cdot m_{\text{heat}} \cdot (0.5 + 0.5 \cdot S_{\text{hosp,base}}) + 0.005 \cdot m_{\text{heat}} \cdot (\phi(T_{\text{eff}}, 41) - \phi(T_{\text{base}}, 41))$

---

## 3. Topological Cascade DAG (`cascade_engine.py`)

To avoid circular feedback loops and double-counting, indirect impacts propagate in strict topological order:

1. `power -> water` ($c = 0.35 \cdot m_{\text{cascade}}$): Power strain pressures water pumping & distribution.
2. `power -> transport` ($c = 0.20 \cdot m_{\text{cascade}}$): Power strain disrupts signals and powered transit.
3. `power -> hospital` ($c = 0.25 \cdot m_{\text{cascade}}$): Power strain impacts hospital cooling & backup power.
4. `water -> hospital` ($c = 0.30 \cdot m_{\text{cascade}}$): Total water strain impacts hospital sanitation & cooling water.
5. `transport -> hospital` ($c = 0.20 \cdot m_{\text{cascade}}$): Total transport strain restricts emergency access & ambulance mobility.

Effective cascade strength:

$$C_{\text{eff}} = \text{clamp}_{[0,1]}\Big(C_{\text{base}} + 2.5 \sum_{v} \Delta S_v^{\text{indirect}}\Big)$$

---

## 4. Scenario Uncertainty Bands (`uncertainty_engine.py`)

> **Labeling note:** These are **deterministic assumption sensitivity bands**, **not** statistical confidence intervals.

| Profile | $m_{\text{heat}}$ | $m_{\text{grid}}$ | $m_{\text{cascade}}$ | Interpretation |
| :--- | :---: | :---: | :---: | :--- |
| **LOW** | `0.70` | `0.75` | `0.65` | Lower heat sensitivity & weaker cascade coupling |
| **CENTRAL** | `1.00` | `1.00` | `1.00` | Default documented model assumptions |
| **HIGH** | `1.35` | `1.25` | `1.35` | Higher heat sensitivity & stronger cascade coupling |

---

## 5. Composite Risk & Ranking (`vulnerability_engine.py`)

$$\text{risk\_direct} = \sum_{s} w_s \cdot S_s^{\text{final}}, \quad \text{cascade\_contribution} = w_c \cdot C_{\text{eff}}, \quad \text{risk\_score} = \text{clamp}_{[0,1]}(\text{risk\_direct} + \text{cascade\_contribution})$$

- Risk bands: `critical` ($\ge 0.70$), `high` ($\ge 0.60$), `moderate` ($\ge 0.45$), `low` ($< 0.45$).
- `rank_change = baseline_rank - scenario_rank`.
- Unobserved population exposure and hospital capacity indicators are flagged `"unobserved_not_treated_as_zero"`.
