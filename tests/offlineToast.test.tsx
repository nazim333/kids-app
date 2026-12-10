import { act, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OFFLINE_TOAST_MS, notifyOfflineReady, offlineReadyToast } from '../src/logic/offlineReady';
import { OfflineToast } from '../src/ui/OfflineToast';

beforeEach(() => {
  vi.useFakeTimers();
  offlineReadyToast.value = false;
});
afterEach(() => {
  vi.useRealTimers();
});

describe('offline ready toast', () => {
  it('shows nothing until the app is ready for offline use', () => {
    const { container } = render(<OfflineToast />);
    expect(container.querySelector('[data-offline-toast]')).toBeNull();
  });

  it('shows the message when ready, then goes away by itself', () => {
    const { container } = render(<OfflineToast />);
    act(() => notifyOfflineReady());
    expect(container.querySelector('[data-offline-toast]')?.textContent).toBe('Ready to use offline');
    act(() => {
      vi.advanceTimersByTime(OFFLINE_TOAST_MS + 1);
    });
    expect(container.querySelector('[data-offline-toast]')).toBeNull();
  });
});