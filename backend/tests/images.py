"""Test images generated on the fly: no real document photos anywhere."""
from __future__ import annotations

import io
import random

from PIL import Image, ImageDraw


def specimen(size=(1200, 760), seed=1) -> Image.Image:
    """A fake 'ID card': coloured background, boxes and lines. Clearly not a real document."""
    rnd = random.Random(seed)
    img = Image.new("RGB", size, (rnd.randint(150, 230), rnd.randint(150, 230), rnd.randint(150, 230)))
    d = ImageDraw.Draw(img)
    w, h = size
    d.rectangle([w * 0.05, h * 0.2, w * 0.3, h * 0.8], fill=(90, 110, 140))
    for i in range(6):
        y = h * (0.25 + i * 0.1)
        d.rectangle([w * 0.38, y, w * rnd.uniform(0.6, 0.92), y + h * 0.04], fill=(40, 40, 60))
    d.text((w * 0.38, h * 0.08), "SPECIMEN - NOT A REAL DOCUMENT", fill=(150, 0, 0))
    for _ in range(300):
        x, y = rnd.randrange(w), rnd.randrange(h)
        d.point((x, y), fill=(rnd.randrange(256), rnd.randrange(256), rnd.randrange(256)))
    return img


def encode(img: Image.Image, fmt: str, **kwargs) -> bytes:
    out = io.BytesIO()
    img.save(out, format=fmt, **kwargs)
    return out.getvalue()


def jpeg_with_gps(seed=1, orientation: int | None = None, size=(1200, 760)) -> bytes:
    img = specimen(size, seed)
    exif = Image.Exif()
    exif[0x010F] = "SpyCam"                      # Make
    exif[0x0131] = "secret-software"             # Software
    gps = {1: "S", 2: (1.0, 57.0, 0.0), 3: "E", 4: (30.0, 3.0, 0.0)}   # Kigali-ish
    exif[0x8825] = gps
    if orientation:
        exif[0x0112] = orientation
    return encode(img, "JPEG", exif=exif.tobytes(), quality=90)
