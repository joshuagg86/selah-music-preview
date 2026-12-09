import {OfflineCatalogSession} from './offline-session.mjs';
import {offlinePublicKey} from './offline-config.mjs';
const local=['localhost','127.0.0.1'].includes(location.hostname);
const ACTIVE='selah-platform-staging-offline-active-v1', DEVICE='selah-platform-staging-device-v1';
export function createOfflineBridge({adapter,auth,clock=Date.now}){
 const session=new OfflineCatalogSession({publicKey:offlinePublicKey,clock});let generation=0;
 function readActive(){try{return JSON.parse(localStorage.getItem(ACTIVE)||'null');}catch{return null;}}
 function device(){let d=localStorage.getItem(DEVICE);if(!d){d=crypto.randomUUID();localStorage.setItem(DEVICE,d);}return d;}
 function invalidate(){generation++;session.clear();localStorage.removeItem(ACTIVE);}
 async function renew(songs,serviceData){
   if(!local||!offlinePublicKey)throw Error('Configura la clave pública de prueba local');
   const profile=adapter.selected,uid=auth.currentUser?.uid,n=++generation;
   if(!uid||!auth.currentUser.emailVerified||!profile?.music)throw Error('Cuenta no autorizada');
   const scope={uid,churchId:profile.churchId,deviceId:device()};
   const result=await adapter.request('issueOfflineLicenseV1',{churchId:scope.churchId,deviceId:scope.deviceId,product:'music'});
   const alive=()=>generation===n&&auth.currentUser?.uid===uid&&adapter.selected===profile;
   if(!alive())throw Error('La cuenta cambió');
   const lease=await session.renew({scope,profile,token:result.token,songs,serviceData});
   if(!alive())throw Error('La cuenta cambió');
   localStorage.setItem(ACTIVE,JSON.stringify({scope,churchName:profile.name,instruments:profile.instruments}));
   return lease;
 }
 async function open(){
   if(!local||!offlinePublicKey)throw Error('Acceso offline de prueba no configurado');
   if(navigator.onLine!==false)throw Error('Esta prueba solo abre la copia cuando el navegador está sin red');
   const active=readActive(),uid=auth.currentUser?.uid;
   if(!active||!uid||!auth.currentUser.emailVerified||uid!==active.scope?.uid||active.scope.deviceId!==device())throw Error('No hay una sesión local verificada para esta cuenta');
   const n=++generation,result=await session.open({scope:active.scope,networkUnavailable:true});
   if(n!==generation||auth.currentUser?.uid!==uid)throw Error('La sesión cambió');
   return {...result,churchName:active.churchName,instruments:Array.isArray(active.instruments)?active.instruments.filter(x=>typeof x==='string'):[]};
 }
 async function updateServices(serviceData){const a=readActive(),uid=auth.currentUser?.uid,p=adapter.selected,n=generation;if(!local||!offlinePublicKey||!a||!auth.currentUser?.emailVerified||a.scope.uid!==uid||a.scope.churchId!==p?.churchId||a.scope.deviceId!==device()||navigator.onLine===false)return;const count=await session.updateServices({scope:a.scope,serviceData});if(n!==generation||auth.currentUser?.uid!==uid||adapter.selected!==p)throw Error('La sesión cambió');return count;}
 async function revoke(){const active=readActive();invalidate();if(active?.scope)await session.revoke(active.scope);}
 return {configured:local&&!!offlinePublicKey,renew,open,updateServices,revoke,invalidate,hasLocal:()=>!!readActive()};
}
