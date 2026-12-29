import { afterEach, describe, expect, it, vi } from 'vitest';

const permissions = vi.hoisted(() => ({ contains: vi.fn(() => Promise.resolve(false)), request: vi.fn(() => Promise.resolve(true)) }));
vi.mock('wxt/browser', () => ({ browser: { permissions } }));

import { withoutPort } from '../../src/core/origins';
import { requestAccess } from '../../src/entrypoints/editor/hostAccess';

afterEach(() => {
  vi.unstubAllEnvs();
  permissions.request.mockClear();
});

describe('site patterns for dev servers (Firefox patterns with a port never match)', () => {
  it('withoutPort drops only the port', () => {
    expect(withoutPort('http://localhost:3000/*')).toBe('http://localhost/*');
    expect(withoutPort('http://[::1]:3000/*')).toBe('http://[::1]/*');
    expect(withoutPort('https://a.com/*')).toBe('https://a.com/*');
  });

  it('asks Firefox for the host, Chrome for the exact port', async () => {
    const need = { origins: ['http://localhost:3000/*', 'http://localhost:4000/*'], anySite: false };
    vi.stubEnv('BROWSER', 'firefox');
    await requestAccess(need);
    expect(permissions.request).toHaveBeenLastCalledWith({ origins: ['http://localhost/*'] });
    vi.stubEnv('BROWSER', 'chrome');
    await requestAccess(need);
    expect(permissions.request).toHaveBeenLastCalledWith({ origins: need.origins });
  });
});
