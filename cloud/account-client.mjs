// Commercial authentication adapter. Deliberately disabled until isolated project is provisioned.
export class SelahAccount {
 constructor({firebase,config,api}) {
  if(!config?.projectId||config.projectId==='alabanza-b1d52')throw Error('Use an isolated SELAH Firebase project');
  const url=new URL(api);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error('Invalid account API');
  this.app=firebase.apps.find(a=>a.name==='selah-commercial')||firebase.initializeApp(config,'selah-commercial');
  this.auth=this.app.auth();this.firebase=firebase;this.api=url.href.replace(/\/$/,'');this.generation=0;
 }
 async initialize(){await this.auth.setPersistence(this.firebase.auth.Auth.Persistence.LOCAL);}
 observe(callback){return this.auth.onAuthStateChanged(async user=>{const gen=++this.generation;if(!user){callback({state:'signed-out'});return;}callback({state:'loading'});try{const profile=await this.profile(user);if(gen===this.generation&&this.auth.currentUser?.uid===user.uid)callback({state:'authenticated',profile});}catch(e){if(gen===this.generation)callback({state:'error',message:e.message});}});}
 async request(path){const user=this.auth.currentUser;if(!user)throw Error('Inicia sesión');const token=await user.getIdToken();const res=await fetch(this.api+path,{headers:{Authorization:'Bearer '+token},cache:'no-store'});if(!res.ok)throw Error('No se pudo consultar la cuenta ('+res.status+')');return res.json();}
 async profile(user=this.auth.currentUser){const p=await this.request('/me');if(p.uid!==user?.uid||!Array.isArray(p.churches))throw Error('Perfil incompatible');return p;}
 async catalog(church){const p=await this.profile();if(!p.churches.some(c=>c.id===church&&c.subscription?.access))throw Error('Acceso no disponible');return this.request('/churches/'+encodeURIComponent(church)+'/songs');}
 email(email,password){return this.auth.signInWithEmailAndPassword(email,password);}
 google(){return this.auth.signInWithPopup(new this.firebase.auth.GoogleAuthProvider());}
 recover(email){return this.auth.sendPasswordResetEmail(email);}
 logout(){++this.generation;return this.auth.signOut();}
}
