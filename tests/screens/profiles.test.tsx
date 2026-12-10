import { cleanup, fireEvent, render, screen as rtl, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { go, screen } from '../../src/app';
import type { Profile } from '../../src/data/types';

const store = vi.hoisted(() => ({
  profiles: [] as unknown[],
  puts: [] as { store: string; value: any }[],
  existing: undefined as unknown,
  failAll: false,
  failGet: false,
  failPut: false,
}));
vi.mock('../../src/data/db', () => ({
  all: vi.fn(async () => { if (store.failAll) throw new Error('boom'); return store.profiles; }),
  get: vi.fn(async () => { if (store.failGet) throw new Error('boom'); return store.existing; }),
  putMany: vi.fn(async (entries: { store: string; value: unknown }[]) => {
    if (store.failPut) throw new Error('boom');
    for (const e of entries) store.puts.push(e as { store: string; value: any });
  }),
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
  afterEach(cleanup);
  beforeEach(() => {
    go({ name: 'who' });
    store.profiles = [];
    store.puts = [];
    store.existing = undefined;
    store.failAll = false;
    store.failGet = false;
    store.failPut = false;
    vi.spyOn(console, 'error').mockImplementation(() => {});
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
    fireEvent.click(container.querySelector('[data-gender="girl"]')!);
    expect(container.querySelector('[data-gender="girl"]')!.getAttribute('aria-pressed')).toBe('true');
    const file = new File(['big'], 'p.jpg', { type: 'image/jpeg' });
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
    await waitFor(() => expect(container.querySelector('img')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-save]')!);
    await waitFor(() => expect(screen.value).toEqual({ name: 'who' }));
    const p = store.puts.find((x) => x.store === 'profiles')!.value as Profile;
    expect(p.name).toBe('Lina');
    expect(p.firstLang).toBe('ar');
    expect(p.gender).toBe('girl');
    expect(p.photo?.type).toBe('image/jpeg');
    expect(p.grade).toBe(1);
    expect(store.puts.some((x) => x.store === 'settings' && x.value.profileId === p.id)).toBe(true);
    expect(store.puts.find((x) => x.store === 'island')!.value).toEqual({
      profileId: p.id, placed: [], inventory: [], stickers: [], activitiesDone: 0,
    });
  });

  it('who screen shows an error with retry (no plus) when loading fails', async () => {
    store.failAll = true;
    const { container } = render(<WhoIsPlaying />);
    await waitFor(() => expect(container.querySelector('[data-error]')).not.toBeNull());
    expect(container.querySelector('[data-add-profile]')).toBeNull();
    store.failAll = false;
    store.profiles = [mk('a', 'Lina', null)];
    fireEvent.click(container.querySelector('[data-retry]')!);
    await rtl.findByText('Lina');
  });

  it('edit mode loads the profile, saves with same id and createdAt, without rewriting settings/island', async () => {
    store.existing = mk('a', 'Lina', null);
    go({ name: 'profileEdit', profileId: 'a' });
    const { container } = render(<ProfileEdit />);
    const input = container.querySelector('input[type="text"]') as HTMLInputElement;
    await waitFor(() => expect(input.value).toBe('Lina'));
    fireEvent.input(input, { target: { value: 'Lina B' } });
    fireEvent.click(container.querySelector('[data-save]')!);
    await waitFor(() => expect(screen.value).toEqual({ name: 'who' }));
    expect(store.puts.map((x) => x.store)).toEqual(['profiles']);
    const p = store.puts[0].value as Profile;
    expect(p.id).toBe('a');
    expect(p.name).toBe('Lina B');
    expect(p.createdAt).toBe(1);
  });

  it('cancel returns to the who screen without saving', () => {
    go({ name: 'profileEdit' });
    const { container } = render(<ProfileEdit />);
    fireEvent.click(container.querySelector('[data-cancel]')!);
    expect(screen.value).toEqual({ name: 'who' });
    expect(store.puts).toEqual([]);
  });

  it('edit mode shows an error and cannot save when the profile fails to load', async () => {
    store.failGet = true;
    go({ name: 'profileEdit', profileId: 'a' });
    const { container } = render(<ProfileEdit />);
    await waitFor(() => expect(container.querySelector('[data-error]')).not.toBeNull());
    expect(container.querySelector('[data-save]')).toBeNull();
    expect(store.puts).toEqual([]);
  });

  it('a failed save shows feedback and re-enables the save button', async () => {
    store.failPut = true;
    go({ name: 'profileEdit' });
    const { container } = render(<ProfileEdit />);
    fireEvent.input(container.querySelector('input[type="text"]')!, { target: { value: 'Lina' } });
    const save = container.querySelector('[data-save]') as HTMLButtonElement;
    fireEvent.click(save);
    await waitFor(() => expect(container.querySelector('[data-message]')).not.toBeNull());
    expect(save.disabled).toBe(false);
    expect(screen.value).toEqual({ name: 'profileEdit' });
  });

  it('a photo that cannot be processed shows a message and keeps the previous photo', async () => {
    const { resizePhoto } = await import('../../src/ui/photo');
    vi.mocked(resizePhoto).mockRejectedValueOnce(new Error('bad heic'));
    go({ name: 'profileEdit' });
    const { container } = render(<ProfileEdit />);
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [new File(['x'], 'p.heic')] },
    });
    await waitFor(() => expect(container.querySelector('[data-message]')).not.toBeNull());
    expect(container.querySelector('img')).toBeNull();
  });
});
