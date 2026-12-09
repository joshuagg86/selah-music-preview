/* Staging shell cache only. Never intercept Firebase Auth, callable APIs or audio requests. */
const CACHE='selah-platform-shell-v5';
const local=['localhost','127.0.0.1'].includes(self.location.hostname);
const root=new URL('./',self.location.href);
const paths=['platform/login.html','platform/login.mjs','platform/music-account.mjs','platform/catalog-client.mjs','platform/catalog-cache.mjs','platform/song-editor.mjs','platform/catalog-reader.mjs','platform/catalog-mutations.mjs','platform/services-client.mjs','platform/notice-client.mjs','platform/audio-config.mjs','cloud/shared-audio-client.mjs','platform/offline-bridge.mjs','platform/offline-config.mjs','platform/offline-session.mjs','platform/offline-license.mjs','platform-workspace.html','assets/music-horizontal-v2.svg','assets/music-horizontal-v2.svg?v=42','assets/music-square-v3.svg?v=43','rehearsal-engine.js?v=19','rehearsal-compression.js?v=45'];
const sdk=['firebase-app.js','firebase-auth.js','firebase-functions.js'].map(x=>'https://www.gstatic.com/firebasejs/11.10.0/'+x);
const urls=new Set([...paths.map(p=>new URL(p,root).href),...sdk]);
self.addEventListener('install',event=>{if(!local)return;event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll([...urls].map(url=>new Request(url,{cache:'reload'})));await self.skipWaiting();})());});
self.addEventListener('activate',event=>{if(!local)return;event.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('selah-platform-shell-')&&k!==CACHE)await caches.delete(k);await self.clients.claim();})());});
self.addEventListener('fetch',event=>{if(!local||event.request.method!=='GET')return;const url=new URL(event.request.url);if(!urls.has(url.href))return;event.respondWith((async()=>{const cache=await caches.open(CACHE);try{const res=await fetch(event.request);if(res.ok)await cache.put(event.request,res.clone());return res;}catch(e){const saved=await cache.match(event.request);if(saved)return saved;throw e;}})());});
