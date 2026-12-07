// PDF chord layout converter; no uploaded document is sent to a server.
export function convertRows(items, measure) {
 const chord=/^[A-G](?:[#b♯♭])?(?:(?:maj|min|m|sus|add|dim|aug|M|ø|°|\+|-)?\d*)*(?:\/[A-G](?:[#b♯♭])?)?$/;
 const heading=/^(?:\+{1,2}\s*)?(intro(?:ducci[oó]n)?|estrofa|verso|pre[\s-]*coro|pre-co|coro|puente|instrumental|final|outro)(?:\s+([IVX]+|\d+))?\s*(?:[:+]+\s*|$)/i;
 const rows=[];
 for(const it of items.filter(x=>x.str?.trim()||x.str?.length>0).sort((a,b)=>b.transform[5]-a.transform[5]||a.transform[4]-b.transform[4])){
  const y=it.transform[5],size=Math.abs(it.height)||Math.hypot(it.transform[2],it.transform[3])||10;
  let row=rows.find(r=>Math.abs(r.y-y)<=Math.max(1.5,Math.min(r.size,size)*.22));
  if(!row){row={y,size,items:[]};rows.push(row)}row.items.push(it);
 }
 const output=[],warnings=[],discarded=[], metadata=[];
 let pending=null;
 const flush=()=>{if(pending){output.push(pending.text);pending=null}};
 const rowText=r=>{
  let chars=[],last=null;
  for(const it of r.items.sort((a,b)=>a.transform[4]-b.transform[4])){
   const t=it.str, width=it.width||0,x=it.transform[4];
   if(last!==null&&x-last>Math.max(2,r.size*.25)&&chars.length&&!/\s/.test(chars.at(-1).c)&&!/^\s/.test(t))chars.push({c:' ',x:last});
   const total=measure(t,it)||t.length||1;
   for(let i=0;i<t.length;i++)chars.push({c:t[i],x:x+width*(measure(t.slice(0,i),it)||0)/total});
   last=x+width;
  }return chars;
 };
 for(const row of rows){
  let chars=rowText(row);let str=chars.map(x=>x.c).join('').trim();
  if(!str)continue;
  if(/^(?:escucha\b|en apple music\b|www\.|©|letra y música por|este [fﬁ]ichero|contenido en esta página|para exclusivo uso privado|comerciales\.|adoramos\.\s*todos los derechos|espero y les sea|se cuidan|p\.d\.)/i.test(str)||/https?:\/\/|[\w.-]+@[\w.-]+\.\w+/.test(str)){flush();discarded.push(str);continue;}
  if(/^tono\s*[-:]/i.test(str)||/^[e♩♪]\s*=\s*\d+/i.test(str)){metadata.push(str);continue;}
  const h=str.match(heading)||str.match(/^(VERSO|ESTROFA|PRE-CO(?:RO)?|CORO|PUENTE|INTRO)(?:\s+([IVX]+|\d+))?\s+(?=\S)/);
  let label=null;
  if(h){label=h[1].replace(/^pre-co$/i,'Pre-coro');if(h[2])label+=' '+h[2];label=label.charAt(0).toUpperCase()+label.slice(1).toLowerCase();let start=chars.findIndex(x=>!/\s/.test(x.c));chars=chars.slice(start+h[0].length);str=chars.map(x=>x.c).join('').trim();
   // A heading sharing a lyric row must retain the pending chords.
   if(!str){flush();output.push('{'+label+'}');continue;}
  }
  let tokens=[...str.matchAll(/[^\s–—|]+/g)].map(m=>m[0].replace(/^[/()]+|[/(),:]+$/g,'')).filter(t=>t&&t!=='-'&&!/^x\d+$/i.test(t));
  let special=/^\(?([A-G][#b]?)\s+Final\)?$/i.exec(str);
  const isChord=!!special||(tokens.length>0&&tokens.every(t=>chord.test(t)));
  if(isChord){flush();if(label)output.push('{'+label+'}');let raw=chars.map(x=>x.c).join('');let anchors=[];
   for(const m of raw.matchAll(/[A-G](?:[#b♯♭])?(?:(?:maj|min|m|sus|add|dim|aug|M|ø|°|\+)?\d*)*(?:\/[A-G](?:[#b♯♭])?)?/g)){if(chord.test(m[0])&&(m.index===0||/[\s(/|–—-]/.test(raw[m.index-1]))&&(!raw[m.index+m[0].length]||/[\s)/|–—-]/.test(raw[m.index+m[0].length])))anchors.push({ch:m[0],x:chars[m.index].x});}
   if(special){warnings.push('Indicación de final: '+str);anchors=anchors.slice(0,1);}
   if(label||/[-–—]/.test(str)||/\/\//.test(str)){output.push(anchors.map(a=>'['+a.ch+']').join(' '));if(/\/\//.test(str))warnings.push('Revisar repetición instrumental: '+str);}
   else pending={anchors,y:row.y,size:row.size,text:anchors.map(a=>'['+a.ch+']').join(' ')};
   continue;
  }
  // Treat the largest heading before the song as metadata, not a lyric.
  if(!pending&&!label&&output.length===0&&str===str.toUpperCase()&&str.length>5){metadata.push(str);continue;}
  if(label)output.push('{'+label+'}');
  while(chars.length&&/\s/.test(chars[0].c))chars.shift();while(chars.length&&/\s/.test(chars.at(-1).c))chars.pop();
  if(pending&&pending.y-row.y<=Math.max(pending.size,row.size)*2.5){
   const insert=new Map();for(const a of pending.anchors){let pos=chars.findIndex(c=>c.x>=a.x-row.size*.18&&!/\s/.test(c.c));if(pos<0)pos=chars.length;insert.set(pos,(insert.get(pos)||'')+'['+a.ch+']');}
   output.push(chars.map((c,i)=>(insert.get(i)||'')+c.c).join('')+(insert.get(chars.length)||''));pending=null;
  }else{flush();output.push(chars.map(c=>c.c).join(''));}
 }
 flush();return {text:output.join('\n'),warnings,discarded,metadata};
}
