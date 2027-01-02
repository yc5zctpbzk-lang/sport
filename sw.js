// L'ancien Sport est remplacé par v2/. Ce fichier retire l'ancien service : il n'efface que ses propres copies (hdc-).
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('hdc-')).map(k=>caches.delete(k)))).then(()=>self.registration.unregister()).catch(()=>{}));});
