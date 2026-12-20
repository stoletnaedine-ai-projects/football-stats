const prefix='football-stats-shell-';
const cacheName=prefix+'v12';
const shell=['./','./index.html','./cloud.js','./icon.svg','./app.webmanifest'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 await Promise.all(shell.map(async path=>{
  const u=new URL(path,self.registration.scope);
  const r=await fetch(u.href+'?fs-release='+cacheName,{cache:'no-store'});
  if(!r.ok||r.redirected)throw Error('Missing local asset');
  await cache.put(u,r);
 }));
 await self.skipWaiting()
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
 await self.clients.claim()
})()));
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||!shell.some(path=>new URL(path,self.registration.scope).pathname===u.pathname&&u.origin===self.location.origin))return;
 event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(req,{ignoreSearch:true}))||fetch(req)))
});
