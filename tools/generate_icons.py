from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageChops


ROOT = Path(__file__).resolve().parents[1]
ICONS = ROOT / "icons"
ICONS.mkdir(exist_ok=True)

RED = "#d7263d"
WHITE = "#ffffff"
BLUE = "#12366f"
INK = "#171c23"


def draw_icon(size, maskable=False):
    reference = ROOT / "reference" / "final-logo.png"
    image = Image.new("RGBA", (size, size), RED)
    if not reference.exists():
        return image

    source = Image.open(reference).convert("RGBA")
    pixels = source.load()
    mark = Image.new("RGBA", source.size, RED)
    mark_pixels = mark.load()
    for y in range(source.height):
        for x in range(source.width):
            r, g, b, a = pixels[x, y]
            if r < 110 and g < 110 and b < 110:
                mark_pixels[x, y] = (23, 28, 35, 255)

    bbox = mark.getbbox()
    if bbox:
        mark = mark.crop(bbox)
    max_dim = int(size * 0.84)
    mark.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    x = (size - mark.width) // 2
    y = (size - mark.height) // 2
    image.alpha_composite(mark, (x, y))
    return image


for size, name in (
    (180, "icon-180.png"),
    (192, "icon-192.png"),
    (512, "icon-512.png"),
):
    draw_icon(size).save(ICONS / name)

draw_icon(512, maskable=True).save(ICONS / "maskable-512.png")
print("Generated rowing-themed app icons")

ANDROID_RES = ROOT / "android" / "app" / "src" / "main" / "res"
if ANDROID_RES.exists():
    mipmap_sizes = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    for folder, size in mipmap_sizes.items():
        destination = ANDROID_RES / folder
        destination.mkdir(parents=True, exist_ok=True)
        icon = draw_icon(size)
        icon.save(destination / "ic_launcher.png")
        icon.save(destination / "ic_launcher_round.png")
        icon.save(destination / "ic_launcher_foreground.png")
    print("Updated Android launcher icons")
