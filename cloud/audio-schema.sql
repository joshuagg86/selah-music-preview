-- NEW isolated audio metadata database. Not a migration of the obsolete account database.
PRAGMA foreign_keys=ON;
CREATE TABLE audio_songs(church_id TEXT NOT NULL,song_id TEXT NOT NULL,active_version TEXT,PRIMARY KEY(church_id,song_id));
CREATE TABLE audio_versions(id TEXT PRIMARY KEY,church_id TEXT NOT NULL,song_id TEXT NOT NULL,owner_uid TEXT NOT NULL,bytes INTEGER NOT NULL CHECK(bytes>0 AND bytes<=104857600),state TEXT NOT NULL CHECK(state IN ('staging','active','retired','deleting')),manifest TEXT NOT NULL,base_version TEXT,created INTEGER NOT NULL,expires INTEGER NOT NULL,FOREIGN KEY(church_id,song_id) REFERENCES audio_songs(church_id,song_id));
CREATE INDEX audio_versions_scope ON audio_versions(church_id,song_id,state);
CREATE INDEX audio_versions_cleanup ON audio_versions(state,expires);
CREATE UNIQUE INDEX one_active_audio ON audio_versions(church_id,song_id) WHERE state='active';
CREATE TABLE audio_limits(id INTEGER PRIMARY KEY CHECK(id=1),global_bytes INTEGER NOT NULL CHECK(global_bytes>0),church_bytes INTEGER NOT NULL CHECK(church_bytes>0));
-- Conservative staging-only test ceiling; administrator must explicitly configure it.
INSERT INTO audio_limits VALUES(1,536870912,104857600);
CREATE TRIGGER reserve_audio_quota BEFORE INSERT ON audio_versions BEGIN
 SELECT CASE WHEN (SELECT COALESCE(SUM(bytes),0) FROM audio_versions WHERE church_id=NEW.church_id)+NEW.bytes>(SELECT church_bytes FROM audio_limits WHERE id=1) THEN RAISE(ABORT,'church quota') END;
 SELECT CASE WHEN (SELECT COALESCE(SUM(bytes),0) FROM audio_versions)+NEW.bytes>(SELECT global_bytes FROM audio_limits WHERE id=1) THEN RAISE(ABORT,'global quota') END;
END;
