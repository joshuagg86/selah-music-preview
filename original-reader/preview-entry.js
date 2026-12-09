document.addEventListener('DOMContentLoaded',()=>{
 const back=document.createElement('a');back.textContent='← SELAH Preview';back.href='../';back.style.cssText='position:fixed;z-index:100;bottom:8px;left:8px;background:#142e4d;color:#fff;padding:7px 12px;border-radius:8px;font:12px system-ui;text-decoration:none';document.body.append(back);
 const badge=document.createElement('span');badge.textContent='Lector original · prueba local';badge.style.cssText='position:fixed;z-index:100;bottom:8px;right:8px;color:#a4b7d0;font:11px system-ui;pointer-events:none';document.body.append(badge);
 let attempts=0;const ready=()=>{if(!todasLasCanciones.length||!usuarioActual){if(++attempts<250)setTimeout(ready,40);else badge.textContent='No se pudo iniciar la copia local';return;}cambiarTab('all');abrirCancion(window.__originalPreview.songs[window.__originalPreview.selected].id);};
 ready();
});