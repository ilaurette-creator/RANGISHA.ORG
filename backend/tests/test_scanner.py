import socket
import struct
import threading

import pytest

from rangisha_api.uploads.scanner import ClamdScanner, ScannerUnavailable

EICAR = rb"X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"


def fake_clamd(reply_for):
    srv = socket.socket()
    srv.bind(("127.0.0.1", 0))
    srv.listen(1)
    received = {}

    def serve():
        conn, _ = srv.accept()
        with conn:
            buf = b""
            while not buf.startswith(b"zINSTREAM\0"):
                buf += conn.recv(100)
            data, buf = b"", buf[len(b"zINSTREAM\0"):]
            while True:
                while len(buf) < 4:
                    buf += conn.recv(65536)
                (n,), buf = struct.unpack("!L", buf[:4]), buf[4:]
                if n == 0:
                    break
                while len(buf) < n:
                    buf += conn.recv(65536)
                data, buf = data + buf[:n], buf[n:]
            received["data"] = data
            conn.sendall(reply_for(data))
        srv.close()

    threading.Thread(target=serve, daemon=True).start()
    return srv.getsockname()[1], received


def test_clean_stream_and_chunking():
    port, got = fake_clamd(lambda d: b"stream: OK\0")
    data = b"a" * 200_000           # several 64 KB chunks
    assert ClamdScanner("127.0.0.1", port, timeout=5).scan(data).clean
    assert got["data"] == data


def test_infected():
    port, _ = fake_clamd(lambda d: b"stream: Eicar-Test-Signature FOUND\0" if b"EICAR" in d else b"stream: OK\0")
    result = ClamdScanner("127.0.0.1", port, timeout=5).scan(EICAR)
    assert not result.clean and result.signature == "Eicar-Test-Signature"


def test_error_reply_fails_closed():
    port, _ = fake_clamd(lambda d: b"INSTREAM size limit exceeded. ERROR\0")
    with pytest.raises(ScannerUnavailable):
        ClamdScanner("127.0.0.1", port, timeout=5).scan(b"x")


def test_unreachable_fails_closed():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    with pytest.raises(ScannerUnavailable):
        ClamdScanner("127.0.0.1", port, timeout=2).scan(b"x")
