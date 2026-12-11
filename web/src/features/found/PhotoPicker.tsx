import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { env } from '@/config/env';
import { useI18n } from '@/i18n/I18nProvider';

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

/** Checks a photo in the browser before upload; returns a problem code. The server checks again, properly. */
export function photoError(file: File): string | null {
  if (file.type && !ACCEPT.includes(file.type)) return 'PHOTO_TYPE';
  if (!file.type && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) return 'PHOTO_TYPE';
  if (file.size > env.maxPhotoBytes) return 'PHOTO_TOO_LARGE';
  if (file.size < 10_000) return 'PHOTO_TOO_SMALL';
  return null;
}

export function PhotoSlot({ label, file, onChange, required }: { label: string; file: File | null; onChange: (f: File | null, error: string | null) => void; required?: boolean }) {
  const { t } = useI18n();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) { setUrl(null); return; }
    const u = URL.createObjectURL(file);               // local preview only; nothing leaves the phone yet
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  if (file && url) {
    return (
      <div className="photo-slot photo-slot--filled">
        <img src={url} alt={t.photo.preview(label)} />
        <div className="photo-slot__bar">
          <span><Icon name="checkCircle" size={16} /> {label}</span>
          <button type="button" onClick={() => onChange(null, null)}>{t.photo.change}</button>
        </div>
      </div>
    );
  }
  return (
    <label className="photo-slot">
      <input type="file" accept={ACCEPT.join(',')} capture="environment"
             onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ''; if (f) onChange(photoError(f) ? null : f, photoError(f)); }} />
      <span className="choice__icon"><Icon name="camera" /></span>
      <strong>{label}{required ? '' : ` ${t.photo.optional}`}</strong>
      <span className="small muted">{t.photo.tap}</span>
    </label>
  );
}
