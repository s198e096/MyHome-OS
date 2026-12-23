import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, Text, TextInput, Pressable, ActivityIndicator, Modal, Image, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Send, Sparkles, Menu, SquarePen, Trash2, X, Plus } from "lucide-react-native";
import { PRIMARY, ACCENT_YELLOW, STATUS_COLOR, FREE_AI_CHAT_TOKEN_LIMIT } from "../lib/constants.js";
import { askAssistant } from "../lib/db.js";
import { useChat } from "../lib/chat-context.js";
import { useAppData } from "../lib/app-data-context.js";
import ChatMessageText from "../components/ChatMessageText.js";
import BackButton from "../components/BackButton.js";
import { usePhotoUpload } from "../lib/use-photo-upload.js";

const MAX_PHOTOS = 3;

const EXAMPLE_QUESTIONS = [
  "When should I replace my HVAC filter?",
  "What's my home's estimated value?",
  "What maintenance is coming up?",
];

// What to tell the user when the assistant can't answer. While developing
// (Expo Go), the server's own message is shown underneath so the real cause is
// visible; a shipped app only shows the friendly line.
function chatErrorText(err) {
  const base =
    err?.status === 401 ? "Your session expired. Sign out and back in, then try again."
    : err?.status === 429 ? "Too many questions at once. Give it a minute and try again."
    : err?.network ? "Couldn't reach the assistant. Check your connection and try again."
    : "Couldn't get a response. Try again.";
  return __DEV__ && (err?.detail || err?.status)
    ? `${base}\n[${err.status ?? "no status"}] ${String(err.detail || "").slice(0, 300)}`
    : base;
}

// "in about 3 hours" - when enough of the last 24 hours' usage ages out for
// the free allowance to open up again.
function resetsInText(iso) {
  if (!iso) return "tomorrow";
  const mins = Math.max(1, Math.round((new Date(iso).getTime() - Date.now()) / 60000));
  if (mins < 60) return `in about ${mins} minute${mins === 1 ? "" : "s"}`;
  const hrs = Math.round(mins / 60);
  return `in about ${hrs} hour${hrs === 1 ? "" : "s"}`;
}

// "Hi Rami, what would you like to do?" - first name only, capitalized. The
// chat sits outside the tabs (where the profile lives), so Home passes the name in.
function greetingFor(name) {
  const raw = String(Array.isArray(name) ? name[0] : name || "").trim().split(/\s+/)[0];
  const first = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "";
  return `Hi ${first || "there"}, what would you like to do?`;
}

function Bubble({ role, content, images }) {
  const isUser = role === "user";
  return (
    <View className={`mb-3 ${isUser ? "items-end" : "items-start"}`}>
      <View
        className="rounded-2xl px-3.5 py-2.5"
        style={{ maxWidth: "85%", backgroundColor: isUser ? PRIMARY : "white", borderWidth: isUser ? 0 : 1, borderColor: "#E0E8D3" }}
      >
        {!!images?.length && (
          <View className="flex-row flex-wrap gap-1.5" style={{ marginBottom: content ? 8 : 0 }}>
            {images.map((url, i) => (
              <Image key={`${url}-${i}`} source={{ uri: url }} style={{ width: 90, height: 90, borderRadius: 8 }} resizeMode="cover" />
            ))}
          </View>
        )}
        {isUser ? (
          !!content && <Text selectable className="text-[13.5px]" style={{ color: "white", lineHeight: 19 }}>
            {content}
          </Text>
        ) : (
          <ChatMessageText text={content} />
        )}
      </View>
    </View>
  );
}

