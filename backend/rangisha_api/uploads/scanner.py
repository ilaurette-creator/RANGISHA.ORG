"""Malware scanning with ClamAV (clamd INSTREAM protocol).

Uploads fail closed: if the scanner cannot be reached, the upload is refused.
"""
from __future__ import annotations

import socket
import struct
from dataclasses import dataclass
from typing import Protocol

CHUNK = 64 * 1024


class ScannerUnavailable(RuntimeError):
    pass


@dataclass(frozen=True)
class ScanResult:
    clean: bool
    signature: str | None = None    # e.g. "Eicar-Test-Signature"; logged, never shown to users


class Scanner(Protocol):
    def scan(self, data: bytes) -> ScanResult: ...


class ClamdScanner:
    def __init__(self, host: str, port: int = 3310, timeout: float = 30.0):
        self.host, self.port, self.timeout = host, port, timeout

    def scan(self, data: bytes) -> ScanResult:
        try:
            with socket.create_connection((self.host, self.port), timeout=self.timeout) as sock:
                sock.sendall(b"zINSTREAM\0")
                for i in range(0, len(data), CHUNK):
                    chunk = data[i:i + CHUNK]
                    sock.sendall(struct.pack("!L", len(chunk)) + chunk)
                sock.sendall(struct.pack("!L", 0))
                reply = b""
                while not reply.endswith(b"\0"):
                    part = sock.recv(4096)
                    if not part:
                        break
                    reply += part
        except OSError as e:
            raise ScannerUnavailable("malware scanner unreachable") from e

        text = reply.rstrip(b"\0").decode("utf-8", "replace").strip()
        if text.endswith(" OK") or text == "stream: OK":
            return ScanResult(clean=True)
        if text.endswith(" FOUND"):
            signature = text.removeprefix("stream:").removesuffix("FOUND").strip()
            return ScanResult(clean=False, signature=signature[:100])
        # "INSTREAM size limit exceeded. ERROR" and anything unexpected: fail closed.
        raise ScannerUnavailable("malware scanner returned an error")
