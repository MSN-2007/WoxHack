"""Write the site's machine-readable files from the generated paper numbers.

  python scripts/build_seo.py
Writes docs/robots.txt, sitemap.xml, llms.txt, llms-full.txt, assets/og.png, and the JSON-LD /
citation / Open Graph block in docs/index.html (between SEO markers).
"""
import re, json, html, os, datetime
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

SITE = "https://adarshj173.github.io/ritzrl-sqd/"
GH = "https://github.com/AdarshJ173/ritzrl-sqd"
HFD = "https://huggingface.co/datasets/AAJ007/ritzrl-sqd-benchmarks"
HFM = "https://huggingface.co/AAJ007/ritzrl-sqd-selector"
HFS = "https://huggingface.co/spaces/AAJ007/ritzrl-sqd"
today = datetime.date.today().isoformat()
nums = dict(re.findall(r"\\newcommand\{\\(Num\w+)\}\{(.*)\}", open("paper/v3/numbers.tex").read() + open("paper/v3/a3numbers.tex").read()))
def plain(s):
    for a, b in [("\\%", "%"), ("\\,", " "), ("$", ""), ("{", ""), ("}", "")]:
        s = s.replace(a, b)
    return s
share = (f"{nums['NumHbShareMin']}%" if nums["NumHbShareMin"] == nums["NumHbShareMax"] else f"{nums['NumHbShareMin']}-{nums['NumHbShareMax']}%")
result = (f"Three pre-registered tests of learned configuration selectors failed. A PT2-free proposer trained by GRPO beat equal-cost heat-bath CI "
          f"on {nums['NumTThreeBeat']} of 5 held-out N2 bonds (mean {nums['NumTThreeRl']} vs {nums['NumTThreeHb']} mHa). "
          f"Heat-bath CI screens {share} as many determinants as PT2 and is {nums['NumHbPtGapMin']}-{nums['NumHbPtGapMax']} mHa less accurate "
          f"at 80-240 strings. Frozen weights transferred zero-shot to ethylene and formamide torsions, where heat-bath CI is already within 0.3 mHa of PT2.")
P = json.load(open("docs/data/phase45.json"))
n2, zs, v = P["phase5_n2"], P["phase5_hfco"], P["phase5_T1"]["N2"]["natorb+hb+asci"]
result += (f" On real IBM hardware samples (ibm_fez) for N2, C2H4 and CO2, fixed-size refinement beat PT2 growth only at 80 strings, never at 160 or 240. "
           f"Natural orbitals built from the samples, a fresh draw in that basis and heat-bath selection with an ASCI step beat PT2 growth on six new N2 bonds "
           f"({n2['natorb+hb+asci']['240']:.3f} vs {n2['pt2']['240']:.3f} mHa at 240 strings, {100*n2['natorb+hb+asci']['lookups240']/n2['pt2']['lookups240']:.0f}% of its lookups; "
           f"passing on {v['80']['passing']}, {v['160']['passing']}, {v['240']['passing']} bonds at 80/160/240 strings) and on zero-shot HF and CO "
           f"({zs['natorb+hb+asci']['240']:.3f} vs {zs['pt2']['240']:.3f} mHa). A no-rotation control with the same shots matched the canonical result. "
           f"It missed the wall-clock target, and the quantum samples beat an equal-size classical start on only {P['phase5_Q']['N2']} N2 bonds.")
title = "When Do Quantum Samples Help Selected Configuration Interaction? A Pre-Registered Benchmark of Learned, Perturbative and Natural-Orbital SQD"
desc = ("Open benchmark of sample-based quantum diagonalization (SQD) on N2/cc-pVDZ CAS(10e,12o) bond breaking, "
        "627,264 determinants, exact FCI at every geometry, readout noise 0-5%. " + result)

bots = ["*", "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Claude-SearchBot", "PerplexityBot", "Google-Extended", "Applebot-Extended", "CCBot"]
open("docs/robots.txt", "w").write("".join(f"User-agent: {b}\nAllow: /\n\n" for b in bots) + f"Sitemap: {SITE}sitemap.xml\n")
open("docs/sitemap.xml", "w").write(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + "".join(f"  <url><loc>{SITE}{p}</loc><lastmod>{today}</lastmod></url>\n" for p in ["", "benchmarks/", "impact/", "paper/", "paper/ritzrl-sqd-ieee.pdf", "llms.txt", "llms-full.txt"])
    + "</urlset>\n")
