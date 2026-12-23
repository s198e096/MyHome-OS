import { createContext, useContext, useEffect, useRef, useState } from "react";

const ChatContext = createContext(null);

export function useChat() {
  const value = useContext(ChatContext);
  if (!value) throw new Error("useChat must be used inside <ChatProvider>");
  return value;
}

const storageKey = (userId) => `chat_conversations_${userId}`;

// Short title from the first user message - same idea as ChatGPT's
// auto-titling, just without a second AI call to generate it.
function titleFrom(messages) {
  const text = (messages.find((m) => m.role === "user")?.content || "").replace(/\s+/g, " ").trim();
  return text.length > 40 ? `${text.slice(0, 40)}…` : text || "New chat";
}

// Multiple saved Ask Anything conversations (like ChatGPT), persisted in this
// browser (per the usual localStorage caveats: per-device, cleared by private
// browsing or clearing site data) so they survive leaving the screen,
// switching tabs, and reloading. Switching conversations is instant (all held
// in memory once loaded); only the full set is written back to storage, on
// change.
export function ChatProvider({ userId, children }) {
  // Loaded synchronously (unlike mobile's AsyncStorage-backed equivalent,
  // which loads via an effect) because this provider is mounted fresh each
  // time the chat screen opens (see AskAssistantScreen) rather than once at
  // app startup - an effect-based load would leave `conversations` empty on
  // this first render, which matters here since the problem-chat lookup runs
  // in that same first render.
  const [conversations, setConversations] = useState(() => {
    if (!userId) return [];
    try {
      const raw = localStorage.getItem(storageKey(userId));
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [activeId, setActiveId] = useState(null);
  const loaded = true;
  // Mirrors activeId for use inside setMessages, which needs the current
  // value synchronously rather than whatever it closed over at render time.
  const activeIdRef = useRef(activeId);
  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);
  // Set by startNewConversation when the new chat is for a reported problem,
  // so the conversation setMessages lazily creates can carry that link.
  const pendingProblemId = useRef(null);

  // Not before the initial load finishes, or this would overwrite whatever
  // was already saved with the still-empty starting array.
  useEffect(() => {
    if (!userId || !loaded) return;
    try {
      localStorage.setItem(storageKey(userId), JSON.stringify(conversations));
    } catch {
      // Storage full or unavailable (private browsing) - conversation just
      // won't survive a reload this time.
    }
  }, [userId, loaded, conversations]);

  const messages = conversations.find((c) => c.id === activeId)?.messages || [];

  // Same calling convention as plain useState's setter (value or updater
  // function) so the chat screen barely changes. Starts a new conversation
  // lazily on its first message, rather than the moment "New chat" is
  // tapped, so an empty draft never clutters the saved list.
  function setMessages(updater) {
    let targetId = activeIdRef.current;
    let problemId = null;
    if (!targetId) {
      targetId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      activeIdRef.current = targetId;
      setActiveId(targetId);
      // Taken here, outside the state updater below, which React may run twice.
      problemId = pendingProblemId.current;
      pendingProblemId.current = null;
    }
    setConversations((cs) => {
      const current = cs.find((c) => c.id === targetId);
      const prevMessages = current?.messages || [];
      const nextMessages = typeof updater === "function" ? updater(prevMessages) : updater;
      // `...current` keeps anything else the conversation carries (its problemId).
      const updated = { ...current, id: targetId, title: titleFrom(nextMessages), messages: nextMessages, updatedAt: Date.now(), ...(problemId ? { problemId } : {}) };
      return current ? cs.map((c) => (c.id === targetId ? updated : c)) : [updated, ...cs];
    });
  }

  // `problemId`: the new conversation is the one a reported problem started.
  function startNewConversation({ problemId } = {}) {
    activeIdRef.current = null;
    pendingProblemId.current = problemId || null;
    setActiveId(null);
  }

  function switchConversation(id) {
    activeIdRef.current = id;
    pendingProblemId.current = null;
    setActiveId(id);
  }

  function deleteConversation(id) {
    setConversations((cs) => cs.filter((c) => c.id !== id));
    if (activeIdRef.current === id) {
      activeIdRef.current = null;
      setActiveId(null);
    }
  }

  const sortedConversations = conversations.slice().sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <ChatContext.Provider
      value={{ messages, setMessages, conversations: sortedConversations, activeId, startNewConversation, switchConversation, deleteConversation }}
    >
      {children}
    </ChatContext.Provider>
  );
}
