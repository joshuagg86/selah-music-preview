importScripts('rehearsal-compression.js?v=45');
let original=null;
function buffer(p){return {sampleRate:p.rate,numberOfChannels:p.planes.length,length:p.planes[0].length,duration:p.planes[0].length/p.rate,getChannelData:i=>p.planes[i]};}
self.onmessage=async e=>{const {id,action,data,rate}=e.data;try{
 if(action==='encode'){if(original)throw Error('Verificación anterior pendiente');original=buffer(data);if(original.sampleRate!==48000)throw Error('Frecuencia de muestreo inesperada');const blob=await SelahCompression.encode(original,rate,p=>self.postMessage({id,progress:p}),()=>true);self.postMessage({id,result:blob});}
 else if(action==='verify'){if(!original)throw Error('No hay audio original para comparar');const checks=SelahCompression.verify(original,buffer(data));original=null;self.postMessage({id,result:checks});}
 else throw Error('Acción desconocida');
}catch(e){original=null;self.postMessage({id,error:e.message||String(e)});}};
