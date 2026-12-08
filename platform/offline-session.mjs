import {verifyOfflineLicense} from './offline-license.mjs';
const keyOf=s=>JSON.stringify([s.uid,s.churchId,s.deviceId]);
const clone=x=>JSON.parse(JSON.stringify(x));
function scopeCheck(s){if(!s||!['uid','churchId','deviceId'].every(k=>typeof s[k]==='string'&&s[k]))throw Error('Cuenta, iglesia o equipo inválido');}
function songsCheck(a){if(!Array.isArray(a)||a.some(s=>!s||typeof s.id!=='string'||typeof s.title!=='string'||typeof s.chordPro!=='string'||!Number.isInteger(s.revision)))throw Error('Repertorio inválido');return clone(a);}
function db(){return new Promise((resolve,reject)=>{const q=indexedDB.open('selah-platform-offline-staging-v1',1);q.onupgradeneeded=()=>q.result.createObjectStore('leases');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});}
async function operation(key,action,value){const d=await db();try{return await new Promise((resolve,reject)=>{const tx=d.transaction('leases',action==='get'?'readonly':'readwrite'),store=tx.objectStore('leases'),q=action==='get'?store.get(key):action==='put'?store.put(value,key):store.delete(key);tx.oncomplete=()=>resolve(q.result??null);tx.onerror=tx.onabort=()=>reject(tx.error);});}finally{d.close();}}
export const offlineStore={get:key=>operation(key,'get'),put:(key,value)=>operation(key,'put',value),remove:key=>operation(key,'remove')};
// Offline access is read-only. The public key must be pinned in trusted deployment configuration.
export class OfflineCatalogSession{
 constructor({publicKey,store=offlineStore,verify=verifyOfflineLicense,clock=Date.now}={}){this.publicKey=publicKey;this.store=store;this.verify=verify;this.clock=clock;this.epoch=0;this.current=null;this.serial=Promise.resolve();}
 clear(){this.epoch++;this.current=null;}
 run(fn){const p=this.serial.then(fn);this.serial=p.catch(()=>{});return p;}
 check(epoch){if(epoch!==this.epoch)throw Error('La sesión cambió');}
 async signature(token,scope,now,lastSeen){if(!this.publicKey)throw Error('Licencia offline no configurada');return this.verify(token,{publicKey:this.publicKey,...scope,product:'music',now,lastSeen});}
 async renew({scope,profile,token,songs}){scopeCheck(scope);scope=clone(scope);this.clear();const epoch=this.epoch;return this.run(async()=>{this.check(epoch);if(profile?.churchId!==scope.churchId||profile.music!==true||!['owner','editor','musician'].includes(profile.role))throw Error('Acceso online no autorizado');const key=keyOf(scope),old=await this.store.get(key),now=this.clock(),lastSeen=old?.lastSeen??0,p=await this.signature(token,scope,now,lastSeen);this.check(epoch);const record={scope,token,songs:songsCheck(songs),lastSeen:Math.max(lastSeen,now),savedAt:now};await this.store.put(key,record);this.check(epoch);return {expiresAt:p.expiresAt,count:record.songs.length};});}
 async open({scope,networkUnavailable}){scopeCheck(scope);scope=clone(scope);this.clear();const epoch=this.epoch;return this.run(async()=>{this.check(epoch);if(!networkUnavailable)throw Error('Verifica primero tu licencia en línea');const key=keyOf(scope),r=await this.store.get(key);this.check(epoch);if(!r||keyOf(r.scope)!==key)throw Error('No hay copia autorizada para este equipo');const now=this.clock(),p=await this.signature(r.token,scope,now,r.lastSeen),songs=songsCheck(r.songs);this.check(epoch);await this.store.put(key,{...r,lastSeen:Math.max(now,r.lastSeen)});this.check(epoch);this.current={scope,expiresAt:p.expiresAt,mode:'offline-readonly',canEdit:false,songs};return clone(this.current);});}
 async recheck(){if(!this.current)throw Error('No hay sesión offline');return this.open({scope:this.current.scope,networkUnavailable:true});}
 async revoke(scope){scopeCheck(scope);const key=keyOf(scope);this.clear();return this.run(()=>this.store.remove(key));}
}
