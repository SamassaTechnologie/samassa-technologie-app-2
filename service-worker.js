/* ============================================================
   SAMASSA TECHNOLOGIE — Service Worker PWA v4.6
   Tous les modules en cache (hors-ligne complet)
============================================================ */
const CACHE_NAME  = 'samassa-pro-v11.0';
const CACHE_PAGES = 'samassa-pages-v8.1';

const STATIC_ASSETS = [
  'index.html','accueil.css','versions.js','accueil.js','finance-pilotage.js','coffre.js','iloveapi.html','scanner.html','analytics.html','login.html',
  'facture.html','facture.js',
  'facture_materiel.html','facture_materiel.js',
  'facture_cyber.html','facture_cyber.js','cyber-docs.html',
  'recu.html','recu.js',
  'recu_cyber.html','recu_cyber.js',
  'recu_vente.html','recu_vente.js',
  'bon_reparation.html','bon_reparation.js','suivi_reparations.html','suivi.js','rentabilite.html','rentabilite.js','assistant.html','assistant.js','postes.html','postes.js','contrats.html','contrats.js','commandes.html','commandes.js','rapprochement.html','rapprochement.js',
  'stock.html','stock.js',
  'devis.html','devis.js',
  'intervention.html','intervention.js',
  'clients.html','rapports.html','backup.html','settings.html','utilisateurs.html','journal.html','gestion.html',
  'redacteur-ia-mali/ameliorations.js','redacteur-ia-mali/assistant-redaction.js','redacteur-ia-mali/redaction-libre.js','redacteur-ia-mali/index.html','redacteur-ia-mali/app.js','redacteur-ia-mali/modeles-ventes.js','redacteur-ia-mali/modeles-succession.js','redacteur-ia-mali/fonctions-plus.js','redacteur-ia-mali/style.css','redacteur-ia-mali/manifest.json','redacteur-ia-mali/icon-192.png','redacteur-ia-mali/icon-512.png','redacteur-ia-mali/logo.png','redacteur-ia-mali/sw.js',
  'style.css','mobile.css','dashboard-plus.js','auto-backup.js',
  'auth.js?v=firebase1','utils.js','export-pro.js','sync.js','analytics.js','analytics-dashboard.js',
  'firebase-config.js','ai-firebase.js','cloud-integration.js',
  'scanner.js','ticket80.js','recu_photo.html','recu_photo.js','theme.js','maj2026.css','maj2026.js','impression-mobile.js','html2canvas.min.js','relances.html','relances.js','marketing.html','marketing.js','abonnements.html','abonnements.js','catalogue.html','catalogue.js','prospects.html','prospects.js','parc.html','parc.js','projets.html','projets.js','employes.html','employes.js','inventaire.html','inventaire.js','zxing.min.js','compta.html','compta.js','rappels-jour.js','catalogue-gestion.html','catalogue-gestion.js','theme-dark.css','theme-dark-pages.css','sections-tabs.js','app-moderne.js','dash-categories.js','photo-identite.html','photo-identite.js','photo-formats.js','pdf-local.js','esc.js','print-doc.js','paiement-facture.js','doc-qr.js','verifier.html','piece-id.js','recu-note.js','scanner-intelligent.js','jsqr.js','qrcode.min.js',
  'capacitor-plugins.js',
  'manifest.json',
  'logo.png','icon-192x192.png','icon-512x512.png',
  'logo-wave.png','logo-orange-money.jpg','logo-moov-money.png',
  'signature.png','cachet.png','cachet-signature-blue.png','watermark.png'
];


// Seuls les fichiers statiques de l'application vont dans le cache.
// Jamais de réponses API ni de liens de catalogue personnels.
const files = new Map(STATIC_ASSETS.map(name=>[new URL(name,self.registration.scope).pathname,name]));
const essential = ['maj2026.js','versions.js','index.html','auth.js?v=firebase1','login.html','sync.js','accueil.js','accueil.css','maj2026.css','finance-pilotage.js','coffre.js'];
self.addEventListener('install', event => {
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE_NAME);
    const fresh=name=>new Request(new URL(name,self.registration.scope),{cache:'reload'});
    await cache.addAll(essential.map(fresh));
    const rest=STATIC_ASSETS.filter(name=>!essential.includes(name));
    let next=0;
    await Promise.all(Array.from({length:6},async()=>{
      while(next<rest.length){
        const name=rest[next++];
        try { await cache.add(fresh(name)); } catch { /* Facultatif : à charger à la visite. */ }
      }
    }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const names=await caches.keys();
    await Promise.all(names.filter(n=>/^samassa-(pro|pages)-v/.test(n)&&n!==CACHE_NAME&&n!==CACHE_PAGES).map(n=>caches.delete(n)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==self.location.origin||req.headers.has('authorization')||req.headers.has('range'))return;
  const name=files.get(url.pathname)||(url.pathname==='/'?'index.html':null);
  if(!name)return;
  const page=name.endsWith('.html');
  if(!page && [...url.searchParams.keys()].some(k=>k!=='v'))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE_NAME);
    const cached=await cache.match(name);
    const critical=name.startsWith('auth.js')||name==='sync.js'||name==='recu.js';
    if(!page && cached && !critical)return cached;
    try {
      const response=await fetch(req,critical?{cache:'no-cache'}:{});
      if(response.ok && !response.redirected && !/no-store|private/i.test(response.headers.get('Cache-Control')||'') && (!page||!url.search)){
        try {await cache.put(name,response.clone());}catch{}
      }
      return response;
    }catch(e){
      if(cached)return cached;
      throw e;
    }
  })());
});