// Slide-over list of saved conversations (ChatGPT-style) — a "New chat"
// button up top, each row tappable to switch, with its own delete button
// since there's no other way to clean these up.
function ConversationDrawer({ visible, conversations, activeId, onSelect, onNew, onDelete, onClose }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, flexDirection: "row" }}>
        <View className="bg-[#F5F8F0]" style={{ width: "80%", maxWidth: 320, paddingTop: insets.top + 16 }}>
          <View className="flex-row items-center justify-between px-4 mb-3">
            <Text className="text-[15px] font-semibold text-stone-900">Conversations</Text>
            <Pressable className="active:opacity-60" onPress={onClose} hitSlop={8}>
              <X size={18} color="#78716c" />
            </Pressable>
          </View>
          <Pressable
            onPress={onNew}
            className="flex-row items-center gap-2 mx-4 mb-3 px-3 py-2.5 rounded-lg active:opacity-60"
            style={{ backgroundColor: PRIMARY }}
          >
            <SquarePen size={15} color="white" />
            <Text className="text-[13px] font-semibold text-white">New chat</Text>
          </Pressable>
          <ScrollView className="flex-1 px-2" showsVerticalScrollIndicator={false}>
            {conversations.length === 0 && <Text className="px-2 py-3 text-[12.5px] text-stone-400">No saved conversations yet.</Text>}
            {conversations.map((c) => {
              const selected = c.id === activeId;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => onSelect(c.id)}
                  className="flex-row items-center justify-between gap-2 px-3 py-2.5 rounded-lg mb-1 active:opacity-60"
                  style={{ backgroundColor: selected ? "#E7EEDB" : "transparent" }}
                >
                  <Text
                    className="text-[13px] flex-1 min-w-0"
                    numberOfLines={1}
                    style={{ color: selected ? PRIMARY : "#44403c", fontWeight: selected ? "600" : "400" }}
                  >
                    {c.title}
                  </Text>
                  <Pressable className="active:opacity-60" onPress={() => onDelete(c.id)} hitSlop={8}>
                    <Trash2 size={14} color="#B8B4A8" />
                  </Pressable>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
        <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: "rgba(22,36,15,0.35)" }} />
      </View>
    </Modal>
  );
}

