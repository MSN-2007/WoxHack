"""Write every number, table and figure in the paper from the deposited results.

  python scripts/paper_numbers.py
Reads results/matrix_n2.json (+ stats), results/matrix_h2o.json, results/budget_*.json and
results/eval_selector_x.json when present; writes paper/numbers.tex, paper/results.tex and
paper/fig_*.pdf. Nothing in those files is typed by hand.
"""
import json, glob, os, re
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from scipy import stats as st

R = os.environ.get("RESULTS_DIR", "results"); P = os.environ.get("PAPER_DIR", "paper")
HELD = [1.15, 1.45, 1.75, 2.05, 2.4]
CHEM = 1.594
LAB = dict(more_shots="Plain SQD", pt2="PT2, quantum start", pt2_diag="PT2, classical start",
           pt2_random="PT2, random start", sci="Classical SCI", selector="RitzRL selector")
COL = dict(more_shots="#E69F00", pt2="#0072B2", pt2_diag="#000000", pt2_random="#6b4f2a",
           sci="#009E73", selector="#D55E00")
ORDER = ["more_shots", "pt2", "pt2_diag", "pt2_random", "sci", "selector"]
NOISE_FREE = {"sci", "pt2_diag", "pt2_random"}
plt.rcParams.update({"font.size": 7, "font.family": "serif", "axes.linewidth": 0.5,
                     "lines.linewidth": 1.0, "figure.dpi": 200})


def load(path):
    return json.load(open(path)) if os.path.exists(path) else None


def errs(d, m, r, p):
    """Final error (mHa) per seed. Noise-free methods ignore p."""
    pp = None if m in NOISE_FREE else p
    return {x["seed"]: x["traj"][-1][2] for x in d["records"]
            if "error" not in x and x["method"] == m and x["r"] == r and x["p"] == pp}


def f2(x):
    return f"{x:.2f}"


