"""Make the two other versions of the page from skull.html, the single source.

  dist-web/browser.html   opens in any browser, no installation
  dist-web/artifact.html  for a Claude artifact, which can be installed from the Claude app

Run from anywhere: python3 tools/build_web.py
"""
from pathlib import Path

root = Path(__file__).resolve().parent.parent
page = (root / "skull.html").read_text(encoding="utf-8")

WAKE = "\n wake(); // the packaged app is allowed to make sound without a first click"
VIEWPORT = '<meta name="viewport"'
SEARCH = (root / "tools" / "artifact-description.txt").read_text(encoding="utf-8").strip()
MANIFEST = '<script type="application/json" id="claude-artifacts-manifest">{"permissions": ["overlay", "menu-bar"]}</script>\n'
FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com'

for mark in (WAKE, VIEWPORT, FONTS):
    if page.count(mark) != 1:
        raise SystemExit(f"skull.html changed: expected exactly one {mark.strip()[:50]!r}")

browser = page.replace(WAKE, "")
artifact = browser.replace(VIEWPORT, f'<meta name="claude:search" content="{SEARCH}">\n{VIEWPORT}').replace(FONTS, MANIFEST + FONTS)

out = root / "dist-web"
out.mkdir(exist_ok=True)
(out / "browser.html").write_text(browser, encoding="utf-8")
(out / "artifact.html").write_text(artifact, encoding="utf-8")
print("Wrote", out / "browser.html", "and", out / "artifact.html")
