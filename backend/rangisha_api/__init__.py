"""Rangisha API (Flask)."""
from __future__ import annotations

import uuid
from dataclasses import dataclass

from flask import Flask, request
from werkzeug.middleware.proxy_fix import ProxyFix

from .config import Config
from .db import Database
from .errors import register_error_handlers
from .notifications import Notifier, OutboxLogNotifier
from .storage import Storage, SupabaseStorage
from .uploads.scanner import ClamdScanner, Scanner
from .uploads.service import UploadContext


@dataclass
class Services:
    config: Config
    db: Database
    storage: Storage
    scanner: Scanner
    notifier: Notifier

    @property
    def upload_context(self) -> UploadContext:
        c = self.config
        return UploadContext(db=self.db, storage=self.storage, scanner=self.scanner,
                             bucket_quarantine=c.bucket_quarantine, bucket_documents=c.bucket_documents,
                             max_image_bytes=c.max_image_bytes, uploads_per_user_per_hour=c.uploads_per_user_per_hour)


def create_app(config: Config | None = None, *, db: Database | None = None, storage: Storage | None = None,
               scanner: Scanner | None = None, notifier: Notifier | None = None) -> Flask:
    config = config or Config.from_env()
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = config.max_request_bytes     # bigger bodies are refused with 413
    app.config["MAX_FORM_MEMORY_SIZE"] = 64 * 1024
    app.config["MAX_FORM_PARTS"] = 10
    app.json.sort_keys = False
    # Exactly one trusted reverse proxy (nginx) in front of the app.
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1)  # type: ignore[method-assign]

    if db is None:
        db = Database(config.database_url_app or "", config.database_url_worker or "")
    if storage is None:
        storage = SupabaseStorage(config.supabase_url or "", config.supabase_service_role_key or "")
    if scanner is None:
        scanner = ClamdScanner(config.clamd_host or "localhost", config.clamd_port)
    app.extensions["rangisha"] = Services(config=config, db=db, storage=storage, scanner=scanner,
                                          notifier=notifier or OutboxLogNotifier())

    @app.before_request
    def _request_id():
        request.environ["rangisha.request_id"] = str(uuid.uuid4())

    @app.after_request
    def _security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers["X-Request-Id"] = request.environ.get("rangisha.request_id", "")
        return response

    from .routes import images, matches
    app.register_blueprint(images.bp)
    app.register_blueprint(matches.bp)
    register_error_handlers(app)

    from . import cli
    cli.register(app)
    return app