def main():
    n2 = load(f"{R}/matrix_n2.json")
    if n2 is None:
        raise SystemExit("results/matrix_n2.json missing")
    recs = [x for x in n2["records"] if "error" not in x]
    rs = sorted({x["r"] for x in recs})
    ps = sorted({x["p"] for x in recs if x["p"] is not None})
    seeds = sorted({x["seed"] for x in recs})
    ms = [m for m in ORDER if any(x["method"] == m for x in recs)]
    pmax = max(ps)
    global HELD
    HELD = [r for r in HELD if r in rs]
    num, res = [], []
    num += [f"\\newcommand{{\\NumNRs}}{{{len(rs)}}}", f"\\newcommand{{\\NumNNoise}}{{{len(ps)}}}",
            f"\\newcommand{{\\NumNSeeds}}{{{len(seeds)}}}",
            "\\newcommand{\\NumNoiseList}{" + ", ".join(f"{p:g}" for p in ps) + "}",
            f"\\newcommand{{\\NumNRuns}}{{{len(recs)}}}",
            f"\\newcommand{{\\NumNFailed}}{{{len(n2['records']) - len(recs)}}}"]
    mean = lambda m, r, p: float(np.mean(list(errs(n2, m, r, p).values())))
    sd = lambda m, r, p: float(np.std(list(errs(n2, m, r, p).values()), ddof=1)) if len(errs(n2, m, r, p)) > 1 else 0.0

    # ---- pre-registered test 2
    test = {}
    for ref in ("pt2", "sci"):
        wins = [r for r in HELD if mean("selector", r, pmax) < mean(ref, r, pmax)]
        k = len(wins)
        test[ref] = (k, st.binomtest(k, len(HELD), 0.5, alternative="greater").pvalue)
    passed = test["pt2"][0] >= 4 and test["sci"][0] >= 4
    verdict = "passed" if passed else "failed"
    num += [f"\\newcommand{{\\NumTestVerdict}}{{{verdict}}}",
            f"\\newcommand{{\\NumWinsPT}}{{{test['pt2'][0]}}}", f"\\newcommand{{\\NumWinsSCI}}{{{test['sci'][0]}}}",
            f"\\newcommand{{\\NumSignPT}}{{{test['pt2'][1]:.3f}}}", f"\\newcommand{{\\NumSignSCI}}{{{test['sci'][1]:.3f}}}"]
    gap_pt2 = np.mean([mean("selector", r, pmax) - mean("pt2", r, pmax) for r in HELD])
    num.append(f"\\newcommand{{\\NumGapPT}}{{{gap_pt2:+.2f}}}")

    # ---- quantum start vs classical start for PT2 acquisition, per noise level
    qc = {}
    for p in ps:
        diffs = [mean("pt2", r, p) - mean("pt2_diag", r, p) for r in rs] if "pt2_diag" in ms else []
        qc[p] = (sum(d < 0 for d in diffs), len(diffs), float(np.mean(diffs)) if diffs else float("nan"))
    # ---- PT2 quantum start vs classical SCI
    qs = {}
    for p in ps:
        diffs = [mean("pt2", r, p) - mean("sci", r, p) for r in rs]
        qs[p] = (sum(d < 0 for d in diffs), len(diffs), float(np.mean(diffs)))
    num += [f"\\newcommand{{\\NumQvsClassZero}}{{{qc[0.0][0]}}}" if 0.0 in qc else "",
            f"\\newcommand{{\\NumQvsClassMax}}{{{qc[pmax][0]}}}",
            f"\\newcommand{{\\NumQvsSCIZero}}{{{qs[min(ps)][0]}}}", f"\\newcommand{{\\NumQvsSCIMax}}{{{qs[pmax][0]}}}"]
    abstract = (f"At {pmax*100:g}\\% readout noise and 80 strings the frozen selector beat PT2 acquisition on "
                f"{test['pt2'][0]} of 5 held-out bond lengths and classical selected CI on {test['sci'][0]} of 5, "
                f"so the pre-registered test {verdict}; on average it was {gap_pt2:+.2f}\\,mHa from PT2. "
                f"PT2 acquisition from the noisy quantum start was more accurate than classical selected CI at "
                f"{qs[pmax][0]} of {qs[pmax][1]} bond lengths at {pmax*100:g}\\% noise and {qs[min(ps)][0]} of "
                f"{qs[min(ps)][1]} without noise.")
    num.append("\\newcommand{\\NumAbstractResult}{" + abstract + "}")

    # ---- Table I: N2 errors at max noise, every bond length
    res.append("\\section{Results}\\label{sec:results}")
    res.append("\\subsection{N$_2$ dissociation at %g\\%% readout noise}" % (pmax * 100))
    res.append("Table~\\ref{tab:n2} gives the mean final error over %d seeds at 80 strings for every bond length; "
               "held-out geometries are marked $^\\dagger$. Fig.~\\ref{fig:pes} shows the same errors along the curve "
               "for the noiseless and the noisiest sampler. %d of %d runs completed." % (len(seeds), len(recs), len(n2["records"])))
    res.append("\\begin{table*}[t]\\centering\\caption{N$_2$ error (mHa) vs.\\ exact FCI at 80 strings, %g\\%% readout noise: "
               "mean (s.d.) over %d seeds. Bold: lowest mean in the row.}\\label{tab:n2}" % (pmax * 100, len(seeds)))
    res.append("\\begin{tabular}{l" + "r" * len(ms) + "}\\toprule")
    res.append("$r$ (\\AA) & " + " & ".join(LAB[m] for m in ms) + "\\\\\\midrule")
    for r in rs:
        vals = {m: mean(m, r, pmax) for m in ms}
        best = min(vals, key=vals.get)
        cells = []
        for m in ms:
            c = f"{vals[m]:.2f} ({sd(m, r, pmax):.2f})"
            cells.append(f"\\textbf{{{c}}}" if m == best else c)
        res.append(f"{r:.2f}{'$^\\dagger$' if r in HELD else ''} & " + " & ".join(cells) + "\\\\")
    res.append("\\bottomrule\\end{tabular}\\end{table*}")

    # ---- Fig 1: error along the curve
    fig, axs = plt.subplots(1, 2, figsize=(7.0, 2.2), sharey=True)
    for ax, p in zip(axs, [min(ps), pmax]):
        for m in ms:
            y = [mean(m, r, p) for r in rs]
            ax.plot(rs, y, marker="o", ms=2, color=COL[m], label=LAB[m])
        ax.axhline(CHEM, color="#999", lw=0.5, ls="--")
        for r in HELD:
            ax.axvline(r, color="#ddd", lw=0.4, zorder=0)
        ax.set_yscale("log"); ax.set_xlabel("N–N distance (Å)"); ax.set_title(f"readout noise {p*100:g}%")
    axs[0].set_ylabel("error vs FCI (mHa)")
    axs[1].legend(frameon=False, fontsize=6, ncol=2)
    fig.tight_layout(); fig.savefig(f"{P}/fig_pes.pdf"); plt.close(fig)
    res.append("\\begin{figure*}[t]\\centering\\includegraphics[width=\\textwidth]{fig_pes.pdf}"
               "\\caption{N$_2$ error along the dissociation curve at 80 strings (log scale; dashed: chemical accuracy; "
               "grey lines: held-out bond lengths). Noise-free classical methods are the same in both panels.}\\label{fig:pes}\\end{figure*}")

    # ---- test 2
    res.append("\\subsection{Pre-registered test}")
    res.append("Table~\\ref{tab:test} gives the test. The selector had a lower mean error than PT2 acquisition on "
               f"\\NumWinsPT{{}} of 5 held-out bond lengths (one-sided sign test $p=\\NumSignPT$) and than classical selected CI on "
               f"\\NumWinsSCI{{}} of 5 ($p=\\NumSignSCI$). The test \\NumTestVerdict.")
    res.append("\\begin{table}[t]\\centering\\caption{Pre-registered test at %g\\%% noise, 80 strings: mean error (mHa) over %d seeds.}\\label{tab:test}"
               % (pmax * 100, len(seeds)))
    res.append("\\begin{tabular}{lrrrc}\\toprule $r$ (\\AA) & Selector & PT2 & SCI & lower than both\\\\\\midrule")
    for r in HELD:
        a, b, c = mean("selector", r, pmax), mean("pt2", r, pmax), mean("sci", r, pmax)
        res.append(f"{r:.2f} & {a:.2f} & {b:.2f} & {c:.2f} & {'yes' if a < b and a < c else 'no'}\\\\")
    res.append("\\bottomrule\\end{tabular}\\end{table}")

    # ---- where the quantum start helps: heatmap of SCI minus PT2(quantum start)
    D = np.array([[mean("sci", r, p) - mean("pt2", r, p) for r in rs] for p in ps])
    fig, ax = plt.subplots(figsize=(3.4, 1.9))
    lim = float(np.nanmax(np.abs(D)))
    im = ax.imshow(D, aspect="auto", cmap="RdBu", vmin=-lim, vmax=lim, origin="lower")
    ax.set_xticks(range(len(rs))); ax.set_xticklabels([f"{r:g}" for r in rs], rotation=90, fontsize=5)
    ax.set_yticks(range(len(ps))); ax.set_yticklabels([f"{p*100:g}%" for p in ps])
    ax.set_xlabel("N–N distance (Å)"); ax.set_ylabel("readout noise")
    cb = fig.colorbar(im, ax=ax); cb.set_label("SCI − PT2(quantum) (mHa)", fontsize=6)
    fig.tight_layout(); fig.savefig(f"{P}/fig_delta.pdf"); plt.close(fig)
    res.append("\\subsection{Does the quantum start help?}")
    rows = "; ".join(f"{p*100:g}\\%: {qs[p][0]}/{qs[p][1]}" for p in ps)
    res.append("Fig.~\\ref{fig:delta} maps the error of classical selected CI minus that of PT2 acquisition from the quantum start; "
               "blue means the quantum start was better. Bond lengths where the quantum start was better, by noise level: " + rows + ".")
    if "pt2_diag" in ms:
        rows = "; ".join(f"{p*100:g}\\%: {qc[p][0]}/{qc[p][1]} (mean difference {qc[p][2]:+.2f}\\,mHa)" for p in ps)
        res.append("Against the same PT2 rounds from a classical start (the 40 lowest-diagonal-energy closed-shell strings), "
                   "the quantum start was better at: " + rows + ".")
    res.append("\\begin{figure}[t]\\centering\\includegraphics[width=\\columnwidth]{fig_delta.pdf}"
               "\\caption{Classical selected CI error minus PT2-acquisition error from the quantum start, N$_2$, 80 strings, seed means.}"
               "\\label{fig:delta}\\end{figure}")

    # ---- budget sweep
    bud = {}
    for f in sorted(glob.glob(f"{R}/budget_n2_*.json")):
        d = load(f)
        k = re.search(r"budget_n2_(\d+)_(\d+)_(\d+)", f).groups()
        bud[int(k[0]) + int(k[1]) * int(k[2])] = d
    bud[80] = n2
    if len(bud) > 1:
        sizes = sorted(bud)
        fig, ax = plt.subplots(figsize=(3.4, 2.0))
        lines = []
        for m in [m for m in ms if m != "pt2_random"]:
            y = []
            for k in sizes:
                v = [np.mean(list(errs(bud[k], m, r, pmax).values())) for r in rs if errs(bud[k], m, r, pmax)]
                y.append(float(np.mean(v)) if v else np.nan)
            ax.plot([k * k / 627264 * 100 for k in sizes], y, marker="o", ms=2, color=COL[m], label=LAB[m])
            lines.append(f"{LAB[m]}: " + ", ".join(f"{k}\\,strings {v:.2f}" for k, v in zip(sizes, y) if v == v))
        ax.set_xscale("log"); ax.set_yscale("log"); ax.axhline(CHEM, color="#999", lw=0.5, ls="--")
        ax.set_xlabel("determinants kept (% of FCI space)"); ax.set_ylabel("mean error (mHa)")
        ax.legend(frameon=False, fontsize=5)
        fig.tight_layout(); fig.savefig(f"{P}/fig_budget.pdf"); plt.close(fig)
        res.append("\\subsection{Subspace budget}")
        res.append("Fig.~\\ref{fig:budget} gives the error averaged over all bond lengths at %g\\%% noise against the fraction of the "
                   "627{,}264-determinant space kept. " % (pmax * 100) + "; ".join(lines) + " (mHa).")
        res.append("\\begin{figure}[t]\\centering\\includegraphics[width=\\columnwidth]{fig_budget.pdf}"
                   "\\caption{N$_2$ mean error over all bond lengths vs.\\ retained fraction of the determinant space, %g\\%% noise.}"
                   "\\label{fig:budget}\\end{figure}" % (pmax * 100))

    # ---- H2O
    h = load(f"{R}/matrix_h2o.json")
    if h:
        hr = sorted({x["r"] for x in h["records"] if "error" not in x})
        hp = max(x["p"] for x in h["records"] if "error" not in x and x["p"] is not None)
        hm = [m for m in ORDER if any(x.get("method") == m for x in h["records"])]
        hmean = lambda m, r: float(np.mean(list(errs(h, m, r, hp).values())))
        res.append("\\subsection{H$_2$O}")
        res.append("Table~\\ref{tab:h2o} repeats the protocol for H$_2$O/6-31G CAS(8e,10o), where 80 strings keep %.0f\\%% of the "
                   "44{,}100-determinant space. The selector was trained on N$_2$ only." % (100 * 80 * 80 / 44100))
        res.append("\\begin{table}[t]\\centering\\caption{H$_2$O error (mHa), 80 strings, %g\\%% noise, mean over seeds.}\\label{tab:h2o}"
                   % (hp * 100))
        res.append("\\setlength{\\tabcolsep}{3pt}\\resizebox{\\columnwidth}{!}{\\begin{tabular}{l" + "r" * len(hm) + "}\\toprule $r$ & "
                   + " & ".join(LAB[m].replace("PT2, ", "PT2 ") for m in hm) + "\\\\\\midrule")
        for r in hr:
            res.append(f"{r:.2f} & " + " & ".join(f2(hmean(m, r)) for m in hm) + "\\\\")
        res.append("\\bottomrule\\end{tabular}}\\end{table}")

    # ---- exploratory selector
    x = load(f"{R}/eval_selector_x.json")
    if x:
        res.append("\\subsection{Exploratory selector (not pre-registered)}")
        xp = sorted({y["p"] for y in x["records"] if "error" not in y})
        parts = []
        for p in xp:
            a = [np.mean(list(errs(x, "selector", r, p).values())) for r in HELD]
            b = [mean("pt2", r, p) for r in HELD]
            parts.append(f"at {p*100:g}\\% noise it beat PT2 on {sum(u < v for u, v in zip(a, b))} of 5 held-out bond lengths "
                         f"(mean difference {np.mean(np.subtract(a, b)):+.2f}\\,mHa)")
        res.append("After the test we trained one longer selector (300 steps, batch 16, new seed). It is reported only as "
                   "exploration and does not change the verdict: " + "; ".join(parts) + ".")

    open(f"{P}/numbers.tex", "w").write("\n".join(l for l in num if l) + "\n")
    open(f"{P}/results.tex", "w").write("\n\n".join(res) + "\n")
    print("wrote paper/numbers.tex, paper/results.tex; test", verdict, test)


if __name__ == "__main__":
    main()
