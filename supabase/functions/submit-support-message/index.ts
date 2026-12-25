// Backs the Support page's "Report a bug/File a complaint" and "Feedback &
// suggestions" forms. Saves the submission to support_messages (the
// durable record - never lost, even if the GitHub call below fails), then
// best-effort creates a real GitHub issue in this repo so submissions show
// up where the app is actually being worked on.
//
// Requires the GITHUB_TOKEN secret: a GitHub fine-grained personal access
// token scoped to just this repo, with Issues set to Read and write.
// Also emails the user a receipt confirmation from support@myhouseos.com via
// Resend. Requires the RESEND_API_KEY secret (and myhouseos.com verified in
// Resend). Optional: SUPPORT_FROM_EMAIL to override the sender.
// Deploy via `supabase functions deploy submit-support-message --no-verify-jwt`.
//
// "Enforce JWT Verification" must be OFF for this function (same reason as
// ask-assistant) - Supabase's gateway checks the JWT on the CORS preflight
// (OPTIONS) request too, and browsers/RN never send auth headers on
// preflight, so that check would reject every request before this code
// ever ran. The caller's identity is instead verified manually below.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { ownPhotoPath } from "../_shared/own-photo.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const GITHUB_REPO = "s198e096/MyHome-OS";
const VALID_TYPES = ["bug", "feedback"];
// The category chosen in the app's dropdown becomes the issue title prefix.
const TITLE_PREFIX: Record<string, string> = {
  bug: "[Bug]",
  complaint: "[Complaint]",
  feedback: "[Feedback]",
  suggestion: "[Suggestion]",
};
const VALID_CATEGORIES: Record<string, string[]> = {
  bug: ["bug", "complaint"],
  feedback: ["feedback", "suggestion"],
};

// Only accept photos the user uploaded to their own storage folder, capped, so
// a caller can't put outside links or arbitrary markdown/HTML into the issue or
// email.
function cleanPhotoUrls(input: unknown, userId: string): string[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((u): u is string => ownPhotoPath(u, userId) !== null)
    .slice(0, 5);
}

// Never throws - a failed issue creation shouldn't cost the user their
// submission, which is already safely saved by the time this runs.
async function createGithubIssue(category: string, message: string, meta: Record<string, string | undefined>, photoUrls: string[] = []) {
  const token = Deno.env.get("GITHUB_TOKEN");
  if (!token) {
    console.error("GITHUB_TOKEN is not configured - skipping issue creation.");
    return;
  }
  try {
    const firstLine = message.trim().split("\n")[0].slice(0, 80);
    const title = `${TITLE_PREFIX[category] || "[Support]"} ${firstLine}`;
    const body = [
      message.trim(),
      ...(photoUrls.length ? ["", ...photoUrls.map((u, i) => `![Attachment ${i + 1}](${u})`)] : []),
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

const SUPPORT_EMAIL = "support@myhouseos.com";
const escapeHtml = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Never throws - the submission is already saved.
async function sendConfirmationEmail(to: string | undefined, type: string, message: string, photoUrls: string[] = []) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || !to) {
    console.error("RESEND_API_KEY missing or user has no email - skipping confirmation email.");
    return;
  }
  try {
    const isBug = type === "bug";
    const what = isBug ? "bug report/complaint" : "feedback/suggestion";
    const from = Deno.env.get("SUPPORT_FROM_EMAIL") || `MyHome OS Support <${SUPPORT_EMAIL}>`;
    const text = `Hi,\n\nThanks for getting in touch - we've received your ${what} and our team will review it.\n\nWhat you sent us:\n\n${message}${photoUrls.length ? `\n\nAttached photos:\n${photoUrls.join("\n")}` : ""}\n\nIf you need to add anything, just reply to this email.\n\nMyHome OS Support`;
    const html = `<p>Hi,</p><p>Thanks for getting in touch - we've received your ${what} and our team will review it.</p><p><strong>What you sent us:</strong></p><blockquote style="white-space:pre-wrap">${escapeHtml(message)}</blockquote>${photoUrls.map((u) => `<p><img src="${escapeHtml(u)}" style="max-width:320px" alt="Attachment"></p>`).join("")}<p>If you need to add anything, just reply to this email.</p><p>MyHome OS Support</p>`;
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: SUPPORT_EMAIL,
        subject: `We received your ${what}`,
        text,
        html,
      }),
    });
    if (!resp.ok) console.error(`Confirmation email failed: ${resp.status} ${await resp.text()}`);
  } catch (err) {
    console.error("Confirmation email threw:", err);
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

    const { type, category, message, photoUrls: rawPhotoUrls, appVersion, platform } = await req.json();
    const photoUrls = cleanPhotoUrls(rawPhotoUrls, user.id);
    const trimmed = String(message || "").trim();
    if (!VALID_TYPES.includes(type) || !trimmed) {
      return new Response(JSON.stringify({ error: "type and message are required" }), {
        status: 400,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    // Older app builds don't send a category - fall back to the form's own.
    const issueCategory = VALID_CATEGORIES[type].includes(category) ? category : type;

    const { error: insertError } = await supabaseAuthed.from("support_messages").insert({
      type,
      message: trimmed,
      photo_urls: photoUrls,
      app_version: appVersion || null,
      platform: platform || null,
    });
    if (insertError) throw insertError;

    // Best-effort - awaited so logs are useful, but its own failure never
    // surfaces to the caller; the submission above already succeeded.
    await createGithubIssue(issueCategory, trimmed, { userId: user.id, appVersion, platform }, photoUrls);

    await sendConfirmationEmail(user.email, type, trimmed, photoUrls);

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
