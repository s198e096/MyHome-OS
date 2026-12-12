// Backs the Support page's "Report a bug/File a complaint" and "Feedback &
// suggestions" forms. Saves the submission to support_messages (the
// durable record - never lost, even if the GitHub call below fails), then
// best-effort creates a real GitHub issue in this repo so submissions show
// up where the app is actually being worked on.
//
// Requires the GITHUB_TOKEN secret: a GitHub fine-grained personal access
// token scoped to just this repo, with Issues set to Read and write.
// Deploy via `supabase functions deploy submit-support-message --no-verify-jwt`.
//
// "Enforce JWT Verification" must be OFF for this function (same reason as
// ask-assistant) - Supabase's gateway checks the JWT on the CORS preflight
// (OPTIONS) request too, and browsers/RN never send auth headers on
// preflight, so that check would reject every request before this code
// ever ran. The caller's identity is instead verified manually below.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const GITHUB_REPO = "s198e096/MyHome-OS";
const VALID_TYPES = ["bug", "feedback"];
const TITLE_PREFIX: Record<string, string> = { bug: "[Bug/Complaint]", feedback: "[Feedback]" };

// Never throws - a failed issue creation shouldn't cost the user their
// submission, which is already safely saved by the time this runs.
async function createGithubIssue(type: string, message: string, meta: Record<string, string | undefined>) {
  const token = Deno.env.get("GITHUB_TOKEN");
  if (!token) {
    console.error("GITHUB_TOKEN is not configured - skipping issue creation.");
    return;
  }
  try {
    const firstLine = message.trim().split("\n")[0].slice(0, 80);
    const title = `${TITLE_PREFIX[type] || "[Support]"} ${firstLine}`;
    const body = [
      message.trim(),
      "",
      "---",
      `Submitted by user: ${meta.userId || "unknown"}`,
      meta.appVersion ? `App version: ${meta.appVersion}` : null,
      meta.platform ? `Platform: ${meta.platform}` : null,
    ].filter(Boolean).join("\n");

    const resp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/issues`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: JSON.stringify({ title, body }),
    });
    if (!resp.ok) console.error(`GitHub issue creation failed: ${resp.status} ${await resp.text()}`);
  } catch (err) {
    console.error("GitHub issue creation threw:", err);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });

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

    const { type, message, appVersion, platform } = await req.json();
    const trimmed = String(message || "").trim();
    if (!VALID_TYPES.includes(type) || !trimmed) {
      return new Response(JSON.stringify({ error: "type and message are required" }), {
        status: 400,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const { error: insertError } = await supabaseAuthed.from("support_messages").insert({
      type,
      message: trimmed,
      app_version: appVersion || null,
      platform: platform || null,
    });
    if (insertError) throw insertError;

    // Best-effort - awaited so logs are useful, but its own failure never
    // surfaces to the caller; the submission above already succeeded.
    await createGithubIssue(type, trimmed, { userId: user.id, appVersion, platform });

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }), {
      status: 500,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }
});
