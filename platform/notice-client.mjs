// V10 notice reads are server-authoritative. Push transport is injected, disabled in public staging.
export function createNoticeClient({account,context,alive,transport=null}){
 const run=async(name,data={},ctx=context())=>{if(!ctx||ctx.offline||!alive(ctx))throw Error('Inicia sesión en línea');const result=await account.request(name,{...data,churchId:ctx.churchId});if(!alive(ctx))throw Error('La sesión cambió');return result;};
 const ids=x=>{if(!Array.isArray(x)||x.some(v=>typeof v!=='string'))throw Error('Respuesta de avisos inválida');return [...new Set(x)];};
 let current=null,busy=false;
 return {
 async list(){return ids((await run('listNoticeReadsV1')).ids);},
 async mark(values){const ctx=context(),unique=ids(values);let result=[];for(let i=0;i<unique.length;i+=100)result=ids((await run('markNoticesReadV1',{ids:unique.slice(i,i+100)},ctx)).ids);return unique.length?result:ids((await run('listNoticeReadsV1',{},ctx)).ids);},
 status(){const ctx=context();return {available:!!transport,enabled:!!current&&current.uid===ctx?.uid&&current.churchId===ctx?.churchId};},
 async enable(){if(!transport)throw Error('FCM aún no configurado');if(busy)throw Error('Operación en curso');const ctx=context();if(!ctx||!alive(ctx)||ctx.offline)throw Error('Inicia sesión en línea');busy=true;let token;try{token=await transport.subscribe();if(!alive(ctx))throw Error('La sesión cambió');await run('registerPushV1',{token},ctx);current={uid:ctx.uid,churchId:ctx.churchId,token};return true;}catch(e){if(token)await transport.unsubscribe().catch(()=>{});throw e;}finally{busy=false;}},
 async disable(){if(busy)throw Error('Operación en curso');const ctx=context(),old=current;if(!old)return true;if(old.uid!==ctx?.uid)throw Error('La cuenta cambió');busy=true;try{await run('unregisterPushV1',{token:old.token},ctx);current=null;await transport.unsubscribe();return true;}finally{busy=false;}},
 };
}
