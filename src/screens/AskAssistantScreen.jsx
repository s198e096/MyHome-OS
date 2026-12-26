import { useEffect, useRef, useState } from "react";
import { ChevronLeft, Send, Sparkles, Menu, SquarePen, Trash2, X } from "lucide-react";
import { PRIMARY, ACCENT_YELLOW, STATUS_COLOR, FREE_AI_CHAT_LIMIT } from "../lib/constants.js";
import { askAssistant, loadAiUsage, uploadPhoto } from "../lib/db.js";
import { useChat } from "../lib/chat-context.jsx";
import { findProblemConversation } from "../lib/problem-chat.js";
import ChatMessageText from "../components/ChatMessageText.jsx";
import MultiPhotoPicker from "../components/MultiPhotoPicker.jsx";

const MAX_PHOTOS = 3;

const EXAMPLE_QUESTIONS = [
  "When should I replace my HVAC filter?",
  "What's my home's estimated value?",
  "What maintenance is coming up?",
];

function chatErrorText(err) {
  return err?.status === 401 ? "Your session expired. Sign out and back in, then try again."
    : err?.status === 429 ? "Too many questions at once. Give it a minute and try again."
    : err?.network ? "Couldn't reach the assistant. Check your connection and try again."
    : "Couldn't get a response. Try again.";
}

// "in about 3 hours" - when the oldest of today's questions ages out and a
// free question comes back.
function resetsInText(iso) {
  if (!iso) return "tomorrow";
  const mins = Math.max(1, Math.round((new Date(iso).getTime() - Date.now()) / 60000));
  if (mins < 60) return `in about ${mins} minute${mins === 1 ? "" : "s"}`;
  const hrs = Math.round(mins / 60);
  return `in about ${hrs} hour${hrs === 1 ? "" : "s"}`;
}

function greetingFor(name) {
  const raw = String(name || "").trim().split(/\s+/)[0];
  const first = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "";
  return `Hi ${first || "there"}, what would you like to do?`;
}

