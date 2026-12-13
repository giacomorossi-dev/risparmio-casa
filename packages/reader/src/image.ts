import sharp from 'sharp';

/** Shrinks a flyer page to fit 1024x1024 (never enlarging) as a JPEG, whatever the input format. */
export async function fitForModel(image: Uint8Array): Promise<Uint8Array> {
  return sharp(image)
    .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 70 })
    .toBuffer();
}
