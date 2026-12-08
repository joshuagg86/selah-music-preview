// Copied from SELAH Platform Staging V4; callable transport injected.
export class MusicAccount {
  constructor({auth,call,observe}) {this.auth=auth;this.call=call;this.observeAuth=observe;this.generation=0;this.churches=[];this.selected=null;}
  clear(){++this.generation;this.churches=[];this.selected=null;}
  observe(callback){return this.observeAuth(this.auth,async user=>{this.clear();if(!user?.emailVerified){callback({state:'signed-out'});return;}const generation=this.generation;callback({state:'loading'});try{const churches=await this.load();if(generation===this.generation)callback({state:'ready',churches});}catch(e){if(generation===this.generation)callback({state:'error',message:e.message});}});}
  async request(name,data={}){const uid=this.auth.currentUser?.uid,generation=this.generation;if(!uid||!this.auth.currentUser.emailVerified)throw Error('Verifica tu cuenta');const result=await this.call(name,data);if(this.auth.currentUser?.uid!==uid||generation!==this.generation)throw Error('La sesión cambió');return result;}
  async load(){const result=await this.request('listChurchesV1');if(!Array.isArray(result.churches))throw Error('Respuesta inválida');this.churches=result.churches;return this.churches;}
  async select(churchId){this.selected=null;const profile=await this.request('churchProfileV1',{churchId});if(profile.churchId!==churchId||profile.music!==true)throw Error('Tu iglesia no tiene acceso a SELAH Music');if(!['owner','editor','musician'].includes(profile.role)||!Array.isArray(profile.instruments))throw Error('Perfil inválido');this.selected=profile;return profile;}
}
