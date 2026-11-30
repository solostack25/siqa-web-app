// Can someone give to this Seed right now? Decided up front, so a Seed card or
// page can say "Donations open soon" instead of sending people to the donate
// screen only to find out at the bottom. Same rules as app/donate.tsx (and the
// server, which enforces them too).

import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export type GivingState =
  /** Donate works: Stripe is on for this org, or the org uses its own link. */
  | 'open'
  /** The org is set up for card gifts, but Siqa's card donations aren't live yet. */
  | 'soon'
  /** Not possible on Siqa: 501(c)(3) not confirmed, or no payment set up. */
  | 'closed';

export type GivingOrg = {
  tax_exempt_status?: string | null;
  stripe_onboarded?: boolean | null;
  payment_method_type?: string | null;
  payment_method_url?: string | null;
  payment_method_label?: string | null;
} | null | undefined;

export function givingState(org: GivingOrg, stripeDonationsOn: boolean | null): GivingState | null {
  if (!org) return null;
  if (org.tax_exempt_status !== 'verified') return 'closed';
  const altPay = !!org.payment_method_url && org.payment_method_type !== 'stripe';
  if (altPay) return 'open';
  if (!org.stripe_onboarded) return 'closed';
  if (stripeDonationsOn === null) return null;
  return stripeDonationsOn ? 'open' : 'soon';
}

/** Button label when giving goes through the org's own link (Zeffy, PayPal...). */
export function externalGivingLabel(org: GivingOrg): string | null {
  if (!org?.payment_method_url || org.payment_method_type === 'stripe') return null;
  const name = (org.payment_method_label || '').trim()
    || (org.payment_method_type ? org.payment_method_type.charAt(0).toUpperCase() + org.payment_method_type.slice(1) : '');
  return name ? `Donate with ${name}` : null;
}

export const GIVING_MESSAGE: Record<Exclude<GivingState, 'open'>, string> = {
  soon: "Donations open soon. We're finishing setup with our payment partner.",
  closed: "This organization can't take donations on Siqa yet.",
};

// One lookup per app session.
let stripeOnCache: boolean | null = null;
let stripeOnPending: Promise<boolean> | null = null;
export function fetchStripeDonationsOn(): Promise<boolean> {
  if (stripeOnCache !== null) return Promise.resolve(stripeOnCache);
  if (!stripeOnPending) {
    stripeOnPending = Promise.resolve(
      supabase.from('platform_settings').select('value').eq('key', 'stripe_donations_enabled').maybeSingle(),
    ).then(({ data }) => (stripeOnCache = data?.value === true))
      .catch(() => false)
      .finally(() => { stripeOnPending = null; });
  }
  return stripeOnPending;
}

export function useStripeDonationsOn(): boolean | null {
  const [on, setOn] = useState<boolean | null>(stripeOnCache);
  useEffect(() => { let live = true; fetchStripeDonationsOn().then((v) => live && setOn(v)); return () => { live = false; }; }, []);
  return on;
}

// Marketplace checkout switch (platform_settings.marketplace_checkout_enabled).
let checkoutCache: boolean | null = null;
export function useCheckoutOn(): boolean | null {
  const [on, setOn] = useState<boolean | null>(checkoutCache);
  useEffect(() => {
    if (checkoutCache !== null) return;
    let live = true;
    Promise.resolve(supabase.from('platform_settings').select('value').eq('key', 'marketplace_checkout_enabled').maybeSingle())
      .then(({ data }) => { checkoutCache = data?.value === true; if (live) setOn(checkoutCache); })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  return on;
}
