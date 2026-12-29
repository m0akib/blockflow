// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  local: {} as Record<string, unknown>,
  /** True only while the click event is being dispatched, like Firefox's "user input handler" flag. */
  inClick: false,
  answer: true,
  granted: false,
  toasts: [] as string[],
  origins: [] as string[],
}));

vi.mock('wxt/browser', () => {
  const event = { addListener: () => {}, removeListener: () => {} };
  const inClick = <T,>(value: T) => (h.inClick ? Promise.resolve(value) : Promise.reject(new Error('permissions.request may only be called from a user input handler')));
  return {
    browser: {
      runtime: { id: 'blockflow@akibh-dev' },
      permissions: {
        contains: () => Promise.resolve(h.granted),
        request: (wanted: { origins?: string[] }) => {
          if (h.inClick && h.answer) h.origins.push(...(wanted.origins ?? []));
          return inClick(h.answer);
        },
        getAll: () => Promise.resolve({ origins: h.origins }),
      },
      storage: {
        local: {
          get: (key: string) => Promise.resolve(key in h.local ? { [key]: h.local[key] } : {}),
          set: (entries: Record<string, unknown>) => Promise.resolve(void Object.assign(h.local, entries)),
        },
        session: { get: () => Promise.resolve({}) },
        onChanged: event,
      },
    },
  };
});
vi.mock('../../src/entrypoints/editor/components/Dialogs', () => ({ toast: (text: string) => h.toasts.push(text) }));

const { SettingsPage } = await import('../../src/entrypoints/editor/components/SettingsPage');
const { sitePattern } = await import('../../src/entrypoints/editor/components/SiteAccessSection');
const { requestPermission } = await import('../../src/entrypoints/editor/components/PermissionNote');

let root: Root;
let host: HTMLElement;
const flush = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
const outsideControl = () => (h.local['bf:settings'] as { outsideControl?: boolean } | undefined)?.outsideControl;

beforeEach(async () => {
  h.local = {};
  Object.assign(h, { inClick: false, answer: true, granted: false });
  h.toasts.length = 0;
  h.origins.length = 0;
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () => root.render(createElement(SettingsPage)));
  await flush();
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllEnvs();
});

async function clickSwitch() {
  await act(async () => {
    h.inClick = true;
    host.querySelector<HTMLInputElement>('input[aria-label="Allow outside control"]')!.click();
    h.inClick = false;
  });
  await flush();
}

describe('SettingsPage: Allow outside control', () => {
  it('asks for nativeMessaging during the click itself (Firefox refuses after an await)', async () => {
    await clickSwitch();
    expect(h.toasts).toEqual([]);
    expect(outsideControl()).toBe(true);
  });

  it('stays off when the user declines', async () => {
    h.answer = false;
    await clickSwitch();
    expect(outsideControl()).toBeUndefined();
  });

  it('Firefox: the install command has no --extension-id', async () => {
    vi.stubEnv('BROWSER', 'firefox');
    await act(async () => root.render(createElement(SettingsPage, { key: 'firefox' })));
    expect(host.querySelector('.bf-settings-command')?.textContent).toBe('npx blockflow-bridge install --browser firefox');
    expect(host.textContent).toContain('--browser librewolf');
  });
});

describe('SettingsPage: Site access', () => {
  it('allows a typed site during the click', async () => {
    const input = host.querySelector<HTMLInputElement>('input[aria-label="Site to allow"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'localhost:5173/app');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      h.inClick = true;
      [...host.querySelectorAll('button')].find((button) => button.textContent === 'Allow site')!.click();
      h.inClick = false;
    });
    await flush();
    expect(h.origins).toEqual(['http://localhost:5173/*']);
    expect(h.toasts).toEqual([]);
  });

  it('sitePattern: http for this computer, https otherwise, null for anything else', () => {
    expect(sitePattern('127.0.0.1:5199')).toBe('http://127.0.0.1:5199/*');
    expect(sitePattern(' shop.example.com/cart ')).toBe('https://shop.example.com/*');
    expect(sitePattern('http://a.com:8080/x')).toBe('http://a.com:8080/*');
    expect(['', 'two words', 'chrome://extensions'].map(sitePattern)).toEqual([null, null, null]);
  });
});

describe('requestPermission', () => {
  it("shows the browser's own reason when the request fails", async () => {
    expect(await requestPermission('nativeMessaging')).toBe(false);
    expect(h.toasts[0]).toContain('user input handler');
  });

  it('is true when the permission is granted already, even if the request is refused', async () => {
    h.granted = true;
    expect(await requestPermission('nativeMessaging')).toBe(true);
    expect(h.toasts).toEqual([]);
  });
});
