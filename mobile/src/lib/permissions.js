import * as TrackingTransparency from "expo-tracking-transparency";
import { requestNotificationPermission } from "./notifications.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The standard first-launch permission prompts, shown as soon as the
// "Welcome to MyHouse OS" screen appears: notifications first, so that prompt
// is the first thing on top of the welcome, then App Tracking Transparency.
// iOS won't show a second system prompt until the first is dismissed, hence
// one after the other. Each is best-effort; a denial or a platform where one
// doesn't apply (ATT on Android resolves "granted" with no prompt) just means
// the next one still runs.
export async function requestOnboardingPermissions() {
  try {
    await requestNotificationPermission();
  } catch {
    // Ignore — notification permission is non-essential to the app working.
  }
  // iOS needs a beat to finish dismissing the first alert and return the app
  // to active before it will reliably present a second native permission
  // dialog — firing the ATT request immediately after the notification
  // prompt resolves can otherwise have iOS silently skip showing it.
  await wait(750);
  try {
    await TrackingTransparency.requestTrackingPermissionsAsync();
  } catch {
    // Ignore — tracking permission is non-essential to the app working.
  }
}
