import { useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { Home, ChevronDown } from "lucide-react-native";
import * as Linking from "expo-linking";
import { PRIMARY, STATUS_COLOR } from "../../lib/constants.js";
import { supabase } from "../../lib/supabase.js";
import { checkSignupAvailability } from "../../lib/db.js";
import { COUNTRY_CODES, findCountry, isValidPhoneNumber } from "../../lib/country-codes.js";
import { passwordIsStrong } from "../../lib/password-rules.js";
import { readSignupEmail, rememberSignupEmail } from "../../lib/pending-signup.js";
import SelectModal from "../../components/SelectModal.js";
import PasswordField from "../../components/PasswordField.js";
import PasswordRequirements from "../../components/PasswordRequirements.js";

// Sends confirmation/reset emails back into this app via its own URL scheme
// instead of Supabase's default Site URL (the old, unmaintained web app) —
// auth-context.js picks this back up and turns it into a real session.
const AUTH_REDIRECT_URL = Linking.createURL("/");

// Supabase answers a wrong password and an unknown email with the very same
// "Invalid login credentials" error (on purpose, so a sign-in form can't be
// used to find out who has an account).
function isInvalidCredentials(authError) {
  return authError?.code === "invalid_credentials" || /invalid login credentials/i.test(authError?.message || "");
}

export default function SignIn() {
  const [mode, setMode] = useState("signin"); // 'signin' | 'signup' | 'forgot'
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [countryIso2, setCountryIso2] = useState("US");
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  // True when `error` is "there's no account for this email" - that one comes
  // with a link straight to sign-up, since it's the likely next step.
  const [noAccount, setNoAccount] = useState(false);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  // Someone who just signed up leaves the app to confirm their email and can
  // come back to a fresh sign-in screen, so it starts with the email they
  // signed up with already filled in (never over something already typed).
  useEffect(() => {
    let cancelled = false;
    readSignupEmail().then((saved) => {
      if (saved && !cancelled) setEmail((current) => current || saved);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function switchMode(next) {
    setMode(next);
    setError("");
    setNoAccount(false);
    setNotice("");
  }

  // Whether an account exists for this email, or null when that can't be
  // checked right now (the caller then just carries on as it did before).
  async function accountExists(emailValue) {
    try {
      const { emailTaken } = await checkSignupAvailability(emailValue, null);
      return !!emailTaken;
    } catch {
      return null;
    }
  }

  // Combines the picked country's dial code with the digits the user typed,
  // so every signup's phone ends up in the same "+<dial><digits>" shape
  // regardless of how the user formatted it — that consistency is what lets
  // the duplicate-phone check (and any future lookup) compare numbers
  // reliably instead of guessing at formatting.
  function phoneDigits() {
    return phone.trim().replace(/\D/g, "");
  }

  function fullPhoneNumber() {
    const digits = phoneDigits();
    if (!digits) return "";
    return `${findCountry(countryIso2).dial}${digits}`;
  }

  async function handleSubmit() {
    setError("");
    setNoAccount(false);
    setNotice("");
    if (!email.trim()) return setError("Enter your email.");

    if (mode === "forgot") {
      setLoading(true);
      // Supabase sends nothing (and says nothing) for an email with no
      // account, which used to leave "Check your email" on screen for a
      // reset that was never going to arrive. If the lookup itself is
      // unavailable, fall through and send the reset as before.
      if ((await accountExists(email.trim())) === false) {
        setLoading(false);
        setNoAccount(true);
        return setError("We couldn't find an account with that email.");
      }
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: AUTH_REDIRECT_URL,
      });
      setLoading(false);
      if (resetError) return setError(resetError.message);
      return setNotice("Check your email for a password reset link.");
    }

    if (!password) return setError("Enter your password.");

    if (mode === "signup") {
      if (!firstName.trim()) return setError("Enter your first name.");
      if (!lastName.trim()) return setError("Enter your last name.");
      if (!phone.trim()) return setError("Enter your phone number.");
      if (!isValidPhoneNumber(phoneDigits(), countryIso2)) return setError("Enter a valid phone number.");
      if (!passwordIsStrong(password)) return setError("Choose a stronger password - it needs everything on the list below.");
      if (password !== confirmPassword) return setError("Passwords don't match.");
    }

    setLoading(true);

    if (mode === "signup") {
      // Checked before signUp() itself, since Supabase deliberately doesn't
      // reveal whether an email is already registered (it just succeeds
      // silently) — so without this, a duplicate would show the same "check
      // your email" notice without ever actually sending a new email.
      try {
        const { emailTaken, phoneTaken } = await checkSignupAvailability(email.trim(), fullPhoneNumber());
        if (emailTaken) {
          setLoading(false);
          return setError("This email is already associated with an account.");
        }
        if (phoneTaken) {
          setLoading(false);
          return setError("This phone number is already associated with an account.");
        }
      } catch {
        setLoading(false);
        return setError("Couldn't verify your details. Try again.");
      }
    }

    const { data: authData, error: authError } =
      mode === "signin"
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              data: { first_name: firstName.trim(), last_name: lastName.trim(), phone: fullPhoneNumber() },
              emailRedirectTo: AUTH_REDIRECT_URL,
            },
          });

    if (authError && mode === "signin" && isInvalidCredentials(authError)) {
      // Tell a wrong password apart from an email that has no account, so
      // neither looks like the other. If that can't be checked, say what's
      // known: one of the two is wrong.
      const exists = await accountExists(email.trim());
      setLoading(false);
      if (exists === false) {
        setNoAccount(true);
        return setError("No account found with this email.");
      }
      return setError(exists ? "Incorrect password. Try again, or tap Forgot password." : "Incorrect email or password.");
    }

    setLoading(false);

    if (authError) return setError(authError.message);
    if (mode === "signup") {
      // See pending-signup.js - lets sign-in start with this email filled in.
      // Not needed when signing up already signed them in (no confirmation step).
      if (!authData?.session) rememberSignupEmail(email.trim());
      setNotice("Check your email to confirm your account.");
    }
  }

  const titles = { signin: "Sign in", signup: "Create account", forgot: "Reset password" };
  const submitLabels = { signin: "Sign in", signup: "Sign up", forgot: "Send reset link" };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: "#F5F8F0" }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }} keyboardShouldPersistTaps="handled">
        <View className="px-6">
          <View className="items-center mb-7">
            <View className="rounded-2xl items-center justify-center mb-3" style={{ width: 56, height: 56, backgroundColor: PRIMARY }}>
              <Home size={26} color="white" />
            </View>
            <Text className="text-[22px] font-bold text-stone-900">MyHouse OS</Text>
            <Text className="text-[13.5px] text-stone-400 mt-1">{titles[mode]}</Text>
          </View>

          {mode === "signup" && (
            <View className="flex-row gap-2 mb-2">
              <View className="flex-1">
                <Text className="text-[11px] text-stone-500 mb-1">First name</Text>
                <TextInput
                  value={firstName}
                  onChangeText={setFirstName}
                  placeholder="First name"
                  textContentType="givenName"
                  className="w-full px-3 py-2.5 rounded-lg text-[13.5px]"
                  style={{ borderWidth: 1, borderColor: "#E0E8D3" }}
                />
              </View>
              <View className="flex-1">
                <Text className="text-[11px] text-stone-500 mb-1">Last name</Text>
                <TextInput
                  value={lastName}
                  onChangeText={setLastName}
                  placeholder="Last name"
                  textContentType="familyName"
                  className="w-full px-3 py-2.5 rounded-lg text-[13.5px]"
                  style={{ borderWidth: 1, borderColor: "#E0E8D3" }}
                />
              </View>
            </View>
          )}

          <Text className="text-[11px] text-stone-500 mb-1">Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Email"
            keyboardType="email-address"
            autoCapitalize="none"
            textContentType="emailAddress"
            className="w-full mb-2 px-3 py-2.5 rounded-lg text-[13.5px]"
            style={{ borderWidth: 1, borderColor: "#E0E8D3" }}
          />
          {mode === "signup" && (
            <>
              <Text className="text-[11px] text-stone-500 mb-1">Phone number</Text>
              <View className="flex-row gap-2 mb-2">
                <Pressable
                  onPress={() => setCountryPickerOpen(true)}
                  className="flex-row items-center gap-1 px-3 rounded-lg"
                  style={{ borderWidth: 1, borderColor: "#E0E8D3" }}
                >
                  <Text className="text-[13.5px]">
                    {findCountry(countryIso2).flag} {findCountry(countryIso2).dial}
                  </Text>
                  <ChevronDown size={14} color="#78716c" />
                </Pressable>
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="Phone number"
                  keyboardType="phone-pad"
                  textContentType="telephoneNumber"
                  className="flex-1 px-3 py-2.5 rounded-lg text-[13.5px]"
                  style={{ borderWidth: 1, borderColor: "#E0E8D3" }}
                />
              </View>
            </>
          )}
          {mode !== "forgot" && (
            <>
              <Text className="text-[11px] text-stone-500 mb-1">Password</Text>
              <PasswordField
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                textContentType={mode === "signin" ? "password" : "newPassword"}
                className={`w-full rounded-lg ${mode === "signup" ? "mb-2" : "mb-3"}`}
              />
            </>
          )}
          {mode === "signup" && (
            <>
              <PasswordRequirements password={password} />
              <Text className="text-[11px] text-stone-500 mb-1">Confirm password</Text>
              <PasswordField
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Confirm password"
                textContentType="newPassword"
                className="w-full mb-3 rounded-lg"
              />
            </>
          )}

          {mode === "signin" && (
            <Pressable onPress={() => switchMode("forgot")} className="mb-3 -mt-1">
              <Text className="text-right text-[12px]" style={{ color: PRIMARY }}>
                Forgot password?
              </Text>
            </Pressable>
          )}

          {error ? <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</Text> : null}
          {noAccount ? (
            <Pressable onPress={() => switchMode("signup")} className="mb-2 -mt-1 self-start active:opacity-60" hitSlop={8}>
              <Text className="text-[12px] font-semibold" style={{ color: PRIMARY }}>Create an account</Text>
            </Pressable>
          ) : null}
          {notice ? <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.green }}>{notice}</Text> : null}

          <Pressable
            onPress={handleSubmit}
            disabled={loading}
            className="w-full py-3 rounded-lg mb-3 items-center"
            style={{ backgroundColor: PRIMARY, opacity: loading ? 0.6 : 1 }}
          >
            <Text className="text-white text-[13.5px] font-semibold">{loading ? "Please wait..." : submitLabels[mode]}</Text>
          </Pressable>

          {mode === "forgot" ? (
            <Pressable onPress={() => switchMode("signin")}>
              <Text className="text-center text-[12.5px] text-stone-500">Back to sign in</Text>
            </Pressable>
          ) : (
            <Pressable onPress={() => switchMode(mode === "signin" ? "signup" : "signin")}>
              <Text className="text-center text-[12.5px] text-stone-500">
                {mode === "signin" ? "Need an account? Sign up" : "Have an account? Sign in"}
              </Text>
            </Pressable>
          )}
        </View>
      </ScrollView>

      <SelectModal
        visible={countryPickerOpen}
        title="Country"
        options={COUNTRY_CODES.map((c) => ({ value: c.iso2, label: `${c.flag} ${c.name} (${c.dial})` }))}
        selectedValue={countryIso2}
        onSelect={(value) => {
          setCountryIso2(value);
          setCountryPickerOpen(false);
        }}
        onClose={() => setCountryPickerOpen(false)}
      />
    </KeyboardAvoidingView>
  );
}
