// Staging only. Requires explicitly provisioned Firebase project, D1 and private R2.
import { createRemoteJWKSet, jwtVerify } from 'jose';
const jwks=createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const err=(status,message)=>Object.assign(new Error(message),{status});
const json=(body,status=200)=>Response.json(body,{status});
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
async function identity(req,env){
 const token=req.headers.get('Authorization')?.match(/^Bearer ([^\s]+)$/)?.[1];
 if(!token||!env.FIREBASE_PROJECT)throw err(401,'Authentication required');
 try{const {payload}=await jwtVerify(token,jwks,{issuer:'https://securetoken.google.com/'+env.FIREBASE_PROJECT,audience:env.FIREBASE_PROJECT,algorithms:['RS256'],requiredClaims:['sub','iat','exp','auth_time']});if(!payload.sub||payload.sub.length>128||payload.auth_time>Date.now()/1000||payload.iat>Date.now()/1000)throw Error();return payload.sub;}catch{throw err(401,'Invalid token');}
}
async function member(env,church,uid,write=false){
 const m=await env.DB.prepare('SELECT m.role FROM members m JOIN churches c ON c.id=m.church_id WHERE m.church_id=? AND m.uid=? AND m.active=1 AND c.enabled=1').bind(church,uid).first();
 if(!m||(write&&!['owner','editor'].includes(m.role)))throw err(403,'Access denied');
 const sub=await env.DB.prepare("SELECT status,valid_until FROM subscriptions WHERE church_id=?").bind(church).first();if(!sub||!['beta','active'].includes(sub.status)||sub.valid_until<=Date.now())throw err(403,'Subscription inactive');
}
const objectKey=(c,s,v,t)=>['churches',c,'songs',s,'versions',v,t].join('/');
async function route(req,env){
 const uid=await identity(req,env),parts=new URL(req.url).pathname.split('/').filter(Boolean);
 if(req.method==='GET'&&parts.length===1&&parts[0]==='me'){
 const result=await env.DB.prepare("SELECT c.id,c.name,m.role,m.display_name,m.instruments,s.status,s.valid_until,s.plan,s.price_minor,s.currency FROM members m JOIN churches c ON c.id=m.church_id LEFT JOIN subscriptions s ON s.church_id=c.id WHERE m.uid=? AND m.active=1 AND c.enabled=1").bind(uid).all();
 const churches=result.results.map(r=>({id:r.id,name:r.name,role:r.role,displayName:r.display_name,instruments:JSON.parse(r.instruments),subscription:{status:r.status||'expired',validUntil:r.valid_until||0,plan:r.plan,priceMinor:r.price_minor,currency:r.currency,access:['active','beta'].includes(r.status)&&r.valid_until>Date.now()}}));
 const admin=await env.DB.prepare('SELECT active FROM platform_admins WHERE uid=? AND active=1').bind(uid).first();
 return json({uid,platformAdmin:!!admin,churches});
 }
 if(req.method==='GET'&&parts.length===3&&parts[0]==='churches'&&id(parts[1])&&parts[2]==='songs'){
  await member(env,parts[1],uid);
  const rows=await env.DB.prepare('SELECT id,title,active_version FROM songs WHERE church_id=? ORDER BY title').bind(parts[1]).all();
  return json({songs:rows.results.map(r=>({id:r.id,title:r.title,hasMultitrack:!!r.active_version}))});
 }
 const [root,c,collection,s,action,v,t]=parts;
 if(root!=='churches'||collection!=='songs'||!id(c)||!id(s)||parts.length>7)throw err(404,'Not found');
 const method=req.method,write=method!=='GET';
 await member(env,c,uid,write);
 const song=await env.DB.prepare('SELECT * FROM songs WHERE church_id=? AND id=?').bind(c,s).first();
 if(!song)throw err(404,'Song not found');
 if(method==='GET'&&action==='active'&&!v){
  if(!song.active_version)return json({version:null});
  const row=await env.DB.prepare("SELECT * FROM versions WHERE id=? AND church_id=? AND song_id=? AND state='active'").bind(song.active_version,c,s).first();
  if(!row)throw err(409,'Version unavailable');
  return json({version:row.id,tracks:JSON.parse(row.manifest),bytes:row.bytes});
 }
 if(method==='POST'&&action==='begin'&&!v){
  if(Number(req.headers.get('Content-Length'))>65536)throw err(413,'Manifest too large');
  const raw=await req.text();if(raw.length>65536)throw err(413,'Manifest too large');
  let tracks;try{tracks=JSON.parse(raw).tracks;}catch{throw err(400,'Invalid manifest');}
  if(!Array.isArray(tracks)||!tracks.length||tracks.length>32)throw err(400,'Invalid track count');
  tracks=tracks.map(x=>{if(!x||typeof x.name!=='string'||!x.name.trim()||x.name.length>120||!Number.isSafeInteger(x.bytes)||x.bytes<=0||x.bytes>32*1024*1024||!/^[a-f0-9]{64}$/.test(x.sha256)||!['audio/ogg','audio/mp4','audio/aac'].includes(x.mime))throw err(400,'Invalid track');return {id:crypto.randomUUID(),name:x.name,bytes:x.bytes,sha256:x.sha256,mime:x.mime};});
  const bytes=tracks.reduce((a,t)=>a+t.bytes,0);if(bytes>104857600)throw err(413,'Version too large');
  const version=crypto.randomUUID();
  try{await env.DB.prepare("INSERT INTO versions VALUES(?,?,?,?,?,'staging',?,?)").bind(version,c,s,uid,bytes,JSON.stringify(tracks),Date.now()).run();}catch(e){if(String(e.message).includes('quota'))throw err(409,'Storage quota reached');throw e;}
  return json({version,tracks},201);
 }
 if(action!=='versions'||!id(v))throw err(404,'Not found');
 const row=await env.DB.prepare('SELECT * FROM versions WHERE id=? AND church_id=? AND song_id=?').bind(v,c,s).first();
 if(!row)throw err(404,'Version not found');
 const tracks=JSON.parse(row.manifest);
 if(method==='GET'&&id(t)){
  if(row.state!=='active'||song.active_version!==v)throw err(404,'Version unavailable');
  const tr=tracks.find(x=>x.id===t);if(!tr)throw err(404,'Track not found');
  const obj=await env.AUDIO.get(objectKey(c,s,v,t));if(!obj||obj.size!==tr.bytes)throw err(409,'Track unavailable');
  return new Response(obj.body,{headers:{'Content-Type':tr.mime,'Content-Length':String(tr.bytes),'Cache-Control':'private, no-store'}});
 }
 if(row.owner_uid!==uid||row.state!=='staging')throw err(403,'Version cannot be changed');
 if(method==='PUT'&&id(t)&&t!=='commit'){
  const tr=tracks.find(x=>x.id===t);if(!tr)throw err(404,'Track not found');
  if(Number(req.headers.get('Content-Length'))!==tr.bytes||!req.body)throw err(400,'Invalid length');
  // R2 validates the checksum while writing; no whole-file buffering in Worker.
  await env.AUDIO.put(objectKey(c,s,v,t),req.body,{sha256:tr.sha256,httpMetadata:{contentType:tr.mime},customMetadata:{sha256:tr.sha256}});
  return json({ok:true});
 }
 if(method==='POST'&&t==='commit'){
  for(const tr of tracks){const obj=await env.AUDIO.head(objectKey(c,s,v,tr.id));if(!obj||obj.size!==tr.bytes||obj.customMetadata?.sha256!==tr.sha256)throw err(409,'Incomplete version');}
  await member(env,c,uid,true);
  // D1 batch transaction: replace current pointer only after every track is present.
  await env.DB.batch([
   env.DB.prepare("UPDATE versions SET state='retired' WHERE church_id=? AND song_id=? AND state='active' AND EXISTS(SELECT 1 FROM versions WHERE id=? AND state='staging')").bind(c,s,v),
   env.DB.prepare("UPDATE versions SET state='active' WHERE id=? AND state='staging'").bind(v),
   env.DB.prepare("UPDATE songs SET active_version=? WHERE church_id=? AND id=? AND EXISTS(SELECT 1 FROM versions WHERE id=? AND state='active')").bind(v,c,s,v)
  ]);
  return json({version:v,tracks,bytes:row.bytes});
 }
 throw err(405,'Unsupported method');
}
export default {async fetch(req,env){
 const origin=req.headers.get('Origin');
 if(!env.ALLOWED_ORIGIN||origin&&origin!==env.ALLOWED_ORIGIN)return json({error:'Origin not allowed'},403);
 const headers={'Access-Control-Allow-Origin':env.ALLOWED_ORIGIN,'Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type','Vary':'Origin','Cache-Control':'no-store'};
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 let res;try{res=await route(req,env);}catch(e){res=json({error:e.status?e.message:'Internal error'},e.status||500);}
 for(const [k,v] of Object.entries(headers))res.headers.set(k,v);return res;
}};
