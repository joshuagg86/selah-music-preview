/* Local WebCodecs Opus encoder + RFC 7845 Ogg framing. No uploads. */
(function(g){
const utf=s=>new TextEncoder().encode(s);
const crcTable=Uint32Array.from({length:256},(_,i)=>{let r=i<<24;for(let j=0;j<8;j++)r=(r<<1)^((r>>>31)?0x04c11db7:0);return r>>>0;});
function page(packets,serial,seq,granule,flags){const lace=[];let size=0;for(const p of packets){let n=p.length;size+=n;while(n>=255){lace.push(255);n-=255;}lace.push(n);}if(lace.length>255)throw Error('Página Ogg demasiado grande');const out=new Uint8Array(27+lace.length+size),v=new DataView(out.buffer);out.set(utf('OggS'));out[5]=flags;v.setBigUint64(6,BigInt(granule),true);v.setUint32(14,serial,true);v.setUint32(18,seq,true);out[26]=lace.length;out.set(lace,27);let at=27+lace.length;for(const p of packets){out.set(p,at);at+=p.length;}let crc=0;for(const x of out)crc=((crc<<8)^crcTable[((crc>>>24)^x)&255])>>>0;v.setUint32(22,crc,true);return out;}
function ogg(head,packets,frames){const skip=new DataView(head.buffer,head.byteOffset,head.byteLength).getUint16(10,true),serial=crypto.getRandomValues(new Uint32Array(1))[0],tags=new Uint8Array(16+10),tv=new DataView(tags.buffer);tags.set(utf('OpusTags'));tv.setUint32(8,10,true);tags.set(utf('SELAH Music'.slice(0,10)),12);tv.setUint32(22,0,true);const out=[page([head],serial,0,0,2),page([tags],serial,1,0,0)];let count=0,seq=2;const end=frames+skip;const needed=Math.ceil(end/960);if(packets.length<needed)throw Error('El codificador no entregó suficientes muestras');for(let i=0;i<needed;){let group=[],laces=0;while(i<needed&&group.length<40){const p=packets[i],n=Math.floor(p.length/255)+1;if(laces+n>255)break;group.push(p);laces+=n;i++;}if(!group.length)throw Error('Paquete Opus inválido');count+=group.length;out.push(page(group,serial,seq++,i===needed?end:count*960,i===needed?4:0));}return new Blob(out,{type:'audio/ogg; codecs=opus'});}
async function encode(buffer,bitrate,progress,alive){if(!g.AudioEncoder||!g.AudioData)throw Error('Este navegador no admite compresión Opus local. Prueba Chrome o Edge actualizado.');const channels=buffer.numberOfChannels;if(channels<1||channels>2)throw Error('Por ahora se admiten pistas mono o estéreo');const frames=Math.round(buffer.duration*48000),config={codec:'opus',sampleRate:48000,numberOfChannels:channels,bitrate,opus:{format:'opus',frameDuration:20000}};const support=await AudioEncoder.isConfigSupported(config);if(!support.supported)throw Error('El codificador Opus no está disponible');let b=buffer;if(buffer.sampleRate!==48000){const ctx=new OfflineAudioContext(channels,frames,48000),src=ctx.createBufferSource();src.buffer=buffer;src.connect(ctx.destination);src.start();b=await ctx.startRendering();}const planes=Array.from({length:channels},(_,i)=>b.getChannelData(i));let head=null,error=null,packets=[],wakeQueue=null;const enc=new AudioEncoder({output(chunk,meta){if(meta?.decoderConfig?.description){const raw=meta.decoderConfig.description;const bytes=ArrayBuffer.isView(raw)?new Uint8Array(raw.buffer,raw.byteOffset,raw.byteLength):new Uint8Array(raw);if(bytes.length>=19&&new TextDecoder().decode(bytes.subarray(0,8))==='OpusHead')head=bytes.slice();}if(chunk.duration!=null&&Math.abs(chunk.duration-20000)>1){error=Error('Duración inesperada del paquete Opus');return;}const p=new Uint8Array(chunk.byteLength);chunk.copyTo(p);packets.push(p);},error:e=>{error=e;wakeQueue?.();}});try{enc.configure(config);const padded=Math.ceil((frames+1920)/960)*960;for(let start=0;start<padded;start+=960){if(!alive())throw Error('Compresión cancelada');if(error)throw error;const data=new Float32Array(960*channels);for(let ch=0;ch<channels;ch++)if(start<frames)data.set(planes[ch].subarray(start,Math.min(start+960,frames)),ch*960);const frame=new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:960,numberOfChannels:channels,timestamp:Math.round(start/48000*1000000),data});try{enc.encode(frame);}finally{frame.close();}if(enc.encodeQueueSize>48||start%(960*100)===0){while(enc.encodeQueueSize>24){if(error)throw error;if(!alive())throw Error('Compresión cancelada');await new Promise((resolve,reject)=>{const wake=()=>{wakeQueue=null;enc.removeEventListener('dequeue',wake);resolve();};wakeQueue=wake;enc.addEventListener('dequeue',wake,{once:true});if(enc.encodeQueueSize<=24||error)wake();});}progress(Math.min(1,start/frames));await new Promise(resolve=>{const c=new MessageChannel();c.port1.onmessage=()=>{c.port1.close();c.port2.close();resolve();};c.port2.postMessage(0);});}}await enc.flush();if(error)throw error;if(!head)throw Error('El codificador no proporcionó OpusHead; no se puede verificar la compensación de latencia de forma segura.');return ogg(head,packets,frames);}finally{if(enc.state!=='closed')enc.close();}}
/* Compare energy-bearing windows at multiple positions; duration alone does not prove alignment. */
function verify(original,decoded){
 if(original.sampleRate!==decoded.sampleRate||original.numberOfChannels!==decoded.numberOfChannels||Math.abs(original.length-decoded.length)>2)throw Error('Duración o canales diferentes después de comprimir');
 const sr=original.sampleRate,stride=4,limit=Math.floor(sr*.025/stride)*stride,win=Math.round(sr*.12),tol=Math.round(sr*.002),len=Math.min(original.length,decoded.length);
 let checks=0;const suspect=[];
 for(let ch=0;ch<original.numberOfChannels;ch++){
 const a=original.getChannelData(ch),b=decoded.getChannelData(ch);
 for(const f of [.08,.25,.5,.75,.9]){
 let start=Math.floor(len*f),max=0,p=start;
 for(let k=0;k<8;k++){const q=start+k*win;if(q<limit||q+win+limit>=len)break;let energy=0;for(let i=0;i<win;i+=stride)energy+=a[q+i]**2;if(energy>max){max=energy;p=q;}}
 if(max<.0001||p<limit||p+win+limit>=len)continue;
 const score=d=>{let xy=0,xx=0,yy=0;for(let i=0;i<win;i+=8){const x=a[p+i],y=b[p+i+d];xy+=x*y;xx+=x*x;yy+=y*y;}return xy/Math.sqrt(xx*yy||1);};
 const scores=[];let best=-1,lag=0,near=score(0);
 for(let d=-limit;d<=limit;d+=stride){const c=score(d);scores.push([d,c]);if(Math.abs(d)<=tol)near=Math.max(near,c);if(c>best){best=c;lag=d;}}
 if(best<.65)continue;
 // Tonal instruments often have multiple equally good correlation peaks.
 // Prefer the near-zero solution if it is practically equivalent.
 if(Math.abs(lag)<=tol||(near>=.65&&best-near<=.06)){checks++;continue;}
 const rival=Math.max(near,...scores.filter(([d])=>Math.abs(d-lag)>tol).map(([,c])=>c));
 if(best-rival>=.06)suspect.push({lag,best,margin:best-rival,ch,f});
 }
 }
 // Require corroboration across distinct time windows; a very strong unique
 // peak is enough when the track only has one useful transient.
 for(const a of suspect){const corroborated=suspect.some(b=>b.f!==a.f&&Math.abs(b.lag-a.lag)<=tol);
 if(corroborated||(a.best>=.90&&a.margin>=.15))throw Error('Posible desfase de '+(a.lag/sr*1000).toFixed(1)+' ms detectado');}
 return checks;
}
g.SelahCompression={encode,verify};
})(globalThis);