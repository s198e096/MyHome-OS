// A minimal OAuth 2.1 (+ PKCE) authorization server, so any MyHouse OS
// user can connect their own account to the mcp-server MCP connector from
// claude.ai ("Sign in now"), instead of the single shared personal token
// the first version used. Acts as its own mini-router under one function:
//
//   GET  /mcp-oauth/.well-known/oauth-authorization-server  - AS metadata
//   POST /mcp-oauth/register                                - Dynamic Client Registration (RFC 7591),
//                                                              limited to Claude/ChatGPT (see redirect-uris.ts)
//   GET  /mcp-oauth/authorize                                - redirects to the login page (see LOGIN_PAGE_URL)
//   POST /mcp-oauth/authorize                                - verifies login, issues a code, redirects back
//   POST /mcp-oauth/token                                    - exchanges a code (or refresh_token) for an access token
//
// Deploy via `supabase functions deploy mcp-oauth --no-verify-jwt`, and
// turn off "Enforce JWT Verification" in the dashboard too - every one of
// these is hit either by claude.ai's backend or a user's browser with no
// Supabase session at all.
//
// Requires migration 0032_mcp_oauth.sql (mcp_oauth_clients/_codes/_tokens).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isAllowedRedirectUri, matchesRegisteredUri } from "./redirect-uris.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const CODE_TTL_MS = 5 * 60 * 1000;
const ACCESS_TOKEN_TTL_SECONDS = 60 * 60;
// The actual login form - a static file in the existing MyHouse OS web
// app's public/ folder, deployed on Vercel (see public/mcp-login.html at
// the repo root). Supabase forcibly downgrades any text/html response
// from an Edge Function on *.supabase.co to text/plain, so the form can't
// live here directly.
const LOGIN_PAGE_URL = "https://my-home-os.vercel.app/mcp-login.html";

function admin() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}

function anon() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
}

function json(body: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, ...extraHeaders, "Content-Type": "application/json" },
  });
}

function html(body: string, status = 200) {
  return new Response(body, { status, headers: { ...CORS_HEADERS, "Content-Type": "text/html; charset=utf-8" } });
}

function randomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

