# Staging deployment — disabled by default

Do not deploy against the Alabanza production Firebase project. Create an isolated Firebase project for new multi-tenant accounts, D1 database and private R2 bucket only after explicit owner approval. R2 requires a billing profile and may bill overages. Do not activate a subscription automatically.

1. Install dependencies with npm install and run npm run check.
2. Copy wrangler.example.toml to wrangler.toml; replace the project and database placeholders. Keep Workers Free unless explicitly approved otherwise.
3. Apply schema.sql only to the isolated database.
4. Provision a test church and test Firebase UID through a trusted operator, not through client-provided roles. Register a test song.
5. Deploy Worker only after approval. Test unauthenticated access, cross-church access, musician upload denial, mismatched checksum, incomplete commit, quota and concurrent uploads before wiring the UI.
6. Real publication must be automatic after verified compression, with visible upload progress and pending/retry state. Retain local copy when upload fails. No manual publish button.
7. Never expose R2 access keys or service credentials in GitHub Pages. No migration or write access to the existing Alabanza library.

Outstanding before production: staging object expiry/cleanup, request-rate limits, bounded upload body handling, membership lifecycle and invitation management, revocation handling, atomic concurrent commit tests, actual browser/device tests. Existing quota triggers are storage reservations, not a comprehensive spending cap. No billing guarantee.
