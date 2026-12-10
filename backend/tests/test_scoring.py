from dataclasses import replace
from datetime import date

import pytest

from rangisha_api.matching.scoring import FoundDocument, LostReport, score_pair
from rangisha_api.pii import BlindIndexer

ix = BlindIndexer(b"k" * 32)
NID = 1


def names(n: str):
    return frozenset(ix.name_tokens(n)), frozenset(ix.name_spelling_tokens(n))


def lost(name="Uwase Marie Claire", number="1199080012345678", dob=date(1990, 5, 1), **kw):
    t, s = names(name)
    base = dict(document_type_id=NID, name_tokens=t, name_spelling=s,
                number_hmac=ix.document_number("NATIONAL_ID", number) if number else None,
                last4=number[-4:] if number else None,
                dob_hmac=ix.date_of_birth(dob) if dob else None,
                district_id=11, sector_id=1101, province_id=1,
                lost_from=date(2026, 3, 1), lost_to=date(2026, 3, 3))
    base.update(kw)
    return LostReport(**base)


def found(name="Marie Claire Uwase", number="1199080012345678", dob=date(1990, 5, 1), **kw):
    t, s = names(name)
    base = dict(document_type_id=NID, name_tokens=t, name_spelling=s,
                number_hmac=ix.document_number("NATIONAL_ID", number) if number else None,
                last4=number[-4:] if number else None,
                dob_hmac=ix.date_of_birth(dob) if dob else None,
                district_id=11, sector_id=1101, province_id=1, found_on=date(2026, 3, 4))
    base.update(kw)
    return FoundDocument(**base)


def test_everything_matches_is_strong_exact_number_capped_at_one():
    c = score_pair(lost(), found())
    assert c.strength == "STRONG" and c.method == "EXACT_NUMBER" and c.score == 1.0
    assert c.reasons["number"] == "match" and c.reasons["dateOfBirth"] is True
    assert c.reasons["nameWords"] == {"exact": 3, "spelling": 0, "of": 3}


def test_reasons_never_contain_personal_values():
    text = repr(score_pair(lost(), found()).reasons).upper()
    for value in ("UWASE", "MARIE", "1199080012345678", "5678", "1990"):
        assert value not in text


def test_number_alone_is_strong():
    c = score_pair(lost(name="", dob=None, sector_id=None, district_id=None, province_id=None),
                   found(name="", dob=None))
    assert c.strength == "STRONG" and c.score == pytest.approx(0.65)


def test_names_and_dob_without_number_is_possible_scored():
    c = score_pair(lost(number=None), found(number=None))
    # 0.25 names + 0.20 date of birth + 0.05 timing + 0.05 sector
    assert c.method == "SCORED" and c.strength == "POSSIBLE" and c.score == pytest.approx(0.55)


def test_two_name_words_and_place_is_possible():
    c = score_pair(lost(name="Uwase Marie", number=None, dob=None),
                   found(name="Marie Uwase", number=None, dob=None))
    assert c.strength == "POSSIBLE" and c.score == pytest.approx(0.35)


def test_spelling_variant_counts_less_than_exact():
    exact = score_pair(lost(name="Rukundo Eric", number=None), found(name="Rukundo Eric", number=None))
    variant = score_pair(lost(name="Rukundo Eric", number=None), found(name="Lukundo Eric", number=None))
    assert variant.reasons["nameWords"] == {"exact": 1, "spelling": 1, "of": 2}
    assert variant.score < exact.score


def test_one_shared_name_word_is_never_enough():
    assert score_pair(lost(name="Mugisha Jean", number=None, dob=None),
                      found(name="Mugisha Patrick", number=None, dob=None)) is None


def test_location_and_dates_alone_never_match():
    assert score_pair(lost(name="", number=None, dob=None), found(name="", number=None, dob=None)) is None


def test_different_document_type_dropped():
    assert score_pair(lost(), found(document_type_id=2)) is None


@pytest.mark.parametrize("found_on,kept", [
    (date(2026, 2, 28), True),    # 1 day before the window: allowed (owner unsure of date)
    (date(2026, 2, 27), False),   # 2 days before
    (date(2026, 6, 1), True),     # 90 days after
    (date(2026, 6, 2), False),    # 91 days after
])
def test_date_window(found_on, kept):
    assert (score_pair(lost(), found(found_on=found_on)) is not None) is kept


def test_date_credit_decays():
    near = score_pair(lost(number=None), found(number=None, found_on=date(2026, 3, 10)))
    far = score_pair(lost(number=None), found(number=None, found_on=date(2026, 5, 20)))
    assert near.score > far.score


def test_different_numbers_dropped_even_with_same_name():
    assert score_pair(lost(dob=None), found(number="1199080099999999", dob=None)) is None


def test_number_typo_kept_only_with_all_names_and_dob():
    c = score_pair(lost(), found(number="1199080012345679"))
    assert c is not None and c.reasons["number"] == "conflict" and c.method == "SCORED"
    assert score_pair(lost(), found(name="Marie Uwase", number="1199080012345679")) is None


def test_last4_mismatch_dropped():
    assert score_pair(lost(number=None, last4="1234"), found(number=None, last4="9999")) is None


def test_dob_mismatch_dropped_unless_number_matches():
    assert score_pair(lost(number=None), found(number=None, dob=date(1991, 5, 1))) is None
    c = score_pair(lost(), found(dob=date(1991, 5, 1)))
    assert c is not None and c.reasons["dateOfBirth"] is False


def test_location_bonus_order():
    s = score_pair(lost(number=None), found(number=None)).score
    d = score_pair(lost(number=None), found(number=None, sector_id=1102)).score
    p = score_pair(lost(number=None), found(number=None, sector_id=None, district_id=12)).score
    assert (s, d, p) == pytest.approx((0.55, 0.53, 0.51))


def test_names_and_district_alone_fall_below_threshold():
    # 0.25 + 0.05 + 0.03 = 0.33 < 0.35: two names in the same district is not enough.
    assert score_pair(lost(number=None, dob=None), found(number=None, dob=None, sector_id=1102)) is None


def test_scoring_is_symmetric_in_name_order():
    a = score_pair(lost(name="A B C".replace(" ", "x ") + "x"), found(name="Cx Bx Ax"))
    assert a.reasons["nameWords"]["exact"] == 3
