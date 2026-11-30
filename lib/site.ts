import { Platform } from 'react-native';

// One codebase, two websites:
//   siqa.us / www.siqa.us      -> the full Siqa app (Gems, Shop, Seeds, Orgs)
//   shop.siqa.us               -> Shop only: same look and the same live
//                                 data, but no videos and no nonprofit
//                                 features (Seeds, Orgs, donations).
// The native app is always the full app.
// Old addresses (gems./marketplace.thesiqaapp.com) redirect to these in
// vercel.json; marketplace.* is still recognized here just in case.
//
// For testing on a Vercel preview URL, add ?site=marketplace once; it is
// remembered for that browser tab (?site=full switches back).

export type SiteMode = 'full' | 'marketplace' | 'dashboard';

function detect(): SiteMode {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.location) return 'full';
  const host = window.location.hostname.toLowerCase();
  if (host.startsWith('shop.') || host.startsWith('marketplace.')) return 'marketplace';
  if (host.startsWith('dashboard.')) return 'dashboard';
  try {
    const param = new URLSearchParams(window.location.search).get('site');
    if (param === 'marketplace' || param === 'full' || param === 'dashboard') {
      window.sessionStorage.setItem('siqa_site', param);
      return param;
    }
    const saved = window.sessionStorage.getItem('siqa_site');
    if (saved === 'marketplace') return 'marketplace';
    if (saved === 'dashboard') return 'dashboard';
  } catch {
    // sessionStorage can throw in private modes; fall through.
  }
  return 'full';
}

export const SITE_MODE: SiteMode = detect();
export const IS_MARKETPLACE_SITE = SITE_MODE === 'marketplace';
// dashboard.siqa.us: the "run something on Siqa" side (store, Studio, organization, masjid, admin).
export const IS_DASHBOARD_SITE = SITE_MODE === 'dashboard';

/** Where the dashboard lives. On siqa.us web this is the separate site; in the phone app it's in-app. */
export const DASHBOARD_ORIGIN = 'https://dashboard.siqa.us';

/** Routes that make sense on dashboard.siqa.us; anything else goes to the dashboard home. */
const DASHBOARD_PATHS = [
  '/manage', '/manage-handoff', '/sign-in', '/sign-up', '/login', '/forgot-password', '/reset-password',
  '/seller-dashboard', '/listing-create', '/studio', '/create', '/gem-upload', '/go-live', '/watermark', '/seed-create',
  '/admin', '/chai-admin', '/masjid-admin', '/org-register', '/apply-speaker', '/sell', '/terms', '/privacy', '/support',
];
export function isOffDashboard(pathname: string): boolean {
  if (!IS_DASHBOARD_SITE) return false;
  if (pathname === '/' || pathname === '') return true;
  return !DASHBOARD_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/') || pathname.startsWith(p + '?'));
}

/** Where "home" is on this site. */
export const SITE_HOME = IS_MARKETPLACE_SITE ? '/marketplace' : IS_DASHBOARD_SITE ? '/manage' : '/';

// Routes that belong to Gems (videos) or the nonprofit side. On the
// Marketplace site, landing on one of these sends you to the Shop.
const BLOCKED_PREFIXES = [
  '/home', '/gems', '/watch', '/channel', '/speaker', '/browse', '/gem-upload',
  '/seeds', '/seed', '/seed-create', '/orgs', '/org-profile', '/org-register',
  '/donate', '/donate-success', '/dashboard', '/prayer', '/salah-tracker', '/qibla', '/travel',
];

/** True when this path shouldn't be reachable on the current site. */
export function isBlockedOnSite(pathname: string): boolean {
  if (!IS_MARKETPLACE_SITE) return false;
  if (pathname === '/' || pathname === '') return true;
  return BLOCKED_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/') || pathname.startsWith(p + '?'));
}

/**
 * The public address to put in links we hand out (share, password reset).
 * Old installs still run on gems./marketplace.thesiqaapp.com — e.g. a
 * home-screen app installed before the move — so never echo those hosts;
 * map them to siqa.us. Previews and localhost keep their own origin.
 */
export function canonicalOrigin(): string {
  const fallback = IS_MARKETPLACE_SITE ? 'https://shop.siqa.us' : 'https://www.siqa.us';
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.location) return 'https://www.siqa.us';
  const host = window.location.hostname.toLowerCase();
  if (host === 'siqa.us' || host.endsWith('.siqa.us')) return window.location.origin;
  if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.vercel.app')) return window.location.origin;
  return fallback;
}
