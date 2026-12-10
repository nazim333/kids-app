import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { go, screen } from '../../src/app';
import { defaultSettings, get, putMany } from '../../src/data/db';
import type { IslandState } from '../../src/data/types';
import { STICKERS } from '../../src/content/stickers';
import { wipe } from '../data/helpers';

const flags = vi.hoisted(() => ({ failGet: false }));
vi.mock('../../src/data/db', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/data/db')>();
  return {
    ...real,
    get: ((...args: Parameters<typeof real.get>) =>
      flags.failGet ? Promise.reject(new Error('boom')) : real.get(...args)) as typeof real.get,
  };
});
vi.mock('../../src/audio/clips', () => ({ say: vi.fn(async () => {}), unlockAudio: vi.fn(async () => true) }));
vi.mock('../../src/audio/speech', () => ({ speak: vi.fn(async () => {}) }));

import { Island } from '../../src/screens/Island';
import { AreaPicker } from '../../src/screens/AreaPicker';

const RECT = { left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500, x: 0, y: 0, toJSON() {} } as DOMRect;

async function seed(island: Partial<IslandState>, areasOff: string[] = []) {
  const settings = defaultSettings('p');
  for (const a of areasOff) (settings.areasEnabled as Record<string, boolean>)[a] = false;
  await putMany([
    { store: 'settings', value: settings },
    { store: 'island', value: { profileId: 'p', placed: [], inventory: [], stickers: [], activitiesDone: 0, ...island } },
  ]);
}

async function renderIsland() {
  const r = render(<Island profileId="p" />);
  await waitFor(() => expect(r.container.querySelector('[data-island-box]')).not.toBeNull());
  const box = r.container.querySelector('[data-island-box]') as HTMLElement;
  box.getBoundingClientRect = () => RECT;
  return { ...r, box };
}

describe('island', () => {
  beforeEach(async () => {
    await wipe();
    go({ name: 'island', profileId: 'p' });
  });
  afterEach(cleanup);

  it('island shows placed pieces at their x,y and saves a dragged piece position', async () => {
    await seed({ placed: [{ pieceId: 'palm', x: 20, y: 30 }] });
    const { container } = await renderIsland();
    const piece = container.querySelector('[data-placed="palm"]') as HTMLElement;
    expect(piece.style.left).toBe('20%');
    expect(piece.style.top).toBe('30%');

    fireEvent.pointerDown(piece, { clientX: 200, clientY: 150, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 400, clientY: 200, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 500, clientY: 250, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 500, clientY: 250, pointerId: 1 });

    await waitFor(async () => expect((await get('island', 'p'))?.placed).toEqual([{ pieceId: 'palm', x: 50, y: 50 }]));
    expect((container.querySelector('[data-placed="palm"]') as HTMLElement).style.left).toBe('50%');
  });

  it('a piece dragged from the tray onto the island is placed and leaves the inventory', async () => {
    await seed({ inventory: ['cat', 'palm'] });
    const { container } = await renderIsland();
    fireEvent.pointerDown(container.querySelector('[data-inventory="cat"]')!, { clientX: 100, clientY: 900, pointerId: 2 });
    fireEvent.pointerMove(window, { clientX: 300, clientY: 100, pointerId: 2 });
    fireEvent.pointerUp(window, { clientX: 300, clientY: 100, pointerId: 2 });
    await waitFor(async () => {
      const s = await get('island', 'p');
      expect(s?.placed).toEqual([{ pieceId: 'cat', x: 30, y: 20 }]);
      expect(s?.inventory).toEqual(['palm']);
    });
    expect(container.querySelector('[data-placed="cat"]')).not.toBeNull();
  });

  it('a second finger neither moves nor drops the piece being dragged, nor starts its own drag', async () => {
    await seed({ placed: [{ pieceId: 'palm', x: 20, y: 30 }, { pieceId: 'cat', x: 80, y: 80 }] });
    const { container } = await renderIsland();
    const palm = container.querySelector('[data-placed="palm"]') as HTMLElement;
    fireEvent.pointerDown(palm, { clientX: 200, clientY: 150, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 400, clientY: 200, pointerId: 1 });
    // Another finger lands on the cat, moves, and lifts while the palm is still held.
    fireEvent.pointerDown(container.querySelector('[data-placed="cat"]')!, { clientX: 800, clientY: 400, pointerId: 2 });
    fireEvent.pointerMove(window, { clientX: 100, clientY: 450, pointerId: 2 });
    fireEvent.pointerUp(window, { clientX: 100, clientY: 450, pointerId: 2 });
    fireEvent.pointerCancel(window, { pointerId: 2 });
    fireEvent.pointerMove(window, { clientX: 500, clientY: 250, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 500, clientY: 250, pointerId: 1 });
    await waitFor(async () => expect((await get('island', 'p'))?.placed).toEqual([
      { pieceId: 'palm', x: 50, y: 50 }, { pieceId: 'cat', x: 80, y: 80 },
    ]));
  });

  it('shows a sign only for enabled areas, and a sign opens that area', async () => {
    await seed({}, ['quran', 'stories']);
    const { container } = await renderIsland();
    expect(container.querySelectorAll('[data-area-sign]').length).toBe(8);
    expect(container.querySelector('[data-area-sign="quran"]')).toBeNull();
    fireEvent.click(container.querySelector('[data-area-sign="math"]')!);
    expect(screen.value).toEqual({ name: 'area', profileId: 'p', areaId: 'math' });
  });

  it('the sticker book shows earned stickers in colour and the rest as outlines', async () => {
    await seed({ stickers: [STICKERS[0].id] });
    const { container } = await renderIsland();
    fireEvent.click(container.querySelector('[data-sticker-book-button]')!);
    expect(container.querySelectorAll('[data-sticker][data-earned]').length).toBe(1);
    expect(container.querySelectorAll('[data-sticker]').length).toBe(STICKERS.length);
  });

  it('shows "ask a grown-up" when the island cannot load', async () => {
    flags.failGet = true;
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { container } = render(<Island profileId="p" />);
      await waitFor(() => expect(container.querySelector('[data-error]')).not.toBeNull());
      expect(err).toHaveBeenCalled();
    } finally {
      flags.failGet = false;
      err.mockRestore();
    }
  });

  it('an area with no activities yet shows a coming soon picture', async () => {
    await seed({});
    const { container } = render(<AreaPicker profileId="p" areaId="memory" />);
    await waitFor(() => expect(container.querySelector('[data-coming-soon]')).not.toBeNull());
  });
});
