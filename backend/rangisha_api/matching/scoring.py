"""Scoring a (lost report, found document) pair. Pure functions, no I/O.

All identifying inputs are keyed hashes (see pii.py): the engine compares
hashes and never sees a name, number or date of birth.

A result is only a CANDIDATE for a human reviewer. Nothing here confirms
ownership; ownership is proven later in the recovery request (challenge
answers, second reviewer, pickup code and identity check at handover).

Rules (weights add up; the total is capped at 1.0):

  hard filters (pair dropped)
    * different document type
    * found more than 1 day before the loss window, or more than 90 days after it
    * both sides have a full number and the numbers differ, unless every name
      word and the date of birth match (kept, flagged "number conflict": a typo)
    * both sides have the last 4 characters and they differ
    * both sides have a date of birth and they differ, unless the full number matches
    * no identifying evidence: needs the full number, the date of birth,
      or at least 2 shared name words (location and dates alone never match)

  points
    full number matches                        +0.60
    last 4 characters match (no full number)   +0.10
    name words in common (any order)           up to +0.25 (shared / larger name)
    extra words matching only after spelling
    normalisation                              up to +0.10
    date of birth matches                      +0.20
    found within the window or ≤7 days after   +0.05, falling to 0 at 90 days
    same sector / district / province          +0.05 / +0.03 / +0.01

  outcome
    ≥ 0.60 STRONG · 0.35–0.60 POSSIBLE · < 0.35 discarded
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from typing import Literal

STRONG_THRESHOLD = 0.60
POSSIBLE_THRESHOLD = 0.35
MAX_DAYS_BEFORE = 1
MAX_DAYS_AFTER = 90
FULL_DATE_CREDIT_DAYS = 7
MAX_PENDING_PER_LOST_REPORT = 5

W_NUMBER = 0.60
W_LAST4 = 0.10
W_NAME_EXACT = 0.25
W_NAME_SPELLING = 0.10
W_DOB = 0.20
W_DATE = 0.05
W_SECTOR, W_DISTRICT, W_PROVINCE = 0.05, 0.03, 0.01


@dataclass(frozen=True)
class Evidence:
    """The hashed, matchable view of one side. Never holds clear-text personal data."""
    document_type_id: int
    number_hmac: bytes | None = None
    last4: str | None = None
    name_tokens: frozenset[bytes] = field(default_factory=frozenset)
    name_spelling: frozenset[bytes] = field(default_factory=frozenset)
    dob_hmac: bytes | None = None
    district_id: int | None = None
    sector_id: int | None = None
    province_id: int | None = None


@dataclass(frozen=True)
class LostReport(Evidence):
    lost_from: date = date.min
    lost_to: date = date.min


@dataclass(frozen=True)
class FoundDocument(Evidence):
    found_on: date = date.min


@dataclass(frozen=True)
class Candidate:
    score: float
    strength: Literal["STRONG", "POSSIBLE"]
    method: Literal["EXACT_NUMBER", "SCORED"]
    reasons: dict   # which signals matched — codes and counts only, safe to show reviewers


def score_pair(lost: LostReport, found: FoundDocument) -> Candidate | None:
    if lost.document_type_id != found.document_type_id:
        return None

    # Dates: a hard window.
    days_before = (lost.lost_from - found.found_on).days
    days_after = (found.found_on - lost.lost_to).days
    if days_before > MAX_DAYS_BEFORE or days_after > MAX_DAYS_AFTER:
        return None

    points = 0.0

    # Document number.
    number: str | None = None
    if lost.number_hmac and found.number_hmac:
        if lost.number_hmac == found.number_hmac:
            number, points = "match", points + W_NUMBER
        else:
            number = "conflict"
    elif lost.last4 and found.last4:
        if lost.last4 != found.last4:
            return None
        number, points = "last4", points + W_LAST4

    # Names: word order never matters (sets of word hashes).
    largest = max(len(lost.name_tokens), len(found.name_tokens))
    exact = len(lost.name_tokens & found.name_tokens)
    spelling = 0
    if largest:
        spelling = min(max(0, len(lost.name_spelling & found.name_spelling) - exact), largest - exact)
        points += W_NAME_EXACT * exact / largest + W_NAME_SPELLING * spelling / largest
    all_names_match = largest >= 2 and exact == largest

    # Date of birth.
    dob: bool | None = None
    if lost.dob_hmac and found.dob_hmac:
        dob = lost.dob_hmac == found.dob_hmac
        if dob:
            points += W_DOB
        elif number != "match":
            return None

    if number == "conflict" and not (all_names_match and dob is True):
        return None
    if number != "match" and dob is not True and exact + spelling < 2:
        return None

    # Timing.
    if days_after <= FULL_DATE_CREDIT_DAYS:
        points += W_DATE
    else:
        points += W_DATE * (MAX_DAYS_AFTER - days_after) / (MAX_DAYS_AFTER - FULL_DATE_CREDIT_DAYS)

    # Location (the lost report's district is optional: owners may not know).
    location: str | None = None
    if lost.sector_id is not None and lost.sector_id == found.sector_id:
        location, points = "sector", points + W_SECTOR
    elif lost.district_id is not None and lost.district_id == found.district_id:
        location, points = "district", points + W_DISTRICT
    elif lost.province_id is not None and lost.province_id == found.province_id:
        location, points = "province", points + W_PROVINCE

    score = round(min(points, 1.0), 3)
    if score < POSSIBLE_THRESHOLD:
        return None
    return Candidate(
        score=score,
        strength="STRONG" if score >= STRONG_THRESHOLD else "POSSIBLE",
        method="EXACT_NUMBER" if number == "match" else "SCORED",
        reasons={
            "number": number,
            "nameWords": {"exact": exact, "spelling": spelling, "of": largest},
            "dateOfBirth": dob,
            "daysAfterLoss": max(days_after, 0),
            "location": location,
        },
    )
