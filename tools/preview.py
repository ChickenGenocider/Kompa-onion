"""Render every character to preview.jpg: resting, turned, screaming.

Needs: pip install playwright pillow, and Google Chrome.
Run: python3 tools/preview.py [skull,dog,alien,robot]
"""
import base64, io, sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent.parent
names = (sys.argv[1] if len(sys.argv) > 1 else "skull,dog,alien,robot").split(",")
POSES = [(None, 0, 0), (None, .55, .08), (1.2, -.1, 0)]  # seconds into a scream, yaw, pitch
rows = []
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    page = b.new_page(viewport={"width": 480, "height": 620})
    page.on("pageerror", lambda e: print("PAGE ERROR", e))
    page.goto((root / "skull.html").as_uri(), wait_until="commit")
    page.wait_for_function("window.skull")
    page.evaluate("skull.halt()")  # stop the live loop, draw single frames only
    for name in names:
        page.evaluate("k => skull.avatar(k)", name)
        page.wait_for_function("n => skull.current() === skull.AV[n].name", arg=name, timeout=120000)
        row = []
        for scream, yaw, pitch in POSES:
            url = page.evaluate("""([s, y, p]) => { const k = skull.st; Object.assign(k, { yaw: y, pitch: p, gy: y, gp: p, roll: 0, scream: s == null ? -1e9 : 20 - s });
              skull.render(20); return document.getElementById('c').toDataURL('image/jpeg', .9) }""", [scream, yaw, pitch])
            row.append(Image.open(io.BytesIO(base64.b64decode(url.split(",")[1]))))
        rows.append(row)
    b.close()
w, h = min(i.width for r in rows for i in r), min(i.height for r in rows for i in r)
sheet = Image.new("RGB", (w * len(POSES), h * len(rows)))
for y, row in enumerate(rows):
    for x, im in enumerate(row):
        sheet.paste(im, (x * w, y * h))
sheet.save(root / "preview.jpg", quality=90)
print("Wrote preview.jpg")
