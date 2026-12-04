import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";

// Opens a Stripe page (Checkout, or the billing portal) in the in-app browser
// and resolves once it has closed, with how it ended:
//   "success" / "cancel" - Stripe sent the browser back to the app (through
//                          supabase/functions/checkout-redirect, which adds
//                          `checkout=success|cancel` to the app link);
//   null                 - the person just closed the page, so nothing is known.
// When the app link opens, the in-app browser doesn't close by itself, so it is
// closed here (Android's browser tab closes on its own).
export async function openStripePage(url) {
  let outcome = null;
  const subscription = Linking.addEventListener("url", ({ url: link }) => {
    const found = /[?&]checkout=(success|cancel)\b/.exec(link || "");
    if (!found) return;
    outcome = found[1];
    try {
      Promise.resolve(WebBrowser.dismissBrowser()).catch(() => {});
    } catch {
      // not supported on this platform - the browser closes on its own there
    }
  });
  try {
    await WebBrowser.openBrowserAsync(url);
  } finally {
    subscription.remove();
  }
  return outcome;
}
