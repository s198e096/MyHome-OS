import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, Text, TextInput, Pressable } from "react-native";
import { ChevronDown } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PRIMARY, STATUS_COLOR } from "../lib/constants.js";
import BackButton from "../components/BackButton.js";
import { formSnapshot, formChanged } from "../lib/form-changes.js";
import CompactPhotoPicker from "../components/CompactPhotoPicker.js";
import { useLeaveGuard } from "../lib/use-leave-guard.js";

const fieldStyle = { borderWidth: 1, borderColor: "#E0E8D3" };

const COPY = {
  bug: {
    title: "Report a bug/File a complaint",
    prompt: "Describe what happened, and what you expected instead.",
    placeholder: "e.g. The app crashed when I tried to add a system...",
    sent: "Thanks — your bug report has been sent.",
  },
  feedback: {
    title: "Feedback & suggestions",
    prompt: "Tell us what you think, or what you'd like to see.",
    placeholder: "e.g. It'd be great if...",
    sent: "Thanks — your feedback has been sent.",
  },
};

// Dropdown options per form. `value` is sent to the submit-support-message
// edge function, which uses it as the GitHub issue title prefix.
const CATEGORIES = {
  bug: [
    { value: "bug", label: "Bug" },
    { value: "complaint", label: "Complaint" },
  ],
  feedback: [
    { value: "feedback", label: "Feedback" },
    { value: "suggestion", label: "Suggestion" },
  ],
};

// Shared by Report a bug and Feedback & suggestions - same form, just
// different wording and where it's filed (see SupportScreen).
export default function SupportMessageScreen({ type, onBack, onSubmit }) {
  const { title, prompt, placeholder, sent } = COPY[type];
  const options = CATEGORIES[type];
  const [category, setCategory] = useState(options[0].value);
  const [menuOpen, setMenuOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [photoUrls, setPhotoUrls] = useState([]);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [sentMessage, setSentMessage] = useState(false);
  const insets = useSafeAreaInsets();
  // Once sent, there's nothing left to lose - the dialog shouldn't fire
  // just because the typed text is still sitting in the field.
  const currentSnapshot = formSnapshot({ message, category, photoUrls });
  const [openedSnapshot] = useState(currentSnapshot);
  const { guard: guardLeave, dialog: leaveDialog } = useLeaveGuard(!sentMessage && formChanged(openedSnapshot, currentSnapshot));

  async function handleSubmit() {
    if (!message.trim()) return setError("Enter a description before sending.");
    setError("");
    setSending(true);
    try {
      await onSubmit(message.trim(), category, photoUrls);
      setSentMessage(true);
    } catch {
      setError("Couldn't send. Try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <ScrollView
        className="flex-1 bg-[#F5F8F0] px-4"
        style={{ paddingTop: insets.top + 20 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <BackButton onPress={guardLeave(onBack)} disabled={sending} className="mb-3" />

        <Text className="text-[17px] font-semibold text-stone-900 mb-1">{title}</Text>

        {sentMessage ? (
          <>
            <Text className="text-[13px] text-stone-500 mt-2 mb-4" style={{ lineHeight: 19 }}>{sent}</Text>
            <Pressable
              onPress={onBack}
              className="w-full py-3 rounded-lg items-center active:opacity-60"
              style={{ backgroundColor: PRIMARY }}
            >
              <Text className="text-white text-[13.5px] font-semibold">Done</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text className="text-[12.5px] text-stone-500 mb-3">{prompt}</Text>
            <Text className="text-[12px] text-stone-500 mb-1">Type</Text>
            <Pressable
              onPress={() => setMenuOpen((o) => !o)}
              className="w-full mb-1 px-3 py-2.5 rounded-lg flex-row items-center justify-between bg-white active:opacity-60"
              style={fieldStyle}
            >
              <Text className="text-[13.5px] text-stone-800">{options.find((o) => o.value === category).label}</Text>
              <ChevronDown size={15} color="#B8B4A8" />
            </Pressable>
            {menuOpen && (
              <View className="w-full mb-2 rounded-lg bg-white" style={fieldStyle}>
                {options.map((o, i) => (
                  <Pressable
                    key={o.value}
                    onPress={() => { setCategory(o.value); setMenuOpen(false); }}
                    className="px-3 py-2.5 active:opacity-60"
                    style={{ borderBottomWidth: i < options.length - 1 ? 1 : 0, borderBottomColor: "#E7EEDB" }}
                  >
                    <Text className="text-[13.5px] text-stone-800" style={{ fontWeight: o.value === category ? "600" : "400" }}>{o.label}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            <View className="mb-2" />
            <TextInput
              value={message}
              onChangeText={setMessage}
              placeholder={placeholder}
              placeholderTextColor="#9C978C"
              multiline
              numberOfLines={6}
              textAlignVertical="top"
              className="w-full mb-3 px-3 py-2.5 rounded-lg text-[13.5px]"
              style={[fieldStyle, { minHeight: 140 }]}
            />

            <View className="mb-3">
              <Text className="text-[11px] text-stone-500 mb-1.5">Screenshots or photos (optional)</Text>
              <CompactPhotoPicker photoUrls={photoUrls} onChange={setPhotoUrls} max={5} />
            </View>

            {!!error && <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</Text>}

            <Pressable
              onPress={handleSubmit}
              disabled={sending}
              className="w-full py-2.5 rounded-lg items-center active:opacity-60"
              style={{ backgroundColor: PRIMARY, opacity: sending ? 0.6 : undefined }}
            >
              <Text className="text-[13.5px] font-semibold text-white">{sending ? "Sending..." : "Send"}</Text>
            </Pressable>
          </>
        )}

        {leaveDialog}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
