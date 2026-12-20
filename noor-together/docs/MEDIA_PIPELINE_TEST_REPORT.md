# Media Pipeline Test Report (Phase 8.2)

Pipeline: upload sessions (reserve → content PUT → finalize) → R2 private objects →
variants (thumbnail/gallery) → authorized streaming. Code: `routes/memories-media.ts`,
`lib/memories.ts` (~lines 500–770). Tests: `phase7.test.ts` + `creative.test.ts` in API suite.

## Verified by tests (existing suite, passing in 8.2)

- Magic-byte sniffing server-side; declared-vs-detected mismatch → 415.
- Size caps: image 25MB, video 250MB/10min, audio 25MB, variant 12MB, export 50MB
  (`packages/memories/src/helpers.ts`); body limit 260MB on upload route.
- Quota: atomic reserve/commit/release with transactions; session creation reserves before
  insert; SHA-256+bytes dedupe returns existing asset; 30-min session TTL; recently-deleted
  30 days with restore/permanent-delete.
- Authorization: `requireUser + requireCouple`; media delivery recomputes spouse visibility
  from live references; legacy `/media/:id` cannot bypass private-memory visibility;
  `cache-control: private, no-store`, byte-range support.
- Exports (Creative PDF) assemble device-captured JPEG pages server-side into a real PDF.

## Fixed in 8.2

- **Metadata honesty (P1-04):** images are re-encoded on device (≤2560px JPEG) so
  `metadataRemoved:true` is true for them; video/audio upload raw and now send `false`;
  server forces `metadata_removed=0` for non-image kinds regardless of client claim and
  only inserts a completed metadata processing job when removal is recorded.
- **Variant quota (P2):** replacing a same-kind variant charged full bytes again; now
  charges only the net delta (credit on shrink).
- Dimensions/duration remain client-supplied (see below).

## Not tested / limitations

- **No chunked/resumable uploads:** client reads whole file into memory
  (`fetch(uri).arrayBuffer()`), worker buffers whole body — large videos risk device/worker
  memory failure well before quota. No progress/cancel/retry UI; interrupted upload =
  restart from zero (session TTL 30min).
- HEIC/unsupported codecs: MIME allowlist + magic bytes reject mismatches (415); HEIC from
  iOS library is re-encoded to JPEG by the picker path (images only), so HEIC should not
  reach the server from the app — direct API HEIC uploads retain metadata (server cannot
  strip; now honestly recorded as not removed for non-JPEG-re-encoded content only when
  kind≠image — image-kind direct uploads claiming removal are still client-trusted, P2).
- EXIF/GPS in shared **videos** can still reach the spouse and exports (no transcoding).
  Product decision needed: transcode-on-device or warn at pick time.
- Network switching / app termination mid-upload: no recovery test; temp objects cleaned by
  session expiry/abort paths.
- Duplicate-upload quota: dedupe releases reservation (tested).

## Conclusion

Integrity/auth/quota foundations: **pass**. Reliability at large-video scale and metadata
for video: **open P1/P2** as above. Do not claim resumable or stripped-video behaviour.
