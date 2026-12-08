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
 try{const {payload}=await jwtVerify(token,jwks,{issuer:'https://securetoken.google.com/'+env.FIREBASE_PROJECT,audience:env.FIREBASE_PROJECT,algorithms:['RS256'],requiredClaims:['sub','iat','exp','auth_time']});if(!payload.sub||payload.sub.length>128||payload.auth_time>Date.now()/1000||payload.iat>Date.now()/1000)throw Error();return {uid:payload.sub,email:typeof payload.email==='string'&&payload.email_verified===true?payload.email.trim().toLowerCase():null};}catch{throw err(401,'Invalid token');}
}
async function member(env,church,uid,write=false){
 const m=await env.DB.prepare('SELECT m.role FROM members m JOIN churches c ON c.id=m.church_id WHERE m.church_id=? AND m.uid=? AND m.active=1 AND c.enabled=1').bind(church,uid).first();
 if(!m||(write&&!['owner','editor'].includes(m.role)))throw err(403,'Access denied');
 const sub=await env.DB.prepare("SELECT plan,status,valid_until FROM subscriptions WHERE church_id=?").bind(church).first();if(!sub||!['selah_music','selah_bundle'].includes(sub.plan)||!['beta','active','past_due'].includes(sub.status)||sub.valid_until+(sub.status==='beta'?0:432000000)<=Date.now())throw err(403,'Subscription inactive');
}
const objectKey=(c,s,v,t)=>['churches',c,'songs',s,'versions',v,t].join('/');
async function route(req,env){
 const {uid,email}=await identity(req,env),parts=new URL(req.url).pathname.split('/').filter(Boolean);

 const plans={selah_projection:10000,selah_music:10000,selah_bundle:15000};
 const body=async()=>{const raw=await req.text();if(raw.length>8192)throw err(413,'Request too large');try{const x=JSON.parse(raw);if(!x||typeof x!=='object'||Array.isArray(x))throw Error();return x;}catch{throw err(400,'Invalid request');}};
 const name=x=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=80;
 const instruments=x=>{if(!Array.isArray(x)||x.length>20||!x.every(name))throw err(400,'Invalid instruments');return JSON.stringify([...new Set(x.map(v=>v.trim()))]);};
 if(req.method==='POST'&&parts.join('/')==='churches/register'){
  if(!email)throw err(403,'Verified email required');
  const x=await body();if(!name(x.church)||!name(x.displayName)||!Object.hasOwn(plans,x.plan))throw err(400,'Invalid registration');
  const ins=instruments(x.instruments),c=crypto.randomUUID(),now=Date.now();
  try{await env.DB.batch([
   env.DB.prepare('INSERT INTO churches(id,name) VALUES(?,?)').bind(c,x.church.trim()),
   env.DB.prepare('INSERT INTO registration_requests VALUES(?,?,?)').bind(uid,c,now),
   env.DB.prepare("INSERT INTO members(church_id,uid,role,display_name,instruments) VALUES(?,?,'owner',?,?)").bind(c,uid,x.displayName.trim(),ins),
   env.DB.prepare("INSERT INTO subscriptions(church_id,plan,price_minor,status,valid_until,updated) VALUES(?,?,?,'expired',0,?)").bind(c,x.plan,plans[x.plan],now)
  ]);}catch(e){if(String(e.message).includes('UNIQUE'))throw err(409,'Registration already exists');throw e;}
  return json({churchId:c,status:'pending_activation'},201);
 }
 if(req.method==='POST'&&parts.length===3&&parts[0]==='churches'&&id(parts[1])&&parts[2]==='invitations'){
  const c=parts[1],owner=await env.DB.prepare("SELECT m.uid FROM members m JOIN churches c ON c.id=m.church_id WHERE m.church_id=? AND m.uid=? AND m.role='owner' AND m.active=1 AND c.enabled=1").bind(c,uid).first();
  if(!owner)throw err(403,'Owner required');
  const x=await body(),recipient=typeof x.email==='string'?x.email.trim().toLowerCase():'';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)||recipient.length>254||!['editor','musician'].includes(x.role))throw err(400,'Invalid invitation');
  const ins=instruments(x.instruments),token=crypto.randomUUID()+crypto.randomUUID(),digest=await hash(new TextEncoder().encode(token)),expires=Date.now()+7*86400000;
  await env.DB.prepare('INSERT INTO invitations(id,church_id,token_hash,email,role,instruments,expires,created_by) VALUES(?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(),c,digest,recipient,x.role,ins,expires,uid).run();
  return json({token,expires},201);
 }
 if(req.method==='POST'&&parts.join('/')==='invitations/redeem'){
  if(!email)throw err(403,'Verified email required');
  const x=await body();if(typeof x.token!=='string'||x.token.length!==72||!name(x.displayName))throw err(400,'Invalid invitation');
  const digest=await hash(new TextEncoder().encode(x.token)),now=Date.now();
  const inv=await env.DB.prepare('SELECT i.* FROM invitations i JOIN churches c ON c.id=i.church_id WHERE i.token_hash=? AND i.email=? AND i.expires>? AND i.redeemed_by IS NULL AND c.enabled=1').bind(digest,email,now).first();
  if(!inv)throw err(404,'Invitation invalid or expired');
  const result=await env.DB.batch([
   env.DB.prepare('UPDATE invitations SET redeemed_by=? WHERE id=? AND redeemed_by IS NULL AND expires>?').bind(uid,inv.id,now),
   env.DB.prepare("INSERT INTO members(church_id,uid,role,display_name,instruments) SELECT church_id,?,role,?,instruments FROM invitations WHERE id=? AND redeemed_by=? ON CONFLICT(church_id,uid) DO NOTHING").bind(uid,x.displayName.trim(),inv.id,uid)
  ]);
  if(!result[0].meta.changes)throw err(409,'Invitation already used');
  return json({churchId:inv.church_id});
 }
 if(req.method==='GET'&&parts.length===1&&parts[0]==='me'){
 const result=await env.DB.prepare("SELECT c.id,c.name,m.role,m.display_name,m.instruments,s.status,s.valid_until,s.plan,s.price_minor,s.currency FROM members m JOIN churches c ON c.id=m.church_id LEFT JOIN subscriptions s ON s.church_id=c.id WHERE m.uid=? AND m.active=1 AND c.enabled=1").bind(uid).all();
 const churches=result.results.map(r=>({id:r.id,name:r.name,role:r.role,displayName:r.display_name,instruments:JSON.parse(r.instruments),subscription:{status:r.status||'expired',validUntil:r.valid_until||0,plan:r.plan,priceMinor:r.price_minor,currency:r.currency,access:['active','beta','past_due'].includes(r.status)&&r.valid_until+(r.status==='beta'?0:432000000)>Date.now(),music:['selah_music','selah_bundle'].includes(r.plan),projection:['selah_projection','selah_bundle'].includes(r.plan)}}));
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
