// Isolated preview: no Firebase SDK, account credentials, or production writes.
(() => {
 const key='selah-original-reader-transfer-v1';let input={};try{input=JSON.parse(sessionStorage.getItem(key)||'{}');sessionStorage.removeItem(key);}catch{}
 const demo=[{id:'demo-1',titulo:'Una nueva canción',artista:'Demostración',tonoOriginal:'D',bpm:97,compas:'4/4',letraChordPro:'INTRO\nVERSO 1\n[D]Hoy cantamos [G]con gratitud\n[Bm]Una nueva [A]melodía\nCORO\n[D]Levantamos [G]nuestra voz\n[Bm]Con alegría [A]y esperanza\nPUENTE\n[G]Juntos vamos [D]a cantar\nCORO\n[D]Levantamos [G]nuestra voz\n[Bm]Con alegría [A]y esperanza'}];
 const safe=v=>String(v??'').replace(/[<>&"']/g,'');
 const songs=(Array.isArray(input.songs)&&input.songs.length?input.songs:demo).slice(0,500).map((x,i)=>({id:'preview-'+i,titulo:safe(x.titulo).slice(0,200),artista:safe(x.artista).slice(0,200),tonoOriginal:/^[A-G][#b]?$/.test(x.tonoOriginal)?x.tonoOriginal:'C',bpm:Number(x.bpm)||97,compas:['2/4','3/4','4/4','6/8','12/8'].includes(x.compas)?x.compas:'4/4',letraChordPro:String(x.letraChordPro||'').replace(/[<>]/g,'').slice(0,50000)}));
 const role=['bateria','voz','guitarra','teclado','bajo'].includes(input.role)?input.role:'bateria';
 const user={uid:'selah-original-preview-local',email:'preview@example.invalid'};
 const collections={canciones:Object.fromEntries(songs.map(({id,...x})=>[id,x])),usuarios:{[user.uid]:{rol:role,email:user.email}},configuracion:{},roles:{},notas_personales:{}};
 const meta={fromCache:false,hasPendingWrites:false}; const DELETE=Symbol('delete');
 const snapshot=(id,data)=>({id,exists:!!data,data:()=>structuredClone(data),metadata:meta});
 function query(name,id=null){
 const q={doc:x=>query(name,x),where:()=>q,orderBy:()=>q,limit:()=>q,
 get:async()=>read(),onSnapshot:(...args)=>{const cb=args.find(a=>typeof a==='function');let live=true;queueMicrotask(()=>{if(live)cb(read())});return()=>{live=false}},
 set:async(data)=>{if(name!=='notas_personales')return;const prev=collections[name][id]||{};const notes={...prev.notas};for(const [k,v] of Object.entries(data.notas||{})){if(v===DELETE)delete notes[k];else notes[k]=v;}collections[name][id]={...prev,...data,notas:notes};},
 update:async()=>{},delete:async()=>{},add:async()=>({id:'local'})};
 function read(){const c=collections[name]||{};if(id!==null)return snapshot(id,c[id]);const docs=Object.entries(c).map(([k,v])=>snapshot(k,v));return{docs,empty:!docs.length,size:docs.length,metadata:meta,forEach:cb=>docs.forEach(cb)};}
 return q;}
 const auth={currentUser:user,onAuthStateChanged:cb=>{queueMicrotask(()=>cb(user));return()=>{}},signOut:async()=>{location.href='../';},signInWithEmailAndPassword:async()=>{throw Error('Vista previa local')},createUserWithEmailAndPassword:async()=>{throw Error('Vista previa local')}};
 window.firebase={auth:()=>auth,firestore:{FieldValue:{delete:()=>DELETE,arrayUnion:(...a)=>a}}};window.db={collection:n=>query(n)};
 window.persistenciaLista=Promise.resolve();window.__originalPreview={songs,role,selected:Math.max(0,Math.min(songs.length-1,Number(input.selected)||0))};
 try{localStorage.setItem('alabanza_rol',role);}catch{}
})();