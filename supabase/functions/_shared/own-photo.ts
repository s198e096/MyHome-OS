// Shared by every function that accepts photo URLs from the app. A URL sent by
// the caller must never be fetched as is, or any signed-in user could make our
// server request an address of their choosing (SSRF). Instead the URL is only
// used to work out which file in the caller's own folder of the `photos`
// bucket is meant, and the file is then read through the storage API.

const BUCKET = "photos";

// The app uploads JPEGs at most 1600px wide, which are far smaller than this.
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export type LoadedPhoto = { bytes: Uint8Array; mediaType: string };

// The storage path ("<user id>/<file>") of a photo the user uploaded, or null
// for anything else: another site, another user's folder, a subfolder, or a URL
// with "..", percent-encoding or a query string in it. `userId` must come from
// the verified token, never from the request body.
export function ownPhotoPath(url: unknown, userId: string): string | null {
  if (typeof url !== "string") return null;
  const prefix = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/${BUCKET}/${userId}/`;
  if (!url.startsWith(prefix)) return null;
  const name = url.slice(prefix.length);
  return /^[\w-]+\.\w+$/.test(name) ? `${userId}/${name}` : null;
}

// The image type according to the file's own first bytes, since the extension
// and content type are only what the uploader claimed. Null if it isn't one of
// the formats Claude can read.
export function sniffImageType(bytes: Uint8Array): string | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && ascii(1, 8) === "PNG\r\n\x1a\n") return "image/png";
  if (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a") return "image/gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

// Reads a photo at a path returned by ownPhotoPath. `supabase` should be the
// client signed in as the user, so storage policies apply too. Every failure
// gives the caller the same message; the reason is only logged.
export async function loadOwnPhoto(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  path: string
): Promise<LoadedPhoto> {
  const fail = (reason: string) => {
    console.error("photo rejected:", path, "|", reason);
    return new Error("Could not read the photo");
  };
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error || !data) throw fail(error?.message || "no data");
  if (data.size > MAX_PHOTO_BYTES) throw fail(`too large (${data.size} bytes)`);
  const bytes = new Uint8Array(await data.arrayBuffer());
  const mediaType = sniffImageType(bytes);
  if (!mediaType) throw fail("not a JPEG, PNG, GIF or WebP image");
  return { bytes, mediaType };
}
