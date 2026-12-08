export function songEditor(container,{song=null,save,cancel}){
 const f=document.createElement('form'),h=document.createElement('h2');h.textContent=song?'Editar canción':'Nueva canción';f.append(h);
 const controls={};
 for(const [key,label,max,required] of [['title','Título',180,true],['artist','Artista',180,false],['key','Tono',4,false],['bpm','BPM',3,false],['meter','Compás',8,false],['chordPro','Letra y acordes (ChordPro)',60000,true]]){
  const l=document.createElement('label'),input=document.createElement(key==='chordPro'?'textarea':'input');l.textContent=label;input.required=required;input.value=song?.[key]??'';input.maxLength=max;if(key==='bpm'){input.type='number';input.min=20;input.max=400;input.step='any';}if(key==='chordPro'){input.rows=14;input.style.cssText='width:100%;resize:vertical;font:inherit;background:#101925;color:inherit;border:1px solid #354961;border-radius:9px;padding:12px';}l.append(input);f.append(l);controls[key]=input;
 }
 const hint=document.createElement('p');hint.textContent='Usa [G] para acordes y {Coro} para encabezados de sección.';f.append(hint);
 const status=document.createElement('p');status.setAttribute('role','status');f.append(status);
 const b=document.createElement('button');b.textContent='Guardar canción';f.append(b);
 const c=document.createElement('button');c.type='button';c.className='secondary';c.textContent='Cancelar';c.onclick=cancel;f.append(c);
 f.onsubmit=async e=>{e.preventDefault();b.disabled=true;c.disabled=true;status.textContent='Guardando…';try{const data=Object.fromEntries(Object.entries(controls).map(([k,v])=>[k,v.value]));data.bpm=data.bpm===''?null:Number(data.bpm);await save(data,song?.id??null,song?.revision??null);}catch(e){status.textContent=e.message;}finally{b.disabled=false;c.disabled=false;}};
 container.replaceChildren(f);controls.title.focus();
}
