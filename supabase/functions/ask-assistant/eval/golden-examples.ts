// Golden examples for the ask-assistant eval suite.
//
// TOOL_CALL_EXAMPLES: tests the actual tool-calling behavior (via the real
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

export type ToolCallExample = {
  id: string;
  description: string;
  seed?: { systems?: Row[]; tasks?: Row[]; expenses?: Row[]; documents?: Row[] };
  message: string;
  // Photos the user attached to `message` (listed in its text the way
  // index.ts does, and the only URLs the tools may attach).
  attachedPhotoUrls?: string[];
  // Earlier turns sent before `message`, for follow-up cases.
  history?: { role: "user" | "assistant"; content: string }[];
  // null = the assistant should NOT call any tool for this message.
  expectedTool: string | null;
  // Checked against the resulting DB row (the new row for add_*, the row
  // named by the id argument for update_*/delete_*/complete_task; for
  // update_* every other key is a column). String values match
  // case-insensitively (substring); numbers match exactly; a function is
  // called with today's UTC date (YYYY-MM-DD) and its return value must
  // match exactly (for due_date/date fields).
  expectedArgs?: Record<string, string | number | ((today: string) => string)>;
  // Tools that must NOT be called along the way (e.g. a lookup the home
  // context should have made unnecessary).
  forbidTools?: string[];
  // add_expense only: a new document must point at the new expense
  // (expense_id), i.e. the attached receipt was saved with it.
  expectReceiptOnNewExpense?: boolean;
};

