from datetime import date

from rangisha_api.pii import BlindIndexer, last4, name_words, normalise_document_number, spelling_key

KEY = b"k" * 32


def test_name_words_are_normalised_and_order_free():
    assert name_words("  Uwâse-Marie  ") == ["UWASE", "MARIE"]
    ix = BlindIndexer(KEY)
    assert set(ix.name_tokens("UWASE Marie")) == set(ix.name_tokens("marie uwase"))


def test_spelling_variants_collapse():
    assert spelling_key("Rukundo") == spelling_key("Lukundo")
    assert spelling_key("Uwimana") == spelling_key("Uwimanna")
    assert spelling_key("Byiringiro") == spelling_key("Biringiro")
    assert spelling_key("Philomene") == spelling_key("Filomene")
    assert spelling_key("Mugisha") != spelling_key("Mugabo")


def test_document_numbers_ignore_spaces_and_case():
    assert normalise_document_number("1 1990 8 0012345 6 78") == "1199080012345678"
    ix = BlindIndexer(KEY)
    assert ix.document_number("NATIONAL_ID", "ab-12 34") == ix.document_number("NATIONAL_ID", "AB1234")
    assert last4("1199 0800 1234 5678") == "5678"


def test_purposes_are_domain_separated():
    ix = BlindIndexer(KEY)
    # The same string hashed as a name and as a document number must differ.
    assert ix.name_tokens("ABCD")[0] != ix.document_number("NATIONAL_ID", "ABCD")
    assert ix.document_number("PASSPORT", "PC1234") != ix.document_number("NATIONAL_ID", "PC1234")


def test_different_keys_give_unrelated_hashes():
    a, b = BlindIndexer(KEY), BlindIndexer(b"z" * 32)
    assert a.date_of_birth(date(1990, 5, 1)) != b.date_of_birth(date(1990, 5, 1))
    assert len(a.date_of_birth(date(1990, 5, 1))) == 32
