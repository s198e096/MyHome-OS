// Links a reported problem to the Ask Anything chat it started, so tapping
// the problem on a system's page can open that conversation.
//
// Chats are saved in this browser (chat-context.jsx) while problem reports
// live in the database, so the link is kept on the chat: a chat started by
// reporting a problem carries that problem's id.

// The message a reported problem opens its chat with.
export function problemMessage(systemName, description) {
  return `I'm having a problem with my ${systemName}: ${description}`;
}

// The saved chat that reporting `problem` started, or null when there isn't
// one (it was deleted, or the problem was reported on another device).
export function findProblemConversation(conversations, problem, systemName) {
  const linked = conversations.find((c) => c.problemId === problem.id);
  if (linked) return linked;
  // A problem reported before chats were linked to them has no id on its chat,
  // but the chat still opens with the exact message the report sent.
  // (The chat trims the message before it is sent, so compare it trimmed.)
  const opening = problemMessage(systemName, problem.description).trim();
  return conversations.find((c) => !c.problemId && c.messages?.[0]?.role === "user" && c.messages[0].content === opening) || null;
}
