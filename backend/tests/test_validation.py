import io

import pytest
from PIL import Image

from rangisha_api.uploads.validation import (
    HEIC_SUPPORTED, ImageRejected, difference_hash, hamming, sniff, validate_and_clean)

from rangisha_api.uploads.service import NEAR_DUPLICATE_BITS

from .images import encode, jpeg_with_gps, specimen

MAX = 8 * 1024 * 1024


def rejected(data: bytes) -> str:
    with pytest.raises(ImageRejected) as e:
        validate_and_clean(data, max_bytes=MAX)
    return e.value.code


@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP"])
def test_accepts_common_formats_and_outputs_webp(fmt):
    out = validate_and_clean(encode(specimen(), fmt), max_bytes=MAX)
    assert out.webp[:4] == b"RIFF" and out.webp[8:12] == b"WEBP"
    assert out.thumbnail[8:12] == b"WEBP"
    assert (out.width, out.height) == (1200, 760)
    assert len(out.sha256_original) == 32 and len(out.phash) == 32


@pytest.mark.skipif(not HEIC_SUPPORTED, reason="pillow-heif not installed")
def test_accepts_heic():
    import pillow_heif
    heif = pillow_heif.from_pillow(specimen())
    buf = io.BytesIO()
    heif.save(buf, quality=80)
    out = validate_and_clean(buf.getvalue(), max_bytes=MAX)
    assert out.source_format == "heic"


def test_strips_exif_and_gps():
    original = jpeg_with_gps()
    assert b"SpyCam" in original
    out = validate_and_clean(original, max_bytes=MAX)
    assert b"SpyCam" not in out.webp and b"Exif" not in out.webp and b"EXIF" not in out.webp
    with Image.open(io.BytesIO(out.webp)) as img:
        assert not img.getexif()
        assert "icc_profile" not in img.info and "xmp" not in img.info


def test_applies_orientation_before_dropping_exif():
    out = validate_and_clean(jpeg_with_gps(orientation=6), max_bytes=MAX)   # rotate 90°
    assert (out.width, out.height) == (760, 1200)


def test_appended_payload_does_not_survive():
    polyglot = encode(specimen(), "JPEG") + b"<script>alert(1)</script>PK\x03\x04evil.zip"
    out = validate_and_clean(polyglot, max_bytes=MAX)
    assert b"<script>" not in out.webp and b"PK\x03\x04" not in out.webp


@pytest.mark.parametrize("data", [
    b"%PDF-1.7 not an image",
    b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>",
    b"MZ\x90\x00 windows executable",
    b"GIF89a" + b"\x00" * 100,
    b"just text renamed to photo.jpg",
])
def test_rejects_non_images_regardless_of_name(data):
    assert rejected(data) == "UNSUPPORTED_TYPE"


def test_rejects_gif_even_when_real():
    assert rejected(encode(specimen(), "GIF")) == "UNSUPPORTED_TYPE"


def test_rejects_wrong_magic_for_decoder():
    # Starts like a PNG but the rest is JPEG data.
    assert rejected(b"\x89PNG\r\n\x1a\n" + encode(specimen(), "JPEG")[8:]) == "CORRUPT_IMAGE"


def test_rejects_truncated_image():
    data = encode(specimen(), "JPEG")
    assert rejected(data[: len(data) // 3]) == "CORRUPT_IMAGE"


def test_rejects_empty_and_oversized():
    assert rejected(b"") == "EMPTY_FILE"
    with pytest.raises(ImageRejected) as e:
        validate_and_clean(encode(specimen(), "PNG"), max_bytes=1000)
    assert e.value.code == "FILE_TOO_LARGE"


def test_rejects_too_small():
    assert rejected(encode(specimen((300, 150)), "PNG")) == "IMAGE_TOO_SMALL"


def test_rejects_decompression_bomb():
    # 144 megapixels of one colour compresses to a small file.
    bomb = encode(Image.new("L", (12000, 12000), 255), "PNG", optimize=True)
    assert len(bomb) < MAX
    assert rejected(bomb) == "IMAGE_TOO_LARGE"


def test_rejects_blank_photo():
    assert rejected(encode(Image.new("RGB", (1200, 760), (200, 200, 200)), "JPEG")) == "BLANK_IMAGE"


def test_rejects_animated_webp():
    frames = [specimen(seed=i) for i in range(3)]
    buf = io.BytesIO()
    frames[0].save(buf, format="WEBP", save_all=True, append_images=frames[1:], duration=100)
    assert rejected(buf.getvalue()) == "ANIMATED_IMAGE"


def test_flattens_transparency():
    img = specimen().convert("RGBA")
    img.putalpha(128)
    out = validate_and_clean(encode(img, "PNG"), max_bytes=MAX)
    with Image.open(io.BytesIO(out.webp)) as result:
        assert result.mode == "RGB"


def test_large_photos_are_downscaled():
    out = validate_and_clean(encode(specimen((4000, 3000)), "JPEG"), max_bytes=MAX)
    assert max(out.width, out.height) == 2400


def test_sniff():
    assert sniff(b"\xff\xd8\xff\xe0") == "jpeg"
    assert sniff(b"RIFF\x00\x00\x00\x00WEBPVP8 ") == "webp"
    assert sniff(b"\x00\x00\x00\x18ftypheic") == "heic"
    assert sniff(b"\x00\x00\x00\x18ftypisom") is None   # MP4 video


def test_phash_spots_recompressed_copy_but_not_other_photo():
    a = specimen(seed=1)
    recompressed = Image.open(io.BytesIO(encode(a, "JPEG", quality=40)))
    resized = a.resize((800, 507))
    other = specimen(seed=99)
    assert hamming(difference_hash(a), difference_hash(recompressed)) <= NEAR_DUPLICATE_BITS
    assert hamming(difference_hash(a), difference_hash(resized)) <= NEAR_DUPLICATE_BITS
    assert hamming(difference_hash(a), difference_hash(other)) > NEAR_DUPLICATE_BITS


def test_phash_separates_cards_sharing_one_template():
    import itertools
    hashes = [difference_hash(specimen(seed=i)) for i in range(30)]
    assert min(hamming(a, b) for a, b in itertools.combinations(hashes, 2)) > NEAR_DUPLICATE_BITS
