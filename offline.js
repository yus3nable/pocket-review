'use strict';
// Only the encrypted exercise files and app shell are cacheable. Sync and login are network-only.
const cacheName='pocket-review-shell-v11';
const shell=['./','storage.js','practice.js?v=11','cloud.js?v=1'];
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    await cache.addAll(shell.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const request=event.request,scope=self.registration.scope;
  if(request.method!=='GET'||!request.url.startsWith(scope))return;
  const url=new URL(request.url);
  url.hash='';
  const path=url.href.slice(scope.length);
  const asset=/^files\/[0-9a-f]{20}\.bin$/.test(path);
  const app=path===''||path==='index.html'||shell.includes(path);
  if(!asset&&!app)return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    const key=path==='index.html'?scope:url.href;
    const saved=await cache.match(key);
    if(asset&&saved)return saved;
    try{
      const response=await fetch(request);
      if(response.ok&&!response.redirected)await cache.put(key,response.clone()).catch(()=>{});
      return response.status>=500&&saved?saved:response;
    }catch(e){if(saved)return saved;throw e}
  })());
});
