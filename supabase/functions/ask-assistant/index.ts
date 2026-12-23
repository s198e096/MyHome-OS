// Powers the "Ask Anything" button on Home: a conversational assistant that
// answers questions grounded in the user's actual home data (their systems,
// property details, and upcoming tasks), using the OpenAI platform API.
// Deploy via the Supabase dashboard (Edge Functions -> Deploy a new
// function) or `supabase functions deploy ask-assistant`.
// Requires the OPENAI_API_KEY secret to be set on the project.
//
// Every request is answered by MODEL (llm.ts); the model that answered is
// logged and returned as `model` in the response.
//
// "Enforce JWT Verification" must be turned OFF for this function, since
// Supabase's gateway checks the JWT on the CORS preflight (OPTIONS) request
// too, and browsers never send auth headers on preflight - that check would
// reject the preflight before this code ever runs. Instead, the caller's
// identity is verified manually below using the SUPABASE_URL /
// SUPABASE_ANON_KEY that Supabase automatically injects into every function.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { MODEL, runOpenAILoop } from "./llm.ts";
import { buildHomeContext, buildSystemPrompt } from "./home-context.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_MESSAGES = 20;
const MAX_IMAGES_PER_MESSAGE = 5;
// How many of the newest expenses the home context lists (with ids, so the
// assistant can edit or delete them); older ones are a list_expenses call away.
const RECENT_EXPENSES = 30;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: CORS_HEADERS });
  }

  // The Free plan allows 100,000 tokens per rolling 24 hours. The check lives
  // in the database (claim_ai_use, migrations 0031 and 0039) so it can't be
  // bypassed from the app; paid plans come back as unlimited. Every request
  // (paid ones too, for monitoring) gets an ai_usage row up front, which the
  // tokens it used are written to once it's answered. The row is removed if
  // the question fails, so errors don't count against the user.
  // deno-lint-ignore no-explicit-any
  let admin: any = null;
  let claimId: string | null = null;

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    const supabaseAuthed = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: `Bearer ${token}` } } }
    );
    const { data: { user }, error: authError } = await supabaseAuthed.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const { messages, utcOffsetMinutes: rawOffset } = await req.json();
    // The phone's offset from UTC, so dates are the user's own (see localDay
    // in home-context.ts). Older app versions don't send it, and anything
    // implausible is ignored: both fall back to plain UTC, which is what
    // this always used.
    const utcOffsetMinutes = typeof rawOffset === "number" && Number.isFinite(rawOffset) && Math.abs(rawOffset) <= 14 * 60 ? Math.round(rawOffset) : 0;
    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response(JSON.stringify({ error: "messages is required" }), {
        status: 400,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiKey) throw new Error("OPENAI_API_KEY is not configured");

    admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: claim, error: claimError } = await admin.rpc("claim_ai_use", { p_user_id: user.id, p_kind: "chat" });
    if (claimError) throw new Error(`Could not check your plan: ${claimError.message}`);
    if (!claim.allowed) {
      return new Response(
        JSON.stringify({
          error: "You've used today's free Ask Anything allowance.",
          code: "limit_reached",
          kind: "chat",
          limit: claim.limit,
          resetsAt: claim.resetsAt,
        }),
        { status: 429, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }
    claimId = claim.claimId ?? null;

    const [{ data: profile }, { data: systems }, { data: tasks }, { data: systemProblems }, { data: expenses }, { data: documents }] =
      await Promise.all([
        supabaseAuthed.from("profiles").select("*").eq("user_id", user.id).maybeSingle(),
        supabaseAuthed.from("systems").select("*").order("created_at", { ascending: true }),
        supabaseAuthed.from("tasks").select("*").order("due_date", { ascending: true }),
        supabaseAuthed.from("system_problems").select("*").order("created_at", { ascending: true }),
        supabaseAuthed.from("expenses").select("*").order("date", { ascending: false }).limit(RECENT_EXPENSES),
        supabaseAuthed.from("documents").select("*").order("created_at", { ascending: true }),
      ]);

    const homeContext = buildHomeContext(profile, systems || [], tasks || [], systemProblems || [], utcOffsetMinutes, {
      expenses: expenses || [],
      documents: documents || [],
    });
    const systemPrompt = buildSystemPrompt(homeContext);

    const storagePrefix = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/photos`;
    // deno-lint-ignore no-explicit-any
    const conversationMessages: any[] = messages.slice(-MAX_MESSAGES).map((m: { role: string; content: string; images?: unknown }) => {
      const role = m.role === "assistant" ? "assistant" : "user";
      // Photos the user attached to a message: only links to our own photo
      // storage are passed on to the model, and at most MAX_IMAGES_PER_MESSAGE.
      const imageUrls = role === "user" && Array.isArray(m.images)
        ? m.images.filter((u): u is string => typeof u === "string" && u.startsWith(`${storagePrefix}/`)).slice(0, MAX_IMAGES_PER_MESSAGE)
        : [];
      if (imageUrls.length === 0) return { role, content: m.content };
      // Responses API multimodal input: text part plus one input_image per
      // photo. The URLs are also listed as text, so the model can pass one
      // to a tool (photo_url) to attach it to a system, expense or document.
      // photoUrls is taken off again before the messages are sent.
      return {
        role,
        photoUrls: imageUrls,
        content: [
          {
            type: "input_text",
            text: `${m.content || "(photo attached)"}\n\n[Attached photo URLs, in order: ${imageUrls.join(" ")}]`,
          },
          ...imageUrls.map((url) => ({ type: "input_image", image_url: url })),
        ],
      };
    });
    // Every photo the user attached anywhere in the conversation, from their
    // own storage folder: the only files the tools may attach to a system,
    // expense or document.
    const attachedPhotoUrls = conversationMessages
      .flatMap((m) => m.photoUrls ?? [])
      .filter((u: string) => u.startsWith(`${storagePrefix}/${user.id}/`));
    for (const m of conversationMessages) delete m.photoUrls;

    // An error propagates to the outer catch and returns a 500, so a broken
    // path isn't masked.
    const model = MODEL;
    const { reply, actionsPerformed, usage } = await runOpenAILoop(openaiKey, model, systemPrompt, conversationMessages, supabaseAuthed, {
      attachedPhotoUrls,
    });
    console.log(`answered by ${model}, tokens:`, JSON.stringify(usage));

    // Best-effort: the answer is already paid for, so a failed write here
    // shouldn't take it away from the user. It's logged instead.
    if (claimId) {
      const { error: usageError } = await admin
        .from("ai_usage")
        .update({
          model,
          input_tokens: usage.input,
          cached_input_tokens: usage.cachedInput,
          output_tokens: usage.output,
          reasoning_tokens: usage.reasoning,
          total_tokens: usage.total,
        })
        .eq("id", claimId);
      if (usageError) console.log("Could not record token usage:", usageError.message);
    }

    return new Response(JSON.stringify({ reply, actionsPerformed, model }), {
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  } catch (err) {
    if (admin && claimId) await admin.from("ai_usage").delete().eq("id", claimId);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }), {
      status: 500,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }
});
