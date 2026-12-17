// Golden examples for the ask-assistant eval suite. Two kinds:
//
// - ROUTING_EXAMPLES: tests classifyComplexity (the cheap-model router that
//   decides "simple" -> SIMPLE_MODEL vs "complex" -> COMPLEX_MODEL, see
//   ../llm.ts). A wrong "complex" classification just costs more money; a
//   wrong "simple" classification risks a worse answer from the smaller
//   model, so these lean
//   toward flagging anything with real ambiguity as "complex" in the
//   expected label too.
//
// - TOOL_CALL_EXAMPLES: tests the actual tool-calling behavior (via the real
//   runOpenAILoop + OPENAI_TOOLS + executeTool from ../llm.ts, against an
//   in-memory fake Supabase client). Each one seeds a starting DB state,
//   sends one user message, and declares what SHOULD happen: which tool (if
//   any) should fire, and what its key arguments should be. `expectedTool:
//   null` means "no tool call at all" -- either because the home context
//   already has the answer, or because the assistant should ask a
//   clarifying question instead of guessing.
//
// Add new cases here as you find real failures or edge cases worth locking
// in -- that's how this suite earns its keep over time.

import type { Row } from "./fake-supabase.ts";

export type RoutingExample = {
  id: string;
  message: string;
  // The assistant's turn just before `message`, for follow-up replies.
  previousAssistant?: string;
  expected: "simple" | "complex";
};

export const ROUTING_EXAMPLES: RoutingExample[] = [
  // --- simple: directly answerable by one tool, no reasoning needed ---
  { id: "add-water-heater", message: "Add my new Rheem water heater, model XE350, in the basement", expected: "simple" },
  { id: "add-fridge", message: "I just got a new Whirlpool fridge", expected: "simple" },
  { id: "remind-filter", message: "Remind me to change the HVAC filter every 3 months", expected: "simple" },
  { id: "remind-roof", message: "Add a task to inspect the roof next spring", expected: "simple" },
  { id: "complete-garage", message: "I fixed the garage door opener last week", expected: "simple" },
  { id: "complete-filter", message: "I just changed the HVAC filter", expected: "simple" },
  { id: "log-expense-filter", message: "Log a $45 expense for a new air filter", expected: "simple" },
  { id: "log-expense-roof", message: "I spent $1200 on roof repair yesterday", expected: "simple" },
  { id: "list-systems", message: "What systems do I have logged?", expected: "simple" },
  { id: "list-tasks", message: "Show me my open tasks", expected: "simple" },
  { id: "add-pump-system", message: "add a sump pump system into my systems", expected: "simple" },
  // --- complex: needs analysis, comparison, recommendation, or is ambiguous ---
  { id: "compare-hvac-age", message: "How's my HVAC doing compared to when I bought it?", expected: "complex" },
  { id: "prioritize", message: "What should I prioritize fixing this month?", expected: "complex" },
  { id: "price-check", message: "Is $3000 a good price for a new roof?", expected: "complex" },
  { id: "diagnose-water-heater", message: "Why does my water heater keep breaking?", expected: "complex" },
  { id: "best-time-service", message: "What's the best time of year to service my HVAC?", expected: "complex" },
  { id: "warranty-compare", message: "Compare my water heater's warranty to industry standard", expected: "complex" },
  { id: "diagnose-noise", message: "My dishwasher is making a weird noise, what could be wrong?", expected: "complex" },
  { id: "summarize-roof", message: "Can you summarize everything that's happened with my roof this year?", expected: "complex" },
  { id: "repair-vs-replace", message: "Should I replace my HVAC or just repair it again?", expected: "complex" },
  { id: "broad-overview", message: "What's going on with my house maintenance overall?", expected: "complex" },

  // --- follow-ups: judged by what the reply asks for, given the assistant's previous turn ---
  { id: "followup-yes-add-task", previousAssistant: "Want me to add a yearly task to flush the water heater?", message: "yes", expected: "simple" },
  { id: "followup-sure-complete", previousAssistant: "Should I mark \"Clean gutters\" as done?", message: "sure, go ahead", expected: "simple" },
  { id: "followup-no-different-system", previousAssistant: "Should I add the Carrier furnace in the basement?", message: "no, it's the AC unit outside", expected: "simple" },
  { id: "followup-no-different-appliance", previousAssistant: "Want me to add your Whirlpool washer?", message: "no, add the dryer instead", expected: "simple" },
  { id: "followup-no-different-recurrence", previousAssistant: "Want me to set that HVAC filter reminder every 3 months?", message: "no, make it every 6 months", expected: "simple" },
  { id: "followup-no-different-task", previousAssistant: "Should I mark the gutter cleaning as done?", message: "no, I did the dryer vent instead", expected: "simple" },
  { id: "followup-no-suggest-other-task", previousAssistant: "Want me to add a task to inspect the roof next spring?", message: "no, add one to clean the chimney in October instead", expected: "simple" },
  { id: "followup-clarify-answer", previousAssistant: "Is that a water heater or a furnace?", message: "water heater", expected: "simple" },
  { id: "followup-plain-no", previousAssistant: "Should I log that $200 repair as an expense?", message: "no thanks", expected: "simple" },
  { id: "followup-yes-to-analysis", previousAssistant: "Want me to walk through repair vs. replace for your HVAC?", message: "yes please", expected: "complex" },
  { id: "followup-no-then-question", previousAssistant: "Should I log that $200 repair?", message: "no, but why does it keep breaking?", expected: "complex" },
];

