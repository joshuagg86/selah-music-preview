// Only services that have a server-issued availability notice are eligible for offline use.
// Never evaluate a future release against the device clock.
export function offlineServices(data,songIds){
 const allowed=new Set(songIds),published=new Set((data?.notices||[]).map(n=>n.serviceId)),seen=new Set();
 if(!Array.isArray(data?.services))return [];
 return data.services.filter(s=>s&&published.has(s.id)&&['published','scheduled'].includes(s.release?.state)).map(s=>{
 if(typeof s.id!=='string'||!s.id||seen.has(s.id)||typeof s.name!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s.date)||!/^\d{2}:\d{2}$/.test(s.time)||!Number.isInteger(s.revision)||!Array.isArray(s.entries))throw Error('Servicio inválido');
 seen.add(s.id);
 return {id:s.id,name:s.name,date:s.date,time:s.time,notes:String(s.notes||''),revision:s.revision,entries:s.entries.filter(e=>e&&allowed.has(e.uid)).map(e=>({uid:e.uid,key:/^[A-G][#b]?$/.test(e.key)?e.key:''})),release:{state:'published'},serverVisible:true,recurringDay:null,members:[],roles:{}};
 });
}