export default function AskAssistantScreen({ onBack, onUpgrade, initialInput, name, autoSend, startNew, problemId, conversationId }) {
  const insets = useSafeAreaInsets();
  const { isFreePlan, aiUsage, refreshAiUsage, refreshAssistantEditableData } = useAppData();
  // Set when the server says the free allowance is gone, in case that is newer
  // than the usage the app last loaded (e.g. questions asked on another device).
  const [serverLimitResetsAt, setServerLimitResetsAt] = useState(undefined);
  const { messages, setMessages, conversations, activeId, startNewConversation, switchConversation, deleteConversation } = useChat();
  const [input, setInput] = useState(autoSend ? "" : initialInput || "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [photoUrls, setPhotoUrls] = useState([]);
  const { uploading, error: photoError, takePhoto, choosePhoto } = usePhotoUpload((url) => setPhotoUrls((p) => [...p, url]));
  const scrollRef = useRef(null);

  function addPhoto() {
    Alert.alert("Add a photo", undefined, [
      { text: "Take Photo", onPress: takePhoto },
      { text: "Choose from Library", onPress: choosePhoto },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  // Free plan: FREE_AI_CHAT_TOKEN_LIMIT tokens per rolling 24 hours. The server
  // is what actually enforces it; this just shows how much is left and stops
  // the user typing a question that would be turned away. Shown as a
  // percentage, since a token count means little to most people.
  const tokensLeft = Math.max(0, FREE_AI_CHAT_TOKEN_LIMIT - aiUsage.chatTokensUsed);
  const percentLeft = Math.floor((100 * tokensLeft) / FREE_AI_CHAT_TOKEN_LIMIT);
  const limitResetsAt = serverLimitResetsAt !== undefined ? serverLimitResetsAt : aiUsage.chatResetsAt;
  const limitStillOn = !limitResetsAt || new Date(limitResetsAt).getTime() > Date.now();
  const chatLocked = isFreePlan && limitStillOn && (serverLimitResetsAt !== undefined || tokensLeft === 0);

  // Jump straight to the latest message when reopening a conversation that
  // already has history, instead of landing scrolled to the top.
  useEffect(() => {
    if (messages.length > 0) requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only: later message-count changes are handled by the scrolls in send()
  }, []);

  // Reached from "Report a problem": starts a fresh conversation (so the
  // report doesn't land inside whatever chat was last open) and sends the
  // pre-built message immediately, rather than just prefilling the box.
  // Reached from a reported problem on a system's page: opens the chat that
  // report started, instead of whichever one was last open.
  useEffect(() => {
    if (conversationId) {
      switchConversation(conversationId);
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: false }));
      return;
    }
    if (startNew) startNewConversation({ problemId });
    if (autoSend && initialInput) send(initialInput, { fresh: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only
  }, []);

  function handleSelectConversation(id) {
    switchConversation(id);
    setInput("");
    setError("");
    setDrawerOpen(false);
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: false }));
  }

  function handleNewConversation() {
    startNewConversation();
    setInput("");
    setError("");
    setDrawerOpen(false);
  }

  // `fresh` skips the current `messages` (used when starting a brand new
  // conversation in the same tick as startNewConversation(), since that
  // resets the active conversation via a ref synchronously but this
  // component won't re-render with the now-empty `messages` until after
  // this function already needs it).
  async function send(text, { fresh = false } = {}) {
    const question = text.trim();
    const images = fresh ? [] : photoUrls;
    if ((!question && images.length === 0) || sending || chatLocked || uploading) return;
    setError("");
    setInput("");
    setPhotoUrls([]);
    const userMessage = images.length > 0 ? { role: "user", content: question, images } : { role: "user", content: question };
    const next = fresh ? [userMessage] : [...messages, userMessage];
    setMessages(next);
    setSending(true);
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    try {
      const { reply, actionsPerformed } = await askAssistant(next);
      setMessages((m) => [...m, { role: "assistant", content: reply }]);
      if (isFreePlan) refreshAiUsage().catch(() => {});
      // The assistant changed systems/tasks/expenses/documents directly in
      // the database — pull the fresh rows into local state so the tabs show
      // it without the user having to reload the app.
      if (actionsPerformed.length > 0) refreshAssistantEditableData().catch(() => {});
    } catch (err) {
      if (err?.limitReached) {
        // Not an error as such: take the unanswered question back out of the
        // conversation and show the upgrade card in place of the input.
        setMessages(fresh ? [] : messages);
        setInput(question);
        setPhotoUrls(images);
        setServerLimitResetsAt(err.resetsAt ?? null);
        refreshAiUsage().catch(() => {});
      } else {
        setError(chatErrorText(err));
      }
    } finally {
      setSending(false);
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <View className="flex-1 bg-[#F5F8F0]" style={{ paddingTop: insets.top + 20 }}>
        <View className="flex-row items-center justify-between px-4 mb-3">
          <BackButton onPress={onBack} />
          <View className="flex-row items-center gap-1.5">
            <Sparkles size={14} color={PRIMARY} />
            <Text className="text-[13px] font-semibold" style={{ color: PRIMARY }}>Ask Anything</Text>
          </View>
          <View className="flex-row items-center gap-3" style={{ width: 60, justifyContent: "flex-end" }}>
            {/* Pointless on a chat that's already new/empty — only shown once
                there's an actual conversation to start fresh from. */}
            {messages.length > 0 && (
              <Pressable className="active:opacity-60" onPress={handleNewConversation} hitSlop={8}>
                <SquarePen size={18} color="#78716c" />
              </Pressable>
            )}
            <Pressable className="active:opacity-60" onPress={() => setDrawerOpen(true)} hitSlop={8}>
              <Menu size={18} color="#78716c" />
            </Pressable>
          </View>
        </View>

        <ConversationDrawer
          visible={drawerOpen}
          conversations={conversations}
          activeId={activeId}
          onSelect={handleSelectConversation}
          onNew={handleNewConversation}
          onDelete={deleteConversation}
          onClose={() => setDrawerOpen(false)}
        />

        <ScrollView
          ref={scrollRef}
          className="flex-1 px-4"
          contentContainerStyle={{ paddingBottom: 16 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Bubble role="assistant" content={greetingFor(name)} />

          {/* Not offered once the free questions are used up: tapping one would
              do nothing. */}
          {messages.length === 0 && !chatLocked && (
            <View className="mt-1">
              <Text className="text-[13px] text-stone-500 mb-3">
                Ask about your home&apos;s systems, upcoming maintenance, or anything else — I can see your logged data.
              </Text>
              {EXAMPLE_QUESTIONS.map((q) => (
                <Pressable
                  key={q}
                  onPress={() => send(q)}
                  className="rounded-xl px-3.5 py-2.5 mb-2 active:opacity-60"
                  style={{ backgroundColor: ACCENT_YELLOW }}
                >
                  <Text className="text-[13px] font-medium" style={{ color: PRIMARY }}>{q}</Text>
                </Pressable>
              ))}
            </View>
          )}

          {messages.map((m, i) => (
            <Bubble key={i} role={m.role} content={m.content} images={m.images} />
          ))}

          {sending && (
            <View className="items-start mb-3">
              <View className="rounded-2xl px-3.5 py-3" style={{ backgroundColor: "white", borderWidth: 1, borderColor: "#E0E8D3" }}>
                <ActivityIndicator size="small" color={PRIMARY} />
              </View>
            </View>
          )}
        </ScrollView>

        {!!error && <Text className="text-[12px] px-4 mb-2" style={{ color: STATUS_COLOR.red }}>{error}</Text>}
        {!!photoError && <Text className="text-[12px] px-4 mb-2" style={{ color: STATUS_COLOR.red }}>{photoError}</Text>}

        {chatLocked && (
          <View
            className="px-4"
            style={{ paddingTop: 12, paddingBottom: 4, borderTopWidth: 1, borderTopColor: "#E0E8D3" }}
          >
            <View className="rounded-2xl p-3.5" style={{ backgroundColor: ACCENT_YELLOW }}>
              <Text className="text-[13.5px] font-semibold mb-1" style={{ color: PRIMARY }}>
                You&apos;ve used today&apos;s free Ask Anything allowance
              </Text>
              <Text className="text-[12.5px] mb-3" style={{ color: PRIMARY, lineHeight: 18 }}>
                You can ask again {resetsInText(limitResetsAt)}, or upgrade for unlimited questions.
              </Text>
              <Pressable onPress={onUpgrade} className="self-start rounded-full px-4 py-2 active:opacity-60" style={{ backgroundColor: PRIMARY }}>
                <Text className="text-[12.5px] font-semibold text-white">See plans</Text>
              </Pressable>
            </View>
          </View>
        )}

        {isFreePlan && !chatLocked && (
          <Text className="text-[11.5px] text-stone-400 text-center mb-1.5">
            {percentLeft}% of today&apos;s free allowance left
          </Text>
        )}

        {/* Always on screen, whatever the chat history or app restart: when the
            free questions are used up it stays visible but disabled, with the
            upgrade card above it explaining why. It used to be swapped out for
            that card, which left a chat with no way to type into at all. */}
        {photoUrls.length > 0 && (
          <View className="flex-row flex-wrap gap-2 px-4" style={{ paddingTop: 8 }}>
            {photoUrls.map((url, i) => (
              <View key={`${url}-${i}`} style={{ width: 56, height: 56, borderRadius: 10, overflow: "hidden" }}>
                <Image source={{ uri: url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
                <Pressable
                  onPress={() => setPhotoUrls((p) => p.filter((_, j) => j !== i))}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Remove photo"
                  className="items-center justify-center active:opacity-70"
                  style={{ position: "absolute", top: 3, right: 3, width: 18, height: 18, borderRadius: 9, backgroundColor: "rgba(0,0,0,0.6)" }}
                >
                  <X size={11} color="white" />
                </Pressable>
              </View>
            ))}
          </View>
        )}
        <View
          className="flex-row items-center gap-2 px-4"
          style={{
            paddingTop: 8,
            paddingBottom: insets.bottom + 10,
            borderTopWidth: chatLocked ? 0 : 1,
            borderTopColor: "#E0E8D3",
          }}
        >
          <Pressable
            onPress={addPhoto}
            disabled={sending || chatLocked || uploading || photoUrls.length >= MAX_PHOTOS}
            accessibilityRole="button"
            accessibilityLabel="Attach a photo"
            className="rounded-full items-center justify-center active:opacity-60"
            style={{ width: 40, height: 40, borderWidth: 1, borderColor: "#E0E8D3", backgroundColor: "white", opacity: sending || chatLocked || photoUrls.length >= MAX_PHOTOS ? 0.5 : undefined }}
          >
            {uploading ? <ActivityIndicator size="small" color={PRIMARY} /> : <Plus size={18} color={PRIMARY} />}
          </Pressable>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={chatLocked ? "Free allowance used up for today" : "Ask anything..."}
            className="flex-1 px-3.5 py-2.5 rounded-full text-[13.5px]"
            style={{ borderWidth: 1, borderColor: "#E0E8D3", backgroundColor: chatLocked ? "#F0F0EA" : "white" }}
            returnKeyType="send"
            onSubmitEditing={() => send(input)}
            editable={!sending && !chatLocked}
          />
          <Pressable
            onPress={() => send(input)}
            disabled={sending || chatLocked || uploading || (!input.trim() && photoUrls.length === 0)}
            className="rounded-full items-center justify-center active:opacity-60"
            style={{ width: 40, height: 40, backgroundColor: PRIMARY, opacity: sending || chatLocked || uploading || (!input.trim() && photoUrls.length === 0) ? 0.5 : undefined }}
          >
            <Send size={17} color="white" />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
