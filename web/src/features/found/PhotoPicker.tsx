import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { env } from '@/config/env';

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

/** Checks a photo in the browser before upload. The server checks again, properly. */
export function photoError(file: File): string | null {
  if (file.type && !ACCEPT.includes(file.type)) return 'Choose a photo (JPEG, PNG, WebP or HEIC).';
  if (!file.type && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) return 'Choose a photo (JPEG, PNG, WebP or HEIC).';
  if (file.size > env.maxPhotoBytes) return 'This photo is larger than 8 MB. Try again with a smaller one.';
  if (file.size < 10_000) return 'This file is too small to be a clear photo.';
  return null;
}

export function PhotoSlot({ label, file, onChange, required }: { label: string; file: File | null; onChange: (f: File | null, error: string | null) => void; required?: boolean }) {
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
        <img src={url} alt={`${label} preview`} />
        <div className="photo-slot__bar">
          <span><Icon name="checkCircle" size={16} /> {label}</span>
          <button type="button" onClick={() => onChange(null, null)}>Change</button>
        </div>
      </div>
    );
  }
  return (
    <label className="photo-slot">
      <input type="file" accept={ACCEPT.join(',')} capture="environment"
             onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ''; if (f) onChange(photoError(f) ? null : f, photoError(f)); }} />
      <span className="choice__icon"><Icon name="camera" /></span>
      <strong>{label}{required ? '' : ' (optional)'}</strong>
      <span className="small muted">Tap to take or choose a photo</span>
    </label>
  );
}
