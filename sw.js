const prefix='football-stats-shell-';
const cacheName=prefix+'v3';
const shell=['./','./index.html','./cloud.js','./icon.svg','./app.webmanifest'];
self.addEventListener('install',event=>event.waitUntil(
 caches.open(cacheName).then(cache=>cache.addAll(shell.map(s=>new Request(new URL(s,self.registration.scope),{cache:'reload'}))))
));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
 await self.clients.claim()
})()));
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||!shell.some(path=>new URL(path,self.registration.scope).pathname===u.pathname&&u.origin===self.location.origin))return;
 event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(req,{ignoreSearch:true}))||fetch(req)))
});
