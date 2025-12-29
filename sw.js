
const CACHE = "btx-vault-premium-v2";
const ASSETS = [
  "./","./index.html",
  "./css/app.css","./css/paper.css",
  "./js/db.js","./js/crypto.js","./js/reports.js","./js/app.js",
  "./manifest.webmanifest",
  "./assets/icon-192.png","./assets/icon-512.png","./assets/btx-logo.svg","./assets/chip-hero.svg"
];
self.addEventListener("install",(e)=>{
  e.waitUntil((async()=>{
    const c = await caches.open(CACHE);
    await c.addAll(ASSETS);
    self.skipWaiting();
  })());
});
self.addEventListener("activate",(e)=>{
  e.waitUntil((async()=>{
    const keys = await caches.keys();
    await Promise.all(keys.map(k=>k!==CACHE? caches.delete(k):null));
    self.clients.claim();
  })());
});
self.addEventListener("fetch",(e)=>{
  const req = e.request;
  if(req.method!=="GET") return;
  e.respondWith((async()=>{
    const c = await caches.open(CACHE);
    const cached = await c.match(req, {ignoreSearch:true});
    if(cached) return cached;
    try{
      const fresh = await fetch(req);
      const url = new URL(req.url);
      if(url.origin===location.origin && fresh.status===200) c.put(req, fresh.clone());
      return fresh;
    }catch(err){
      return (await c.match("./index.html")) || new Response("Offline", {status:503});
    }
  })());
});
