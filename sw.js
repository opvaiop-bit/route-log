/* Samo za vozac.html: da se otvori i bez interneta. Uvek prvo mreža, pa sačuvana kopija. */
const K="rl-vozac-1",OSN=["vozac.html","nalog.js","vozac.webmanifest","icon-192.png","https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"];
const NASE=/\/(vozac\.html|nalog\.js|vozac\.webmanifest|icon-192\.png|lib\/[^?]+)$|cdn\.jsdelivr\.net\/npm\/@supabase/;
self.addEventListener("install",e=>{self.skipWaiting();e.waitUntil(caches.open(K).then(c=>Promise.all(OSN.map(u=>c.add(u).catch(()=>{})))))});
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(l=>Promise.all(l.filter(k=>k.startsWith("rl-vozac-")&&k!=K).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{const u=e.request.url.split(/[?#]/)[0];if(e.request.method!="GET"||!NASE.test(u))return;
 e.respondWith((async()=>{const c=await caches.open(K),st=await c.match(u);
  const mr=fetch(e.request).then(r=>{if(r.ok||r.type=="opaque")c.put(u,r.clone());return r});
  if(!st)return mr;mr.catch(()=>{});
  return Promise.race([mr.catch(()=>st),new Promise(r=>setTimeout(()=>r(st),4000))])})())});