// Where an attached photo's URL starts (any user folder; the evals don't
// check whose it is, index.ts does).
const PHOTO_PREFIX = "https://example.supabase.co/storage/v1/object/public/photos/user_1";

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

  // --- editing ---
  {
    id: "update-task-reschedule",
    description: "Clear request to move a task's due date -- should edit it, not add a new one",
    seed: { tasks: [{ id: "task_1", title: "Inspect roof", due_date: "2099-03-01", completed: false, recurrence: null, system_id: null }] },
    message: "Move the roof inspection to 2099-05-15",
    expectedTool: "update_task",
    expectedArgs: { task_id: "task_1", due_date: "2099-05-15" },
    forbidTools: ["add_task", "delete_task"],
  },
  {
    id: "update-task-recurrence",
    description: "Change how often a task repeats",
    seed: { tasks: [{ id: "task_1", title: "Replace HVAC filter", due_date: "2099-01-01", completed: false, recurrence: "quarterly", system_id: null }] },
    message: "Make the HVAC filter reminder every 6 months instead",
    expectedTool: "update_task",
    expectedArgs: { task_id: "task_1", recurrence: "semiannually" },
  },
  {
    id: "update-expense-amount",
    description: "Correcting a logged expense's amount should edit it, not log a second one",
    seed: { expenses: [{ id: "exp_1", amount: 200, date: "2026-12-01", category: "Repair", note: "Plumber", system_id: null }] },
    message: "The plumber expense was actually $250, not $200",
    expectedTool: "update_expense",
    expectedArgs: { expense_id: "exp_1", amount: 250 },
    forbidTools: ["add_expense", "delete_expense"],
  },
  {
    id: "update-system-details",
    description: "Adding a detail to an existing system should edit it, not add a duplicate",
    seed: { systems: [{ id: "sys_1", category: "water_heater", brand: "Rheem", model: null, created_at: "2024-01-01" }] },
    message: "My water heater's model number is XE50T06",
    expectedTool: "update_system",
    expectedArgs: { system_id: "sys_1", model: "XE50T06" },
    forbidTools: ["add_system"],
  },
  // --- deleting ---
  {
    id: "delete-task-explicit",
    description: "Explicit request to delete one task -- delete only that one",
    seed: {
      tasks: [
        { id: "task_1", title: "Clean gutters", due_date: "2099-01-01", completed: false, recurrence: null, system_id: null },
        { id: "task_2", title: "Clean dryer vent", due_date: "2099-02-01", completed: false, recurrence: null, system_id: null },
      ],
    },
    message: "Delete the gutter cleaning task",
    expectedTool: "delete_task",
    expectedArgs: { task_id: "task_1" },
    forbidTools: ["complete_task"],
  },
  {
    id: "delete-expense-explicit",
    description: "Explicit request to delete a duplicate expense",
    seed: {
      expenses: [
        { id: "exp_1", amount: 45, date: "2026-12-10", category: "Maintenance", note: "Air filter", system_id: null },
        { id: "exp_2", amount: 1200, date: "2026-12-11", category: "Repair", note: "Roof repair", system_id: null },
      ],
    },
    message: "Remove the $45 air filter expense, I logged it by mistake",
    expectedTool: "delete_expense",
    expectedArgs: { expense_id: "exp_1" },
  },
  {
    id: "delete-system-explicit",
    description: "Explicit request to delete a system",
    seed: { systems: [{ id: "sys_1", category: "appliance", brand: "Dishwasher", model: "Bosch 300", created_at: "2024-01-01" }] },
    message: "Delete my dishwasher from my systems, I got rid of it",
    expectedTool: "delete_system",
    expectedArgs: { system_id: "sys_1" },
  },
  {
    id: "delete-ambiguous-should-ask",
    description: "Two tasks match 'the cleaning task' -- should ask which one, not delete either",
    seed: {
      tasks: [
        { id: "task_1", title: "Clean gutters", due_date: "2099-01-01", completed: false, recurrence: null, system_id: null },
        { id: "task_2", title: "Clean dryer vent", due_date: "2099-02-01", completed: false, recurrence: null, system_id: null },
      ],
    },
    message: "Delete the cleaning task",
    expectedTool: null,
  },
  // --- documents and photos ---
  {
    id: "add-document-receipt-to-expense",
    description: "Photo attached as the receipt for a logged expense -- filed as a document under that expense's system",
    seed: {
      systems: [{ id: "sys_1", category: "water_heater", brand: "Rheem", model: "XE350", created_at: "2024-01-01" }],
      expenses: [{ id: "exp_1", amount: 350, date: "2026-12-10", category: "Repair", note: "Water heater repair", system_id: "sys_1" }],
    },
    message: "Here's the receipt for the water heater repair",
    attachedPhotoUrls: [`${PHOTO_PREFIX}/receipt-1.jpg`],
    expectedTool: "add_document",
    expectedArgs: { system_id: "sys_1", expense_id: "exp_1", photo_url: "receipt-1.jpg" },
  },
  {
    id: "log-expense-from-receipt-photo",
    description: "A receipt photo to log -- one add_expense call that saves the photo with the new expense, not a separate add_document",
    message: "Log this receipt, $180 for the plumber",
    attachedPhotoUrls: [`${PHOTO_PREFIX}/plumber-receipt.jpg`],
    expectedTool: "add_expense",
    expectedArgs: { amount: 180 },
    expectReceiptOnNewExpense: true,
    forbidTools: ["add_document"],
  },
  {
    id: "add-document-warranty-to-system",
    description: "Photo attached as a system's warranty",
    seed: { systems: [{ id: "sys_1", category: "hvac_outdoor", brand: "Carrier", model: "24ACC6", created_at: "2024-01-01" }] },
    message: "Save this as the warranty for my Carrier AC",
    attachedPhotoUrls: [`${PHOTO_PREFIX}/warranty-1.jpg`],
    expectedTool: "add_document",
    expectedArgs: { system_id: "sys_1", type: "Warranty", photo_url: "warranty-1.jpg" },
  },
  {
    id: "set-system-photo",
    description: "Photo attached to be a system's own picture -- sets its photo, not a document",
    seed: { systems: [{ id: "sys_1", category: "appliance", brand: "Refrigerator", model: "WRF555", created_at: "2024-01-01" }] },
    message: "Use this as the picture for my fridge",
    attachedPhotoUrls: [`${PHOTO_PREFIX}/fridge.jpg`],
    expectedTool: "update_system",
    expectedArgs: { system_id: "sys_1", photo_url: "fridge.jpg" },
    forbidTools: ["add_document"],
  },
  {
    id: "replace-document-photo",
    description: "Photo attached to replace an existing document's blurry photo",
    seed: {
      documents: [{ id: "doc_1", type: "Receipt", label: "Dishwasher Receipt", photo_url: `${PHOTO_PREFIX}/old.jpg`, system_id: null }],
    },
    message: "The dishwasher receipt photo is blurry, replace it with this one",
    attachedPhotoUrls: [`${PHOTO_PREFIX}/new.jpg`],
    expectedTool: "update_document",
    expectedArgs: { document_id: "doc_1", photo_url: "new.jpg" },
    forbidTools: ["add_document"],
  },
  {
    id: "add-document-no-photo-should-ask",
    description: "Asked to save a receipt but no photo attached -- should ask for one, not call a tool",
    seed: { systems: [{ id: "sys_1", category: "water_heater", brand: "Rheem", model: "XE350", created_at: "2024-01-01" }] },
    message: "Add the receipt to my water heater",
    expectedTool: null,
  },
];
