import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { fitForModel } from './image';

const blank = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#c33' } });

describe('fitForModel', () => {
  it('riduce dentro 1024×1024 e dà un JPEG', async () => {
    const out = await fitForModel(await blank(1200, 2036).png().toBuffer());
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe('jpeg');
    expect(meta.height).toBe(1024);
    expect(meta.width).toBeLessThanOrEqual(1024);
  });

  it('non ingrandisce', async () => {
    const meta = await sharp(await fitForModel(await blank(500, 800).png().toBuffer())).metadata();
    expect(meta).toMatchObject({ format: 'jpeg', width: 500, height: 800 });
  });

  it('accetta WebP', async () => {
    const out = await fitForModel(await blank(1200, 2036).webp().toBuffer());
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe('jpeg');
    expect(meta.height).toBe(1024);
  });
});
