import AsyncStorage from "@react-native-async-storage/async-storage";

// The email someone just signed up with, kept on the device until they're
// actually signed in. Signing up only sends a confirmation email - the person
// then leaves the app to open it, and often comes back to a sign-in screen
// that no longer remembers who they are. This lets that screen fill the email
// back in. Every call is best-effort: storage failing must never get in the
// way of signing in.
const KEY = "pending_signup_email";

export function rememberSignupEmail(email) {
  return AsyncStorage.setItem(KEY, email).catch(() => {});
}

export function readSignupEmail() {
  return AsyncStorage.getItem(KEY).catch(() => null);
}

export function clearSignupEmail() {
  return AsyncStorage.removeItem(KEY).catch(() => {});
}
