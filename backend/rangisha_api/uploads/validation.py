"""Validate an uploaded document photo and turn it into a clean image.

Never trust the file name or the Content-Type the client sends. The checks, in order:
  1. size: not empty, at most 8 MB
  2. type from the file's own bytes ("magic numbers"): JPEG, PNG, WebP or HEIC only
  3. the decoder agrees with the sniffed type, and the image decodes completely
  4. dimensions: at least 320x200 and at most 10,000 px per side, at most
     40 megapixels (stops "decompression bombs"), a single frame only
  5. content: not blank or a single colour

The output is ALWAYS re-encoded from the decoded pixels into a fresh WebP. That
drops EXIF (GPS location, camera serial), ICC/XMP metadata, comments and any
bytes appended to the original, so nothing hidden in the upload survives.
"""
from __future__ import annotations

import hashlib
import io
import warnings
from dataclasses import dataclass

from PIL import Image, ImageOps, ImageStat, UnidentifiedImageError

try:  # HEIC (iPhone photos)
    import pillow_heif

    pillow_heif.register_heif_opener()
    HEIC_SUPPORTED = True
except ImportError:  # pragma: no cover - optional dependency
    HEIC_SUPPORTED = False

MAX_PIXELS = 40_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS        # larger images raise DecompressionBombError
MAX_SIDE = 10_000
MIN_LONG_SIDE, MIN_SHORT_SIDE = 320, 200
OUTPUT_LONG_SIDE = 2400                    # plenty to read a document, smaller to store
THUMB_LONG_SIDE = 480
DHASH_SIZE = 16                            # 16x16 = 256-bit perceptual hash
BLANK_STDDEV = 6.0                         # grey-level spread below this = blank/uniform

_PIL_FORMAT = {"jpeg": "JPEG", "png": "PNG", "webp": "WEBP", "heic": "HEIF"}
_HEIF_BRANDS = {b"heic", b"heix", b"hevc", b"hevx", b"heim", b"heis", b"mif1", b"msf1"}


class ImageRejected(ValueError):
    """A user-facing rejection. `code` is stable for clients; `message` is safe to show."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass(frozen=True)
class CleanImage:
    webp: bytes
    thumbnail: bytes
    width: int
    height: int
    source_format: str
    sha256_original: bytes
    phash: bytes


def sniff(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if len(data) >= 12 and data[4:8] == b"ftyp" and data[8:12] in _HEIF_BRANDS:
        return "heic"
    return None


def difference_hash(img: Image.Image) -> bytes:
    """256-bit dHash: survives resizing/re-compression, so re-uploads are spotted.

    16x16 rather than the usual 8x8: documents of one type share a printed
    template, and at 8x8 two different National ID cards can hash almost alike.
    """
    n = DHASH_SIZE
    small = img.convert("L").resize((n + 1, n), Image.Resampling.LANCZOS)
    px = list(small.tobytes())
    bits = 0
    for row in range(n):
        for col in range(n):
            bits = (bits << 1) | (px[row * (n + 1) + col] > px[row * (n + 1) + col + 1])
    return bits.to_bytes(n * n // 8, "big")


def hamming(a: bytes, b: bytes) -> int:
    return (int.from_bytes(a, "big") ^ int.from_bytes(b, "big")).bit_count()


def _encode_webp(img: Image.Image, long_side: int, quality: int) -> bytes:
    copy = img.copy()
    copy.thumbnail((long_side, long_side), Image.Resampling.LANCZOS)
    out = io.BytesIO()
    copy.save(out, format="WEBP", quality=quality, method=4)
    return out.getvalue()


def validate_and_clean(data: bytes, *, max_bytes: int) -> CleanImage:
    if not data:
        raise ImageRejected("EMPTY_FILE", "The file is empty.")
    if len(data) > max_bytes:
        raise ImageRejected("FILE_TOO_LARGE", f"The file is too large. Images may be at most {max_bytes // (1024 * 1024)} MB.")

    kind = sniff(data)
    if kind is None or (kind == "heic" and not HEIC_SUPPORTED):
        raise ImageRejected("UNSUPPORTED_TYPE", "Only JPEG, PNG, WebP or HEIC photos are accepted.")

    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            # Pass 1: header + structural check (verify() needs its own file object).
            with Image.open(io.BytesIO(data), formats=[_PIL_FORMAT[kind]]) as probe:
                width, height = probe.size
                frames = getattr(probe, "n_frames", 1)
                if kind in ("jpeg", "png"):
                    probe.verify()
            if max(width, height) > MAX_SIDE or width * height > MAX_PIXELS:
                raise ImageRejected("IMAGE_TOO_LARGE", "The photo's dimensions are too large.")
            if max(width, height) < MIN_LONG_SIDE or min(width, height) < MIN_SHORT_SIDE:
                raise ImageRejected("IMAGE_TOO_SMALL", "The photo is too small to read. Take it closer, in good light.")
            if frames != 1:
                raise ImageRejected("ANIMATED_IMAGE", "Animated or multi-page images are not accepted.")
            # Pass 2: full decode of every pixel.
            with Image.open(io.BytesIO(data), formats=[_PIL_FORMAT[kind]]) as img:
                img.load()
                img = ImageOps.exif_transpose(img)   # honour orientation before dropping EXIF
                if img.mode in ("RGBA", "LA", "PA") or (img.mode == "P" and "transparency" in img.info):
                    rgba = img.convert("RGBA")
                    flat = Image.new("RGB", rgba.size, (255, 255, 255))
                    flat.paste(rgba, mask=rgba.getchannel("A"))
                else:
                    flat = img.convert("RGB")
    except ImageRejected:
        raise
    except (Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise ImageRejected("IMAGE_TOO_LARGE", "The photo's dimensions are too large.") from None
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, EOFError):
        raise ImageRejected("CORRUPT_IMAGE", "The file is damaged or is not a real image.") from None

    if ImageStat.Stat(flat.convert("L")).stddev[0] < BLANK_STDDEV:
        raise ImageRejected("BLANK_IMAGE", "The photo looks blank. Photograph the whole document in good light.")

    # A brand-new image holds pixels only: no EXIF, ICC, XMP or comments.
    clean = Image.new("RGB", flat.size)
    clean.paste(flat)
    webp = _encode_webp(clean, OUTPUT_LONG_SIDE, quality=85)
    with Image.open(io.BytesIO(webp)) as final:
        out_w, out_h = final.size
    return CleanImage(
        webp=webp,
        thumbnail=_encode_webp(clean, THUMB_LONG_SIDE, quality=70),
        width=out_w, height=out_h,
        source_format=kind,
        sha256_original=hashlib.sha256(data).digest(),
        phash=difference_hash(clean),
    )
