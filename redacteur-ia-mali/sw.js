/* Rédacteur Mali : isoler le cache des ressources statiques du sous-module. */
const VERSION = 'redacteur-mali-v21';
const LOCAL = ['./', 'index.html', 'style.css', 'app.js?v=5', 'modeles-ventes.js', 'modeles-succession.js', 'fonctions-plus.js', 'ameliorations.js', 'assistant-redaction.js?v=1', 'redaction-libre.js?v=1', '../firebase-config.js', '../auth.js?v=firebase1', '../analytics.js?v=1', '../impression-mobile.js?v=1', 'manifest.json', 'logo.png', 'icon-192.png', 'icon-512.png'];
const assets = new Map(LOCAL.map(name=>{
  const url = new URL(name, self.registration.scope);
  return [url.pathname, url.href];
}));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll([...assets.values()].map(url=>new Request(url,{cache:'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(k=>/^redacteur-mali-v[\d.]+$/.test(k) && k!==VERSION).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method!=='GET'||url.origin!==self.location.origin||request.headers.has('authorization')||request.headers.has('range')) return;
  const key=assets.get(url.pathname);
  if (!key || [...url.searchParams.keys()].some(q=>q!=='v')) return;
  event.respondWith((async () => {
    const cache=await caches.open(VERSION);
    try {
      const response=await fetch(request,{cache:'no-cache'});
      if(response.ok && !response.redirected && !/no-store|private/i.test(response.headers.get('Cache-Control')||'')){
        try {await cache.put(key,response.clone());} catch { /* Pas de place : conserver la réponse réseau. */ }
      }
      return response;
    } catch (error) {
      const cached=await cache.match(key);
      if(cached)return cached;
      throw error;
    }
  })());
});
