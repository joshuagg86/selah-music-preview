import {createNoticeClient} from './notice-client.mjs';
import {ChurchServices} from './services-client.mjs';
import {SharedAudioClient} from '../cloud/shared-audio-client.mjs';
import {audioEndpoint} from './audio-config.mjs';
import {createCatalogMutations} from './catalog-mutations.mjs';
import {mapPlatformCatalog} from './catalog-reader.mjs';
import {createOfflineBridge} from './offline-bridge.mjs';
import {collectCatalog,saveSnapshot} from './catalog-cache.mjs';
import {songEditor} from './song-editor.mjs';
import {ChurchCatalog} from './catalog-client.mjs';
import {MusicAccount} from './music-account.mjs';
const $=id=>document.getElementById(id),status=s=>{$('status').textContent=s};
const local=['localhost','127.0.0.1'].includes(location.hostname);
let workspaceData=null,workspaceGeneration=0;
function closeWorkspace(){workspaceGeneration++;workspaceData=null;const frame=$('workspaceFrame');try{frame.contentWindow?.selahWorkspaceLock?.('Sesión cerrada');}catch{}$('workspace').hidden=true;$('workspaceOpen').hidden=true;}
function offerWorkspace(data){workspaceGeneration++;workspaceData={...data,audioEnabled:local&&!!audioEndpoint,songs:mapPlatformCatalog(data.songs)};$('workspaceOpen').hidden=false;}
function mountWorkspace(){if(!workspaceData)return;const frame=$('workspaceFrame');$('workspace').hidden=false;if(frame.contentWindow?.selahWorkspaceMount)frame.contentWindow.selahWorkspaceMount(workspaceData);else{frame.onload=()=>{if(workspaceData)frame.contentWindow?.selahWorkspaceMount?.(workspaceData);};frame.src='../platform-workspace.html';} $('workspace').scrollIntoView({block:'start'});}
$('workspaceOpen').onclick=mountWorkspace;
$('workspaceClose').onclick=()=>{try{$('workspaceFrame').contentWindow?.selahWorkspaceLock?.('Vuelve a abrir el catálogo.');}catch{}$('workspace').hidden=true;};
window.selahWorkspaceLogout=()=>$('logout').click();
if(local&&'serviceWorker'in navigator)navigator.serviceWorker.register('../platform-sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{$('offlineShellStatus').textContent='Preparación de archivos offline completada. La licencia sigue siendo obligatoria.';}).catch(()=>{$('offlineShellStatus').textContent='No se pudo preparar el inicio offline.';});
function clear(){ closeWorkspace(); $('church').replaceChildren();$('profile').replaceChildren();$('profile').hidden=true;$('account').hidden=true;$('login').hidden=true; }
function field(label,value){const p=document.createElement('p'),b=document.createElement('strong');b.textContent=label+': ';p.append(b,document.createTextNode(value));$('profile').append(p);}
if(!local){clear();status('Conexión real desactivada. Para probar, abre esta página en localhost con los emuladores de Firebase.');}
else try{
 const [{initializeApp},A,F]=await Promise.all([import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'),import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js')]);
 const app=initializeApp({apiKey:'demo-key',projectId:'demo-selah-staging',authDomain:'demo-selah-staging.firebaseapp.com'},'music-platform-staging');
 const auth=A.getAuth(app);A.connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});const functions=F.getFunctions(app,'us-central1');F.connectFunctionsEmulator(functions,'127.0.0.1',5001);
 const adapter=new MusicAccount({auth,observe:A.onAuthStateChanged,call:async(n,d)=>(await F.httpsCallable(functions,n)(d)).data});
 const catalog=new ChurchCatalog(adapter);const serviceClient=new ChurchServices(adapter);
 const offline=createOfflineBridge({adapter,auth});
 const mutationContext=()=>{const p=adapter.selected,w=workspaceData,u=auth.currentUser;if(!w||!p||!u?.emailVerified||w.uid!==u.uid||w.churchId!==p.churchId)return null;return {uid:u.uid,churchId:p.churchId,role:p.role,offline:w.offline||navigator.onLine===false,epoch,workspaceGeneration,profile:p};};
 const mutationAlive=p=>epoch===p.epoch&&workspaceGeneration===p.workspaceGeneration&&auth.currentUser?.uid===p.uid&&adapter.selected===p.profile&&navigator.onLine!==false;
 const mutations=createCatalogMutations({catalog,context:mutationContext,isAlive:mutationAlive});
 const notices=createNoticeClient({account:adapter,context:mutationContext,alive:mutationAlive});
 window.selahWorkspaceNotices=async(action,ids=[])=>{
 if(action==='list')return notices.list();
 if(action==='mark')return notices.mark(ids);
 if(action==='status')return notices.status();
 throw Error('FCM todavía no está configurado');
 };

 
 window.selahWorkspaceTeam=async(action,data={})=>{
 const ctx=mutationContext();if(!ctx||ctx.offline||!mutationAlive(ctx))throw Error('Equipo disponible en línea');
 if(action!=='roster'&&ctx.role!=='owner')throw Error('Solo el propietario puede administrar integrantes');
 const request=async(name,args={})=>{if(!mutationAlive(ctx))throw Error('La sesión cambió');const x=await adapter.request(name,{...args,churchId:ctx.churchId});if(!mutationAlive(ctx))throw Error('La sesión cambió');return x;};
 if(action==='roster'){let cursor=null;const members=[],seen=new Set();do{const x=await request('listServiceTeamV1',{cursor});if(x.churchId!==ctx.churchId||!Array.isArray(x.members))throw Error('Respuesta inválida');members.push(...x.members);cursor=x.cursor??null;if(cursor!==null){if(typeof cursor!=='string'||seen.has(cursor)||seen.size>=100)throw Error('Paginación inválida');seen.add(cursor);}}while(cursor!==null);return members;}
 if(action==='list')return (await request('listMembersV1')).members;
 if(action==='invite')return request('inviteMemberV1',{email:data.email,role:data.role,instruments:data.instruments});
 if(action==='update')return request('updateMemberV1',{uid:data.uid,role:data.role,instruments:data.instruments,active:data.active});
 throw Error('Operación inválida');
 };
 let serviceBusy=false;
 window.selahWorkspaceServices=async(action,request={})=>{
 const ctx=mutationContext();if(!ctx||ctx.offline||!mutationAlive(ctx))throw Error('Servicios disponibles en línea');
 if(action!=='list'&&!['owner','editor'].includes(ctx.role))throw Error('No tienes permiso para editar servicios');
 if(serviceBusy)throw Error('Hay una sincronización en curso');
 serviceBusy=true;let committed=false;try{
 if(action==='save'){await serviceClient.save(request.service,request.id??null,request.revision??null);committed=true;}
 else if(action==='delete'){await serviceClient.remove(request.id,request.revision);committed=true;}
 else if(action!=='list')throw Error('Operación inválida');
 if(!mutationAlive(ctx))throw Error('La sesión cambió');
 const data=await serviceClient.list();if(!mutationAlive(ctx))throw Error('La sesión cambió');try{await offline.updateServices(data);}catch{}if(!mutationAlive(ctx))throw Error('La sesión cambió');
 return {...data,committed};
 }catch(e){if(committed&&mutationAlive(ctx))return {committed:true,refreshError:e.message};throw e;}finally{serviceBusy=false;}
 };
 const audioConfigured=local&&!!audioEndpoint;
 window.selahWorkspaceAudio=async(action,request={})=>{
 const ctx=mutationContext();if(!audioConfigured||!ctx||ctx.offline||!mutationAlive(ctx))throw Error('Audio compartido no disponible sin conexión');
 const write=action==='publish';
 if(write&&!['owner','editor'].includes(ctx.role))throw Error('No tienes permiso para importar pistas');
 const signal=request.signal,guard=()=>{signal?.throwIfAborted();if(!mutationAlive(ctx))throw Error('La sesión cambió');};
 guard();const user=auth.currentUser;const audioClient=new SharedAudioClient({base:audioEndpoint,token:async()=>{guard();if(auth.currentUser!==user||!user.emailVerified)throw Error('La sesión cambió');const token=await user.getIdToken();guard();return token;}});let result;
 if(action==='storage')result=await audioClient.storage(ctx.churchId);
 else{const id=request.songId;if(!workspaceData.songs.some(s=>s.uid===id))throw Error('Canción fuera del catálogo');
 if(action==='manifest')result=await audioClient.manifest(ctx.churchId,id);
 else if(action==='publish')result=await audioClient.publish(ctx.churchId,id,request.files,request.names,{signal,onProgress:(i,n)=>{guard();request.onProgress?.(i,n);}});
 else if(action==='download')result=await audioClient.download(ctx.churchId,id,{signal,onProgress:(i,n)=>{guard();request.onProgress?.(i,n);}});
 else throw Error('Operación inválida');}
 guard();return result;
 };

 window.selahWorkspaceMutate=async(action,request)=>{
 const ctx=mutationContext();if(!ctx)throw Error('La sesión cambió');
 // Check current account authorization again before any write; callable enforces server-side role and revision.
 const verified=await adapter.request('churchProfileV1',{churchId:ctx.churchId});
 if(!mutationAlive(ctx)||verified.churchId!==ctx.churchId||verified.music!==true||!['owner','editor'].includes(verified.role))throw Error('Permisos actualizados. Vuelve a iniciar sesión.');
 const result=await mutations.mutate(action,request);
 if(!mutationAlive(ctx))throw Error('La sesión cambió');
 if(result.refreshError){offline.invalidate();closeWorkspace();status('Cambio guardado. No se pudo actualizar el catálogo. Selecciona de nuevo tu iglesia.');return {committed:true,refreshError:result.refreshError};}
 workspaceData={...workspaceData,songs:result.songs};
 // Remove stale offline authorization before renewing after a write.
 offline.invalidate();
 try{await saveSnapshot(ctx.uid,ctx.churchId,result.rows);if(mutationAlive(ctx)&&offline.configured){let serviceData;try{serviceData=await serviceClient.list();}catch{}if(mutationAlive(ctx))await offline.renew(result.rows,serviceData);}}catch{}
 if(!mutationAlive(ctx))throw Error('La sesión cambió');
 offlineButton();
 return {committed:true,songs:result.songs,result:result.result};
 };

 let offlineView=false;
 function offlineButton(){const b=$('offlineOpen');b.hidden=!offline.configured;b.disabled=navigator.onLine!==false||!offline.hasLocal()||!auth.currentUser?.emailVerified;}
 async function showOffline(){
   const n=++epoch;closeWorkspace();catalog.clear();$('profile').replaceChildren();$('profile').hidden=true;
   try{const p=await offline.open();if(n!==epoch)return;offlineView=true;offerWorkspace({uid:p.scope.uid,churchId:p.scope.churchId,churchName:p.churchName,name:auth.currentUser.displayName||auth.currentUser.email,role:'musician',instruments:p.instruments,offline:true,expiresAt:p.expiresAt,songs:p.songs,services:p.services,servicesSavedAt:p.servicesSavedAt});$('login').hidden=true;$('account').hidden=false;$('profile').hidden=false;field('Iglesia',p.churchName);field('Modo','Sin conexión · solo lectura');field('Vigencia',new Date(p.expiresAt).toLocaleString('es-MX'));for(const song of p.songs){const d=document.createElement('details'),t=document.createElement('summary'),body=document.createElement('pre');t.textContent=song.title+(song.artist?' · '+song.artist:'');body.textContent=[song.key,song.bpm?'BPM '+song.bpm:'',song.meter].filter(Boolean).join(' · ')+'\n\n'+song.chordPro;body.style.whiteSpace='pre-wrap';d.append(t,body);$('profile').append(d);}$('choose').disabled=true;$('church').disabled=true;status('Licencia offline válida. '+p.songs.length+' canciones disponibles.');}catch(e){if(n===epoch){offlineView=false;status(e.message);}}
 }
 $('offlineOpen').onclick=showOffline;window.addEventListener('offline',()=>{closeWorkspace();offlineButton();if(offline.configured&&offline.hasLocal())void showOffline();});window.addEventListener('online',()=>{offlineButton();if(offlineView){closeWorkspace();$('profile').replaceChildren();$('profile').hidden=true;location.reload();}});function lockOffline(message){closeWorkspace();$('profile').replaceChildren();$('profile').hidden=true;offlineView=false;status(message);}
 let validating=false;
 async function recheckOffline(){if(!offlineView||validating)return;const n=epoch;validating=true;try{const p=await offline.open();if(n===epoch&&offlineView&&workspaceData&&p.expiresAt!==workspaceData.expiresAt)lockOffline('La licencia cambió. Vuelve a abrir el repertorio.');}catch(e){if(n===epoch&&offlineView)lockOffline(e.message);}finally{validating=false;}}
 window.setInterval(()=>{if(offlineView&&workspaceData&&Date.now()>=workspaceData.expiresAt)lockOffline('Licencia offline vencida. Conéctate para renovar.');},1000);
 window.setInterval(recheckOffline,60000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void recheckOffline();});
 offlineButton();
 
 let epoch=0;
 async function showCatalog(n){
 const holder=document.createElement('section');$('profile').append(holder);
 const p=adapter.selected,uid=auth.currentUser.uid,canEdit=['owner','editor'].includes(p.role);
 const alive=()=>n===epoch&&auth.currentUser?.uid===uid&&adapter.selected===p;
 async function draw(){closeWorkspace();holder.replaceChildren();const h=document.createElement('h2');h.textContent='Biblioteca de tu iglesia';holder.append(h);const msg=document.createElement('p');msg.textContent='Sincronizando repertorio…';holder.append(msg);
 try{const songs=await collectCatalog(catalog);if(!alive())return;offerWorkspace({uid,churchId:p.churchId,churchName:p.name,name:p.displayName,role:p.role,instruments:p.instruments,offline:false,songs});try{await saveSnapshot(uid,p.churchId,songs);if(!alive())return;msg.textContent=songs.length+' canciones · copia local actualizada';if(offline.configured&&navigator.onLine!==false){try{let serviceData;try{serviceData=await serviceClient.list();}catch{}if(!alive())return;const lease=await offline.renew(songs,serviceData);if(!alive())return;msg.textContent+=' · Licencia offline hasta '+new Date(lease.expiresAt).toLocaleString('es-MX');}catch(e){if(!alive())return;msg.textContent+=' · Licencia offline no renovada: '+e.message;}}else msg.textContent+=' · Acceso offline aún no configurado';offlineButton();}catch{msg.textContent=songs.length+' canciones · no se pudo guardar copia local';}
 const button=(label,action)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b;};
 function edit(song){if(!alive())return;songEditor(holder,{song,save:async(data,id,revision)=>{if(!alive())throw Error('La sesión cambió');await catalog.save(data,id,revision);if(alive())await draw();},cancel:draw});}
 if(canEdit)holder.append(button('Nueva canción',()=>edit(null)));
 for(const song of songs){const d=document.createElement('details'),t=document.createElement('summary'),body=document.createElement('pre');t.textContent=song.title+(song.artist?' · '+song.artist:'');body.textContent=[song.key,song.bpm?'BPM '+song.bpm:'',song.meter].filter(Boolean).join(' · ')+'\n\n'+song.chordPro;body.style.whiteSpace='pre-wrap';d.append(t,body);if(canEdit){d.append(button('Editar',()=>edit(song)),button('Eliminar',async()=>{if(!alive()||!confirm('¿Eliminar esta canción del repertorio de tu iglesia?'))return;try{await catalog.remove(song.id,song.revision);if(alive())await draw();}catch(e){if(alive())msg.textContent=e.message;}}));}holder.append(d);}
 }catch(e){if(alive())msg.textContent='No se pudo consultar la biblioteca: '+e.message;}}
 await draw();
}
 async function choose(){if(navigator.onLine===false){status('Sin conexión. Utiliza la copia offline autorizada.');return;}offlineView=false;closeWorkspace();offline.invalidate();const n=++epoch,c=$('church').value;catalog.clear();$('profile').replaceChildren();$('profile').hidden=true;if(!c)return; $('choose').disabled=true;status('Verificando licencia…');try{const p=await adapter.select(c);if(n!==epoch)return;field('Iglesia',p.name);field('Usuario',p.displayName);field('Permisos',({owner:'Propietario',editor:'Editor',musician:'Músico'})[p.role]);field('Instrumentos',p.instruments.join(', ')||'Sin instrumentos asignados');field('Plan',p.plan||'Sin plan');field('Licencia','Acceso a SELAH Music autorizado');$('profile').hidden=false;status('Cuenta verificada. Consultando biblioteca…');await showCatalog(n);if(n===epoch)status('Cuenta verificada. Repertorio de prueba.');}catch(e){if(n===epoch)status(e.message);}finally{if(n===epoch)$('choose').disabled=false;}}
 $('login').onsubmit=async e=>{e.preventDefault();const b=$('login').querySelector('button');b.disabled=true;const password=$('password').value;$('password').value='';try{await A.signInWithEmailAndPassword(auth,$('email').value,password);}catch(e){status(e.message);}finally{b.disabled=false;}};
 $('logout').onclick=async()=>{++epoch;offlineView=false;catalog.clear();clear();try{await offline.revoke();}finally{await A.signOut(auth);offlineButton();}};$('choose').onclick=choose;$('church').onchange=choose;
 adapter.observe(event=>{++epoch;offlineView=false;clear();offlineButton();if(event.state==='signed-out'){void offline.revoke().catch(()=>offline.invalidate());status(auth.currentUser?'Verifica el correo de prueba antes de continuar.':'Inicia sesión con una cuenta del emulador.');$('login').hidden=false;if(auth.currentUser)$('account').hidden=false;$('choose').disabled=true;return;}if(event.state==='loading'){status('Consultando iglesias…');return;}if(event.state==='error'){if(navigator.onLine!==false)void offline.revoke().catch(()=>offline.invalidate());status(event.message);$('account').hidden=false;$('choose').disabled=true;offlineButton();return;}if(event.state==='ready'){$('account').hidden=false;$('church').disabled=false;for(const c of event.churches){const option=document.createElement('option');option.value=c.churchId;option.textContent=c.name+(c.music?'':' · Sin acceso a Music');$('church').append(option);} $('choose').disabled=!event.churches.length;if(event.churches.length===1)void choose();else status(event.churches.length?'Selecciona tu iglesia.':'No tienes iglesias vinculadas.');}});
}catch(e){clear();status('No se pudo iniciar el entorno de prueba: '+e.message);}
