import {collectCatalog,saveSnapshot} from './catalog-cache.mjs';
import {songEditor} from './song-editor.mjs';
import {ChurchCatalog} from './catalog-client.mjs';
import {MusicAccount} from './music-account.mjs';
const $=id=>document.getElementById(id),status=s=>{$('status').textContent=s};
const local=['localhost','127.0.0.1'].includes(location.hostname);
function clear(){ $('church').replaceChildren();$('profile').replaceChildren();$('profile').hidden=true;$('account').hidden=true;$('login').hidden=true; }
function field(label,value){const p=document.createElement('p'),b=document.createElement('strong');b.textContent=label+': ';p.append(b,document.createTextNode(value));$('profile').append(p);}
if(!local){clear();status('Conexión real desactivada. Para probar, abre esta página en localhost con los emuladores de Firebase.');}
else try{
 const [{initializeApp},A,F]=await Promise.all([import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'),import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js')]);
 const app=initializeApp({apiKey:'demo-key',projectId:'demo-selah-staging',authDomain:'demo-selah-staging.firebaseapp.com'},'music-platform-staging');
 const auth=A.getAuth(app);A.connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});const functions=F.getFunctions(app,'us-central1');F.connectFunctionsEmulator(functions,'127.0.0.1',5001);
 const adapter=new MusicAccount({auth,observe:A.onAuthStateChanged,call:async(n,d)=>(await F.httpsCallable(functions,n)(d)).data});
 const catalog=new ChurchCatalog(adapter);
 let epoch=0;
 async function showCatalog(n){
 const holder=document.createElement('section');$('profile').append(holder);
 const p=adapter.selected,uid=auth.currentUser.uid,canEdit=['owner','editor'].includes(p.role);
 const alive=()=>n===epoch&&auth.currentUser?.uid===uid&&adapter.selected===p;
 async function draw(){holder.replaceChildren();const h=document.createElement('h2');h.textContent='Biblioteca de tu iglesia';holder.append(h);const msg=document.createElement('p');msg.textContent='Sincronizando repertorio…';holder.append(msg);
 try{const songs=await collectCatalog(catalog);if(!alive())return;try{await saveSnapshot(uid,p.churchId,songs);if(!alive())return;msg.textContent=songs.length+' canciones · copia local actualizada (licencia offline pendiente)';}catch{msg.textContent=songs.length+' canciones · no se pudo guardar copia local';}
 const button=(label,action)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b;};
 function edit(song){if(!alive())return;songEditor(holder,{song,save:async(data,id,revision)=>{if(!alive())throw Error('La sesión cambió');await catalog.save(data,id,revision);if(alive())await draw();},cancel:draw});}
 if(canEdit)holder.append(button('Nueva canción',()=>edit(null)));
 for(const song of songs){const d=document.createElement('details'),t=document.createElement('summary'),body=document.createElement('pre');t.textContent=song.title+(song.artist?' · '+song.artist:'');body.textContent=[song.key,song.bpm?'BPM '+song.bpm:'',song.meter].filter(Boolean).join(' · ')+'\n\n'+song.chordPro;body.style.whiteSpace='pre-wrap';d.append(t,body);if(canEdit){d.append(button('Editar',()=>edit(song)),button('Eliminar',async()=>{if(!alive()||!confirm('¿Eliminar esta canción del repertorio de tu iglesia?'))return;try{await catalog.remove(song.id,song.revision);if(alive())await draw();}catch(e){if(alive())msg.textContent=e.message;}}));}holder.append(d);}
 }catch(e){if(alive())msg.textContent='No se pudo consultar la biblioteca: '+e.message;}}
 await draw();
}
 async function choose(){const n=++epoch,c=$('church').value;catalog.clear();$('profile').replaceChildren();$('profile').hidden=true;if(!c)return; $('choose').disabled=true;status('Verificando licencia…');try{const p=await adapter.select(c);if(n!==epoch)return;field('Iglesia',p.name);field('Usuario',p.displayName);field('Permisos',({owner:'Propietario',editor:'Editor',musician:'Músico'})[p.role]);field('Instrumentos',p.instruments.join(', ')||'Sin instrumentos asignados');field('Plan',p.plan||'Sin plan');field('Licencia','Acceso a SELAH Music autorizado');$('profile').hidden=false;status('Cuenta verificada. Consultando biblioteca…');await showCatalog(n);if(n===epoch)status('Cuenta verificada. Repertorio de prueba.');}catch(e){if(n===epoch)status(e.message);}finally{if(n===epoch)$('choose').disabled=false;}}
 $('login').onsubmit=async e=>{e.preventDefault();const b=$('login').querySelector('button');b.disabled=true;const password=$('password').value;$('password').value='';try{await A.signInWithEmailAndPassword(auth,$('email').value,password);}catch(e){status(e.message);}finally{b.disabled=false;}};
 $('logout').onclick=async()=>{++epoch;catalog.clear();clear();await A.signOut(auth);};$('choose').onclick=choose;$('church').onchange=choose;
 adapter.observe(event=>{++epoch;clear();if(event.state==='signed-out'){status(auth.currentUser?'Verifica el correo de prueba antes de continuar.':'Inicia sesión con una cuenta del emulador.');$('login').hidden=false;if(auth.currentUser)$('account').hidden=false;$('choose').disabled=true;return;}if(event.state==='loading'){status('Consultando iglesias…');return;}if(event.state==='error'){status(event.message);$('account').hidden=false;$('choose').disabled=true;return;}if(event.state==='ready'){$('account').hidden=false;for(const c of event.churches){const option=document.createElement('option');option.value=c.churchId;option.textContent=c.name+(c.music?'':' · Sin acceso a Music');$('church').append(option);} $('choose').disabled=!event.churches.length;if(event.churches.length===1)void choose();else status(event.churches.length?'Selecciona tu iglesia.':'No tienes iglesias vinculadas.');}});
}catch(e){clear();status('No se pudo iniciar el entorno de prueba: '+e.message);}
