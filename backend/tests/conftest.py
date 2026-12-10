"""Shared fixtures. Integration tests need a throwaway PostgreSQL server.

Set RANGISHA_TEST_PG to a libpq connection string for a SUPERUSER on a disposable
server (default: local socket, port 5544). Tests create and drop the database
rangisha_api_test; never point this at a real server.
"""
from __future__ import annotations

import os
import subprocess
import uuid
from datetime import date
from pathlib import Path

import psycopg
import pytest

from rangisha_api import create_app
from rangisha_api.auth import issue_access_token
from rangisha_api.config import Config
from rangisha_api.db import Database
from rangisha_api.pii import BlindIndexer
from rangisha_api.storage import InMemoryStorage
from rangisha_api.uploads.scanner import ScannerUnavailable, ScanResult

PG_HOST = os.environ.get("RANGISHA_TEST_PG_HOST", "/var/run/postgresql")
PG_PORT = os.environ.get("RANGISHA_TEST_PG_PORT", "5544")
DB_NAME = "rangisha_api_test"
SQL_DIR = Path(__file__).resolve().parents[2] / "database"
KEY = b"test-blind-index-key-0123456789ab"
JWT_SECRET = "test-jwt-secret-0123456789abcdefghijklmnop"

# Fixed, obviously fictional ids
FINDER = uuid.UUID("bbbbbbbb-0000-0000-0000-000000000001")
OWNER = uuid.UUID("aaaaaaaa-0000-0000-0000-000000000001")
OTHER = uuid.UUID("cccccccc-0000-0000-0000-000000000001")
REVIEWER1 = uuid.UUID("dddddddd-0000-0000-0000-000000000001")
REVIEWER2 = uuid.UUID("dddddddd-0000-0000-0000-000000000002")
AGENT = uuid.UUID("eeeeeeee-0000-0000-0000-000000000001")
AGENT_CP2 = uuid.UUID("eeeeeeee-0000-0000-0000-000000000002")
SUPER = uuid.UUID("ffffffff-0000-0000-0000-000000000001")
CP1 = uuid.UUID("c0000000-0000-0000-0000-000000000001")
CP2 = uuid.UUID("c0000000-0000-0000-0000-000000000002")

ix = BlindIndexer(KEY)


def _dsn(user: str, db: str = DB_NAME) -> str:
    return f"host={PG_HOST} port={PG_PORT} user={user} dbname={db}"


def _pg_available() -> bool:
    try:
        psycopg.connect(_dsn("postgres", "postgres"), connect_timeout=2).close()
        return True
    except psycopg.Error:
        return False


requires_pg = pytest.mark.skipif(not _pg_available(), reason="no test PostgreSQL server")


def _psql(user: str, *args: str) -> None:
    env = os.environ | {"PGHOST": PG_HOST, "PGPORT": PG_PORT}
    subprocess.run(["psql", "-v", "ON_ERROR_STOP=1", "-q", "-X", "-U", user, *args],
                   check=True, env=env, capture_output=True)


@pytest.fixture(scope="session")
def database():
    """Fresh schema built from database/00..04, plus fictional reference data."""
    _psql("postgres", "-d", "postgres", "-c", f"DROP DATABASE IF EXISTS {DB_NAME}", "-c", f"CREATE DATABASE {DB_NAME}")
    _psql("postgres", "-d", DB_NAME, "-f", str(SQL_DIR / "00_roles.sql"))
    for f in ("01_schema.sql", "02_seed.sql", "03_security.sql", "04_images_and_matching.sql"):
        _psql("rangisha_owner", "-d", DB_NAME, "-f", str(SQL_DIR / f))

    with psycopg.connect(_dsn("postgres"), autocommit=True) as c:
        c.execute("SET search_path = rangisha")
        c.execute("""INSERT INTO sectors (id, district_id, name) VALUES (1101, 11, 'Nyarugenge'), (1201, 12, 'Remera')""")
        c.execute("""INSERT INTO collection_points (id, code, name, point_type, district_id, sector_id) VALUES
                     (%s, 'RNP-NYARUGENGE', 'Nyarugenge Police Station', 'POLICE_STATION', 11, 1101),
                     (%s, 'SEC-REMERA', 'Remera Sector Office', 'SECTOR_OFFICE', 12, 1201)""", (CP1, CP2))
        for uid, op in [(OWNER, "MTN"), (FINDER, "AIRTEL"), (OTHER, "MTN"), (REVIEWER1, "MTN"),
                        (REVIEWER2, "AIRTEL"), (AGENT, "MTN"), (AGENT_CP2, "MTN"), (SUPER, "MTN")]:
            c.execute("""INSERT INTO users (id, phone_hmac, phone_enc, phone_masked, mobile_operator, full_name_enc,
                                            privacy_notice_version, privacy_consent_at, phone_verified_at)
                         VALUES (%s, %s, '\\x00', '+250 78* *** *00', %s, '\\x00', '2026-12', now(), now())""",
                      (uid, ix._hmac("phone", str(uid)), op))
        for uid, staff, role, cp in [(SUPER, "RGS-001", "SUPER_ADMIN", None), (REVIEWER1, "RGS-010", "VERIFIER", None),
                                     (REVIEWER2, "RGS-011", "VERIFIER", None), (AGENT, "RNP-123", "COLLECTION_AGENT", CP1),
                                     (AGENT_CP2, "SEC-077", "COLLECTION_AGENT", CP2)]:
            c.execute("""INSERT INTO admins (user_id, staff_number, role_id, collection_point_id, password_hash,
                                             totp_secret_enc, mfa_enrolled_at, status)
                         SELECT %s, %s, id, %s, '$argon2id$v=19$m=65536,t=3,p=4$x$y', '\\x00', now(), 'ACTIVE'
                         FROM roles WHERE code = %s""", (uid, staff, cp, role))
    yield
    # Left in place for inspection after a failed run; recreated next time.


