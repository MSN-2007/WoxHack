"""Accessibility: plain checks that matter most for screen-reader and keyboard users."""
from __future__ import annotations

from urllib.parse import urljoin

from . import new_context

CHECK = """() => {
  const out = [];
  const name = e => (e.innerText || e.getAttribute('aria-label') || e.getAttribute('title') || e.value || '').trim();
  if (!document.documentElement.lang) out.push(['medium', 'Page language not set', 'Screen readers may read it in the wrong language.']);
  if (!document.title.trim()) out.push(['medium', 'Page has no title', '']);
  const noAlt = [...document.images].filter(i => !i.hasAttribute('alt')).length;
  if (noAlt) out.push(['medium', `${noAlt} image(s) have no description (alt text)`, '']);
  const unlabeled = [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]), select, textarea')]
    .filter(e => !(e.labels && e.labels.length) && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby'));
  if (unlabeled.length) out.push(['high', `${unlabeled.length} form field(s) have no label`, unlabeled.slice(0,3).map(e => e.name || e.id || e.type).join(', ')]);
  const nameless = [...document.querySelectorAll('button, a[href], [role=button]')].filter(e => !name(e) && !e.querySelector('img[alt]:not([alt=""])'));
  if (nameless.length) out.push(['high', `${nameless.length} button(s) or link(s) have no name`, 'A screen reader just says "button".']);
  if (!document.querySelector('h1')) out.push(['low', 'No main heading (h1)', '']);
  const lowContrast = [...document.querySelectorAll('p, a, button, label, td, li, span')].filter(e => {
    if (!e.innerText || !e.innerText.trim()) return false;
    const c = getComputedStyle(e), m = c.color.match(/\\d+(\\.\\d+)?/g);
    if (!m) return false;
    let el = e, bg = null;
    while (el && !bg) { const b = getComputedStyle(el).backgroundColor.match(/\\d+(\\.\\d+)?/g); if (b && (b.length < 4 || +b[3] > 0.5)) bg = b; el = el.parentElement; }
    bg = bg || ['255','255','255'];
    const L = v => { const s = v.slice(0,3).map(x => { x = x / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126*s[0] + 0.7152*s[1] + 0.0722*s[2]; };
    const a = L(m), b = L(bg), ratio = (Math.max(a,b) + 0.05) / (Math.min(a,b) + 0.05);
    return ratio < 4.5 && parseFloat(c.fontSize) < 24;
  }).length;
  if (lowContrast) out.push(['low', `${lowContrast} piece(s) of text are hard to read (low contrast)`, 'Below the 4.5:1 contrast ratio.']);
  return out;
}"""


def run(browser, base, paths, policy):
    findings = []
    ctx = new_context(browser, policy, viewport={"width": 1280, "height": 800})
    page = ctx.new_page()
    try:
        for path in paths:
            page.goto(urljoin(base, path), wait_until="load")
            for sev, what, detail in page.evaluate(CHECK):
                findings.append({"severity": sev, "page": path, "what": what, "detail": detail})
            # keyboard: can Tab reach anything at all?
            page.keyboard.press("Tab")
            focused = page.evaluate("() => document.activeElement && document.activeElement !== document.body")
            if not focused:
                findings.append({"severity": "high", "page": path, "what": "Nothing can be reached with the Tab key",
                                 "detail": "Keyboard users can't use this page."})
    finally:
        ctx.close()
    return findings, f"{len(paths)} pages checked for labels, names, alt text, language, headings, contrast and keyboard access"
