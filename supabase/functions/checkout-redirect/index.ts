// Where Stripe Checkout and the Billing Portal send the browser when they
// finish, or when the person cancels or taps "return". Stripe only accepts real
// http(s) URLs for success_url / cancel_url / return_url - it rejects the app's
// own custom scheme (myhomeos://) outright - so this function is that http(s)
// address, and it answers with an HTTP redirect straight into the app.
//
// It has to be a redirect and not a page. Supabase serves every Edge Function
// response on the default supabase.co domain as `text/plain` with a locked-down
// Content-Security-Policy (`default-src 'none'; sandbox`), so the HTML "bounce"
// page this used to return showed up as raw source and its script never ran.
//
// The redirect goes to `appUrl` (the app's deep link, built by the client) with
// `checkout=success` or `checkout=cancel` added, since the app has no other way
// to tell a finished checkout from a cancelled one.
// Deploy: `supabase functions deploy checkout-redirect --no-verify-jwt`.
// "Enforce JWT Verification" must be turned OFF for this function, same as
// create-checkout-session - the user's browser hits this with no auth header.

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Only the app's own address schemes are redirected to: myhomeos (the app),
// exp / exps (Expo Go, in development) and exp+myhomeos (a development build).
// Anything else - https:, javascript: and so on - is ignored, so this can't be
// used as an open redirect. No whitespace, which would end up in a header.
const APP_URL = /^(myhomeos|exp|exps|exp\+myhomeos):[^\s]*$/i;

Deno.serve((req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: CORS_HEADERS });
  }

  const url = new URL(req.url);
  const status = url.searchParams.get("status") === "cancel" ? "cancel" : "success";
  const appUrl = url.searchParams.get("appUrl") || "";

  const message =
    status === "success"
      ? "You're all set. You can return to MyHouse OS now."
      : "No changes were made. You can return to MyHouse OS now.";
  const headers = { ...CORS_HEADERS, "Content-Type": "text/plain; charset=utf-8" };

  if (!APP_URL.test(appUrl)) {
    return new Response(message, { status: 200, headers });
  }
  const location = `${appUrl}${appUrl.includes("?") ? "&" : "?"}checkout=${status}`;
  // The text is only seen if the phone can't open the app link.
  return new Response(message, { status: 302, headers: { ...headers, Location: location } });
});
