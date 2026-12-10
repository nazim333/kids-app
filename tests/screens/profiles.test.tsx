import { fireEvent, render, screen as rtl, waitFor } from '@testing-library/preact';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { go, screen } from '../../src/app';
import type { Profile } from '../../src/data/types';

const store = vi.hoisted(() => ({ profiles: [] as unknown[], puts: [] as { store: string; value: any }[] }));
vi.mock('../../src/data/db', () => ({
  all: vi.fn(async () => store.profiles),
  get: vi.fn(async () => undefined),
  put: vi.fn(async (s: string, value: unknown) => { store.puts.push({ store: s, value }); }),
  defaultSettings: (profileId: string) => ({ profileId, dailyLimitMin: 30 }),
}));
vi.mock('../../src/ui/photo', () => ({
  resizePhoto: vi.fn(async () => new Blob(['small'], { type: 'image/jpeg' })),
}));

import { WhoIsPlaying } from '../../src/screens/WhoIsPlaying';
import { ProfileEdit } from '../../src/screens/ProfileEdit';

const mk = (id: string, name: string, photo: Blob | null): Profile => ({
  id, name, photo, grade: 1, firstLang: 'en', createdAt: 1,
});

describe('profiles', () => {
  beforeEach(() => {
    go({ name: 'who' });
    store.profiles = [];
    store.puts = [];
    URL.createObjectURL = vi.fn(() => 'blob:fake');
    URL.revokeObjectURL = vi.fn();
  });

  it('who screen shows one card per profile with its photo and name, and a parent button', async () => {
    store.profiles = [mk('a', 'Lina', new Blob(['p'])), mk('b', 'Omar', null)];
    const { container } = render(<WhoIsPlaying />);
    await rtl.findByText('Lina');
    expect(rtl.getByText('Omar')).toBeTruthy();
    expect(container.querySelectorAll('[data-profile]').length).toBe(2);
    await waitFor(() => expect(container.querySelectorAll('img').length).toBe(1));
    expect(container.querySelector('[data-parent-button]')).not.toBeNull();
  });

  it('tapping a card goes to the island of that profile', async () => {
    store.profiles = [mk('a', 'Lina', null)];
    const { container } = render(<WhoIsPlaying />);
    await rtl.findByText('Lina');
    fireEvent.click(container.querySelector('[data-profile="a"]')!);
    expect(screen.value).toEqual({ name: 'island', profileId: 'a' });
  });

  it('with no profiles the big plus goes to profile edit', async () => {
    const { container } = render(<WhoIsPlaying />);
    await waitFor(() => expect(container.querySelector('[data-add-profile]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-add-profile]')!);
    expect(screen.value).toEqual({ name: 'profileEdit' });
  });

  it('profile edit saves name, firstLang and resized photo, then returns to who screen', async () => {
    go({ name: 'profileEdit' });
    const { container } = render(<ProfileEdit />);
    fireEvent.input(container.querySelector('input[type="text"]')!, { target: { value: 'Lina' } });
    fireEvent.change(container.querySelector('select')!, { target: { value: 'ar' } });
    const file = new File(['big'], 'p.jpg', { type: 'image/jpeg' });
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
    await waitFor(() => expect(container.querySelector('img')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-save]')!);
    await waitFor(() => expect(screen.value).toEqual({ name: 'who' }));
    const p = store.puts.find((x) => x.store === 'profiles')!.value as Profile;
    expect(p.name).toBe('Lina');
    expect(p.firstLang).toBe('ar');
    expect(p.photo?.type).toBe('image/jpeg');
    expect(p.grade).toBe(1);
    expect(store.puts.some((x) => x.store === 'settings' && x.value.profileId === p.id)).toBe(true);
    expect(store.puts.find((x) => x.store === 'island')!.value).toEqual({
      profileId: p.id, placed: [], inventory: [], stickers: [], activitiesDone: 0,
    });
  });
});