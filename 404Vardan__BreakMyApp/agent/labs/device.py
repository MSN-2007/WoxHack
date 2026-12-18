"""Phones and tablets: open each page at phone and tablet sizes with touch, and look for layout problems."""
from __future__ import annotations

from urllib.parse import urljoin

from . import new_context

DEVICES = [("Phone", {"width": 390, "height": 844}), ("Tablet", {"width": 820, "height": 1180})]
CHECK = """() => {
  const w = document.documentElement.clientWidth;
  const wide = document.documentElement.scrollWidth - w;
  const small = [...document.querySelectorAll('a, button, input, select, textarea, [role=button]')]
    .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.width < 24 || r.height < 24); })
    .slice(0, 5).map(e => (e.innerText || e.getAttribute('aria-label') || e.name || e.tagName).trim().slice(0, 30));
  const tiny = [...document.querySelectorAll('p, li, td, span, a, label')]
    .filter(e => e.innerText && e.innerText.trim().length > 20 && parseFloat(getComputedStyle(e).fontSize) < 12).length;
  return { wide, small, tiny, viewport: !!document.querySelector('meta[name=viewport]') };
}"""


def run(browser, base, paths, policy):
    findings, checked = [], 0
    for name, size in DEVICES:
        ctx = new_context(browser, policy, viewport=size, is_mobile=True, has_touch=True, device_scale_factor=2)
        page = ctx.new_page()
        try:
            for path in paths:
                page.goto(urljoin(base, path), wait_until="load")
                r = page.evaluate(CHECK)
                checked += 1
                if r["wide"] > 8:
                    findings.append({"severity": "medium", "page": path, "what": f"Page is wider than a {name.lower()} screen",
                                     "detail": f"Visitors must scroll sideways by {r['wide']}px at {size['width']}px wide."})
                if r["small"]:
                    findings.append({"severity": "low", "page": path, "what": f"Buttons or links too small to tap on a {name.lower()}",
                                     "detail": "Smaller than 24×24 px: " + ", ".join(x or "?" for x in r["small"])})
                if not r["viewport"] and name == "Phone":
                    findings.append({"severity": "medium", "page": path, "what": "No mobile viewport setting",
                                     "detail": "Phones will show a shrunk desktop page."})
        finally:
            ctx.close()
    return findings, f"{checked} page views at phone (390px) and tablet (820px) sizes with touch"
