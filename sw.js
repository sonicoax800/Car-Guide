const CACHE='car-guide-v2';
const SHELL=['./','index.html','data.csv','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);if(u.origin!==location.origin)return;
  const isNav=r.mode==='navigate',isCsv=u.pathname.endsWith('.csv');
  if(isNav||isCsv){
    // network first so updates show up, cached copy is the offline fallback
    e.respondWith(fetch(r,isCsv?{cache:'no-cache'}:undefined).then(res=>{const copy=res.clone();caches.open(CACHE).then(c=>c.put(isNav?'index.html':r,copy));return res}).catch(()=>caches.match(isNav?'index.html':r)));
    return;
  }
  e.respondWith(caches.match(r).then(hit=>hit||fetch(r).then(res=>{const copy=res.clone();caches.open(CACHE).then(c=>c.put(r,copy));return res})));
});
