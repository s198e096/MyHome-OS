// Shared by create-checkout-session and create-portal-session: what to
// pre-fill on Stripe's own forms (Checkout, and the Billing Portal's "add a
// payment method" form) so billing details don't have to be typed from scratch.
//
// Stripe fills those forms in from the Stripe customer, so the person's name
// and phone number from their profile are put on the customer. The home
// address is deliberately not sent: the app stores it as free text ("1814
// ashborough rd se marietta ga 30067"), and a guessed street / city / ZIP split
// would be worse than a blank. Checkout instead saves whatever address the
// person enters onto the customer (`customer_update`), which then pre-fills the
// next time.

import type Stripe from "npm:stripe@17";

type ProfileDetails = { name?: string | null; phone?: string | null } | null | undefined;

// The customer fields the profile can supply. Stripe wants an international
// phone number, so one saved without a leading "+" (an older account) is left out.
export function billingDetails(profile: ProfileDetails): { name?: string; phone?: string } {
  const name = profile?.name?.trim();
  const phone = String(profile?.phone ?? "").trim();
  const digits = phone.replace(/\D/g, "");
  return {
    ...(name ? { name } : {}),
    ...(phone.startsWith("+") && digits ? { phone: `+${digits}` } : {}),
  };
}

// Fills in the name / phone an existing Stripe customer is missing. Anything
// already on the customer is left alone, since it may have been typed into
// Stripe's own forms. A failure here only costs the pre-fill, so it is logged
// and never stops the checkout or portal from opening.
export async function fillMissingBillingDetails(stripe: Stripe, customerId: string, profile: ProfileDetails) {
  try {
    const details = billingDetails(profile);
    if (!details.name && !details.phone) return;
    const customer = await stripe.customers.retrieve(customerId);
    if (customer.deleted) return;
    const missing: { name?: string; phone?: string } = {};
    if (details.name && !customer.name) missing.name = details.name;
    if (details.phone && !customer.phone) missing.phone = details.phone;
    if (Object.keys(missing).length) await stripe.customers.update(customerId, missing);
  } catch (err) {
    console.error("Couldn't pre-fill the Stripe customer's billing details:", err);
  }
}
