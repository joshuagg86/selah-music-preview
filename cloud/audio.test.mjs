import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {authorizePlatform} from './platform-authority.mjs';
test('SQLite: version reservations and compare-and-swap',()=>{
 const d=new DatabaseSync(':memory:');d.exec(readFileSync('./audio-schema.sql','utf8'));
 const begin=(v,c='c',bytes=10,expires=1000)=>{d.exec('BEGIN');try{d.prepare('INSERT INTO audio_songs(church_id,song_id) VALUES(?,?) ON CONFLICT DO NOTHING').run(c,'s');d.prepare("INSERT INTO audio_versions(id,church_id,song_id,owner_uid,bytes,state,manifest,base_version,created,expires) VALUES(?,?,?,?,?,'staging',?,(SELECT active_version FROM audio_songs WHERE church_id=? AND song_id=?),?,?)").run(v,c,'s','u',bytes,'[]',c,'s',0,expires);d.exec('COMMIT');}catch(e){d.exec('ROLLBACK');throw e;}};
 const condition="EXISTS(SELECT 1 FROM audio_versions n JOIN audio_songs s ON s.church_id=n.church_id AND s.song_id=n.song_id WHERE n.id=? AND n.state='staging' AND n.expires>? AND s.active_version IS n.base_version)";
 const q=["UPDATE audio_versions SET state='retired',expires=? WHERE church_id=? AND song_id=? AND state='active' AND ","UPDATE audio_versions SET state='active' WHERE id=? AND ","UPDATE audio_songs SET active_version=? WHERE church_id=? AND song_id=? AND EXISTS(SELECT 1 FROM audio_versions WHERE id=? AND state='active')"];
 const worker=readFileSync('./audio-worker.mjs','utf8');for(const sql of [condition,...q])assert.ok(worker.includes(sql));
 const commit=(v,c='c',at=10)=>{d.exec('BEGIN');try{d.prepare(q[0]+condition).run(at+100,c,'s',v,at);const n=d.prepare(q[1]+condition).run(v,v,at).changes;d.prepare(q[2]).run(v,c,'s',v);d.exec('COMMIT');return n;}catch(e){d.exec('ROLLBACK');throw e;}};
 const active=(c='c')=>d.prepare('SELECT active_version FROM audio_songs WHERE church_id=? AND song_id=?').get(c,'s').active_version;
 begin('a');assert.equal(active(),null);assert.equal(commit('a'),1);begin('b');begin('c');assert.equal(commit('b'),1);assert.equal(commit('c'),0);assert.equal(active(),'b');begin('d','c',10,5);assert.equal(commit('d'),0);begin('e','other');assert.equal(commit('e','other'),1);assert.equal(active(),'b');d.exec('UPDATE audio_limits SET church_bytes=50,global_bytes=70');assert.throws(()=>begin('f','c',20),/church quota/);assert.throws(()=>begin('g','third',30),/global quota/);d.exec("UPDATE audio_versions SET state='deleting' WHERE id='c';DELETE FROM audio_versions WHERE id='c' AND state='deleting'");begin('h','c',20);assert.equal(d.prepare("SELECT COUNT(*) AS n FROM audio_versions WHERE church_id='c' AND song_id='s' AND state='active'").get().n,1);d.close();
});
test('Platform: scoped authorization, deny wrong role and inactive entitlement',async()=>{
 const original=globalThis.fetch;let result={uid:'u',churchId:'c',songId:'s',role:'owner',music:true,write:true};
 globalThis.fetch=async(url)=>{assert.ok(url.endsWith('/audioAccessV1'));return Response.json({result});};
 const env={ENABLE_AUDIO:'true',LOCAL_EMULATOR:'true',PLATFORM_FUNCTIONS_BASE:'http://127.0.0.1:5001/demo-selah-staging/us-central1'},req=new Request('http://localhost',{headers:{Authorization:'Bearer fictional'}});
 try{assert.equal((await authorizePlatform(req,env,'c','s',true)).uid,'u');result.role='musician';await assert.rejects(authorizePlatform(req,env,'c','s',true),{status:403});result.write=false;await authorizePlatform(req,env,'c','s',false);result.churchId='other';await assert.rejects(authorizePlatform(req,env,'c','s',false),{status:403});result.churchId='c';result.songId='other';await assert.rejects(authorizePlatform(req,env,'c','s',false),{status:403});result.songId='s';result.music=false;await assert.rejects(authorizePlatform(req,env,'c','s',false),{status:403});await assert.rejects(authorizePlatform(new Request('http://localhost'),env,'c','s',false),{status:401});await assert.rejects(authorizePlatform(req,{...env,ENABLE_AUDIO:'false'},'c','s',false),{status:503});}finally{globalThis.fetch=original;}
});
