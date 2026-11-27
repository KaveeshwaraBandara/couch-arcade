"""Copies the few Kenney CC0 images the game uses into web/public/assets/.

Run once after downloading and unzipping the two packs (both CC0, by Kenney):
  Racing Pack:   https://opengameart.org/content/racing-pack        (racing-pack.zip)
  Particle Pack: https://opengameart.org/content/particle-pack-80-sprites  (kenney_particlePack.zip)

  python3 tools/prepare_assets.py <unzipped racing pack folder> <unzipped particle pack folder>

Needs Pillow (pip install pillow). The output files are committed, so you only run this
when you want to add or change an image.

Why the particle images are converted: Kenney ships them as white shapes on black with no
transparency. The game wants white shapes with an alpha channel (so they can be tinted any
colour), and much smaller files (512px is far bigger than they're ever drawn).
"""
import shutil
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "public" / "assets"

# (source path inside the racing pack, output path)
RACING = [
    *[(f"PNG/Cars/car_red_{n}.png", f"cars/car_{n}.png") for n in range(1, 6)],
    ("PNG/Tiles/Grass/land_grass04.png", "track/grass.png"),
    ("PNG/Tiles/Asphalt road/road_asphalt22.png", "track/asphalt.png"),
    ("PNG/Objects/tree_large.png", "track/tree_large.png"),
    ("PNG/Objects/tree_small.png", "track/tree_small.png"),
    ("PNG/Objects/tires_red.png", "track/tires_red.png"),
    ("PNG/Objects/tires_white.png", "track/tires_white.png"),
    ("PNG/Objects/cone_straight.png", "track/cone.png"),
    ("PNG/Objects/barrel_red.png", "track/barrel_red.png"),
    ("PNG/Objects/barrel_blue.png", "track/barrel_blue.png"),
]

# (source file in the particle pack's PNG folder, output path, longest side in pixels)
PARTICLES = [
    ("smoke_04.png", "fx/smoke.png", 128),
    ("circle_05.png", "fx/glow.png", 64),
    ("flame_05.png", "fx/flame.png", 64),
    ("trace_01.png", "fx/streak.png", 64),
    ("star_04.png", "fx/star.png", 64),
]


def white_with_alpha(src: Path, size: int) -> Image.Image:
    """White image whose transparency comes from the source's brightness, trimmed and shrunk."""
    lum = Image.open(src).convert("L")
    box = lum.point(lambda v: 255 if v > 8 else 0).getbbox() or (0, 0, *lum.size)
    lum = lum.crop(box)
    lum.thumbnail((size, size), Image.LANCZOS)
    out = Image.new("RGBA", lum.size, (255, 255, 255, 0))
    out.putalpha(lum)
    return out


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    racing, particles = Path(sys.argv[1]), Path(sys.argv[2])
    for src, dst in RACING:
        target = OUT / dst
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(racing / src, target)
        print("copied", dst)
    for src, dst, size in PARTICLES:
        target = OUT / dst
        target.parent.mkdir(parents=True, exist_ok=True)
        white_with_alpha(particles / "PNG" / src, size).save(target, optimize=True)
        print("converted", dst)


if __name__ == "__main__":
    main()
