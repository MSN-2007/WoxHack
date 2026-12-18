"""Build docs/paper/: the reader page, the PDF, figure images and BibTeX, from paper/.

  python scripts/build_paper_page.py      (after paper_numbers.py and a pdflatex build)
"""
import re, shutil, subprocess, html, json, os

SITE = "https://adarshj173.github.io/ritzrl-sqd/"
tex = open("paper/main.tex").read()
nums = {}
for f in ("paper/numbers.tex", "paper/a3numbers.tex"):
    if os.path.exists(f):
        nums.update(re.findall(r"\\newcommand\{\\(Num\w+)\}\{(.*)\}", open(f).read()))


def plain(s):
    s = re.sub(r"\\(Num\w+)\{\}", lambda m: nums.get(m[1], ""), s)
    s = re.sub(r"\\(Num\w+)", lambda m: nums.get(m[1], ""), s)
    for a, b in [("N$_2$", "N₂"), ("H$_2$O", "H₂O"), ("\\,\\AA", " Å"), ("\\AA", "Å"), ("---", ", "), ("--", " to "), ("$\\times$", "×"), ("\\mha", " mHa"), ("C$_2$H$_4$", "C₂H₄"), ("CO$_2$", "CO₂"),
                 ("{,}", ","), ("\\%", "%"), ("\\,", " "), ("~", " "), ("\\emph", ""), ("$\\alpha$", "α"), ("$\\beta$", "β")]:
        s = s.replace(a, b)
    s = re.sub(r"\\cite\{[^}]*\}", "", s)
    s = re.sub(r"\$([^$]*)\$", r"\1", s)
    s = re.sub(r"[{}]", "", s)
    return re.sub(r"\s+", " ", s).strip()


title = plain(re.search(r"\\title\{(.*?)\}\n", tex, re.S)[1].replace("\\\\", " "))
abstract = plain(re.search(r"\\begin\{abstract\}(.*?)\\end\{abstract\}", tex, re.S)[1])
bib = f"""@misc{{adarshj2026ritzrl,
  title  = {{{title}}},
  author = {{{{AdarshJ173}}}},
  year   = {{2026}},
  note   = {{Pre-registered benchmark; code, data and weights released}},
  url    = {{{SITE}paper/}},
  howpublished = {{\\url{{https://github.com/AdarshJ173/ritzrl-sqd}}}}
}}"""
out = "docs/paper"
os.makedirs(out, exist_ok=True)
shutil.copy("paper/main.pdf", f"{out}/ritzrl-sqd-ieee.pdf")
figs = []
for name, cap in [("phase5_n2", "Test 5: error per new N₂ bond, natural orbitals against PT2 growth and the no-rotation control"),
                  ("phase5_cost", "Test 5: error against screening work on the new N₂ bonds, all stages charged"),
                  ("pareto", "Tests 1 to 3: error against screening work on held-out N₂"),
                  ("perbond80", "Tests 1 to 3: error per held-out N₂ bond at 80 strings")]:
    if os.path.exists(f"paper/fig/{name}.pdf"):
        subprocess.run(["pdftoppm", "-png", "-r", "220", "-singlefile", f"paper/fig/{name}.pdf", f"{out}/{name}"], check=True)
        figs.append((name, cap))
open(f"{out}/ritzrl-sqd.bib", "w").write(bib + "\n")
fig_html = "\n".join(f'<figure class="pfig"><img src="{n}.png" alt="{html.escape(c)}" loading="lazy"><figcaption>{html.escape(c)}</figcaption></figure>'
                     for n, c in figs)
ld = {"@context": "https://schema.org", "@type": "ScholarlyArticle", "headline": title, "name": title,
      "abstract": abstract, "author": {"@type": "Person", "name": "AdarshJ173", "url": "https://github.com/AdarshJ173"}, "datePublished": "2026-12-17",
      "url": SITE + "paper/", "encoding": {"@type": "MediaObject", "contentUrl": SITE + "paper/ritzrl-sqd-ieee.pdf",
                                          "encodingFormat": "application/pdf"},
      "isBasedOn": "https://github.com/AdarshJ173/ritzrl-sqd", "keywords": "sample-based quantum diagonalization, selected configuration interaction, heat-bath CI, ASCI, natural orbitals, IBM quantum hardware, reinforcement learning, pre-registration, N2"}
page = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(abstract[:300])}">
<link rel="canonical" href="{SITE}paper/">
<meta name="citation_title" content="{html.escape(title)}">
<meta name="citation_author" content="AdarshJ173">
<meta name="citation_publication_date" content="2026/12/17">
<meta name="citation_pdf_url" content="{SITE}paper/ritzrl-sqd-ieee.pdf">
<meta name="citation_abstract_html_url" content="{SITE}paper/">
<meta property="og:type" content="article">
<meta property="og:title" content="{html.escape(title)}">
<meta property="og:description" content="{html.escape(abstract[:200])}">
<meta property="og:url" content="{SITE}paper/">
<meta property="og:image" content="{SITE}assets/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="../assets/fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="../assets/site.css">
<script type="application/ld+json">{json.dumps(ld)}</script>
</head>
<body>
<header class="top">
  <a class="brand" href="../">RitzRL-SQD</a>
  <nav aria-label="Site"><a href="../">Explorer</a><a href="../benchmarks/">Benchmarks</a><a href="../impact/">Impact</a><a href="./" aria-current="page">Paper</a><a href="https://github.com/AdarshJ173/ritzrl-sqd">Code</a></nav>
</header>
<main class="paper">
  <article>
    <h1>{html.escape(title)}</h1>
    <p class="muted">AdarshJ173 · December 2026 · <a href="https://github.com/AdarshJ173/ritzrl-sqd/blob/main/PREREGISTRATION.md">Pre-registration</a> (Tests 1 to 3), <a href="https://github.com/AdarshJ173/ritzrl-sqd/blob/main/PREREGISTRATION_V4.md">V4</a>, <a href="https://github.com/AdarshJ173/ritzrl-sqd/blob/main/PREREGISTRATION_V5.md">V5</a></p>
    <div class="pactions">
      <a class="pill" href="ritzrl-sqd-ieee.pdf" download>Download PDF</a>
      <button class="pill" id="copy-bib" type="button">Copy BibTeX</button>
      <span class="hint" id="copied" aria-live="polite"></span>
    </div>
    <h2>Abstract</h2>
    <p class="abstract">{html.escape(abstract)}</p>
    {fig_html}
    <h2>Cite</h2>
    <pre class="bib" id="bib">{html.escape(bib)}</pre>
  </article>
</main>
<script>
document.getElementById("copy-bib").addEventListener("click", async () => {{
  const t = document.getElementById("bib").textContent, s = document.getElementById("copied");
  try {{ await navigator.clipboard.writeText(t); s.textContent = "Copied"; }}
  catch (e) {{ const r = document.createRange(); r.selectNodeContents(document.getElementById("bib"));
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); s.textContent = "Selected, press Ctrl+C"; }}
}});
</script>
</body>
</html>
"""
open(f"{out}/index.html", "w").write(page)
print("wrote", out, "figures:", [n for n, _ in figs])