// PKCE's S256 challenge is base64url(sha256(code_verifier)) - base64url,
// not base64url(hex) - so this needs the raw digest bytes, not sha256Hex.
async function pkceChallengeFromVerifier(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const bytes = new Uint8Array(digest);
  let b64 = btoa(String.fromCharCode(...bytes));
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function redirectToLoginPage(params: Record<string, string>) {
  const target = new URL(LOGIN_PAGE_URL);
  for (const [k, v] of Object.entries(params)) if (v) target.searchParams.set(k, v);
  return new Response(null, { status: 302, headers: { ...CORS_HEADERS, Location: target.toString() } });
}

async function handleAuthorizeGet(url: URL) {
  const clientId = url.searchParams.get("client_id") || "";
  const redirectUri = url.searchParams.get("redirect_uri") || "";
  const state = url.searchParams.get("state") || "";
  const codeChallenge = url.searchParams.get("code_challenge") || "";
  const codeChallengeMethod = url.searchParams.get("code_challenge_method") || "S256";
  const responseType = url.searchParams.get("response_type") || "";

  if (responseType !== "code" || !clientId || !redirectUri || !codeChallenge) {
    return html("<p>Missing or invalid OAuth parameters.</p>", 400);
  }
  if (codeChallengeMethod !== "S256") {
    return html("<p>Only the S256 PKCE code_challenge_method is supported.</p>", 400);
  }

  const { data: client } = await admin().from("mcp_oauth_clients").select("*").eq("client_id", clientId).maybeSingle();
  if (!client || !matchesRegisteredUri(redirectUri, client.redirect_uris)) {
    return html("<p>Unknown client or redirect_uri.</p>", 400);
  }

  // Supabase forcibly rewrites any text/html response from an Edge
  // Function (or Storage) on the shared *.supabase.co domain to
  // text/plain with a locked-down CSP, specifically to stop phishing-style
  // pages being hosted there - confirmed via Supabase's own docs/GitHub
  // discussions. The actual login form lives on the existing MyHouse OS
  // web app (a normal Vercel-hosted static file, not subject to that
  // restriction) instead - see public/mcp-login.html in the web app repo.
  return redirectToLoginPage({ client_id: clientId, redirect_uri: redirectUri, state, code_challenge: codeChallenge, code_challenge_method: codeChallengeMethod });
}

// Takes a JSON body (fetched from the login page via a background
// fetch(), not a top-level form POST) and returns a JSON { redirect_to }
// for the page to navigate to itself, rather than a raw 302. claude.ai's
// desktop app opens this flow in a restricted embedded browser that only
// allows top-level navigation within the original domain and the final
// redirect_uri's domain — a plain cross-origin form POST (a top-level
// navigation to this function's own domain) got silently blocked there,
// confirmed via mcp-oauth's logs never showing the POST arrive at all. A
// background fetch() isn't a top-level navigation, so it isn't subject to
// that restriction; only the final window.location.href assignment is,
// and that one goes straight to the allowed redirect_uri.
async function handleAuthorizePost(req: Request, url: URL) {
  // deno-lint-ignore no-explicit-any
  const body: any = await req.json();
  const email = String(body.email || "").trim();
  const password = String(body.password || "");
  const clientId = String(body.client_id || "");
  const redirectUri = String(body.redirect_uri || "");
  const state = String(body.state || "");
  const codeChallenge = String(body.code_challenge || "");
  const codeChallengeMethod = String(body.code_challenge_method || "S256");

  const { data: client } = await admin().from("mcp_oauth_clients").select("*").eq("client_id", clientId).maybeSingle();
  if (!client || !matchesRegisteredUri(redirectUri, client.redirect_uris)) {
    return json({ error: "invalid_request", error_description: "Unknown client or redirect_uri." }, 400);
  }

  const { data: signInData, error: signInError } = await anon().auth.signInWithPassword({ email, password });
  if (signInError || !signInData.user) {
    const loginPage = new URL(LOGIN_PAGE_URL);
    for (const [k, v] of Object.entries({ client_id: clientId, redirect_uri: redirectUri, state, code_challenge: codeChallenge, code_challenge_method: codeChallengeMethod, error: "Incorrect email or password." })) {
      if (v) loginPage.searchParams.set(k, v);
    }
    return json({ redirect_to: loginPage.toString() });
  }

  const code = randomToken();
  const { error: insertError } = await admin().from("mcp_oauth_codes").insert({
    code,
    client_id: clientId,
    user_id: signInData.user.id,
    redirect_uri: redirectUri,
    code_challenge: codeChallenge,
    code_challenge_method: codeChallengeMethod,
    expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
  });
  if (insertError) return json({ error: "server_error", error_description: insertError.message }, 500);

  const redirect = new URL(redirectUri);
  redirect.searchParams.set("code", code);
  if (state) redirect.searchParams.set("state", state);
  // RFC 9207: must exactly equal the metadata's issuer, or ChatGPT rejects it.
  redirect.searchParams.set("iss", issuer(url));
  return json({ redirect_to: redirect.toString() });
}

async function handleRegister(req: Request) {
  // deno-lint-ignore no-explicit-any
  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid_client_metadata", error_description: "Body must be JSON." }, 400);
  }
  const redirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris.map(String) : [];
  if (redirectUris.length === 0) {
    return json({ error: "invalid_client_metadata", error_description: "redirect_uris is required." }, 400);
  }
  if (!redirectUris.every(isAllowedRedirectUri)) {
    console.warn("Rejected client registration", { client_name: body.client_name, redirect_uris: redirectUris });
    return json({ error: "invalid_redirect_uri", error_description: "This server only accepts connections from Claude and ChatGPT." }, 400);
  }

  const { data, error } = await admin()
    .from("mcp_oauth_clients")
    .insert({ client_name: body.client_name ? String(body.client_name) : null, redirect_uris: redirectUris })
    .select()
    .single();
  if (error) return json({ error: "server_error", error_description: error.message }, 500);

  return json(
    {
      client_id: data.client_id,
      client_id_issued_at: Math.floor(new Date(data.created_at).getTime() / 1000),
      client_name: data.client_name,
      redirect_uris: data.redirect_uris,
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    },
    201
  );
}

