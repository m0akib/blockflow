import { describe, expect, it, vi } from 'vitest';

// Firefox with access to one site only: tabs.captureTab and tabs.captureVisibleTab do not exist.
vi.mock('wxt/browser', () => ({ browser: { tabs: { get: () => Promise.resolve({ id: 1, active: true, windowId: 1 }) } } }));

import { capture, captureForTrace, take } from '../../src/browser/screenshots';

describe('screenshots without access to all sites (Firefox)', () => {
  it('the Screenshot block says what to allow', async () => {
    await expect(take(1, { area: 'visible', format: 'png', runId: 'r', timeoutMs: 1000 })).rejects.toMatchObject({ code: 'permission.missing', message: expect.stringContaining('Allow all sites') });
  });

  it('step and trace pictures are skipped', async () => {
    expect(await capture(1, 'r')).toBeNull();
    expect(await captureForTrace(1, 'r', false)).toBeNull();
  });
});
