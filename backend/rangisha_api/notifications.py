"""Owner notifications. The SMS module (MTN/Airtel adapters) plugs in here.

Messages never contain document details: only "a document that may be yours
was found, open Rangisha". The owner then proves ownership in the app.
"""
from __future__ import annotations

import logging
import uuid
from typing import Protocol

log = logging.getLogger(__name__)


class Notifier(Protocol):
    def possible_match_confirmed(self, lost_document_id: uuid.UUID) -> None: ...


class OutboxLogNotifier:
    """Placeholder until the SMS module exists: logs the event (an id only).

    owner_notified_at is set by the SMS worker after delivery, not here.
    """

    def possible_match_confirmed(self, lost_document_id: uuid.UUID) -> None:
        log.info("Owner notification queued for lost report %s", lost_document_id)
