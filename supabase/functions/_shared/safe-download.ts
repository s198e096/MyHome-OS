// Downloads a PDF from a public website whose address we don't control (e.g.
// one found by an AI web search, which text in a photo could influence).
// Only https on the default port is allowed, every host - including the one
// each redirect points to - must resolve to public addresses only, and time
// and size are capped.
//
// Remaining gap: fetch() looks the host up again itself, so a hostile DNS
// server could answer differently the second time.

const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 20_000;

function isPublicIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT
  if (a === 169 && b === 254) return false; // link-local, cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

function isPublicIPv6(ip: string): boolean {
  // Public addresses are all in 2000::/3. That leaves out loopback, private,
  // link-local and IPv4-mapped ones.
  const groups = ip.toLowerCase().split(":");
  const first = parseInt(groups[0], 16);
  if (!(first >= 0x2000 && first <= 0x3fff)) return false;
  if (first === 0x2002) return false; // 6to4, wraps an IPv4 address
  if (first === 0x2001) {
    const second = groups[1] ? parseInt(groups[1], 16) : 0;
    if (second < 0x200 || second === 0xdb8) return false; // Teredo, special use, documentation
  }
  return true;
}

export function isPublicAddress(ip: string): boolean {
  return ip.includes(":") ? isPublicIPv6(ip) : isPublicIPv4(ip);
}

async function lookUp(host: string, type: "A" | "AAAA"): Promise<string[]> {
  try {
    return await Deno.resolveDns(host, type);
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) return []; // no record of this type
    throw err;
  }
}

async function assertPublicUrl(url: URL) {
  if (url.protocol !== "https:" || url.port || url.username || url.password) throw new Error("URL not allowed");
  const host = url.hostname;
  // A bare IP address is never a manufacturer's site.
  if (host.startsWith("[") || /^[\d.]+$/.test(host) || !host.includes(".")) throw new Error("Host not allowed");
  const addresses = (await Promise.all([lookUp(host, "A"), lookUp(host, "AAAA")])).flat();
  if (addresses.length === 0 || !addresses.every(isPublicAddress)) throw new Error("Host not allowed");
}

// Throws if the file can't be downloaded safely or isn't a PDF.
export async function downloadPublicPdf(startUrl: string, maxBytes: number): Promise<Uint8Array> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = new URL(startUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicUrl(url);
    const resp = await fetch(url, { redirect: "manual", signal });
    const location = resp.headers.get("location");
    if (resp.status >= 300 && resp.status < 400 && location) {
      await resp.body?.cancel();
      url = new URL(location, url);
      continue;
    }
    if (!resp.ok || !resp.body) {
      await resp.body?.cancel();
      throw new Error(`Download failed (${resp.status})`);
    }

    // Counted while reading, since content-length can be missing or wrong.
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of resp.body) {
      size += chunk.length;
      if (size > maxBytes) throw new Error("File too large");
      chunks.push(chunk);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    // The signature may come after a little leading junk.
    if (!new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).includes("%PDF-")) throw new Error("Not a PDF");
    return bytes;
  }
  throw new Error("Too many redirects");
}
