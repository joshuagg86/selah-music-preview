// Staging catalog snapshot, never an authorization source.
export async function collectCatalog(catalog){
 const rows=new Map(),seen=new Set();let cursor=null;
 do{const data=await catalog.list(cursor);if(!Array.isArray(data.songs))throw Error('Respuesta inválida');for(const s of data.songs){if(typeof s.id!=='string'||!Number.isInteger(s.revision))throw Error('Canción inválida');rows.set(s.id,s);}cursor=data.cursor??null;if(cursor!==null){if(typeof cursor!=='string'||seen.has(cursor)||seen.size>=1000)throw Error('Paginación inválida');seen.add(cursor);}}while(cursor!==null);
 return [...rows.values()].sort((a,b)=>a.title.localeCompare(b.title,'es'));
}
function db(){return new Promise((resolve,reject)=>{const r=indexedDB.open('selah-platform-catalog-staging',1);r.onupgradeneeded=()=>r.result.createObjectStore('snapshots');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
export async function saveSnapshot(uid,churchId,songs){if(!uid||!churchId)throw Error('Cuenta no válida');const d=await db();try{await new Promise((resolve,reject)=>{const tx=d.transaction('snapshots','readwrite');tx.objectStore('snapshots').put({uid,churchId,songs,savedAt:Date.now()},JSON.stringify([uid,churchId]));tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(tx.error);});}finally{d.close();}}
export async function readSnapshot(uid,churchId){if(!uid||!churchId)throw Error('Cuenta no válida');const d=await db();try{return await new Promise((resolve,reject)=>{const r=d.transaction('snapshots','readonly').objectStore('snapshots').get(JSON.stringify([uid,churchId]));r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);});}finally{d.close();}}
