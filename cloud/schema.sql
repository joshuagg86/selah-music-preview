-- Isolated staging database only. No production migration.
PRAGMA foreign_keys=ON;
CREATE TABLE churches(id TEXT PRIMARY KEY, name TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, storage_limit INTEGER NOT NULL DEFAULT 5368709120 CHECK(storage_limit>0));
CREATE TABLE members(church_id TEXT NOT NULL REFERENCES churches(id), uid TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('owner','editor','musician')), active INTEGER NOT NULL DEFAULT 1, display_name TEXT NOT NULL DEFAULT '', instruments TEXT NOT NULL DEFAULT '[]', PRIMARY KEY(church_id,uid));
CREATE TABLE subscriptions(church_id TEXT PRIMARY KEY REFERENCES churches(id), plan TEXT NOT NULL DEFAULT 'selah_bundle' CHECK(plan IN ('selah_projection','selah_music','selah_bundle')), price_minor INTEGER NOT NULL DEFAULT 15000 CHECK((plan='selah_bundle' AND price_minor=15000) OR (plan IN ('selah_projection','selah_music') AND price_minor=10000)), currency TEXT NOT NULL DEFAULT 'MXN', status TEXT NOT NULL CHECK(status IN ('beta','active','past_due','expired','cancelled')), valid_until INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE registration_requests(uid TEXT PRIMARY KEY, church_id TEXT NOT NULL UNIQUE REFERENCES churches(id), created INTEGER NOT NULL);
CREATE TABLE platform_admins(uid TEXT PRIMARY KEY, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE invitations(id TEXT PRIMARY KEY, church_id TEXT NOT NULL REFERENCES churches(id), token_hash TEXT UNIQUE NOT NULL, email TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('editor','musician')), instruments TEXT NOT NULL DEFAULT '[]', expires INTEGER NOT NULL, redeemed_by TEXT, created_by TEXT NOT NULL);
CREATE TABLE songs(church_id TEXT NOT NULL REFERENCES churches(id), id TEXT NOT NULL, title TEXT NOT NULL, active_version TEXT, PRIMARY KEY(church_id,id));
CREATE TABLE versions(id TEXT PRIMARY KEY, church_id TEXT NOT NULL, song_id TEXT NOT NULL, owner_uid TEXT NOT NULL, bytes INTEGER NOT NULL CHECK(bytes>0 AND bytes<=104857600), state TEXT NOT NULL CHECK(state IN ('staging','active','retired')), manifest TEXT NOT NULL, created INTEGER NOT NULL, FOREIGN KEY(church_id,song_id) REFERENCES songs(church_id,id));
CREATE INDEX versions_church ON versions(church_id);
CREATE TRIGGER reserve_quota BEFORE INSERT ON versions BEGIN
 SELECT CASE WHEN (SELECT COALESCE(SUM(bytes),0) FROM versions WHERE church_id=NEW.church_id)+NEW.bytes>(SELECT storage_limit FROM churches WHERE id=NEW.church_id) THEN RAISE(ABORT,'church quota') END;
 SELECT CASE WHEN (SELECT COALESCE(SUM(bytes),0) FROM versions)+NEW.bytes>5368709120 THEN RAISE(ABORT,'global quota') END;
END;
