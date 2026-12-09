// Server-authorized shared services; read status remains local until a dedicated API exists.
export class ChurchServices {
 constructor(account){this.account=account;this.epoch=0;}
 clear(){this.epoch++;}
 async request(name,data={}){const p=this.account.selected,n=this.epoch;if(!p?.music)throw Error('Iglesia no autorizada');const x=await this.account.request(name,{...data,churchId:p.churchId});if(n!==this.epoch||p!==this.account.selected)throw Error('La iglesia cambió');if(x.churchId&&x.churchId!==p.churchId)throw Error('Respuesta de otra iglesia');return x;}
 async list(){const rows=new Map(),notices=new Map(),seen=new Set();let cursor=null;do{const x=await this.request('listServicesV1',{cursor});if(!Array.isArray(x.services)||!Array.isArray(x.notices))throw Error('Respuesta inválida');for(const s of x.services)rows.set(s.id,s);for(const n of x.notices)notices.set(n.id,n);cursor=x.cursor??null;if(cursor!==null){if(typeof cursor!=='string'||seen.has(cursor)||seen.size>=100)throw Error('Paginación inválida');seen.add(cursor);}}while(cursor!==null);return {services:[...rows.values()].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)),notices:[...notices.values()].sort((a,b)=>b.at-a.at)};}
 save(service,serviceId=null,revision=null){return this.request('saveServiceV1',{service,serviceId,revision});}
 remove(serviceId,revision){return this.request('deleteServiceV1',{serviceId,revision});}
}
