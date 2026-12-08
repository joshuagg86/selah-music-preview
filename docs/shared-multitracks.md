# Shared multitracks — staging contract

No production Firebase or Supabase changes. No cloud account creation, billing or credentials. Existing Alabanza audio remains read-only.

## Proposed R2 architecture
- Private R2 bucket, no public access. A separate authenticated Worker API verifies Firebase ID tokens and reads authoritative church membership and song ownership from a new isolated backend. Never accept roles from localStorage, user-submitted church IDs, or demo accounts.
- Paths: churches/{churchId}/songs/{songId}/versions/{versionId}/{trackId}. Version and track IDs server-generated. Each version has an immutable manifest with ordered tracks, names, byte lengths, SHA-256, MIME, and audio duration. Only one active version per song.
- Owners and authorized editors may begin/upload/commit. Musicians with current membership may read the active manifest and download. A separate platform admin claim is required for privileged operations.
- Begin checks membership, song ownership, per-church quota and file limits. Reserve quota atomically before issuing short-lived presigned PUT URLs. Verify uploaded bytes and checksums before commit; old active version remains visible until commit succeeds. Abort and lifecycle cleanup for staging objects; no automatic deletion of previous versions without explicit retention policy.
- Reads authorize each request; signed GETs expire quickly. Browser downloads validate bytes/hash before atomic IndexedDB save. Local playback works without internet after download. Offline copies cannot be remotely revoked until a device reconnects.
- Proposed beta caps (not activated): 100 MiB per compressed version, 32 tracks, 500 MiB per church; server enforces global allocation and never relies on provider free-tier limits as a hard spend cap.
- Do not store Firebase tokens, R2 credentials or signed URLs in manifests or IndexedDB.
- Real publishing remains disabled until church-scoped identities, backend and quotas are deployed/tested. Demo uses explicit local-only simulation, no cross-device transfer.
