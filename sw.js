const C='gf-v31',A=['./','index.html','manifest.webmanifest','firebase-config.js','fb.js','logo.svg','icon-192.png','icon-512.png','icon-maskable-512.png','icon-180.png','vendor/leaflet.js','marshal/regeln.js','marshal/marshal.js','vendor/leaflet.css','holes/platz.webp',...Array.from({length:18},(_,i)=>'holes/loch'+(i+1)+'.webp')];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(A.map(u=>new Request(u,{cache:'reload'})))));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET'||new URL(q.url).origin!==location.origin)return;
 e.respondWith(fetch(q,{cache:'no-store'}).then(r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(q,c))}return r}).catch(()=>caches.match(q,{ignoreSearch:true}).then(r=>r||caches.match('index.html'))))});
