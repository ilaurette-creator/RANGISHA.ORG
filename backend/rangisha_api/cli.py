"""Background jobs, run by the scheduler (cron/systemd timer or Celery beat):

  flask --app rangisha_api matching found <found_document_id>   after a reviewer publishes
  flask --app rangisha_api matching lost <lost_document_id>     after a report is created/renewed
  flask --app rangisha_api matching nightly                     every night
  flask --app rangisha_api images promote-pending               every few minutes
"""
from __future__ import annotations

import uuid

import click
from flask import Flask, current_app

from .matching import service as matching
from .uploads import service as uploads


def register(app: Flask) -> None:
    @app.cli.group("matching")
    def matching_group():
        """Generate candidate matches for human review."""

    @matching_group.command("found")
    @click.argument("found_id", type=click.UUID)
    def match_found(found_id: uuid.UUID):
        n = matching.for_found_document(current_app.extensions["rangisha"].db, found_id)
        click.echo(f"{n} candidate(s) created")

    @matching_group.command("lost")
    @click.argument("lost_id", type=click.UUID)
    def match_lost(lost_id: uuid.UUID):
        n = matching.for_lost_report(current_app.extensions["rangisha"].db, lost_id)
        click.echo(f"{n} candidate(s) created")

    @matching_group.command("nightly")
    def match_nightly():
        n = matching.nightly(current_app.extensions["rangisha"].db)
        click.echo(f"{n} candidate(s) created")

    @app.cli.group("images")
    def images_group():
        """Image storage maintenance."""

    @images_group.command("promote-pending")
    def promote_pending():
        ext = current_app.extensions["rangisha"]
        n = uploads.promote_pending(ext.upload_context, ext.scanner)
        click.echo(f"{n} image(s) promoted")
