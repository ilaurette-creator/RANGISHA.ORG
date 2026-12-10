import { useEffect, useState } from 'react';
import { foundApi } from '@/api/endpoints';
import type { ImageMeta, ImageViewGrant, RevealReason } from '@/api/types';
import { ApiError } from '@/api/client';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ReasonDialog } from './ReasonDialog';

/**
 * Shows document images only on explicit request, only to staff with
 * image:view_original, and only for 60 seconds:
 * - the API returns a short-lived signed URL and logs the view;
 * - the viewer's staff number + time is burned into the image server-side and
 *   overlaid again here, so a screenshot identifies who leaked it;
 * - the URL is held in component state only and dropped on expiry or unmount.
 */
export function SecureImageViewer({ images, canView, defaultReason = 'VERIFY_SUBMISSION' }: {
  images: ImageMeta[];
  canView: boolean;
  defaultReason?: RevealReason;
}) {
  const [selected, setSelected] = useState(0);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [grant, setGrant] = useState<ImageViewGrant | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const image = images[selected];

  useEffect(() => {
    if (!grant) return;
    const tick = () => {
      const left = Math.ceil((new Date(grant.expiresAt).getTime() - Date.now()) / 1000);
      if (left <= 0) setGrant(null);
      else setSecondsLeft(left);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [grant]);

  useEffect(() => { setGrant(null); }, [selected]);

  if (images.length === 0) {
    return <div className="secure-image secure-image--empty"><Icon name="image" size={28} /><p>No images (purged or not provided)</p></div>;
  }

  const open = async (reason: RevealReason) => {
    if (!image) return;
    setBusy(true);
    setError(null);
    try {
      setGrant(await foundApi.viewImage(image.id, reason));
      setAsking(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not open the image.');
      setAsking(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="secure-image-viewer">
      {images.length > 1 && (
        <div className="segmented" role="tablist" aria-label="Image side">
          {images.map((img, i) => (
            <button key={img.id} type="button" role="tab" aria-selected={i === selected} className="segmented__btn" onClick={() => setSelected(i)}>
              {img.purpose === 'DOCUMENT_FRONT' ? 'Front' : 'Back'}
            </button>
          ))}
        </div>
      )}

      <div className="secure-image" onContextMenu={(e) => e.preventDefault()}>
        {grant ? (
          <>
            <img src={grant.url} alt={`Document ${image?.purpose === 'DOCUMENT_BACK' ? 'back' : 'front'} (confidential)`} draggable={false} />
            <div className="secure-image__watermark" aria-hidden="true">
              {Array.from({ length: 12 }, (_, i) => <span key={i}>{grant.watermark}</span>)}
            </div>
            <div className="secure-image__timer">
              <Icon name="clock" size={14} /> Hides in {secondsLeft}s
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setGrant(null)}>Hide now</button>
            </div>
          </>
        ) : (
          <div className="secure-image__placeholder">
            <Icon name="lock" size={30} />
            <p><strong>Image hidden</strong></p>
            <p className="muted">
              {image?.scanStatus !== 'CLEAN'
                ? 'Waiting for the security scan to finish.'
                : canView ? 'Opening the original is logged and expires after 60 seconds.' : 'Your role cannot open original images.'}
            </p>
            {canView && image?.scanStatus === 'CLEAN' && (
              <Button icon="eye" variant="secondary" onClick={() => setAsking(true)}>View original</Button>
            )}
          </div>
        )}
      </div>

      {image && (
        <div className="secure-image__meta">
          <Badge tone={image.scanStatus === 'CLEAN' ? 'good' : image.scanStatus === 'PENDING' ? 'neutral' : 'critical'}
            label={image.scanStatus === 'CLEAN' ? 'Malware scan clean' : image.scanStatus === 'PENDING' ? 'Scan pending' : 'Scan failed'} />
          {image.exifStripped && <Badge tone="good" label="Location data removed" />}
        </div>
      )}
      {image?.duplicateOf && (
        <Alert tone="warning" title="Possible duplicate">
          This image is identical to one in submission <strong>{image.duplicateOf}</strong>.
        </Alert>
      )}
      {error && <Alert tone="critical">{error}</Alert>}

      <ReasonDialog open={asking} title="Open original image" defaultReason={defaultReason} busy={busy}
        onCancel={() => setAsking(false)} onConfirm={(r) => void open(r)} />
    </div>
  );
}
