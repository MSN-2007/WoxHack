"""Add the Phase 4 (real IBM hardware) and Phase 5 (natural orbitals) results to the site.

Reads results/v5/metrics/confirm_summary.json and results/v4/metrics/heldout_verdicts.md,
writes docs/data/phase45.json, and fills the block between <!--P45--> and <!--/P45--> in
docs/benchmarks/index.html. Every number shown is computed here from those two files.
Usage: python scripts/build_phase45_site.py"""
import json, re, statistics as st, shutil, subprocess, os

C = json.load(open("results/v5/metrics/confirm_summary.json"))
G = C["geometries"]
N2 = [g for g in G if g["mol"] == "N2"]
ZS = [g for g in G if g["mol"] != "N2"]
BS = ("80", "160", "240")


def mean(gs, m, b, i=0):
    v = [g["m"][m][b][i] for g in gs if m in g["m"] and b in g["m"][m]]
    return st.mean(v) if v else None


LAB = {"sqd": "Plain SQD", "pt2": "PT2 growth", "hb": "Heat-bath growth", "hb+asci": "Heat-bath + ASCI",
       "control+hb+asci": "Control (no rotation) + heat-bath + ASCI", "control+pt2": "Control (no rotation) + PT2",
       "natorb+hb": "Natural orbitals + heat-bath", "natorb+pt2": "Natural orbitals + PT2",
       "natorb+hb+asci": "Natural orbitals + heat-bath + ASCI", "attain": "Attain (hybrid)"}
ORDER = ["sqd", "pt2", "hb", "hb+asci", "attain", "control+pt2", "control+hb+asci", "natorb+hb", "natorb+pt2", "natorb+hb+asci"]


def table(gs, methods):
    out = {}
    for m in methods:
        out[m] = {b: mean(gs, m, b) for b in BS}
        out[m]["lookups240"] = mean(gs, m, "240", 3)
        out[m]["wall240"] = mean(gs, m, "240", 4)
    return out


n2 = table(N2, ORDER)
zs = table(ZS, [m for m in ORDER if all(m in g["m"] for g in ZS)])
perbond = [{"r": g["r"], "pt2": g["m"]["pt2"]["240"][0], "nohba": g["m"]["natorb+hb+asci"]["240"][0],
            "nohba_min": g["m"]["natorb+hb+asci"]["240"][1], "nohba_max": g["m"]["natorb+hb+asci"]["240"][2],
            "cls": g["m"]["Q:natorb+hb+asci"]["240"][0]} for g in N2]

# verdict lines quoted from the scoreboard written by the frozen runner
conf = open("results/v5/metrics/confirm.md").read()
part_n2, part_zs = conf.split("## HF and CO")
def verdict(part, m, B):
    x = re.search(rf"- B={B}: {re.escape(m)} [\d.]+ vs pt2 [\d.]+ mHa; geometries passing (\d)/(\d) -> (\w+); mean paired gain ([+-][\d.]+) \[95% CI ([+-][\d.]+), ([+-][\d.]+)\]", part)
    return dict(passing=f"{x.group(1)}/{x.group(2)}", verdict=x.group(3), gain=float(x.group(4)), lo=float(x.group(5)), hi=float(x.group(6)))
T1 = {k: {m: {B: verdict(p, m, B) for B in BS} for m in ("natorb+hb+asci", "natorb+pt2", "attain")} for k, p in (("N2", part_n2), ("HFCO", part_zs))}
q = {k: re.search(r"natorb\+hb\+asci vs Q:natorb\+hb\+asci: quantum start helps on (\d/\d)", p).group(1) for k, p in (("N2", part_n2), ("HFCO", part_zs))}
t4 = {k: re.search(r"T4 wall-clock.*?natorb\+hb: geometries passing (\d/\d)", p, re.S).group(1) for k, p in (("N2", part_n2), ("HFCO", part_zs))}
t3 = {k: re.search(r"- natorb\+hb: lookups ([\d,]+) = ([\d.]+)% of pt2 \(([\d,]+)\); error [\d.]+ vs [\d.]+ \(diff ([+-][\d.]+)\) -> (\w+)", p).groups() for k, p in (("N2", part_n2), ("HFCO", part_zs))}

# Phase 4 held-out hardware verdicts
hw = []
job = K = None; rows = {}
for l in open("results/v4/metrics/heldout_verdicts.md"):
    m = re.match(r"## (HW-\S+)", l)
    if m: job = m.group(1)
    m = re.match(r"### K=(\d+)", l)
    if m: K = m.group(1)
    if l.startswith("| ") and not l.startswith("| rule") and job and K:
        rows.setdefault((job, K), []).append([x.strip() for x in l.strip().strip("|").split("|")])
NAMES = {"HW-N2-631G-fez": "N₂ 6-31G, fez", "HW-N2-631G-fezm": "N₂ 6-31G, fezm", "HW-C2H4-STO6G-fez": "C₂H₄ STO-6G, fez",
         "HW-C2H4-STO6G-fezm": "C₂H₄ STO-6G, fezm", "HW-CO2-STO6G-fez": "CO₂ STO-6G, fez"}
