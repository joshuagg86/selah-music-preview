import {serializePlatformSong,mapPlatformCatalog} from './catalog-reader.mjs';
import {collectCatalog} from './catalog-cache.mjs';
// The server checks membership and revisions; these client checks prevent accidental cross-session writes.
export function createCatalogMutations({catalog,context,isAlive,refresh=collectCatalog}){
 let busy=false;
 async function mutate(action,{song,id,revision}={}){
 const p=context();if(!p||p.offline||!['owner','editor'].includes(p.role)||!p.uid||!p.churchId)throw Error('No tienes permiso de edición en línea');
 if(busy)throw Error('Hay una operación en curso');
 if(id!==null&&id!==undefined&&(typeof id!=='string'||!id||!Number.isInteger(revision)))throw Error('Revisión inválida');
 if(action==='delete'&&!id)throw Error('Selecciona una canción');
 if(!['save','delete'].includes(action))throw Error('Operación inválida');
 if(!isAlive(p))throw Error('La sesión cambió');
 busy=true;try{
 const result=action==='save'?await catalog.save(serializePlatformSong(song),id??null,revision??null):await catalog.remove(id,revision);
 if(!isAlive(p))throw Error('La sesión cambió después de la operación');
 try{const rows=await refresh(catalog);if(!isAlive(p))throw Error('La sesión cambió');return {committed:true,rows,songs:mapPlatformCatalog(rows),result};}
 catch(e){if(!isAlive(p))throw e;return {committed:true,refreshError:e.message,result};}
 }finally{busy=false;}
 }
 return {mutate};
}