llms = f"""# RitzRL-SQD

> {desc}

By AdarshJ173. A pre-registered empirical study: every number comes from scripts in the repository run on deposited raw results, and every failed test is reported.

## Main pages
- [Explorer]({SITE}): 3D N2 molecule with its correlation density, error vs exact FCI along the bond-breaking curve
- [Benchmarks]({SITE}benchmarks/): error against classical screening work (heat-bath CI, learned rl3, PT2), per-bond results, zero-shot molecules, real IBM hardware runs (Test 4), natural orbitals (Test 5)
- [Impact]({SITE}impact/): why configuration selection matters, with cited sources
- [Paper]({SITE}paper/): IEEE two-column paper, PDF and BibTeX
- [Full text for language models]({SITE}llms-full.txt)

## Code and data
- [Source code]({GH})
- [Benchmark dataset]({HFD})
- [Frozen selector and rl3 weights]({HFM})
- [Pre-registration, Tests 1-3]({GH}/blob/main/PREREGISTRATION.md), [Test 4]({GH}/blob/main/PREREGISTRATION_V4.md), [Test 5]({GH}/blob/main/PREREGISTRATION_V5.md)

## Prior work this builds on (not our contributions)
- SERL, GRPO on SQD subspace energy (arXiv:2612.18880)
- TGen-SQD, transferable configuration generator (arXiv:2611.16080)
- Review of ML for SQD (arXiv:2608.05314)
- Heat-bath configuration interaction (Holmes, Tubman, Umrigar 2016, arXiv:1606.07453)
- Adaptive sampling CI, ASCI (Tubman et al., arXiv:1603.02686)
- IBM hardware SQD bitstrings: AlainChance/SQD_Alain (GitHub, Zenodo 10.5281/zenodo.25308584)
"""
open("docs/llms.txt", "w").write(llms)
full = [llms, "\n## Results (generated)\n"]
if os.path.exists("paper/v3/results.tex"):
    t = open("paper/v3/results.tex").read()
    t = re.sub(r"\\begin\{figure\*?\}.*?\\end\{figure\*?\}", "", t, flags=re.S)
    t = re.sub(r"\\(sub)?section\{(.*?)\}", lambda m: "\n### " + m[2] + "\n", t)
    t = re.sub(r"\\(begin|end)\{(table\*?|tabular)\}(\{[^}]*\})?|\\toprule|\\midrule|\\bottomrule|\\centering|\\setlength\{[^}]*\}\{[^}]*\}", "", t)
    t = re.sub(r"\\caption\{(.*?)\}\\label\{[^}]*\}", r"\n\1\n", t)
    t = re.sub(r"\\(ref|label)\{[^}]*\}", "", t)
    t = re.sub(r"\\(Num\w+)(\{\})?", lambda m: nums.get(m[1], ""), t)
    t = t.replace("\\\\", "\n").replace("&", "|").replace("\\textbf", "").replace("$^\\dagger$", " (held out)")
    full.append(plain(t.replace("~", " ").replace("\\AA", "Å")))
for sec in ("research/phase4_results.md", "research/phase5_results.md"):
    full.append("\n" + open(sec).read())
open("docs/llms-full.txt", "w").write("\n".join(full))

# the explorer ships its own social image (docs/og-image.png), so none is drawn here

ld = [
    {"@context": "https://schema.org", "@type": "ScholarlyArticle", "headline": title, "url": SITE + "paper/",
     "author": {"@type": "Person", "name": "AdarshJ173", "url": "https://github.com/AdarshJ173"}, "datePublished": today, "abstract": desc},
    {"@context": "https://schema.org", "@type": "SoftwareSourceCode", "name": "ritzrl-sqd", "codeRepository": GH,
     "programmingLanguage": "Python"},
    {"@context": "https://schema.org", "@type": "Dataset", "name": "RitzRL-SQD benchmarks", "url": HFD,
     "description": "Errors vs exact FCI and classical screening cost for SQD subspace-selection methods (heat-bath CI, ASCI, learned rl3, PT2, natural orbitals, plain SQD) on N2 (12 and 16 orbitals), H2O, ethylene, formamide, HF and CO, and on real IBM hardware samples for N2, C2H4 and CO2, by geometry, noise and seed.",
     "creator": {"@type": "Person", "name": "AdarshJ173"}},
    {"@context": "https://schema.org", "@type": "WebApplication", "name": "RitzRL-SQD results explorer", "url": SITE,
     "applicationCategory": "ScientificApplication", "operatingSystem": "Any (web browser)"},
    {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": "What is sample-based quantum diagonalization?",
         "acceptedAnswer": {"@type": "Answer", "text": "SQD samples electron configurations from a quantum circuit and diagonalizes the Hamiltonian exactly in the space they span on a classical computer."}},
        {"@type": "Question", "name": "What did the benchmark find?", "acceptedAnswer": {"@type": "Answer", "text": result}},
        {"@type": "Question", "name": "Is this a quantum advantage claim?",
         "acceptedAnswer": {"@type": "Answer", "text": "No. Most circuits are simulated with readout-only noise; one test uses real IBM hardware samples. The study says nothing about quantum advantage."}}]}]
# The explorer's head already carries canonical, Open Graph, Twitter, citation meta and JSON-LD for the
# article, code, app and FAQ. Add only what it lacks: the llms.txt pointer and the dataset record.
dataset = [x for x in ld if x["@type"] == "Dataset"]
block = f"""<!-- SEO:BEGIN (generated by scripts/build_seo.py) -->
<link rel="alternate" type="text/plain" href="llms.txt" title="llms.txt">
<script type="application/ld+json">{json.dumps(dataset)}</script>
<!-- SEO:END -->"""
p = "docs/index.html"; s = open(p).read()
s = re.sub(r"<!-- SEO:BEGIN.*?SEO:END -->\n?", "", s, flags=re.S)
s = s.replace("</head>", block + "\n</head>", 1)
open(p, "w").write(s)
print("wrote robots, sitemap, llms.txt, llms-full.txt, index.html SEO block")