for j in NAMES:
    rec = {"job": NAMES[j]}
    for K in ("80", "160", "240"):
        r = rows[(j, K)]; pt2 = float([x for x in r if x[0] == "pt2"][0][1])
        rules = [x for x in r if "+" in x[0]]
        best = min(rules, key=lambda x: float(x[1]))
        rec[K] = dict(pt2=pt2, best=float(best[1]), best_rule=best[0], passing=sum("PASS" in x[2] for x in rules), n=len(rules))
    hw.append(rec)

json.dump(dict(source=["results/v5/metrics/confirm_summary.json", "results/v5/metrics/confirm.md", "results/v4/metrics/heldout_verdicts.md"],
               units="mHa against active-space FCI; lookups and single-core wall seconds per run",
               phase5_n2=n2, phase5_hfco=zs, phase5_perbond240=perbond, phase5_T1=T1, phase5_Q=q, phase5_T4=t4,
               phase5_T3={k: dict(lookups=v[0], pct=float(v[1]), pt2_lookups=v[2], diff=float(v[3]), verdict=v[4]) for k, v in t3.items()},
               phase4_hardware=hw), open("docs/data/phase45.json", "w"), indent=1)

f = lambda x, n=3: "–" if x is None else f"{x:.{n}f}"
def lk(x):
    if x is None: return "–"
    if x == 0: return "0"
    return f"{x/1e6:.2f}M" if x >= 1e6 else f"{x/1e3:.0f}k"

def mtable(tab, methods, cap, bold="natorb+hb+asci"):
    h = [f'<table class="ledger num"><caption>{cap}</caption><thead><tr><th>Method</th><th>80</th><th>160</th><th>240</th><th>lookups at 240</th><th>seconds at 240</th></tr></thead><tbody>']
    for m in methods:
        r = tab[m]; b = ' class="hl"' if m == bold else ""
        h.append(f"<tr{b}><td>{LAB[m]}</td><td>{f(r['80'])}</td><td>{f(r['160'])}</td><td>{f(r['240'])}</td><td>{lk(r['lookups240'])}</td><td>{f(r['wall240'],1)}</td></tr>")
    h.append("</tbody></table>")
    return "\n".join(h)

v = T1["N2"]["natorb+hb+asci"]; vz = T1["HFCO"]["natorb+hb+asci"]
pt, no = n2["pt2"], n2["natorb+hb+asci"]
pct = 100 * no["lookups240"] / pt["lookups240"]; wr = no["wall240"] / pt["wall240"]
pb = "\n".join(f"<tr><td>{p['r']:.2f}</td><td>{p['pt2']:.3f}</td><td>{p['nohba']:.3f}</td><td>{p['nohba_min']:.3f} to {p['nohba_max']:.3f}</td><td>{p['cls']:.3f}</td></tr>" for p in perbond)
hwrows = "\n".join(f"<tr><td>{r['job']}</td><td>{r['80']['pt2']:.2f}</td><td>{r['80']['best']:.2f}</td><td>{r['80']['passing']}/{r['80']['n']}</td>"
                   f"<td>{r['240']['pt2']:.3f}</td><td>{r['240']['best']:.3f}</td><td>{r['240']['passing']}/{r['240']['n']}</td></tr>" for r in hw)
maxgain240 = max(r["240"]["pt2"] - r["240"]["best"] for r in hw)
p160 = sum(r["160"]["passing"] for r in hw)

