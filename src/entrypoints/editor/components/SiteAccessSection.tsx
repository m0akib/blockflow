import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { originPattern } from '../../../core/origins';
import { requestAccess } from '../hostAccess';
import type { HostNeed } from '../hostAccess';
import { toast } from './Dialogs';

const ALL_SITES = '<all_urls>';

/** What someone types ("localhost:5173", "shop.example.com/cart") → match pattern; null when it is not a web address. */
export function sitePattern(text: string): string | null {
  const value = text.trim();
  if (!value || /\s/.test(value)) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return originPattern(value);
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(value);
  return originPattern(`${local ? 'http' : 'https'}://${value}`);
}

/**
 * Settings → Site access: the sites BlockFlow may read and act on. The editor asks per workflow, but a program
 * using outside control (MCP server) has no click to ask with, so the sites it needs are allowed here.
 */
export function SiteAccessSection() {
  const [origins, setOrigins] = useState<string[]>([]);
  const [site, setSite] = useState('');

  useEffect(() => {
    let alive = true;
    const refresh = () =>
      void browser.permissions
        .getAll()
        .then((all) => {
          if (alive) setOrigins([...(all.origins ?? [])].sort());
        })
        .catch(() => {});
    refresh();
    browser.permissions.onAdded?.addListener(refresh);
    browser.permissions.onRemoved?.addListener(refresh);
    return () => {
      alive = false;
      browser.permissions.onAdded?.removeListener(refresh);
      browser.permissions.onRemoved?.removeListener(refresh);
    };
  }, []);

  /** Nothing may be awaited before `requestAccess`: the browser only asks during the click. */
  const allow = (need: HostNeed) => {
    void requestAccess(need).then((granted) => {
      if (granted) setSite('');
      else toast('The browser did not allow access.', 'error');
    });
  };
  const allowSite = () => {
    const pattern = sitePattern(site);
    if (pattern) allow({ origins: [pattern], anySite: false });
    else toast('Enter a web address, for example localhost:3000 or https://shop.example.com', 'error');
  };

  const all = origins.includes(ALL_SITES);
  return (
    <>
      <h3>Site access</h3>
      <p className="bf-muted">
        The sites BlockFlow may read and act on. The editor asks when a workflow needs one; programs using outside
        control cannot ask, so allow the sites they need here.
      </p>
      {origins.length === 0 && <p className="bf-muted">No sites allowed yet.</p>}
      <ul className="bf-site-access">
        {origins.map((origin) => (
          <li key={origin}>
            <code>{origin === ALL_SITES ? 'All sites' : origin.replace(/\/\*$/, '')}</code>{' '}
            <button type="button" aria-label={`Remove access to ${origin}`} onClick={() => void browser.permissions.remove({ origins: [origin] }).catch(() => toast('The browser does not allow removing this one here.', 'error'))}>
              Remove
            </button>
          </li>
        ))}
      </ul>
      {!all && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            allowSite();
          }}
        >
          <input value={site} placeholder="localhost:3000" aria-label="Site to allow" onChange={(event) => setSite(event.target.value)} />{' '}
          <button type="submit">Allow site</button>{' '}
          <button type="button" onClick={() => allow({ origins: [], anySite: true })}>
            Allow all sites
          </button>
        </form>
      )}
    </>
  );
}