function Bubble({ role, content, images }) {
  const isUser = role === "user";
  return (
    <div className={`mb-3 flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className="rounded-2xl px-3.5 py-2.5"
        style={{ maxWidth: "85%", background: isUser ? PRIMARY : "white", border: isUser ? "none" : "1px solid #E0E8D3" }}
      >
        {!!images?.length && (
          <div className="flex flex-wrap gap-1.5" style={{ marginBottom: content ? 8 : 0 }}>
            {images.map((url, i) => (
              <img key={`${url}-${i}`} src={url} alt="" className="object-cover rounded-lg" style={{ width: 90, height: 90 }} />
            ))}
          </div>
        )}
        {isUser ? (
          !!content && <div className="text-[15.5px]" style={{ color: "white", lineHeight: "19px" }}>{content}</div>
        ) : (
          <ChatMessageText text={content} />
        )}
      </div>
    </div>
  );
}

// Slide-over list of saved conversations (ChatGPT-style).
function ConversationDrawer({ visible, conversations, activeId, onSelect, onNew, onDelete, onClose }) {
  if (!visible) return null;
  return (
    <div className="fixed inset-0 flex" style={{ zIndex: 50 }}>
      <div className="bg-stone-50 flex flex-col" style={{ width: "80%", maxWidth: 320, paddingTop: 16 }}>
        <div className="flex items-center justify-between px-4 mb-3">
          <div className="text-[17px] font-semibold text-stone-900">Conversations</div>
          <button onClick={onClose} aria-label="Close">
            <X size={18} color="#78716c" />
          </button>
        </div>
        <button
          onClick={onNew}
          className="flex items-center gap-2 mx-4 mb-3 px-3 py-2.5 rounded-lg text-white text-[15px] font-semibold"
          style={{ background: PRIMARY }}
        >
          <SquarePen size={15} /> New chat
        </button>
        <div className="flex-1 px-2 overflow-y-auto">
          {conversations.length === 0 && <div className="px-2 py-3 text-[14.5px] text-stone-400">No saved conversations yet.</div>}
          {conversations.map((c) => {
            const selected = c.id === activeId;
            return (
              <div
                key={c.id}
                onClick={() => onSelect(c.id)}
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg mb-1 cursor-pointer"
                style={{ background: selected ? "#E7EEDB" : "transparent" }}
              >
                <span className="text-[15px] flex-1 min-w-0 truncate" style={{ color: selected ? PRIMARY : "#44403c", fontWeight: selected ? 600 : 400 }}>
                  {c.title}
                </span>
                <button onClick={(e) => { e.stopPropagation(); onDelete(c.id); }} aria-label="Delete conversation">
                  <Trash2 size={14} color="#B8B4A8" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <button onClick={onClose} className="flex-1" style={{ background: "rgba(22,36,15,0.35)" }} aria-label="Close conversations" />
    </div>
  );
}

export default function AskAssistantScreen({ onBack, onUpgrade, name, isFreePlan, initialInput, autoSend, startNew, problemId, openProblem }) {
  const { messages, setMessages, conversations, activeId, startNewConversation, switchConversation, deleteConversation } = useChat();
  const [input, setInput] = useState(autoSend ? "" : initialInput || "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [photoUrls, setPhotoUrls] = useState([]);
  const [aiUsage, setAiUsage] = useState({ chatUsed: 0, chatResetsAt: null });
  const [serverLimitResetsAt, setServerLimitResetsAt] = useState(undefined);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoUploadError, setPhotoUploadError] = useState("");
  const scrollRef = useRef(null);

  async function handleAttachPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoUploadError("");
    setPhotoUploading(true);
    try {
      const url = await uploadPhoto(file);
      setPhotoUrls((p) => [...p, url]);
    } catch {
      setPhotoUploadError("Couldn't upload photo. Try again.");
    } finally {
      setPhotoUploading(false);
    }
  }

  useEffect(() => {
    if (isFreePlan) loadAiUsage().then(setAiUsage).catch(() => {});
  }, [isFreePlan]);

  const questionsLeft = Math.max(0, FREE_AI_CHAT_LIMIT - aiUsage.chatUsed);
  const limitResetsAt = serverLimitResetsAt !== undefined ? serverLimitResetsAt : aiUsage.chatResetsAt;
  const limitStillOn = !limitResetsAt || new Date(limitResetsAt).getTime() > Date.now();
  const chatLocked = isFreePlan && limitStillOn && (serverLimitResetsAt !== undefined || questionsLeft === 0);

  useEffect(() => {
    if (messages.length > 0) requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only: later changes are handled by send()
  }, []);

  // Reached from "Report a problem": starts a fresh conversation (so the
  // report doesn't land inside whatever chat was last open) and sends the
  // pre-built message immediately, rather than just prefilling the box.
  // Reached from a reported problem on a system's page: opens the chat that
  // report started, instead of whichever one was last open (if it can't be
  // found - deleted, or reported before this linking existed and no longer
  // matches - this just falls through to whatever was last open).
  const mountEffectRan = useRef(false);
  useEffect(() => {
    // Guards against React StrictMode's dev-only double-invoke of mount
    // effects, which would otherwise start two conversations and send the
    // auto-send message twice (no-op in production, where StrictMode never
    // double-invokes effects).
    if (mountEffectRan.current) return;
    mountEffectRan.current = true;
    if (openProblem) {
      const found = findProblemConversation(conversations, openProblem.problem, openProblem.systemName);
      if (found) {
        switchConversation(found.id);
        requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }));
      }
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
  }

  function handleNewConversation() {
    startNewConversation();
    setInput("");
    setError("");
    setDrawerOpen(false);
  }

  function refreshAiUsage() {
    if (isFreePlan) loadAiUsage().then(setAiUsage).catch(() => {});
  }

  // `fresh` skips the current `messages` (used when starting a brand new
  // conversation in the same tick as startNewConversation(), since that
  // resets the active conversation via a ref synchronously but this
  // component won't re-render with the now-empty `messages` until after this
  // function already needs it).
  async function send(text, { fresh = false } = {}) {
    const question = text.trim();
    const images = fresh ? [] : photoUrls;
    if ((!question && images.length === 0) || sending || chatLocked) return;
    setError("");
    setInput("");
    setPhotoUrls([]);
    const userMessage = images.length > 0 ? { role: "user", content: question, images } : { role: "user", content: question };
    const next = fresh ? [userMessage] : [...messages, userMessage];
    setMessages(next);
    setSending(true);
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }));
    try {
      const { reply } = await askAssistant(next);
      setMessages((m) => [...m, { role: "assistant", content: reply }]);
      if (isFreePlan) refreshAiUsage();
    } catch (err) {
      if (err?.limitReached) {
        setMessages(messages);
        setInput(question);
        setPhotoUrls(images);
        setServerLimitResetsAt(err.resetsAt ?? null);
        refreshAiUsage();
      } else {
        setError(chatErrorText(err));
      }
    } finally {
      setSending(false);
      requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }));
    }
  }

  return (
    <div className="flex flex-col" style={{ height: "100%" }}>
      <div className="flex items-center justify-between mb-3">
        <button onClick={onBack} className="flex items-center gap-1 text-[15px] text-stone-500">
          <ChevronLeft size={16} /> Home
        </button>
        <div className="flex items-center gap-1.5">
          <Sparkles size={14} color={PRIMARY} />
          <span className="text-[15px] font-semibold" style={{ color: PRIMARY }}>Ask Anything</span>
        </div>
        <div className="flex items-center gap-3" style={{ width: 60, justifyContent: "flex-end" }}>
          {messages.length > 0 && (
            <button onClick={handleNewConversation} aria-label="New chat">
              <SquarePen size={18} color="#78716c" />
            </button>
          )}
          <button onClick={() => setDrawerOpen(true)} aria-label="Conversations">
            <Menu size={18} color="#78716c" />
          </button>
        </div>
      </div>

      <ConversationDrawer
        visible={drawerOpen}
        conversations={conversations}
        activeId={activeId}
        onSelect={handleSelectConversation}
        onNew={handleNewConversation}
        onDelete={deleteConversation}
        onClose={() => setDrawerOpen(false)}
      />

      <div ref={scrollRef} className="flex-1 overflow-y-auto" style={{ minHeight: 0 }}>
        <Bubble role="assistant" content={greetingFor(name)} />

        {messages.length === 0 && !chatLocked && (
          <div className="mt-1">
            <div className="text-[15px] text-stone-500 mb-3">
              Ask about your home's systems, upcoming maintenance, or anything else — I can see your logged data.
            </div>
            {EXAMPLE_QUESTIONS.map((q) => (
              <button
                key={q}
                onClick={() => send(q)}
                className="w-full text-left rounded-xl px-3.5 py-2.5 mb-2 text-[15px] font-medium"
                style={{ background: ACCENT_YELLOW, color: PRIMARY }}
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {messages.map((m, i) => (
          <Bubble key={i} role={m.role} content={m.content} images={m.images} />
        ))}

        {sending && (
          <div className="flex justify-start mb-3">
            <div className="rounded-2xl px-3.5 py-3" style={{ background: "white", border: "1px solid #E0E8D3" }}>
              <div className="text-[14.5px] text-stone-400">Thinking...</div>
            </div>
          </div>
        )}
      </div>

      {error && <div className="text-[13.5px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</div>}
      {photoUploadError && <div className="text-[13.5px] mb-2" style={{ color: STATUS_COLOR.red }}>{photoUploadError}</div>}

      {chatLocked && (
        <div className="pt-3 pb-1" style={{ borderTop: "1px solid #E0E8D3" }}>
          <div className="rounded-2xl p-3.5" style={{ background: ACCENT_YELLOW }}>
            <div className="text-[15.5px] font-semibold mb-1" style={{ color: PRIMARY }}>
              You've used your {FREE_AI_CHAT_LIMIT} free questions for today
            </div>
            <div className="text-[14.5px] mb-3" style={{ color: PRIMARY, lineHeight: "18px" }}>
              You can ask again {resetsInText(limitResetsAt)}, or upgrade for unlimited questions.
            </div>
            <button onClick={onUpgrade} className="rounded-full px-4 py-2 text-[14.5px] font-semibold text-white" style={{ background: PRIMARY }}>
              See plans
            </button>
          </div>
        </div>
      )}

      {isFreePlan && !chatLocked && (
        <div className="text-[13px] text-stone-400 text-center mb-1.5">
          {questionsLeft} of {FREE_AI_CHAT_LIMIT} free questions left today
        </div>
      )}

      {photoUrls.length > 0 && <MultiPhotoPicker photoUrls={photoUrls} onChange={setPhotoUrls} max={MAX_PHOTOS} />}

      <div className="flex items-center gap-2 pt-2" style={{ borderTop: chatLocked ? "none" : "1px solid #E0E8D3" }}>
        {photoUrls.length === 0 && (
          <label
            className="rounded-full flex items-center justify-center cursor-pointer flex-shrink-0"
            style={{ width: 40, height: 40, border: "1px solid #E0E8D3", background: "white", opacity: sending || chatLocked || photoUploading ? 0.5 : 1 }}
          >
            <span style={{ fontSize: 20, color: PRIMARY, fontWeight: 600 }}>{photoUploading ? "…" : "+"}</span>
            <input type="file" accept="image/*" onChange={handleAttachPhoto} disabled={sending || chatLocked || photoUploading} className="hidden" />
          </label>
        )}
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={chatLocked ? "No free questions left today" : "Ask anything..."}
          className="flex-1 min-w-0 px-3.5 py-2.5 rounded-full text-[15.5px]"
          style={{ border: "1px solid #E0E8D3", background: chatLocked ? "#F0F0EA" : "white" }}
          onKeyDown={(e) => { if (e.key === "Enter") send(input); }}
          disabled={sending || chatLocked}
        />
        <button
          onClick={() => send(input)}
          disabled={sending || chatLocked || (!input.trim() && photoUrls.length === 0)}
          className="rounded-full flex items-center justify-center flex-shrink-0"
          style={{ width: 40, height: 40, background: PRIMARY, opacity: sending || chatLocked || (!input.trim() && photoUrls.length === 0) ? 0.5 : 1 }}
        >
          <Send size={17} color="white" />
        </button>
      </div>
    </div>
  );
}
