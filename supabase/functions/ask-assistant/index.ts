// Powers the "Ask Anything" button on Home: a conversational assistant that
// answers questions grounded in the user's actual home data (their systems,
// property details, and upcoming tasks), using the OpenAI platform API.
// Deploy via the Supabase dashboard (Edge Functions -> Deploy a new
// function) or `supabase functions deploy ask-assistant`.
// Requires the OPENAI_API_KEY secret to be set on the project.
//
// Cost-saving routing: a quick classification call (SIMPLE_MODEL in llm.ts)
// decides whether the request is "simple" (directly answerable by one of
// the tools in tools.ts — add/list a system or task, complete a task, log
// an expense) or "complex" (anything needing real reasoning over the home
// data). Simple requests are answered by SIMPLE_MODEL; complex ones, and
// anything the classifier fails on, by COMPLEX_MODEL. The model that
// answered is logged and returned as `model` in the response.
//
// "Enforce JWT Verification" must be turned OFF for this function, since
// Supabase's gateway checks the JWT on the CORS preflight (OPTIONS) request
// too, and browsers never send auth headers on preflight - that check would
// reject the preflight before this code ever runs. Instead, the caller's
// identity is verified manually below using the SUPABASE_URL /
// SUPABASE_ANON_KEY that Supabase automatically injects into every function.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { classifyComplexity, COMPLEX_MODEL, runOpenAILoop, SIMPLE_MODEL } from "./llm.ts";
import { buildHomeContext, buildSystemPrompt } from "./home-context.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_MESSAGES = 20;
const MAX_IMAGES_PER_MESSAGE = 5;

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

    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiKey) throw new Error("OPENAI_API_KEY is not configured");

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
      // Responses API multimodal input: text part plus one input_image per photo.
      return {
        role,
        content: [
          { type: "input_text", text: m.content || "(photo attached)" },
          ...imageUrls.map((url) => ({ type: "input_image", image_url: url })),
        ],
      };
    });
    // Plain text of a message for the complexity classifier, whether its
    // content is a string or a list of input parts (photos attached).
    // deno-lint-ignore no-explicit-any
    const textOf = (m: any): string =>
      typeof m?.content === "string"
        ? m.content
        // deno-lint-ignore no-explicit-any
        : Array.isArray(m?.content) ? m.content.filter((p: any) => p.type === "input_text").map((p: any) => p.text).join("\n") : "";

    const latestUserMessage = textOf(conversationMessages[conversationMessages.length - 1]);
    // The assistant turn just before it, so a reply like "yes" or "no, the
    // dryer instead" is classified by what it answers, not on its own.
    const previousAssistantMessage =
      conversationMessages[conversationMessages.length - 2]?.role === "assistant"
        ? textOf(conversationMessages[conversationMessages.length - 2])
        : "";
    const complexity = await classifyComplexity(openaiKey, latestUserMessage, previousAssistantMessage);
    const model = complexity === "simple" ? SIMPLE_MODEL : COMPLEX_MODEL;
    console.log(`classified as "${complexity}" -> ${model}`);

    // No fallback between models: an error from either propagates to the
    // outer catch and returns a 500, so a broken path isn't masked.
    const { reply, actionsPerformed } = await runOpenAILoop(openaiKey, model, systemPrompt, conversationMessages, supabaseAuthed);
    console.log(`answered by ${model}`);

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
