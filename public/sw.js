// WormoCid service worker – uvijek prvo s mreže (pa su nove verzije odmah tu), bez mreže iz spremišta
const C='wormocid-1.4.16';
const CORE=['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png','./version.json'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
 if(u.origin!==location.origin){if(/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))e.respondWith(caches.open(C).then(c=>c.match(r).then(m=>m||fetch(r).then(res=>{c.put(r,res.clone());return res}))));return}
 if(u.pathname.endsWith('version.json')||u.pathname.startsWith('/ws'))return;
 const net=fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res});
 e.respondWith(caches.match(r,{ignoreSearch:true}).then(m=>{if(m){e.waitUntil(net.catch(()=>{}));return m}return net.catch(()=>caches.match('./index.html'))}))});
