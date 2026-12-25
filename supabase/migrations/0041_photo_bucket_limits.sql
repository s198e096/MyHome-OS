-- Limits what can be uploaded to the photos bucket, enforced by Supabase
-- Storage itself: images the app and the AI scans can read, plus PDF for the
-- manuals scan-system-label saves there, up to 20 MB each (keep in step with
-- MAX_MANUAL_BYTES in that function). Files already stored are not affected.
--
-- HEIC is left out: the mobile app converts photos to JPEG before uploading,
-- but the older web app doesn't, so HEIC uploads from there are now refused.
--
-- Run this once in the Supabase SQL Editor.
update storage.buckets
set file_size_limit = 20971520,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']
where id = 'photos';
