"""Headless browser gate for the static site. Fails (exit 1) unless every page:
- loads with zero console errors, zero page errors and zero failed requests,
- draws its charts (SVG paths with real geometry),
- and, on the explorer, renders a WebGL canvas larger than 400x300 whose pixels are not uniform.
Saves a full-page screenshot of the results page."""
import argparse, functools, http.server, io, sys, threading
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]


def serve(root):
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root)
    h.log_message = lambda *a, **k: None
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def check_page(page, url, problems):
    """Listeners stay attached, so errors raised later by interactions are caught too."""
    errs, fails = [], []
    problems.append(lambda: [f"{url}: console error: {e}" for e in errs] + [f"{url}: failed request: {f}" for f in fails])
    page.on("console", lambda m: m.type == "error" and errs.append(m.text))
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("requestfailed", lambda r: fails.append(f"{r.url} {r.failure}"))
    page.on("response", lambda r: r.status >= 400 and fails.append(f"{r.url} HTTP {r.status}"))
    page.on("request", lambda r: r.url.split(":")[0] in ("http", "https") and not r.url.startswith("http://127.0.0.1") and fails.append(f"external request {r.url}"))
    page.goto(url, wait_until="networkidle")
    page.wait_for_timeout(1500)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default="docs")
    ap.add_argument("--shot", default="tests/ui_snapshot.png")
    ap.add_argument("--chrome", default=None, help="path to a Chromium binary (optional)")
    a = ap.parse_args()
    srv = serve(a.root)
    base = f"http://127.0.0.1:{srv.server_address[1]}/"
    problems = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=ARGS, executable_path=a.chrome)
        page = b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        check_page(page, base, problems)
        # explorer: WebGL scene, energy curve, error bars, readout
        box = page.locator("#scene canvas").bounding_box()
        if not box or box["width"] <= 400 or box["height"] <= 300:
            problems.append(f"#scene canvas too small or missing: {box}")
        else:
            img = np.asarray(Image.open(io.BytesIO(page.locator("#scene canvas").screenshot())).convert("RGB")).astype(float)
            if img.std() < 3 or len(np.unique(img.reshape(-1, 3), axis=0)) < 50:
                problems.append(f"#scene canvas looks blank (std {img.std():.2f})")
        n = page.eval_on_selector_all("#curve svg path", "ps => ps.filter(p => (p.getAttribute('d')||'').length > 40).length")
        if n < 1:
            problems.append(f"#curve: only {n} drawn paths")
        if page.eval_on_selector_all("#bars [data-m]", "b => b.length") < 3:
            problems.append("#bars has fewer than 3 methods")
        if len(page.inner_text("#readout").strip()) < 3:
            problems.append("#readout is empty")
        # noise buttons switch the bars
        bars0 = page.inner_html("#bars")
        pills = page.locator("#noise button")
        if pills.count() >= 2:
            pills.first.click(); page.wait_for_timeout(300)
            if page.inner_html("#bars") == bars0:
                pills.last.click(); page.wait_for_timeout(300)
                if page.inner_html("#bars") == bars0:
                    problems.append("noise buttons did not change the error bars")
        else:
            problems.append("fewer than 2 noise buttons")
        page.mouse.move(5, 5)
        page.wait_for_timeout(600)
        page.screenshot(path=a.shot, full_page=True)
        for route in ["benchmarks", "impact", "paper"]:
            page.evaluate(f"location.hash = '{route}'"); page.wait_for_timeout(500)
            vis = page.eval_on_selector(f"main#{route}", "m => !m.hidden && m.innerText.length")
            if not vis or vis < 100:
                problems.append(f"#{route} view empty or hidden ({vis})")
        page.screenshot(path=a.shot.replace(".png", "_paper_view.png"), full_page=False)
        page.evaluate("location.hash = 'explorer'"); page.wait_for_timeout(300)
        # benchmarks page: Pareto lines, filled finding, per-bond dots
        pg = b.new_page(viewport={"width": 1440, "height": 900})
        check_page(pg, base + "benchmarks/", problems)
        n = pg.eval_on_selector_all("#pareto svg path", "ps => ps.filter(p => (p.getAttribute('d')||'').length > 10).length")
        if n < 3 and "No cost data" not in pg.inner_text("#pareto"):
            problems.append(f"#pareto: only {n} drawn paths")
        if "mHa" not in pg.inner_text("#finding"):
            problems.append("benchmarks #finding not filled")
        if pg.eval_on_selector_all("#perbond svg circle", "c => c.length") < 5:
            problems.append("#perbond has fewer than 5 points")
        for sec in ("#natural-orbitals", "#hardware"):
            if pg.eval_on_selector_all(f"{sec} table tbody tr", "r => r.length") < 5:
                problems.append(f"{sec}: fewer than 5 table rows")
        bad = pg.eval_on_selector_all("main img", "im => im.filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.src)")
        if bad:
            problems.append(f"benchmarks: images not loaded {bad}")
        pg.screenshot(path=a.shot.replace(".png", "_benchmarks.png"), full_page=True)
        pg.close()
        # impact page: cited facts present
        pg = b.new_page()
        check_page(pg, base + "impact/", problems)
        if pg.eval_on_selector_all(".fact .src a[href*='arxiv.org/abs/']", "a => a.length") < 4:
            problems.append("impact: fewer than 4 cited facts")
        pg.close()
        # paper page, once it exists
        pg = b.new_page()
        if pg.request.get(base + "paper/").status == 200:
            check_page(pg, base + "paper/", problems)
            pg.wait_for_load_state("load")
            bad = pg.eval_on_selector_all("img", "im => im.filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.src)")
            if bad:
                problems.append(f"paper: images not loaded {bad}")
        pg.close()
        b.close()
    srv.shutdown()
    problems = [y for x in problems for y in (x() if callable(x) else [x])]
    if problems:
        print("UI GATE FAILED")
        for x in problems:
            print(" -", x)
        sys.exit(1)
    print("UI GATE PASSED; screenshot at", a.shot)


if __name__ == "__main__":
    main()
