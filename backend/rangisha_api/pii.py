"""Normalisation and keyed hashing (blind indexes) of personal fields.

The database never sees names, document numbers or dates of birth in clear text
for matching: only HMAC-SHA256 values under a secret key held outside the
database. Equal inputs give equal hashes, so the matching engine can compare
them; without the key the hashes cannot be reversed or checked by guessing.

Each purpose uses its own domain prefix, so a name hash can never be compared
with a document-number hash.
"""
from __future__ import annotations

import hashlib
import hmac
import re
import unicodedata
from datetime import date

MAX_NAME_WORDS = 8
_NON_ALNUM = re.compile(r"[^A-Z0-9]+")


def normalise_text(value: str) -> str:
    """Upper-case ASCII letters and digits, single spaces: 'Uwâse-Marie ' -> 'UWASE MARIE'."""
    decomposed = unicodedata.normalize("NFKD", value)
    ascii_only = "".join(c for c in decomposed if not unicodedata.combining(c)).upper()
    return _NON_ALNUM.sub(" ", ascii_only).strip()


def name_words(full_name: str) -> list[str]:
    """Distinct name words of 2+ letters, in a stable order, at most 8."""
    seen: dict[str, None] = {}
    for word in normalise_text(full_name).split():
        if len(word) >= 2 and not word.isdigit():
            seen.setdefault(word, None)
    return list(seen)[:MAX_NAME_WORDS]


def spelling_key(word: str) -> str:
    """Collapse common spelling variants of Kinyarwanda and French names.

    Deliberately small and conservative; tune it with reviewer feedback on real
    dismissed/confirmed matches:
      * L and R are interchangeable in Kinyarwanda spelling (Rukundo / Lukundo)
      * PH -> F (Philomene / Filomene), CH -> C, CK -> K, QU -> K
      * Y between a consonant and a vowel is often dropped (Byiringiro / Biringiro)
      * doubled letters collapse (Uwimanna / Uwimana, Habimaana / Habimana)
      * a trailing E is dropped (Josephine / Josephin)
    """
    w = normalise_text(word).replace(" ", "")
    for a, b in (("PH", "F"), ("CH", "C"), ("CK", "K"), ("QU", "K"), ("L", "R")):
        w = w.replace(a, b)
    w = re.sub(r"(?<=[BCDFGHJKMNPRSTVWZ])Y(?=[AEIOU])", "", w)
    w = re.sub(r"(.)\1+", r"\1", w)
    if len(w) > 3 and w.endswith("E"):
        w = w[:-1]
    return w


def normalise_document_number(value: str) -> str:
    """'1 1990 8 0012345 6 78' and '1199080012345678' are the same number."""
    return normalise_text(value).replace(" ", "")


class BlindIndexer:
    def __init__(self, key: bytes):
        if len(key) < 32:
            raise ValueError("blind index key must be at least 32 bytes")
        self._key = key

    def _hmac(self, purpose: str, value: str) -> bytes:
        return hmac.new(self._key, f"rangisha:{purpose}:{value}".encode(), hashlib.sha256).digest()

    def document_number(self, document_type_code: str, number: str) -> bytes | None:
        normalised = normalise_document_number(number)
        return self._hmac(f"docnum:{document_type_code}", normalised) if normalised else None

    def date_of_birth(self, dob: date) -> bytes:
        return self._hmac("dob", dob.isoformat())

    def name_tokens(self, full_name: str) -> list[bytes]:
        return [self._hmac("name", w) for w in name_words(full_name)]

    def name_spelling_tokens(self, full_name: str) -> list[bytes]:
        keys = dict.fromkeys(spelling_key(w) for w in name_words(full_name))
        return [self._hmac("name-spelling", k) for k in keys if k]


def last4(number: str) -> str | None:
    normalised = normalise_document_number(number)
    return normalised[-4:] if normalised else None