async function handleToken(req: Request) {
  const contentType = req.headers.get("Content-Type") || "";
  // deno-lint-ignore no-explicit-any
  let params: any;
  if (contentType.includes("application/json")) {
    params = await req.json();
  } else {
    const form = await req.formData();
    params = Object.fromEntries(form.entries());
  }

  const grantType = String(params.grant_type || "");

  if (grantType === "authorization_code") {
    const code = String(params.code || "");
    const redirectUri = String(params.redirect_uri || "");
    const codeVerifier = String(params.code_verifier || "");
    const clientId = String(params.client_id || "");

    const { data: codeRow } = await admin().from("mcp_oauth_codes").select("*").eq("code", code).maybeSingle();
    if (
      !codeRow ||
      codeRow.used_at ||
      new Date(codeRow.expires_at).getTime() < Date.now() ||
      codeRow.redirect_uri !== redirectUri ||
      (clientId && codeRow.client_id !== clientId)
    ) {
      return json({ error: "invalid_grant" }, 400);
    }

    const computedChallenge = await pkceChallengeFromVerifier(codeVerifier);
    if (computedChallenge !== codeRow.code_challenge) {
      return json({ error: "invalid_grant", error_description: "PKCE verification failed." }, 400);
    }

    await admin().from("mcp_oauth_codes").update({ used_at: new Date().toISOString() }).eq("code", code);

    const accessToken = randomToken();
    const refreshToken = randomToken();
    const { error: tokenError } = await admin().from("mcp_oauth_tokens").insert({
      client_id: codeRow.client_id,
      user_id: codeRow.user_id,
      access_token_hash: await sha256Hex(accessToken),
      refresh_token_hash: await sha256Hex(refreshToken),
      access_token_expires_at: new Date(Date.now() + ACCESS_TOKEN_TTL_SECONDS * 1000).toISOString(),
    });
    if (tokenError) return json({ error: "server_error", error_description: tokenError.message }, 500);

    return json({
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: ACCESS_TOKEN_TTL_SECONDS,
      refresh_token: refreshToken,
    });
  }

  if (grantType === "refresh_token") {
    const refreshToken = String(params.refresh_token || "");
    const refreshHash = await sha256Hex(refreshToken);
    const { data: tokenRow } = await admin().from("mcp_oauth_tokens").select("*").eq("refresh_token_hash", refreshHash).maybeSingle();
    if (!tokenRow || tokenRow.revoked_at) return json({ error: "invalid_grant" }, 400);

    // Refresh tokens don't expire, so without this a client registered
    // before the allowlist existed would keep its access forever.
    const { data: client, error: clientError } = await admin()
      .from("mcp_oauth_clients")
      .select("redirect_uris")
      .eq("client_id", tokenRow.client_id)
      .maybeSingle();
    if (clientError) return json({ error: "server_error", error_description: clientError.message }, 500);
    if (!client || !client.redirect_uris.every(isAllowedRedirectUri)) return json({ error: "invalid_grant" }, 400);

    const newAccessToken = randomToken();
    const { error: updateError } = await admin()
      .from("mcp_oauth_tokens")
      .update({
        access_token_hash: await sha256Hex(newAccessToken),
        access_token_expires_at: new Date(Date.now() + ACCESS_TOKEN_TTL_SECONDS * 1000).toISOString(),
      })
      .eq("id", tokenRow.id);
    if (updateError) return json({ error: "server_error", error_description: updateError.message }, 500);

    return json({
      access_token: newAccessToken,
      token_type: "Bearer",
      expires_in: ACCESS_TOKEN_TTL_SECONDS,
      refresh_token: refreshToken,
    });
  }

  return json({ error: "unsupported_grant_type" }, 400);
}

// Supabase's edge runtime terminates TLS before the request reaches Deno,
// so req.url (and therefore url.origin) reports "http://", not the
// "https://" every caller outside Supabase actually used. Every URL we
// hand back to a client must be https, or OAuth 2.1 clients will reject
// or fail to reach it.
function publicOrigin(url: URL) {
  return `https://${url.host}`;
}

function issuer(url: URL) {
  return `${publicOrigin(url)}/functions/v1/mcp-oauth`;
}

function metadata(url: URL) {
  const base = issuer(url);
  return json({
    issuer: base,
    authorization_endpoint: `${base}/authorize`,
    token_endpoint: `${base}/token`,
    registration_endpoint: `${base}/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    authorization_response_iss_parameter_supported: true,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });

  const url = new URL(req.url);
  // Supabase strips the "/functions/v1" prefix before invoking the
  // function, but keeps the function's own name in the path handed to it
  // (confirmed via a debug probe — req.url's pathname here is
  // "/mcp-oauth/..." , not "/functions/v1/mcp-oauth/..."). Strip either
  // form so this keeps working regardless.
  const path = url.pathname.replace(/^\/(functions\/v1\/)?mcp-oauth/, "") || "/";

  try {
    // Serve the same metadata at both the plain OAuth (RFC 8414) and
    // OpenID Connect discovery conventions — claude.ai's client tried only
    // the OIDC path (/.well-known/openid-configuration) and gave up on a
    // 404 without ever trying the other one.
    if (
      (path === "/.well-known/oauth-authorization-server" || path === "/.well-known/openid-configuration") &&
      req.method === "GET"
    ) {
      return metadata(url);
    }
    if (path === "/register" && req.method === "POST") return await handleRegister(req);
    if (path === "/authorize" && req.method === "GET") return await handleAuthorizeGet(url);
    if (path === "/authorize" && req.method === "POST") return await handleAuthorizePost(req, url);
    if (path === "/token" && req.method === "POST") return await handleToken(req);
    return json({ error: "not_found", path }, 404);
  } catch (err) {
    return json({ error: "server_error", error_description: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
