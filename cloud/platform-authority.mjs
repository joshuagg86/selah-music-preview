// SELAH Platform is the sole authority. No parallel account, subscription or registration tables.
export async function authorizePlatform(req,env,churchId,songId,write=false){
 const token=req.headers.get('Authorization')?.match(/^Bearer ([^\s]+)$/)?.[1];
 if(!token||token.length>8192)throw Object.assign(Error('Authentication required'),{status:401});
 if(env.ENABLE_AUDIO!=='true'||!env.PLATFORM_FUNCTIONS_BASE)throw Object.assign(Error('Audio service not configured'),{status:503});
 const base=new URL(env.PLATFORM_FUNCTIONS_BASE);
 // Production must explicitly point to the existing SELAH Platform project. Local emulator only on loopback.
 const emulator=env.LOCAL_EMULATOR==='true'&&['localhost','127.0.0.1'].includes(base.hostname)&&base.protocol==='http:';
 const official=base.protocol==='https:'&&base.hostname==='us-central1-selah-platform.cloudfunctions.net'&&base.pathname==='/';
 if(!(emulator||official)||base.username||base.password||base.search||base.hash)throw Object.assign(Error('Platform configuration invalid'),{status:503});
 const call=async(name,data)=>{
 const response=await fetch(base.href.replace(/\/$/,'')+'/'+name,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({data}),signal:AbortSignal.timeout(15000)});
 const x=await response.json().catch(()=>null);if(!response.ok||x?.error||!x?.result)throw Object.assign(Error('Platform authorization failed'),{status:response.status===401?401:response.status===403||x?.error?.status==='PERMISSION_DENIED'?403:503});return x.result;
 };
 const p=await call('churchProfileV1',{churchId});
 if(p.churchId!==churchId||p.music!==true||!['owner','editor','musician'].includes(p.role)||(write&&!['owner','editor'].includes(p.role)))throw Object.assign(Error('Access denied'),{status:403});
 // The callable verifies the bearer token. Parse the subject only AFTER successful server authorization.
 let uid;try{uid=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).sub;}catch{}
 if(typeof uid!=='string'||!uid||uid.length>128)throw Object.assign(Error('Invalid identity'),{status:401});
 if(songId){let cursor=null,found=false;const seen=new Set();do{const r=await call('listSongsV1',{churchId,cursor});if(!Array.isArray(r.songs))throw Object.assign(Error('Invalid catalog response'),{status:503});if(r.songs.some(s=>s.id===songId)){found=true;break;}cursor=r.cursor??null;if(cursor!==null){if(typeof cursor!=='string'||seen.has(cursor)||seen.size>=100)throw Object.assign(Error('Catalog pagination unavailable'),{status:503});seen.add(cursor);}}while(cursor!==null);if(!found)throw Object.assign(Error('Song not found'),{status:404});}
 return {uid,role:p.role};
}
