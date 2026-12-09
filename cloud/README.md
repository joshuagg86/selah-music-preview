# SELAH Music audio staging — disabled by default

Use ONLY audio-worker.mjs, audio-schema.sql and wrangler.audio.example.toml. The old worker.mjs/schema.sql/account-client.mjs are superseded prototypes; do not deploy them. SELAH Platform is the sole identity, church, membership, catalog and subscription authority. The Worker forwards the bearer token to audioAccessV1 (SELAH Platform Staging V8); production authorization requires those functions to enforce verified identity, active entitlement and membership on every request. No D1 account or billing tables are needed.

## Local integration
1. Use SELAH Platform Staging V8, which adds audioAccessV1. Run its Firebase emulators. Serve the preview on localhost:8080.
2. Copy wrangler.audio.example.toml locally, configure the local D1 binding and apply audio-schema.sql in local mode. Use Wrangler local R2 simulation, no remote bindings, no deploy.
3. Set ENABLE_AUDIO=true only locally and start the local Worker. Set platform/audio-config.mjs to the loopback Worker URL in the local checkout. Do not publish that configuration. The public preview remains disabled.
4. Sign in with a verified owner/editor and authorized Music entitlement; open a real emulator catalog song, import aligned audio tracks, select compression. Successful compression and decoding automatically save a local pending copy and attempt publication. Musicians can query and download the active version, with checksum validation, then save for offline use.
5. Test cross-tenant access, expired/suspended membership, musicians denied upload, stale version, failed upload, quota, cleanup, checksum, reconnect and cold start before deployment. Test a separate browser profile for each musician.
6. Quotas here are conservative **staging test values** (100 MiB per church, 512 MiB global), not final commercial limits. Reservations include unpublished and retired data until cleanup. This is not a billing cap.

## Boundaries
No Cloudflare account/bucket/database provisioned, no paid service activated, no production deployment. The real Firebase functions, local Worker and R2/D1 integration are not end-to-end tested. Authorization now uses one scoped callable, checking the song directly. No automatic deletion of active audio on song deletion or subscription expiry yet; do not promise retention/cleanup for those cases. Retry is offered after failed upload, not background synchronization. Pending uploads are local and scoped; closing the player may interrupt the request. Browser offline access requires signed lease. Review concurrency, in-flight upload cleanup, platform revocation, request limits, and storage accounting before production.

## Reproducible checks
With Node 22, run `npm run check` and `npm test` in cloud/. These check SQLite metadata invariants and mocked callable responses; they do not substitute for a real Wrangler + Firebase emulator test. V8 is a local staging package, not a production upgrade.
