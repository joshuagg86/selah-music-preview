// Convert the Platform catalog into the existing SELAH reader model.
export function mapPlatformSong(row){
 if(!row||typeof row.id!=='string'||!row.id||typeof row.title!=='string'||typeof row.chordPro!=='string'||!Number.isInteger(row.revision))throw Error('Canción inválida');
 const sections=[],order=[];let name='Letra',lines=[];
 const flush=()=>{if(!lines.some(l=>l.trim())){lines=[];return;}const text=lines.join('\n').trimEnd(),same=sections.find(s=>s.name===name&&s.text===text),sec=same||{id:'platform-'+sections.length,name,text};if(!same)sections.push(sec);order.push(sec.id);lines=[];};
 for(const line of row.chordPro.split(/\r?\n/)){const t=line.trim(),tag=t.match(/^\{(start_of_chorus|soc|start_of_verse|sov|start_of_bridge|sob|start_of_section|sos)(?::\s*([^{}]+))?\}$/i);if(tag){flush();name=tag[2]||(/chorus|^soc$/i.test(tag[1])?'Coro':/bridge|^sob$/i.test(tag[1])?'Puente':'Verso');continue;}if(/^\{(?:end_of_chorus|eoc|end_of_verse|eov|end_of_bridge|eob|end_of_section|eos)\}$/i.test(t)){flush();name='Letra';continue;}if(/^\{(?:title|t|artist|subtitle|st|key|tempo|time|comment|c):[^{}]*\}$/i.test(t))continue;const plain=t.match(/^(intro|verso|estrofa|pre-?coro|coro|puente|intermedio|instrumental|final|salida|outro)(?:\s+\d+)?[:.]?$/i);if(plain){flush();name=t.replace(/[:.]$/,'');continue;}lines.push(line);}
 flush();if(!sections.length){sections.push({id:'platform-0',name:'Letra',text:''});order.push('platform-0');}
 const key=/^[A-G](?:#|b)?$/.test(row.key)?row.key:'—',bpm=Number(row.bpm),meter=/^\d{1,2}\/\d{1,2}$/.test(row.meter)?row.meter:'4/4';
 return {id:row.id,uid:row.id,name:row.title,artist:typeof row.artist==='string'?row.artist:'',key,bpm:Number.isFinite(bpm)&&bpm>0&&bpm<=400?bpm:'—',meter,compas:meter,category:'',sections,order,revision:row.revision};
}
export function mapPlatformCatalog(rows){if(!Array.isArray(rows))throw Error('Catálogo inválido');const ids=new Set();return rows.map(row=>{const song=mapPlatformSong(row);if(ids.has(song.uid))throw Error('Canción duplicada');ids.add(song.uid);return song;});}
