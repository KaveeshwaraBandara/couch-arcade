"""Draws the app icons (our own art): a teal steering wheel on the dark arcade background.

  python3 tools/make_icons.py

Writes web/public/icons/*.png. Needs Pillow (pip install pillow). The output is committed, so
you only run this to change the icon.
"""
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "web" / "public" / "icons"
BG = (13, 20, 18)
TEAL = (79, 209, 191)
HOT = (255, 179, 71)


def wheel(size: int, safe: float) -> Image.Image:
    """A wheel filling `safe` (0..1) of the icon; maskable icons need a smaller safe area."""
    s = size * 4  # draw big, then shrink, for smooth edges
    img = Image.new("RGB", (s, s), BG)
    d = ImageDraw.Draw(img)
    c = s / 2
    r = s * safe / 2
    ring = r * 0.17
    d.ellipse([c - r, c - r, c + r, c + r], outline=TEAL, width=int(ring))
    # Three spokes: left, right and down, like a car's steering wheel.
    spoke = ring * 0.85
    d.line([c - r + ring / 2, c, c + r - ring / 2, c], fill=TEAL, width=int(spoke))
    d.line([c, c, c, c + r - ring / 2], fill=TEAL, width=int(spoke))
    hub = r * 0.3
    d.ellipse([c - hub, c - hub, c + hub, c + hub], fill=TEAL)
    # The orange top marker, like on a racing wheel.
    m = ring * 0.55
    d.rounded_rectangle([c - m, c - r - ring * 0.15, c + m, c - r + ring * 1.05], radius=m * 0.5, fill=HOT)
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    wheel(192, 0.78).save(OUT / "icon-192.png", optimize=True)
    wheel(512, 0.78).save(OUT / "icon-512.png", optimize=True)
    wheel(512, 0.6).save(OUT / "icon-maskable-512.png", optimize=True)  # survives circle/squircle masks
    wheel(180, 0.78).save(OUT / "apple-touch-icon.png", optimize=True)
    wheel(48, 0.86).save(OUT / "favicon-48.png", optimize=True)
    print("wrote", ", ".join(p.name for p in sorted(OUT.glob("*.png"))))


if __name__ == "__main__":
    main()
