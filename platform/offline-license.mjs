// Verify a signed offline lease with a trusted public key supplied by the application.
// No production public key is provisioned. Cache is not authorization.
const enc=new TextEncoder();
const decode=s=>{if(typeof s!=='string'||! /^[A-Za-z0-9_-]+$/.test(s))throw Error('Formato inválido');return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));};
export async function verifyOfflineLicense(token,{publicKey,uid,churchId,deviceId,product,now=Date.now(),lastSeen=0}){
 if(typeof token!=='string'||token.length>16384)throw Error('Licencia inválida');
 const parts=token.split('.');if(parts.length!==2)throw Error('Licencia inválida');
 const key=await crypto.subtle.importKey('jwk',publicKey,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
 if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,decode(parts[1]),enc.encode(parts[0])))throw Error('Firma inválida');
 const p=JSON.parse(new TextDecoder().decode(decode(parts[0])));
 if(!uid||!churchId||!deviceId||!['music','projection'].includes(product)||p.v!==1||p.iss!=='selah-platform'||p.uid!==uid||p.churchId!==churchId||p.deviceId!==deviceId||p.product!==product)throw Error('Licencia de otra cuenta, iglesia, equipo o aplicación');
 if(!Number.isSafeInteger(now)||!Number.isSafeInteger(lastSeen)||now<lastSeen-60000||!Number.isSafeInteger(p.issuedAt)||!Number.isSafeInteger(p.expiresAt)||p.issuedAt>now+60000||p.expiresAt<=Math.max(now,lastSeen)||p.expiresAt<=p.issuedAt||p.expiresAt-p.issuedAt>7*86400000)throw Error('Licencia vencida o reloj inválido');
 return Object.freeze(p);
}