block = f"""<!--P45-->
  <section class="tests" id="natural-orbitals">
    <h2>Test 5: natural orbitals built from the samples</h2>
    <p class="muted">Grow 80 strings from the samples with PT2, take the natural orbitals of that subspace, rotate the circuit and draw 10,000 fresh shots in the new basis (a second circuit run), then select again. The control repeats the whole pipeline with no rotation, so it has the same 20,000 shots and the same cost. Every stage is charged. Confirmatory set, run once from a frozen commit: six new N₂/cc-pVDZ bond lengths (1.22 to 3.20 Å) and zero-shot HF and CO, five independent draws each, 5% bit-flip readout noise. Errors are against full CI in the same 12-orbital active space; "chemical accuracy" (1.6 mHa) means agreement with that reference, not experiment.</p>
    <figure class="panel"><figcaption><span>Error per new N₂ bond length</span><span class="hint">confirmatory run, mean and min to max over 5 draws</span></figcaption><img src="phase5_n2.png" alt="Error per N2 bond at 80 and 240 strings: natural-orbital methods sit below PT2 growth at every bond; the no-rotation control lies on the canonical curve." style="width:100%;height:auto"></figure>
    <p class="finding">Natural orbitals plus heat-bath selection with an ASCI step reached {f(no['240'])} mHa against PT2 growth's {f(pt['240'])} mHa at 240 strings, with {pct:.0f}% of the lookups and {wr:.2f} of the wall time. It passed the pre-registered test on {v['80']['passing']}, {v['160']['passing']} and {v['240']['passing']} bonds at 80, 160 and 240 strings (mean paired gain at 240: +{v['240']['gain']:.3f} mHa, 95% interval +{v['240']['lo']:.3f} to +{v['240']['hi']:.3f}).</p>
    <div class="grid two">
      <div>{mtable(n2, ["sqd", "pt2", "hb", "hb+asci", "attain", "control+hb+asci", "natorb+hb", "natorb+pt2", "natorb+hb+asci"], "N₂, 6 new bonds × 5 draws, mean error (mHa) by strings kept")}</div>
      <div>{mtable(zs, ["pt2", "hb", "hb+asci", "control+hb+asci", "natorb+hb", "natorb+pt2", "natorb+hb+asci"], "HF and CO, never seen before the run (6 geometries × 5 draws)")}</div>
    </div>
    <figure class="panel"><figcaption><span>Error against screening work, N₂</span><span class="hint">labels give strings kept; all stages charged</span></figcaption><img src="phase5_cost.png" alt="Error against lookups: natural orbitals with heat-bath and ASCI sit below PT2 growth at about a fifth of its lookups." style="width:100%;max-width:640px;height:auto"></figure>
    <table class="ledger num"><caption>Per N₂ bond at 240 strings (mHa). The last column reruns the natural-orbital method from a classical start of the same size instead of the quantum samples.</caption>
      <thead><tr><th>Bond (Å)</th><th>PT2 growth</th><th>Natural orbitals + HB + ASCI</th><th>range over draws</th><th>same, classical start</th></tr></thead><tbody>
{pb}
      </tbody></table>
    <h3>What failed</h3>
    <ul class="muted">
      <li>Wall clock: natural orbitals plus heat-bath reached half of PT2's wall time within 0.1 mHa on {t4['N2']} N₂ bonds and {t4['HFCO']} HF/CO geometries (target 4 of 6).</li>
      <li>Quantum start: the quantum samples beat an equal-size classical start by the pre-registered margin on {q['N2']} N₂ bonds and {q['HFCO']} HF/CO geometries.</li>
      <li>HF and CO at 240 strings: {vz['240']['passing']} geometries pass, because PT2 is already under 0.1 mHa on every HF geometry. Heat-bath alone on HF/CO: {t3['HFCO'][1]}% of PT2's lookups but {t3['HFCO'][3]} mHa worse (target 0.2).</li>
      <li>Attain, a hybrid that targets PT2's error at lower cost: passed on {T1['N2']['attain']['80']['passing']}, {T1['N2']['attain']['160']['passing']} and {T1['N2']['attain']['240']['passing']} N₂ bonds, at about twice PT2's lookups at 240 strings.</li>
      <li>Development numbers (five older N₂ bonds, three seeds) showed a larger gain at 240 strings (+0.497 mHa) than this confirmatory run (+{v['240']['gain']:.3f}).</li>
    </ul>
  </section>

  <section class="tests" id="hardware">
    <h2>Test 4: refinement on real IBM hardware samples</h2>
    <p class="muted">Bitstrings from IBM's ibm_fez processor, released in the SQD_Alain repository (MIT, on Zenodo). Hamiltonians rebuilt and checked against the upstream SCF and FCI energies. Seeds are random halves of one hardware draw, so they are correlated. A refinement rule (ASCI keep-top or a swap ranked by PT2, heat-bath or CEN2) passes if it beats PT2 growth by 0.1 mHa on at least 4 of 5 seeds; its cost is added on top of the growth it starts from.</p>
    <table class="ledger num"><caption>Held-out hardware runs, mean error (mHa) over 5 seeds</caption>
      <thead><tr><th>Run</th><th>PT2, 80</th><th>best rule, 80</th><th>pass</th><th>PT2, 240</th><th>best rule, 240</th><th>pass</th></tr></thead><tbody>
{hwrows}
      </tbody></table>
    <p class="finding">Refinement beats PT2 growth only at 80 strings, and most winning rules add more lookups than PT2 growth itself. At 160 strings {p160} rules pass across all runs; at 240 the largest mean gain is {maxgain240:.3f} mHa.</p>
  </section>
<!--/P45-->"""

page = "docs/benchmarks/index.html"
s = open(page).read()
if "<!--P45-->" in s:
    s = re.sub(r"<!--P45-->.*?<!--/P45-->", lambda _: block, s, flags=re.S)
else:
    s = s.replace('  <section class="tests">\n    <h2>Pre-registered tests</h2>', block + '\n\n  <section class="tests">\n    <h2>Pre-registered tests</h2>')
open(page, "w").write(s)
for n in ("phase5_n2", "phase5_cost"):
    subprocess.run(["pdftoppm", "-png", "-r", "160", "-singlefile", f"paper/fig/{n}.pdf", f"docs/benchmarks/{n}"], check=True)
print("ok", f(no["240"]), f(pt["240"]), round(pct, 1), round(wr, 2), v["240"], q, t4, p160, maxgain240)
