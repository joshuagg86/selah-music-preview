import {authorizePlatform} from './platform-authority.mjs';
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const fail=(status,message)=>Object.assign(Error(message),{status});
const json=(x,status=200)=>Response.json(x,{status});
const key=(c,s,v,t)=>['churches',c,'songs',s,'versions',v,t].join('/');
const now=()=>Date.now();
const deadline=2*3600000;
const trackLimit=32*1024*1024;
const db=(env,q,...args)=>env.DB.prepare(q).bind(...args);
async function manifest(req){const reader=req.body?.getReader();if(!reader)throw fail(400,'Manifest required');let n=0,parts=[];try{while(true){const x=await reader.read();if(x.done)break;n+=x.value.length;if(n>65536){await reader.cancel();throw fail(413,'Manifest too large');}parts.push(x.value);}const bytes=new Uint8Array(n);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length;}return JSON.parse(new TextDecoder().decode(bytes));}catch(e){throw e.status?e:fail(400,'Invalid manifest');}finally{reader.releaseLock();}}
function normalize(x){if(!Array.isArray(x)||!x.length||x.length>32)throw fail(400,'Invalid track count');return x.map(t=>{if(!t||typeof t.name!=='string'||!t.name.trim()||t.name.length>120||!Number.isSafeInteger(t.bytes)||t.bytes<=0||t.bytes>trackLimit||!/^[a-f0-9]{64}$/.test(t.sha256)||!['audio/ogg','audio/mp4','audio/aac'].includes(t.mime))throw fail(400,'Invalid track');return {id:crypto.randomUUID(),name:t.name.trim(),bytes:t.bytes,sha256:t.sha256,mime:t.mime};});}
async function route(req,env,authorize=authorizePlatform){
 if(env.ENABLE_AUDIO!=='true')throw fail(503,'Audio service disabled');
 const p=new URL(req.url).pathname.split('/').filter(Boolean),method=req.method;
 if(p[0]!=='churches'||!id(p[1]))throw fail(404,'Not found');const c=p[1];
 if(p.length===3&&p[2]==='storage'&&method==='GET'){
 await authorize(req,env,c,null,false);const u=await db(env,'SELECT COALESCE(SUM(bytes),0) AS bytes,COALESCE(SUM(CASE WHEN state=\'active\' THEN bytes ELSE 0 END),0) AS active_bytes FROM audio_versions WHERE church_id=?',c).first(),l=await db(env,'SELECT church_bytes FROM audio_limits WHERE id=1').first();return json({bytes:u.bytes,activeBytes:u.active_bytes,limit:l.church_bytes});}
 const [, ,collection,s,action,v,t]=p;if(collection!=='songs'||!id(s)||p.length>7)throw fail(404,'Not found');
 const actor=await authorize(req,env,c,s,method!=='GET');
 const song=await db(env,'SELECT active_version FROM audio_songs WHERE church_id=? AND song_id=?',c,s).first();
 if(method==='GET'&&p.length===5&&action==='active'){
 if(!song?.active_version)return json({version:null});const row=await db(env,"SELECT * FROM audio_versions WHERE id=? AND church_id=? AND song_id=? AND state='active'",song.active_version,c,s).first();if(!row)throw fail(409,'Version unavailable');return json({version:row.id,tracks:JSON.parse(row.manifest),bytes:row.bytes});}
 if(method==='POST'&&p.length===5&&action==='begin'){
 const x=await manifest(req),tracks=normalize(x.tracks),bytes=tracks.reduce((n,t)=>n+t.bytes,0);if(bytes>104857600)throw fail(413,'Version too large');
 const version=crypto.randomUUID(),at=now();
 try{await env.DB.batch([db(env,'INSERT INTO audio_songs(church_id,song_id) VALUES(?,?) ON CONFLICT DO NOTHING',c,s),db(env,"INSERT INTO audio_versions(id,church_id,song_id,owner_uid,bytes,state,manifest,base_version,created,expires) VALUES(?,?,?,?,?,'staging',?,(SELECT active_version FROM audio_songs WHERE church_id=? AND song_id=?),?,?)",version,c,s,actor.uid,bytes,JSON.stringify(tracks),c,s,at,at+deadline)]);}catch(e){if(String(e.message).includes('quota'))throw fail(409,'Storage quota reached');throw e;}return json({version,tracks},201);}
 if(action!=='versions'||!id(v)||p.length!==7)throw fail(404,'Not found');
 const row=await db(env,'SELECT * FROM audio_versions WHERE id=? AND church_id=? AND song_id=?',v,c,s).first();if(!row)throw fail(404,'Version not found');const tracks=JSON.parse(row.manifest);
 if(method==='GET'&&id(t)){if(row.state!=='active'||song?.active_version!==v)throw fail(404,'Version unavailable');const tr=tracks.find(x=>x.id===t);if(!tr)throw fail(404,'Track not found');const obj=await env.AUDIO.get(key(c,s,v,t));if(!obj||obj.size!==tr.bytes)throw fail(409,'Track unavailable');return new Response(obj.body,{headers:{'Content-Type':tr.mime,'Content-Length':String(tr.bytes),'Cache-Control':'private, no-store'}});}
 if(method==='POST'&&t==='commit'&&row.state==='active'&&song?.active_version===v&&row.owner_uid===actor.uid)return json({version:v,tracks,bytes:row.bytes});
 if(row.owner_uid!==actor.uid||row.state!=='staging'||row.expires<=now())throw fail(409,'Upload expired or unavailable');
 if(method==='PUT'&&id(t)&&!['commit','abort'].includes(t)){
 const tr=tracks.find(x=>x.id===t);if(!tr)throw fail(404,'Track not found');if(Number(req.headers.get('Content-Length'))!==tr.bytes||!req.body)throw fail(400,'Invalid length');
 // Same version/track only accepts its declared SHA-256. Retrying identical bytes is safe.
 await env.AUDIO.put(key(c,s,v,t),req.body,{sha256:tr.sha256,httpMetadata:{contentType:tr.mime},customMetadata:{sha256:tr.sha256}});
 const fresh=await db(env,'SELECT state FROM audio_versions WHERE id=?',v).first();if(!fresh||fresh.state==='deleting'){await env.AUDIO.delete(key(c,s,v,t));throw fail(409,'Upload expired');}return json({ok:true});}
 if(method==='POST'&&t==='commit'){
 for(const tr of tracks){const o=await env.AUDIO.head(key(c,s,v,tr.id));if(!o||o.size!==tr.bytes||o.customMetadata?.sha256!==tr.sha256)throw fail(409,'Incomplete version');}
 await authorize(req,env,c,s,true);const at=now();
 // All changes run in one D1 transaction. Compare-and-swap prevents concurrent replacement.
 const condition="EXISTS(SELECT 1 FROM audio_versions n JOIN audio_songs s ON s.church_id=n.church_id AND s.song_id=n.song_id WHERE n.id=? AND n.state='staging' AND n.expires>? AND s.active_version IS n.base_version)";
 const result=await env.DB.batch([
 db(env,"UPDATE audio_versions SET state='retired',expires=? WHERE church_id=? AND song_id=? AND state='active' AND "+condition,at+deadline,c,s,v,at),
 db(env,"UPDATE audio_versions SET state='active' WHERE id=? AND "+condition,v,v,at),
 db(env,"UPDATE audio_songs SET active_version=? WHERE church_id=? AND song_id=? AND EXISTS(SELECT 1 FROM audio_versions WHERE id=? AND state='active')",v,c,s,v)
 ]);
 if(!result[1].meta.changes)throw fail(409,'Another version was published. Refresh and retry.');return json({version:v,tracks,bytes:row.bytes});}
 if(method==='POST'&&t==='abort'){await db(env,"UPDATE audio_versions SET state='deleting',expires=? WHERE id=? AND state='staging'",now()+deadline,v).run();return json({ok:true});}
 throw fail(405,'Unsupported method');
}
async function cleanup(env){if(env.ENABLE_AUDIO!=='true')return;const at=now();await db(env,"UPDATE audio_versions SET state='deleting',expires=? WHERE state IN ('staging','retired') AND expires<=?",at+deadline,at).run();const rows=await db(env,"SELECT * FROM audio_versions WHERE state='deleting' AND expires<=? LIMIT 20",at).all();for(const row of rows.results){try{await env.AUDIO.delete(JSON.parse(row.manifest).map(t=>key(row.church_id,row.song_id,row.id,t.id)));await db(env,"DELETE FROM audio_versions WHERE id=? AND state='deleting'",row.id).run();}catch{/* Keep reservation until cleanup succeeds. */}}}
export {route,cleanup};
export default {async fetch(req,env){const origin=req.headers.get('Origin');if(!env.ALLOWED_ORIGIN||(origin&&origin!==env.ALLOWED_ORIGIN))return json({error:'Origin not allowed'},403);const headers={'Access-Control-Allow-Origin':env.ALLOWED_ORIGIN,'Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type','Vary':'Origin','Cache-Control':'no-store'};if(req.method==='OPTIONS')return new Response(null,{status:204,headers});let res;try{res=await route(req,env);}catch(e){res=json({error:e.status?e.message:'Internal error'},e.status||500);}for(const [k,v] of Object.entries(headers))res.headers.set(k,v);return res;},scheduled(event,env,ctx){ctx.waitUntil(cleanup(env));}};
