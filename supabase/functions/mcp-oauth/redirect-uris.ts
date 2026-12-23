// The only places this authorization server will ever send an authorization
// code. /register is unauthenticated (that's how Dynamic Client Registration
// works) and client_name is self-reported, so the redirect URI is what
// actually restricts access to Claude and ChatGPT: another app can claim to
// be Claude, but the code would still be delivered to Claude, not to it.
//
// Deliberately matched against the raw string rather than a parsed URL, so
// userinfo, query strings, fragments, and lookalike hosts can't slip through.

const HOSTED_REDIRECT_URIS = new Set([
  // claude.ai web, Desktop, mobile, and Cowork
  "https://claude.ai/api/mcp/auth_callback",
  // ChatGPT, when the server supports RFC 9207 issuer identification (we do)
  "https://chatgpt.com/connector_platform_oauth_redirect",
]);

// ChatGPT's per-connection callback, used by connections made before this
// server advertised issuer identification.
const CHATGPT_CALLBACK_ID_URI = /^https:\/\/chatgpt\.com\/connector\/oauth\/[A-Za-z0-9_-]+$/;

// Claude Code listens on a random local port each session (RFC 8252).
const LOOPBACK_URI = /^http:\/\/(localhost|127\.0\.0\.1)(?::\d{1,5})?\/callback$/;

export function isAllowedRedirectUri(uri: string): boolean {
  return HOSTED_REDIRECT_URIS.has(uri) || CHATGPT_CALLBACK_ID_URI.test(uri) || LOOPBACK_URI.test(uri);
}

// Whether a requested redirect_uri is both allowed and one this client
// registered. Exact match, except that loopback URIs ignore the port.
export function matchesRegisteredUri(requested: string, registered: string[]): boolean {
  if (!isAllowedRedirectUri(requested)) return false;
  if (registered.includes(requested)) return true;
  const loopbackHost = requested.match(LOOPBACK_URI)?.[1];
  return !!loopbackHost && registered.some((uri) => uri.match(LOOPBACK_URI)?.[1] === loopbackHost);
}
