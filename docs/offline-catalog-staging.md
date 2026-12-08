# Offline catalog — staging integration, Dec 8 2026

The redesign and Preview 45 remain unchanged. The isolated local account screen at platform/login.html uses the existing Staging V7 issueOfflineLicenseV1 callable, in project demo-selah-staging only. It renews a signed Music lease after an authorized catalog refresh and saves a separate snapshot keyed by UID, church and device. Offline opens require the same verified cached Firebase user, explicit navigator.onLine === false and a pinned public JWK. The reader is strictly read-only. Sign-out removes the active lease; an online authorization error removes the active cache authorization. Reconnection discards offline view and rechecks the server.

## Test without real credentials
platform/offline-check.html runs a browser WebCrypto self-test using a fresh ephemeral signing key, fictional identities and in-memory records. This is not a real subscription or emulator integration test.

## Configure the local emulator only
1. Keep Staging V7 separate from production. Start the existing Auth, Firestore and Functions emulators with the V7 instructions.
2. Generate a P-256 test signing key outside the repository. Set SELAH_OFFLINE_TEST_PRIVATE_KEY in the emulator process environment. Export the matching public JWK and put it in the local copy of platform/offline-config.mjs as offlinePublicKey. Never commit the private key or replace the default null in public preview.
3. Serve the preview checkout on localhost. Sign in with a verified emulator test user and an active Music entitlement. Open the catalog; the status shows the license expiry if issuance succeeds.
4. With the page already loaded, simulate the browser being offline, then click Abrir repertorio sin conexión. Confirm there is no edit/delete control. Reconnect and verify that server permissions are checked again.

## Boundaries
This does not provide a fully installable offline PWA or cold start while disconnected; Firebase SDK and app-shell caching still need integration. Browser storage and device IDs are not tamper-proof; a signed lease is not instant revocation while disconnected. No production public key, signing secret, real Firebase functions deployment, payment change, R2 integration, or desktop licensing change. Do not deploy until rules, device registry, signed-key rotation, renewal, and emulator end-to-end tests are reviewed. Do not use cached profile or catalog as a substitute for server authorization. No offline writes.

## Reader workspace follow-up
The local account screen offers Abrir SELAH Music after catalog authorization. It opens a separate read-only version of the redesign with ChordPro sections, transposition, instrument preferences, pads/metronome and local rehearsal tools. Real owner/editor writes remain in the staging catalog form; service and shared audio APIs are not connected. A local-only service worker precaches the explicitly listed application and SDK assets; private API responses are never cached. Cold-start offline is now prepared, not verified end-to-end; cached Firebase Auth identity and signed lease remain mandatory. Test after the shell status confirms installation, then reload with network disabled. Pads not previously downloaded may be unavailable. No production changes.
