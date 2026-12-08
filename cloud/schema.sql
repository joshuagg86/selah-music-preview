-- Isolated staging database only. No production migration.
PRAGMA foreign_keys=ON;
CREATE TABLE churches(id TEXT PRIMARY KEY, name TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1);
CREATE TABLE members(church_id TEXT NOT NULL REFERENCES churches(id), uid TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('owner','editor','musician')), active INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(church_id,uid));
CREATE TABLE songs(church_id TEXT NOT NULL REFERENCES churches(id), id TEXT NOT NULL, title TEXT NOT NULL, active_version TEXT, PRIMARY KEY(church_id,id));
CREATE TABLE versions(id TEXT PRIMARY KEY, church_id TEXT NOT NULL, song_id TEXT NOT NULL, owner_uid TEXT NOT NULL, bytes INTEGER NOT NULL CHECK(bytes>0 AND bytes<=104857600), state TEXT NOT NULL CHECK(state IN ('staging','active','retired')), manifest TEXT NOT NULL, created INTEGER NOT NULL, FOREIGN KEY(church_id,song_id) REFERENCES songs(church_id,id));
CREATE INDEX versions_church ON versions(church_id);
CREATE TRIGGER reserve_quota BEFORE INSERT ON versions BEGIN
 SELECT CASE WHEN (SELECT COALESCE(SUM(bytes),0) FROM versions WHERE church_id=NEW.church_id)+NEW.bytes>524288000 THEN RAISE(ABORT,'church quota') END;
 SELECT CASE WHEN (SELECT COALESCE(SUM(bytes),0) FROM versions)+NEW.bytes>5368709120 THEN RAISE(ABORT,'global quota') END;
END;
