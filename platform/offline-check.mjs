import {OfflineCatalogSession} from './offline-session.mjs';
const $=id=>document.getElementById(id);
const b64=a=>btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const enc=new TextEncoder();
async function test(){
 $('run').disabled=true;$('results').replaceChildren();$('catalog').hidden=true;$('status').textContent='Validando firma y permisos…';
 let pass=0,fail=0;const report=(name,ok)=>{const el=document.createElement('li');el.className=ok?'ok':'fail';el.textContent=(ok?'✓ ':'✗ ')+name;$('results').append(el);ok?pass++:fail++;};
 async function check(name,fn){try{await fn();report(name,true);}catch(e){report(name+': '+e.message,false);}}
 async function denied(fn){try{await fn();}catch{return;}throw Error('Se permitió un acceso incorrecto');}
 try{
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const publicKey=await crypto.subtle.exportKey('jwk',pair.publicKey);
 let now=Date.now();const scope={uid:'musico-prueba',churchId:'iglesia-prueba',deviceId:'equipo-prueba'},profile={churchId:scope.churchId,music:true,role:'owner'},songs=[{id:'cancion-prueba',title:'Canción de prueba',artist:'SELAH · demo',revision:1,key:'C',chordPro:'[C]Una letra de prueba\n[G]Solo para validar el lector'}];
 const payload={v:1,iss:'selah-platform',...scope,product:'music',issuedAt:now,expiresAt:now+86400000};
 async function sign(p){const body=b64(enc.encode(JSON.stringify(p))),sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,enc.encode(body));return body+'.'+b64(sig);}
 const token=await sign(payload),records=new Map(),store={get:async k=>structuredClone(records.get(k)||null),put:async(k,v)=>records.set(k,structuredClone(v)),remove:async k=>records.delete(k)};
 const session=new OfflineCatalogSession({publicKey,store,clock:()=>now});
 await check('Sin licencia no abre el repertorio',()=>denied(()=>session.open({scope,networkUnavailable:true})));
 await check('Firma válida y copia local autorizada',()=>session.renew({scope,profile,token,songs}));
 await check('Apertura offline en modo solo lectura',async()=>{const x=await session.open({scope,networkUnavailable:true});if(x.canEdit||x.songs.length!==1)throw Error('Perfil inválido');$('songs').replaceChildren();for(const song of x.songs){const h=document.createElement('h3'),p=document.createElement('pre');h.textContent=song.title;p.textContent=song.chordPro;$('songs').append(h,p);}$('catalog').hidden=false;});
 await check('No se omite la verificación en línea',()=>denied(()=>session.open({scope,networkUnavailable:false})));
 for(const [k,label] of [['uid','usuario'],['churchId','iglesia'],['deviceId','equipo']])await check('Rechaza otro '+label,()=>denied(()=>session.open({scope:{...scope,[k]:'otro'},networkUnavailable:true})));
 await check('Rechaza una firma alterada',async()=>{const parts=token.split('.');parts[1]=(parts[1][0]==='A'?'B':'A')+parts[1].slice(1);await denied(()=>session.renew({scope,profile,token:parts.join('.'),songs}));});
 await check('Rechaza una licencia de Proyección',async()=>{const other=await sign({...payload,product:'projection'});await denied(()=>session.renew({scope,profile,token:other,songs}));});
 await check('Rechaza licencia vencida',async()=>{now=payload.expiresAt;await denied(()=>session.open({scope,networkUnavailable:true}));now=payload.issuedAt;});
 await check('Rechaza retroceso del reloj',async()=>{now=payload.issuedAt+120000;await session.open({scope,networkUnavailable:true});now=payload.issuedAt;await denied(()=>session.open({scope,networkUnavailable:true}));now=payload.issuedAt+120000;});
 await check('Revocación elimina la autorización local',async()=>{await session.revoke(scope);await denied(()=>session.open({scope,networkUnavailable:true}));});
 }catch(e){report('Error de preparación: '+e.message,false);}
 $('status').textContent=pass+' pruebas correctas · '+fail+' errores';$('run').disabled=false;
}
$('run').onclick=test;
