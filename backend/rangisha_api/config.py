"""Configuration from environment variables. Production refuses to start with missing secrets."""
from __future__ import annotations

import base64
import os
from dataclasses import dataclass, field

MIB = 1024 * 1024


class ConfigError(RuntimeError):
    pass


def _env(name: str, default: str | None = None) -> str | None:
    value = os.environ.get(name)
    return value if value not in (None, "") else default


@dataclass
class Config:
    env: str = "development"
    database_url_app: str | None = None
    database_url_worker: str | None = None

    supabase_url: str | None = None
    supabase_service_role_key: str | None = field(default=None, repr=False)
    bucket_quarantine: str = "rangisha-quarantine"
    bucket_documents: str = "rangisha-documents"
    signed_url_ttl_seconds: int = 60

    jwt_secret: str | None = field(default=None, repr=False)
    jwt_issuer: str = "https://api.rangisha.rw"
    jwt_audience: str = "rangisha-api"

    blind_index_key: bytes | None = field(default=None, repr=False)

    clamd_host: str | None = None
    clamd_port: int = 3310

    # Upload limits
    max_image_bytes: int = 8 * MIB
    max_request_bytes: int = 9 * MIB           # one image per request, plus form fields
    uploads_per_user_per_hour: int = 20
    image_views_per_staff_per_hour: int = 120

    @classmethod
    def from_env(cls) -> "Config":
        key_b64 = _env("BLIND_INDEX_KEY")
        cfg = cls(
            env=_env("RANGISHA_ENV", "development"),
            database_url_app=_env("DATABASE_URL_APP"),
            database_url_worker=_env("DATABASE_URL_WORKER"),
            supabase_url=_env("SUPABASE_URL"),
            supabase_service_role_key=_env("SUPABASE_SERVICE_ROLE_KEY"),
            bucket_quarantine=_env("STORAGE_BUCKET_QUARANTINE", "rangisha-quarantine"),
            bucket_documents=_env("STORAGE_BUCKET_DOCUMENTS", "rangisha-documents"),
            signed_url_ttl_seconds=int(_env("SIGNED_URL_TTL_SECONDS", "60")),
            jwt_secret=_env("JWT_SECRET"),
            jwt_issuer=_env("JWT_ISSUER", "https://api.rangisha.rw"),
            jwt_audience=_env("JWT_AUDIENCE", "rangisha-api"),
            blind_index_key=base64.b64decode(key_b64) if key_b64 else None,
            clamd_host=_env("CLAMD_HOST"),
            clamd_port=int(_env("CLAMD_PORT", "3310")),
        )
        cfg.validate()
        return cfg

    @property
    def is_production(self) -> bool:
        return self.env == "production"

    def validate(self) -> None:
        if not 10 <= self.signed_url_ttl_seconds <= 300:
            raise ConfigError("SIGNED_URL_TTL_SECONDS must be between 10 and 300")
        if self.blind_index_key is not None and len(self.blind_index_key) < 32:
            raise ConfigError("BLIND_INDEX_KEY must be at least 32 bytes")
        if self.jwt_secret is not None and len(self.jwt_secret) < 32:
            raise ConfigError("JWT_SECRET must be at least 32 characters")
        if self.is_production:
            missing = [name for name, value in {
                "DATABASE_URL_APP": self.database_url_app,
                "DATABASE_URL_WORKER": self.database_url_worker,
                "SUPABASE_URL": self.supabase_url,
                "SUPABASE_SERVICE_ROLE_KEY": self.supabase_service_role_key,
                "JWT_SECRET": self.jwt_secret,
                "BLIND_INDEX_KEY": self.blind_index_key,
                "CLAMD_HOST": self.clamd_host,
            }.items() if not value]
            if missing:
                raise ConfigError(f"Missing required settings: {', '.join(missing)}")
            if not (self.supabase_url or "").startswith("https://"):
                raise ConfigError("SUPABASE_URL must use https in production")
