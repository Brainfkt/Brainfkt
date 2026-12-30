"""Build the 1-bit certificate thumbnails with Python and Pillow."""

from pathlib import Path

from PIL import Image, ImageFilter, ImageOps


ROOT = Path(__file__).resolve().parent / "assets" / "certifications" / "public"
SOURCE = ROOT / "previews"
TARGET = ROOT / "dither"
WIDTH, HEIGHT = 88, 68
# Atkinson error diffusion: each neighbor (x, y) receives one eighth of the error.
NEIGHBORS = ((1, 0), (2, 0), (-1, 1), (0, 1), (1, 1), (0, 2))


def load(path):
    image = Image.open(path).convert("RGBA")
    paper = Image.new("RGBA", image.size, "white")
    paper.alpha_composite(image)
    image = paper.convert("L")
    # Wide certificates keep their full width, the others fill the thumbnail.
    fit = ImageOps.pad if image.width / image.height >= 1.6 else ImageOps.fit
    options = {"color": 255} if fit is ImageOps.pad else {}
    image = fit(image, (WIDTH, HEIGHT), Image.Resampling.LANCZOS, **options)
    return ImageOps.autocontrast(image, cutoff=1).filter(ImageFilter.UnsharpMask(1, 140, 0))


def dither(image):
    tones = [[(image.getpixel((x, y)) / 255) ** 1.1 for x in range(WIDTH)] for y in range(HEIGHT)]
    # Transparent paper, opaque ink: the page colors the ink through a CSS mask.
    result = Image.new("1", (WIDTH, HEIGHT), 1)
    for y in range(HEIGHT):
        for x in range(WIDTH):
            value = 1 if tones[y][x] > 0.5 else 0
            error = (tones[y][x] - value) / 8
            result.putpixel((x, y), value)
            for dx, dy in NEIGHBORS:
                if 0 <= x + dx < WIDTH and y + dy < HEIGHT:
                    tones[y + dy][x + dx] += error
    return result


def build():
    TARGET.mkdir(exist_ok=True)
    for path in sorted(SOURCE.glob("*.png")):
        dither(load(path)).save(TARGET / path.name, optimize=True, transparency=1)


if __name__ == "__main__":
    build()
