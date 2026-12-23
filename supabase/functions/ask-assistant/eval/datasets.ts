// The tool-call golden examples as a TraceRoot dataset, shared by
// push-to-traceroot.ts and run-traceroot.ts. Same dataset name = same TraceRoot dataset; changed
// content becomes a new version of it.
//
// expectedArgs values that are functions (relative dates) can't go over JSON,
// so they're stored as { "$daysFromToday": N } and turned back into functions
// by deserializeArgs.

import { Dataset } from "npm:@traceroot-ai/traceroot@0.8.3";
import { TOOL_CALL_EXAMPLES, type ToolCallExample } from "./golden-examples.ts";

export const TOOL_CALL_DATASET = "ask-assistant-toolcalls";

type ExpectedArgs = ToolCallExample["expectedArgs"];
type SerializedArgs = Record<string, string | number | { $daysFromToday: number }>;

export type ToolCallInput = Pick<ToolCallExample, "message"> & {
  history: NonNullable<ToolCallExample["history"]>;
  seed: NonNullable<ToolCallExample["seed"]>;
  attachedPhotoUrls?: string[];
};
export type ToolCallExpected = {
  tool: string | null;
  args?: SerializedArgs;
  forbidTools: string[];
  expectReceiptOnNewExpense?: boolean;
};

function addDaysUTC(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function serializeArgs(args: ExpectedArgs): SerializedArgs | undefined {
  if (!args) return undefined;
  const ref = "2000-01-01";
  const refMs = Date.UTC(2000, 0, 1);
  return Object.fromEntries(
    Object.entries(args).map(([k, v]) => {
      if (typeof v !== "function") return [k, v];
      const [y, m, d] = v(ref).split("-").map(Number);
      return [k, { $daysFromToday: Math.round((Date.UTC(y, m - 1, d) - refMs) / 86_400_000) }];
    }),
  );
}

export function deserializeArgs(args: SerializedArgs | undefined): ExpectedArgs {
  if (!args) return undefined;
  return Object.fromEntries(
    Object.entries(args).map(([k, v]) => {
      if (typeof v === "object" && v !== null) {
        const n = v.$daysFromToday;
        return [k, (today: string) => addDaysUTC(today, n)];
      }
      return [k, v];
    }),
  );
}

export function buildToolCallDataset(examples: ToolCallExample[] = TOOL_CALL_EXAMPLES): Dataset {
  const ds = new Dataset(TOOL_CALL_DATASET, "runOpenAILoop tool-calling golden examples");
  for (const ex of examples) {
    const input: ToolCallInput = {
      message: ex.message,
      history: ex.history ?? [],
      seed: ex.seed ?? {},
      // Only when set, so examples without photos keep their dataset content.
      ...(ex.attachedPhotoUrls?.length ? { attachedPhotoUrls: ex.attachedPhotoUrls } : {}),
    };
    const expected: ToolCallExpected = {
      tool: ex.expectedTool,
      args: serializeArgs(ex.expectedArgs),
      forbidTools: ex.forbidTools ?? [],
      // Only when set, so other examples keep their dataset content.
      ...(ex.expectReceiptOnNewExpense ? { expectReceiptOnNewExpense: true } : {}),
    };
    ds.add(input, { id: ex.id, expected, metadata: { description: ex.description } });
  }
  return ds;
}
