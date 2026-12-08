export class ChurchCatalog {
 constructor(account){this.account=account;this.epoch=0;}
 clear(){++this.epoch;}
 async request(name,data={}){const p=this.account.selected,epoch=this.epoch;if(!p?.music)throw Error('Selecciona una iglesia autorizada');const churchId=p.churchId;const res=await this.account.request(name,{...data,churchId});if(epoch!==this.epoch||this.account.selected!==p)throw Error('La iglesia cambió');if(res.churchId&&res.churchId!==churchId)throw Error('Respuesta de otra iglesia');return res;}
 list(cursor=null){return this.request('listSongsV1',{cursor});}
 save(song,songId=null,revision=null){return this.request('saveSongV1',{song,songId,revision});}
 remove(songId,revision){return this.request('deleteSongV1',{songId,revision});}
}
