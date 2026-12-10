import { afterEach, describe, expect, it, vi } from 'vitest';
import { resizePhoto } from '../../src/ui/photo';

describe('resizePhoto', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns a 256x256 jpeg for a 4000x3000 input', async () => {
    const drawImage = vi.fn();
    const convertToBlob = vi.fn(async (o: { type: string }) => new Blob(['x'], { type: o.type }));
    const sizes: number[] = [];
    class FakeCanvas {
      constructor(w: number, h: number) { sizes.push(w, h); }
      getContext() { return { drawImage }; }
      convertToBlob = convertToBlob;
    }
    const bitmap = { width: 4000, height: 3000, close: vi.fn() };
    vi.stubGlobal('createImageBitmap', vi.fn(async () => bitmap));
    vi.stubGlobal('OffscreenCanvas', FakeCanvas);

    const out = await resizePhoto(new Blob(['in']));

    expect(sizes).toEqual([256, 256]);
    expect(drawImage).toHaveBeenCalledWith(bitmap, 500, 0, 3000, 3000, 0, 0, 256, 256);
    expect(convertToBlob).toHaveBeenCalledWith({ type: 'image/jpeg', quality: 0.85 });
    expect(out.type).toBe('image/jpeg');
  });
});