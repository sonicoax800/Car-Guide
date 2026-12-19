const CACHE='car-guide-v54';
const SHELL=['./','index.html','data.csv','schemes.csv','warranty.csv','warranty-checker.js','deal-check.js','dealer-costs.csv','help.html','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'];
// Install all files of this version together. If any file fails, the install fails,
// the half-filled cache is removed and the previous version keeps working.
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.all(SHELL.map(u=>fetch(u,{cache:'reload'}).then(res=>{if(!res.ok)throw new Error(u+' returned '+res.status);return c.put(u,res)})))).then(()=>self.skipWaiting()).catch(err=>caches.delete(CACHE).then(()=>{throw err})))});
// Only once the new version is complete are older versions removed.
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE&&x.indexOf('car-guide-')===0).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
const usable=res=>res&&res.ok&&(res.type==='basic'||res.type==='default'||!res.type);
const offline=()=>new Response('This page is not available offline yet. Connect to the internet and try again.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
// App files and data: network first, so online users always get one consistent, current set.
// A failed or unsuccessful response (404, 500 and so on) never replaces good cached content.
async function networkFirst(req,key){const cache=await caches.open(CACHE);
 try{const res=await fetch(req,{cache:'no-cache'});if(usable(res)){await cache.put(key,res.clone());return res}
  const hit=await cache.match(key);return hit||res}
 catch(err){const hit=await cache.match(key);return hit||offline()}}
// Icons and images: cache first.
async function cacheFirst(req){const cache=await caches.open(CACHE),hit=await cache.match(req);if(hit)return hit;
 try{const res=await fetch(req);if(usable(res))await cache.put(req,res.clone());return res}catch(err){return offline()}}
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);if(u.origin!==location.origin)return;
  if(r.mode==='navigate'){e.respondWith(networkFirst(r,'index.html'));return}
  if(/\.(csv|json|html|js|webmanifest)$/.test(u.pathname)){e.respondWith(networkFirst(r,r));return}
  e.respondWith(cacheFirst(r));
});
