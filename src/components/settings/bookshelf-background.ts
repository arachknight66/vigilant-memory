import { asBlob, blobToStoredBytes, type StoredBytes } from '../../db/stored-bytes';
import { useEffect, useState } from 'react';
import { db, type ShelfTextureFit } from '../../db/database';

export function useImageUrl(image?: StoredBytes) {
  const [current, setCurrent] = useState<{ image: StoredBytes; url: string }>();
  useEffect(() => {
    if (!image) return;
    const url = URL.createObjectURL(asBlob(image, ''));
    setCurrent({ image, url });
    return () => URL.revokeObjectURL(url);
  }, [image]);
  return image && current?.image === image ? current.url : undefined;
}

export async function saveBookshelfImage(userId: string, field: 'image' | 'texture', file?: File) {
  if (file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      throw new Error('Choose a JPG, PNG, or WebP image up to 10 MB.');
    }
    const image = await createImageBitmap(file).catch(() => {
      throw new Error('Inglenook couldn’t open this image. Try another one.');
    });
    image.close();
  }
  await updateBookshelfImages(userId, { [field]: file ? await blobToStoredBytes(file) : undefined });
}

export async function updateBookshelfImages(userId: string, change: {
  image?: StoredBytes;
  texture?: StoredBytes;
  textureFit?: ShelfTextureFit;
}) {
  await db.transaction('rw', db.bookshelf_backgrounds, async () => {
    const existing = await db.bookshelf_backgrounds.get(userId);
    await db.bookshelf_backgrounds.put({ ...existing, ...change, userId });
  });
}

export function shelfTextureStyle(url: string, fit: ShelfTextureFit) {
  const size = { stretch: '100% 100%', cover: 'cover', tile: 'auto 100%' }[fit];
  return {
    backgroundImage: `linear-gradient(#0000, #21140e3b), url("${url}")`,
    backgroundSize: `100% 100%, ${size}`,
    backgroundRepeat: fit === 'tile' ? 'no-repeat, repeat-x' : 'no-repeat',
    backgroundPosition: 'center',
  };
}