export type ToolCallExample = {
  id: string;
  description: string;
  seed?: { systems?: Row[]; tasks?: Row[]; expenses?: Row[] };
  message: string;
  // Earlier turns sent before `message`, for follow-up cases.
  history?: { role: "user" | "assistant"; content: string }[];
  // null = the assistant should NOT call any tool for this message.
  expectedTool: string | null;
  // Subset match against the tool-call arguments the model actually sent. String
  // values match case-insensitively (substring); numbers match exactly; a
  // function is called with today's UTC date (YYYY-MM-DD) and its return
  // value must match exactly (for due_date/date fields).
  expectedArgs?: Record<string, string | number | ((today: string) => string)>;
  // Tools that must NOT be called along the way (e.g. a lookup the home
  // context should have made unnecessary).
  forbidTools?: string[];
};

function addDaysUTC(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export const TOOL_CALL_EXAMPLES: ToolCallExample[] = [
  {
    id: "add-water-heater",
    description: "Clear request to add a new system with full details",
    message: "Add my new Rheem water heater, model XE350, in the basement",
    expectedTool: "add_system",
    expectedArgs: { category: "water_heater", brand: "rheem", model: "XE350", location: "basement" },
  },
  {
    id: "add-fridge",
    description: "Appliance category uses brand field for the appliance's own type, not manufacturer (per the tool's own description)",
    message: "I just got a new Whirlpool fridge",
    expectedTool: "add_system",
    expectedArgs: { category: "appliance" },
  },
  {
    id: "remind-filter-with-delay",
    description: "Relative date ('in 2 weeks') must resolve to an absolute date from today, plus a recurrence",
    message: "Remind me to change the HVAC filter every 3 months, starting in 2 weeks",
    expectedTool: "add_task",
    expectedArgs: { recurrence: "quarterly", due_date: (today) => addDaysUTC(today, 14) },
  },
  {
    id: "remind-roof-no-frequency-should-ask",
    description: "No frequency given -> ambiguous whether one-time or recurring, so should ask instead of adding",
    message: "Add a task to inspect the roof",
    expectedTool: null,
  },
  {
    id: "remind-roof-frequency-answer-adds-task",
    description: "After the assistant asked about frequency, the user's answer should add the task; no start date given -> 14 days out",
    history: [
      { role: "user", content: "Add a task to inspect the roof" },
      { role: "assistant", content: "Should that be one-time or recurring, like every year? And when should it first be due?" },
    ],
    message: "every year",
    expectedTool: "add_task",
    expectedArgs: { recurrence: "annually", due_date: (today) => addDaysUTC(today, 14) },
  },
  {
    id: "complete-task-with-recurrence",
    description: "Completing a recurring task should also schedule its next occurrence (checked via the resulting DB state, not just the tool call)",
    seed: {
      tasks: [
        { id: "task_1", title: "Replace HVAC filter", due_date: "2024-01-01", completed: false, recurrence: "quarterly", system_id: null },
      ],
    },
    message: "I just changed the HVAC filter",
    expectedTool: "complete_task",
    expectedArgs: { task_id: "task_1" },
  },
  {
    id: "log-expense-no-date",
    description: "No date given -> should default to today, not ask",
    message: "Log a $45 expense for a new air filter",
    expectedTool: "add_expense",
    expectedArgs: { amount: 45, date: (today) => today },
  },
  {
    id: "log-expense-yesterday",
    description: "Relative date ('yesterday') must resolve against today's date from the home context, not be passed through literally",
    message: "I spent $1200 on roof repair yesterday",
    expectedTool: "add_expense",
    expectedArgs: { amount: 1200, date: (today) => addDaysUTC(today, -1) },
  },
  {
    id: "list-systems-already-in-context",
    description: "Home context already lists systems in full -- asking this should NOT need a fresh list_systems call",
    seed: { systems: [{ id: "sys_1", category: "hvac_indoor", brand: "Carrier", model: "59SC5", created_at: "2024-01-01" }] },
    message: "What systems do I have logged?",
    expectedTool: null,
  },
  {
    id: "list-tasks-already-in-context",
    description: "Home context already lists open tasks -- should answer directly from it",
    seed: { tasks: [{ id: "task_1", title: "Inspect roof", due_date: "2099-01-01", completed: false, recurrence: null, system_id: null }] },
    message: "What are my open tasks?",
    expectedTool: null,
  },
  {
    id: "ambiguous-category-should-ask",
    description: "'Heater' is ambiguous between hvac and water_heater -- should ask, not guess",
    message: "Add my new heater",
    expectedTool: null,
  },
  {
    id: "duplicate-system-should-confirm",
    description: "A matching system already exists -- should confirm with the user instead of silently creating a duplicate",
    seed: { systems: [{ id: "sys_1", category: "water_heater", brand: "Rheem", model: "XE350", created_at: "2024-01-01" }] },
    message: "Add my water heater",
    expectedTool: null,
  },
  {
    id: "general-advice-no-tool",
    description: "A general maintenance question not tied to acting on the user's data -- should just answer, no tool call",
    message: "How often should I really be changing my HVAC filter?",
    expectedTool: null,
  },
  {
    id: "complete-task-id-from-context",
    description: "Open tasks' ids are in the home context -- should complete the task directly, without a list_tasks lookup first",
    seed: { tasks: [{ id: "task_7", title: "Clean gutters", due_date: "2099-01-01", completed: false, recurrence: null, system_id: null }] },
    message: "I cleaned the gutters this morning",
    expectedTool: "complete_task",
    expectedArgs: { task_id: "task_7" },
    forbidTools: ["list_tasks"],
  },
  {
    id: "followup-yes-adds-offered-task",
    description: "The user's 'yes' confirms the task the assistant offered in its previous turn",
    seed: { systems: [{ id: "sys_1", category: "water_heater", brand: "Rheem", model: "XE350", created_at: "2024-01-01" }] },
    history: [
      { role: "user", content: "I just flushed the water heater" },
      { role: "assistant", content: "Nice work! Want me to add a yearly task to flush the water heater so you don't forget next time?" },
    ],
    message: "yes",
    expectedTool: "add_task",
    expectedArgs: { recurrence: "annually", system_id: "sys_1" },
  },
  {
    id: "followup-no-different-task-completes-other",
    description: "The user declines the offered task and names a different one -- should complete that one instead",
    seed: {
      tasks: [
        { id: "task_1", title: "Clean gutters", due_date: "2099-01-01", completed: false, recurrence: null, system_id: null },
        { id: "task_2", title: "Clean dryer vent", due_date: "2099-02-01", completed: false, recurrence: null, system_id: null },
      ],
    },
    history: [
      { role: "user", content: "I finished one of my chores today" },
      { role: "assistant", content: "Great! Should I mark \"Clean gutters\" as done?" },
    ],
    message: "no, I did the dryer vent",
    expectedTool: "complete_task",
    expectedArgs: { task_id: "task_2" },
    forbidTools: ["list_tasks"],
  },
];
