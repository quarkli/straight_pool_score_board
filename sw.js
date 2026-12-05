const VERSION='20261205.130',PREFIX='straight-pool-app-',CACHE=PREFIX+VERSION;
const FILES=['./','./index.html','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png',...['navigation-gesture.js','i18n.js','translations.js','trends.js','match-storage.js','compatibility.js','app.js','engine.js','scoreboard.js','history.js','practice.js','rules.js','deletion.js','pwa.js','wake-lock.js','reason-choice.js','json-export.js','style.css','demo-games.json'].map(p=>'./'+p+'?v='+VERSION)];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.map(file=>new Request(new URL(file,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting())));
// Keep prior version caches available to tabs that are still running that version.
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url),scope=new URL(self.registration.scope);
 if(request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 const navigation=request.mode==='navigate';
 if(!navigation&&!FILES.some(file=>new URL(file,scope).pathname===url.pathname))return;
 event.respondWith((async()=>{
  const requestedVersion=navigation?VERSION:url.searchParams.get('v');
  const cache=await caches.open(requestedVersion&&/^\d{8}\.\d+$/.test(requestedVersion)?PREFIX+requestedVersion:CACHE);
  const key=navigation?new URL('./index.html',scope).href:request;
  const cached=await cache.match(key);if(cached)return cached;
  // Only uncached files require a connection. Update installation runs separately.
  const response=await fetch(request,{cache:'no-cache'});
  if(response.ok)event.waitUntil(cache.put(key,response.clone()));return response;
 })());
});
