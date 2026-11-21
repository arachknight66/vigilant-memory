import { useState } from 'react';
import type { ReactNode } from 'react';
import { saveBookshelfImage } from './bookshelf-background';

export function BookshelfImageControl({ userId, field, imageUrl, children }: {
  userId: string;
  field: 'image' | 'texture';
  imageUrl?: string;
  children?: ReactNode;
}) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const isTexture = field === 'texture';
  const label = isTexture ? 'Upload slab image' : 'Upload custom background';
  const title = isTexture ? 'Shelf slab image' : 'Bookshelf background';

  async function changeImage(file?: File) {
    setError('');
    setSaving(true);
    try {
      await saveBookshelfImage(userId, field, file);
    } catch (failure) {
      setError(failure instanceof Error && failure.name === 'Error' ? failure.message : 'Couldn’t save this image on your device.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="dogear-appearance dogear-background-controls" aria-labelledby={`bookshelf-${field}-title`}>
      <h2 id={`bookshelf-${field}-title`}>{title}</h2>
      <p>{isTexture ? 'Wrap the top and front of each shelf slab with an image.' : 'Use a photo behind your shelves.'} Saved on this device.</p>
      <label className="dogear-primary-action dogear-photo-picker">
        {saving ? 'Saving…' : label}
        <input type="file" aria-label={label} accept="image/jpeg,image/png,image/webp"
          disabled={saving} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void changeImage(file);
          }} />
      </label>
      {imageUrl && <button className="dogear-text-action" type="button" disabled={saving}
        onClick={() => void changeImage()}>{isTexture ? 'Remove slab image' : 'Remove background'}</button>}
      {children}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
