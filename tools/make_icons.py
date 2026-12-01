"""Generate the app icons in icons/ (a dumbbell on a dark tile).

Usage (from the repo root):  python3 tools/make_icons.py
Needs Pillow (pip install pillow).
"""
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
BG = (20, 22, 26)
FG = (198, 255, 61)  # matches --accent in css/app.css


def draw_icon(size, safe=1.0):
    img = Image.new("RGB", (size, size), BG)
    d = ImageDraw.Draw(img)
    s = size * safe          # drawing area (maskable icons keep to the middle 80%)
    o = (size - s) / 2       # offset of that area

    def box(x0, y0, x1, y1, r):
        d.rounded_rectangle([o + x0 * s, o + y0 * s, o + x1 * s, o + y1 * s], radius=r * s, fill=FG)

    box(0.30, 0.46, 0.70, 0.54, 0.02)   # handle
    box(0.18, 0.30, 0.30, 0.70, 0.04)   # left plates
    box(0.70, 0.30, 0.82, 0.70, 0.04)   # right plates
    box(0.10, 0.38, 0.18, 0.62, 0.03)   # left outer plate
    box(0.82, 0.38, 0.90, 0.62, 0.03)   # right outer plate
    return img


def main():
    OUT.mkdir(exist_ok=True)
    draw_icon(192).save(OUT / "icon-192.png")
    draw_icon(512).save(OUT / "icon-512.png")
    draw_icon(512, safe=0.8).save(OUT / "icon-maskable-512.png")
    print("wrote", ", ".join(sorted(p.name for p in OUT.glob("*.png"))))


if __name__ == "__main__":
    main()
