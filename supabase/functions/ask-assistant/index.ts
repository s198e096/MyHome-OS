// Powers the "Ask Anything" button on Home: a conversational assistant that
// answers questions grounded in the user's actual home data (their systems,
// property details, and upcoming tasks), using the same Claude API already
// used for the system-label photo scan. Deploy via the Supabase dashboard
// (Edge Functions -> Deploy a new function) or
// `supabase functions deploy ask-assistant`.
// Requires the ANTHROPIC_API_KEY secret to be set on the project.
//
// Cost-saving routing: a quick classification call decides whether the
// request is "simple" (directly answerable by one of the tools in tools.ts
// — add/list a system or task, complete a task, log an expense) or
// "complex" (anything needing real reasoning over the home data). Simple
// requests go to a free OpenRouter model instead of Claude; complex ones go
// straight to Claude. If OPENROUTER_API_KEY isn't set, or the OpenRouter
// call fails or returns something unusable, this always falls back to the
// normal Claude path — so OpenRouter is an optional cost optimization,
// never a dependency. See llm.ts for the free-model id, which needs
// occasional verification since OpenRouter's free catalog changes over
// time.
//
// "Enforce JWT Verification" must be turned OFF for this function, since
// Supabase's gateway checks the JWT on the CORS preflight (OPTIONS) request
// too, and browsers never send auth headers on preflight - that check would
// reject the preflight before this code ever runs. Instead, the caller's
// identity is verified manually below using the SUPABASE_URL /
// SUPABASE_ANON_KEY that Supabase automatically injects into every function.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { classifyComplexity, runClaudeLoop, runOpenRouterLoop } from "./llm.ts";
import { buildHomeContext, buildSystemPrompt } from "./home-context.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_MESSAGES = 20;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: CORS_HEADERS });
  }

  // The Free plan allows 10 questions per rolling 24 hours. The count lives in
  // the database (claim_ai_use, migration 0031) so it can't be bypassed from
  // the app; paid plans come back as unlimited. A use is claimed up front and
  // handed back below if the question then fails, so errors don't cost the
  // user one of their questions.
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

    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!anthropicKey) throw new Error("ANTHROPIC_API_KEY is not configured");

    admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: claim, error: claimError } = await admin.rpc("claim_ai_use", { p_user_id: user.id, p_kind: "chat" });
    if (claimError) throw new Error(`Could not check your plan: ${claimError.message}`);
    if (!claim.allowed) {
      return new Response(
        JSON.stringify({
          error: `You've used your ${claim.limit} free questions for today.`,
          code: "limit_reached",
          kind: "chat",
          limit: claim.limit,
          resetsAt: claim.resetsAt,
        }),
        { status: 429, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }
    claimId = claim.claimId ?? null;

    const [{ data: profile }, { data: systems }, { data: tasks }, { data: systemProblems }] = await Promise.all([
      supabaseAuthed.from("profiles").select("*").eq("user_id", user.id).maybeSingle(),
      supabaseAuthed.from("systems").select("*").order("created_at", { ascending: true }),
      supabaseAuthed.from("tasks").select("*").order("due_date", { ascending: true }),
      supabaseAuthed.from("system_problems").select("*").order("created_at", { ascending: true }),
    ]);

    const homeContext = buildHomeContext(profile, systems || [], tasks || [], systemProblems || [], utcOffsetMinutes);
    const systemPrompt = buildSystemPrompt(homeContext);

    const conversationMessages = messages.slice(-MAX_MESSAGES).map((m: { role: string; content: string }) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content,
    }));

    // Route cheaply-classified "simple" requests (directly answerable by one
    // of the tools in tools.ts) to a free OpenRouter model instead of
    // Claude; anything else goes to Claude. TEMPORARY while debugging the
    // OpenRouter path: no fallback on failure here — an OpenRouter error
    // propagates up to the outer catch and returns a 500, instead of being
    // silently swallowed and masked by a Claude retry. Put the try/catch
    // back around runOpenRouterLoop (falling back to runClaudeLoop on
    // failure) once that path is confirmed working.
    const openrouterKey = Deno.env.get("OPENROUTER_API_KEY");
    let result: { reply: string; actionsPerformed: string[] } | null = null;
    // Which path actually answered — returned in the response below so this
    // is visible per-request without digging through function logs.
    let source: "openrouter" | "claude" = "claude";

    if (openrouterKey) {
      const latestUserMessage = String(conversationMessages[conversationMessages.length - 1]?.content ?? "");
      const complexity = await classifyComplexity(openrouterKey, latestUserMessage);
      console.log(`classified as "${complexity}"`);
      if (complexity === "simple") {
        result = await runOpenRouterLoop(openrouterKey, systemPrompt, conversationMessages, supabaseAuthed);
        source = "openrouter";
      }
    }

    if (!result) {
      result = await runClaudeLoop(anthropicKey, systemPrompt, conversationMessages, supabaseAuthed);
      source = "claude";
    }
    console.log(`answered by ${source}`);
    const { reply, actionsPerformed } = result;

    return new Response(JSON.stringify({ reply, actionsPerformed, source }), {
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
