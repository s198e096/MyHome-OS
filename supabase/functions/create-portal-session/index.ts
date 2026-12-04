// Creates a Stripe Billing Portal session so the signed-in user can update
// their payment method, view invoices, or cancel their subscription.
// Deploy: `supabase functions deploy create-portal-session --no-verify-jwt`.
// Requires the STRIPE_SECRET_KEY secret to be set on the project.
//
// "Enforce JWT Verification" must be turned OFF for this function - see
// create-checkout-session/index.ts for why.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Stripe from "npm:stripe@17";
import { fillMissingBillingDetails } from "../_shared/billing-details.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: CORS_HEADERS });
  }

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!
    );
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const { origin } = await req.json();
    if (!origin) {
      return new Response(JSON.stringify({ error: "origin is required" }), {
        status: 400,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    const { data: profile } = await adminClient
      .from("profiles")
      .select("stripe_customer_id, name, phone")
      .eq("user_id", user.id)
      .maybeSingle();

    if (!profile?.stripe_customer_id) {
      return new Response(JSON.stringify({ error: "No billing account yet" }), {
        status: 400,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!);
    // So the portal's "add a payment method" form comes up with the name and
    // phone already filled in (see _shared/billing-details.ts).
    await fillMissingBillingDetails(stripe, profile.stripe_customer_id, profile);
    // Stripe requires return_url to be a real http(s) URL — it rejects the
    // app's own custom scheme (what `origin` actually is here, e.g.
    // myhomeos:///) outright. Send the browser to our own landing page
    // instead, which immediately bounces it back into the app via `origin`.
    const session = await stripe.billingPortal.sessions.create({
      customer: profile.stripe_customer_id,
      return_url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/checkout-redirect?status=success&appUrl=${encodeURIComponent(origin)}`,
    });

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }), {
      status: 500,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }
});
