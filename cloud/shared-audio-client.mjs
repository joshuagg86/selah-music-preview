// Explicit opt-in adapter for an isolated staging deployment. No demo credentials.
export class SharedAudioClient {
 constructor({base, token}){const u=new URL(base);if((u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)&&['localhost','127.0.0.1'].includes(location.hostname)))||u.username||u.password||u.search||u.hash)throw Error('Invalid API endpoint');this.base=u.href.replace(/\/$/,'');this.token=token;}
 path(church,song){return '/churches/'+encodeURIComponent(church)+'/songs/'+encodeURIComponent(song);}
 async request(path,options={}){const token=await this.token();if(!token)throw Error('Inicia sesión');const response=await fetch(this.base+path,{...options,cache:'no-store',headers:{...options.headers,Authorization:'Bearer '+token}});if(!response.ok){const x=await response.json().catch(()=>({}));throw Error(x.error||'HTTP '+response.status);}return response;}
 async storage(church){return (await this.request('/churches/'+encodeURIComponent(church)+'/storage')).json();}
 async manifest(church,song){return (await this.request(this.path(church,song)+'/active')).json();}
 async publish(church,song,files,names,{signal,onProgress=()=>{}}={}){
  const entries=Object.entries(files);if(!entries.length||entries.length>32)throw Error('Número de pistas inválido');
  const tracks=[];for(const [k,f] of entries){signal?.throwIfAborted();tracks.push({name:names[k]||f.name,mime:f.type.split(';')[0],bytes:f.size,sha256:await digest(await f.arrayBuffer())});}
  const path=this.path(church,song),init=await (await this.request(path+'/begin',{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({tracks})})).json();
  if(!/^[a-zA-Z0-9_-]{1,128}$/.test(init.version)||!Array.isArray(init.tracks)||init.tracks.length!==tracks.length||init.tracks.some((t,i)=>!(/^[a-zA-Z0-9_-]{1,128}$/.test(t.id))||t.sha256!==tracks[i].sha256||t.bytes!==tracks[i].bytes))throw Error('Respuesta de carga inválida');
  try{for(let i=0;i<entries.length;i++){signal?.throwIfAborted();onProgress(i,entries.length);await this.request(path+'/versions/'+init.version+'/'+init.tracks[i].id,{method:'PUT',signal,body:entries[i][1]});}
  const result=await (await this.request(path+'/versions/'+init.version+'/commit',{method:'POST',signal})).json();onProgress(entries.length,entries.length);return result;}catch(e){try{const active=await this.manifest(church,song);if(active.version===init.version)return active;await this.request(path+'/versions/'+init.version+'/abort',{method:'POST'});}catch{}throw e;}
 }
 async download(church,song,{signal,onProgress=()=>{}}={}){
  const m=await this.manifest(church,song);if(!m.version)return null;if(!/^[a-zA-Z0-9_-]{1,128}$/.test(m.version)||!Array.isArray(m.tracks)||!m.tracks.length||m.tracks.length>32||m.tracks.some(t=>!(/^[a-zA-Z0-9_-]{1,128}$/.test(t.id))||!Number.isSafeInteger(t.bytes)||t.bytes<=0||t.bytes>32*1024*1024||!['audio/ogg','audio/mp4','audio/aac'].includes(t.mime)||!(/^[a-f0-9]{64}$/.test(t.sha256)))||m.tracks.reduce((n,t)=>n+t.bytes,0)>104857600)throw Error('Manifiesto inválido');const files={},names={};
  for(const [i,t] of m.tracks.entries()){signal?.throwIfAborted();onProgress(i,m.tracks.length);const r=await this.request(this.path(church,song)+'/versions/'+m.version+'/'+t.id,{signal}),b=await r.arrayBuffer();if(b.byteLength!==t.bytes||await digest(b)!==t.sha256)throw Error('Integridad de pista incorrecta');files[t.id]=new File([b],t.name+(t.mime==='audio/ogg'?'.opus':'.m4a'),{type:t.mime});names[t.id]=t.name;}
  onProgress(m.tracks.length,m.tracks.length);return {version:m.version,files,names,qualityReady:true};
 }
}
async function digest(b){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');}
