import json

import httpx
import pytest

from rangisha_api.storage import InMemoryStorage, StorageError, SupabaseStorage

KEY = "f/ab/0b8a3c1e-7a52-4c4b-9a43-0d9d1c1a2b3c.webp"


def client(handler):
    seen = []

    def wrapped(request: httpx.Request):
        seen.append(request)
        return handler(request)

    return SupabaseStorage("https://storage.rangisha.rw/", "service-key",
                           transport=httpx.MockTransport(wrapped)), seen


def test_upload_never_overwrites_and_sends_service_key():
    s, seen = client(lambda r: httpx.Response(200, json={"Key": "x"}))
    s.upload("rangisha-quarantine", KEY, b"data", "image/webp")
    r = seen[0]
    assert r.method == "POST" and r.url.path == f"/storage/v1/object/rangisha-quarantine/{KEY}"
    assert r.headers["x-upsert"] == "false"
    assert r.headers["authorization"] == "Bearer service-key" and r.headers["apikey"] == "service-key"


def test_signed_url_ttl_and_absolute_url():
    s, seen = client(lambda r: httpx.Response(200, json={"signedURL": f"/object/sign/b/{KEY}?token=abc"}))
    url = s.signed_url("rangisha-documents", KEY, 60)
    assert json.loads(seen[0].content) == {"expiresIn": 60}
    assert url.url == f"https://storage.rangisha.rw/storage/v1/object/sign/b/{KEY}?token=abc"


def test_signed_url_rejects_foreign_host():
    s, _ = client(lambda r: httpx.Response(200, json={"signedURL": "https://evil.example/x"}))
    with pytest.raises(StorageError):
        s.signed_url("rangisha-documents", KEY, 60)


def test_move_and_remove():
    s, seen = client(lambda r: httpx.Response(200, json={}))
    s.move("rangisha-quarantine", KEY, "rangisha-documents")
    s.remove("rangisha-documents", [KEY])
    assert json.loads(seen[0].content) == {"bucketId": "rangisha-quarantine", "sourceKey": KEY,
                                           "destinationBucket": "rangisha-documents", "destinationKey": KEY}
    assert seen[1].method == "DELETE" and json.loads(seen[1].content) == {"prefixes": [KEY]}


def test_errors_do_not_leak_response_body():
    s, _ = client(lambda r: httpx.Response(400, text="secret detail about service-key"))
    with pytest.raises(StorageError) as e:
        s.upload("rangisha-quarantine", KEY, b"x", "image/webp")
    assert "secret" not in str(e.value) and "service-key" not in str(e.value)


@pytest.mark.parametrize("bad", ["../etc/passwd", "f/ab/x.webp", "f/ab/" + "a" * 36 + ".jpg", "/abs/key"])
def test_key_format_enforced(bad):
    s, seen = client(lambda r: httpx.Response(200))
    with pytest.raises(StorageError):
        s.upload("b", bad, b"x", "image/webp")
    assert not seen
    with pytest.raises(StorageError):
        InMemoryStorage().upload("b", bad, b"x", "image/webp")