class FakeScanner:
    def __init__(self):
        self.mode = "clean"
        self.scanned = 0

    def scan(self, data: bytes) -> ScanResult:
        self.scanned += 1
        if self.mode == "down":
            raise ScannerUnavailable("down")
        if self.mode == "infected" or b"EICAR" in data:
            return ScanResult(clean=False, signature="Eicar-Test-Signature")
        return ScanResult(clean=True)


@pytest.fixture(scope="session")
def db(database):
    d = Database(_dsn("rangisha_app"), _dsn("rangisha_worker"), max_size=4)
    yield d
    d.close()


@pytest.fixture
def services(db):
    storage, scanner = InMemoryStorage(), FakeScanner()
    config = Config(env="test", jwt_secret=JWT_SECRET, blind_index_key=KEY, signed_url_ttl_seconds=60)
    app = create_app(config, db=db, storage=storage, scanner=scanner)
    app.testing = True
    return app, storage, scanner


@pytest.fixture
def app(services):
    return services[0]


@pytest.fixture
def client(app):
    return app.test_client()


def token(user_id: uuid.UUID, kind: str = "admin") -> dict:
    t = issue_access_token(user_id, kind, secret=JWT_SECRET, issuer="https://api.rangisha.rw", audience="rangisha-api")
    return {"Authorization": f"Bearer {t}"}


def superuser():
    c = psycopg.connect(_dsn("postgres"), autocommit=True)
    c.execute("SET search_path = rangisha")
    return c


def create_found(*, finder=FINDER, name="Marie Claire Uwase", number="1199080012345678", dob=date(1990, 5, 1),
                 found_on=date(2026, 3, 4), cp=CP1, district=11, sector=1101, publish=False) -> uuid.UUID:
    fid = uuid.uuid4()
    with superuser() as c:
        c.execute("""INSERT INTO found_documents (id, finder_user_id, document_type_id, doc_number_hmac, doc_number_enc,
                         doc_number_last4, holder_name_enc, holder_name_tokens, holder_name_phonetic, holder_dob_hmac,
                         holder_dob_enc, found_on, district_id, sector_id, collection_point_id)
                     SELECT %s, %s, id, %s, '\\x01', %s, '\\x01', %s, %s, %s, '\\x01', %s, %s, %s, %s
                     FROM document_types WHERE code = 'NATIONAL_ID'""",
                  (fid, finder, ix.document_number("NATIONAL_ID", number), number[-4:],
                   ix.name_tokens(name), ix.name_spelling_tokens(name), ix.date_of_birth(dob),
                   found_on, district, sector, cp))
        if publish:
            c.execute("UPDATE found_documents SET status = 'UNDER_REVIEW' WHERE id = %s", (fid,))
            c.execute("""UPDATE found_documents SET status = 'AVAILABLE', reviewed_by_admin_id = %s, reviewed_at = now(),
                                available_until = now() + interval '90 days' WHERE id = %s""", (REVIEWER1, fid))
    return fid


def create_lost(*, owner=OWNER, name="Uwase Marie Claire", number: str | None = "1199080012345678",
                dob: date | None = date(1990, 5, 1), lost_from=date(2026, 3, 1), lost_to=date(2026, 3, 3),
                district=11, sector=1101) -> uuid.UUID:
    lid = uuid.uuid4()
    with superuser() as c:
        c.execute("""INSERT INTO lost_documents (id, owner_user_id, document_type_id, doc_number_hmac, doc_number_enc,
                         doc_number_last4, holder_name_enc, holder_name_tokens, holder_name_phonetic, holder_dob_hmac,
                         holder_dob_enc, lost_from, lost_to, district_id, sector_id)
                     SELECT %s, %s, id, %s, %s, %s, '\\x01', %s, %s, %s, %s, %s, %s, %s, %s
                     FROM document_types WHERE code = 'NATIONAL_ID'""",
                  (lid, owner, ix.document_number("NATIONAL_ID", number) if number else None,
                   b"\x01" if number else None, number[-4:] if number else None,
                   ix.name_tokens(name), ix.name_spelling_tokens(name),
                   ix.date_of_birth(dob) if dob else None, b"\x01" if dob else None,
                   lost_from, lost_to, district, sector))
    return lid
