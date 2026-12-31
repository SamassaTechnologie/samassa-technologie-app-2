/* Coffre SAMASSA : sauvegardes manuelles, distinctes de la synchronisation. */
(() => {
  'use strict';
  const $ = id => document.getElementById('coffre-' + id);
  const box = document.getElementById('coffre');
  if (typeof Auth === 'undefined') return;
  const vaultKeys = [
  'samassa_recus','samassa_factures','samassa_factures_mat','samassa_factures_cyber',
  'samassa_recus_cyber','samassa_recus_photo','samassa_campagnes','samassa_abonnements','samassa_catalogue','samassa_prospects','samassa_parc','samassa_projets','samassa_employes','samassa_compta_cfg','samassa_bons_reparation','samassa_recus_vente','samassa_devis',
  'samassa_interventions','samassa_charges_fixes','samassa_sessions_cyber','samassa_contrats','samassa_commandes','samassa_mm_releves','samassa_postes_config','samassa_mouvements','samassa_retraits','samassa_clients',
  'samassa_stock_v2','samassa_stock_mouvements','samassa_docs_admin',
  'samassa_mouvements_cyber','samassa_recus_counter','samassa_factures_mat_counter',
  'samassa_stock_mouvements','samassa_fournisseurs','samassa_creances','samassa_audit_log','samassa_clotures',
];
  const visible = () => { box.hidden = document.documentElement.dataset.role !== 'administrateur'; };
  if(box)new MutationObserver(visible).observe(document.documentElement, { attributes: true, attributeFilter: ['data-role'] });
  if(box)visible();
  const allowed = new Set([...vaultKeys, 'samassa_stock', '_samassa_docs']);
  const say = text => { $('etat').textContent = text; };
  const enc = new TextEncoder();
  const max = 8 * 1024 * 1024;
  const version = /^\d{13}_[a-f0-9]{24}$/;
  const date = id => new Date(Number(id.slice(0, 13))).toLocaleString('fr-FR');
  function fail(message) { throw Object.assign(new Error(message), { coffre: true }); }
  function bytes64(data) {
    let result = '';
    for (let i=0;i<data.length;i+=8192) result += String.fromCharCode(...data.subarray(i,i+8192));
    return btoa(result);
  }
  const from64 = str => Uint8Array.from(atob(str), c=>c.charCodeAt(0));
  const random = size => crypto.getRandomValues(new Uint8Array(size));
  async function keyFor(pass, salt, usage=['encrypt','decrypt']) {
    const secret = await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},secret,
      {name:'AES-GCM',length:256},false,usage);
  }
  const params = (id,iv) => ({name:'AES-GCM', iv, additionalData:enc.encode('samassa:v1:'+Auth.storeId+':'+id)});
  function validate(data) {
    if (!data || typeof data!=='object' || Array.isArray(data) || !Object.keys(data).length)
      fail('Aucune donnée métier à sauvegarder sur cet appareil.');
    for (const [k,v] of Object.entries(data)) {
      if (!allowed.has(k) || typeof v!=='string') fail('Rubrique non reconnue. Aucune donnée modifiée.');
      let parsed;
      try { parsed=JSON.parse(v); } catch { fail('Format invalide : '+k+'. Opération interrompue.'); }
      if (parsed===null || (typeof parsed!=='object' && !k.endsWith('_counter')))
        fail('Valeur inattendue : '+k+'. Opération interrompue.');
    }
    return data;
  }
  function collect() {
    const data={};
    for (const k of allowed) {
      const v=localStorage.getItem(k);
      if(v!==null) data[k]=v;
    }
    return validate(data);
  }
  async function seal(id,pass,data) {
    const plain=enc.encode(JSON.stringify(data));
    if (plain.length>max) fail('Copie supérieure à 8 Mo. Aucun envoi effectué.');
    const salt=random(16),iv=random(12);
    const bytes=await crypto.subtle.encrypt(params(id,iv),await keyFor(pass,salt),plain);
    return {v:1,salt:bytes64(salt),iv:bytes64(iv),body:bytes64(new Uint8Array(bytes))};
  }
  async function open(id,pass,packet) {
    if (!packet || packet.v!==1 || typeof packet.body!=='string' || packet.body.length>Math.ceil((max+16)/3)*4 ||
        typeof packet.iv!=='string'||packet.iv.length!==16||typeof packet.salt!=='string'||packet.salt.length!==24)
      fail('Copie invalide ou indisponible. Aucune restauration.');
    let data;
    try {
      const bytes=await crypto.subtle.decrypt(params(id,from64(packet.iv)),await keyFor(pass,from64(packet.salt)),from64(packet.body));
      data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    } catch { fail('Phrase incorrecte ou copie altérée. Aucune restauration.'); }
    return validate(data);
  }

  async function admin() {
    const user=(await Auth.ready()).currentUser;
    if (!user || user.uid!==Auth.user?.uid || Auth.role!=='administrateur' || await Auth.loadRole(user)!=='administrateur')
      fail('Session administrateur nécessaire.');
    return user;
  }
  async function remote(uid,id='',packet=null) {
    if ((id && !version.test(id)) || (!id && packet)) fail('Version non reconnue.');
    const user=await admin();
    if (uid!==user.uid) fail('Compte modifié. Rechargez la page.');
    const url=new URL(Auth.config.databaseURL);
    if(url.protocol!=='https:' || !/\.(firebasedatabase\.app|firebaseio\.com)$/.test(url.hostname))
      fail('Adresse Firebase non reconnue.');
    url.pathname='/'+encodeURIComponent(Auth.storeId)+'/samassa_vault_v1'+(id?'/'+id:'')+'.json';
    url.searchParams.set('auth',await user.getIdToken());
    if(!id) url.searchParams.set('shallow','true');
    const opts={cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(45000)};
    if(packet) Object.assign(opts,{method:'PUT',headers:{'Content-Type':'application/json','if-match':'null_etag'},body:JSON.stringify(packet)});
    const response=await fetch(url,opts);
    if(!response.ok) fail('Firebase inaccessible ('+response.status+'). Consultez l’historique avant de réessayer.');
    return packet?null:response.json();
  }
  // Une clé WebCrypto non exportable et sans droit de déchiffrement.
  async function schedule(uid,change) {
    const id=Auth.storeId+':'+uid;
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('samassa-vault-device',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('plans');
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('plans',change?'readwrite':'readonly'),store=tx.objectStore('plans');
        const get=store.get(id); let value;
        get.onsuccess=()=>{
          value=get.result;
          if(change){
            const changed=change(value);
            if(changed===null){store.delete(id);value=null;}
            else if(changed){store.put(changed,id);value=changed;}
          }
        };
        tx.oncomplete=()=>{db.close();resolve(value);};
        tx.onabort=()=>{db.close();reject(tx.error);};
      };
    });
  }
  const day=()=>new Date().toISOString().slice(0,10);
  const nextId=()=>Date.now()+'_'+Array.from(random(12),b=>b.toString(16).padStart(2,'0')).join('');
  async function follow(){
    if(Auth.role!=='administrateur'||!Auth.user)return;
    const p=await schedule(Auth.user.uid);
    if(box){
      $('stop').hidden=!p;
      $('suivi').textContent=p?'Dernière copie vérifiée : '+p.day+' · '+p.left+' restantes.'+(p.failed?' Dernier essai interrompu. Vérifiez l’historique.':''):'Copies automatiques désactivées sur cet appareil.';
    }
  }
  async function daily(){
    if(!navigator.onLine||Auth.role!=='administrateur'||!Auth.user)return;
    const uid=Auth.user.uid, today=day(), id=nextId();
    const p=await schedule(uid,current=>{
      if(!current||current.left<=0||current.day===today||current.attempt===today)return;
      return {...current,attempt:today,job:id,failed:true};
    });
    if(!p||p.job!==id)return;
    if(p.key.extractable||p.key.usages.join(',')!=='encrypt')return;
    const plain=enc.encode(JSON.stringify(collect()));
    if(plain.length>max)fail('Taille limite');
    const iv=random(12);
    const body=bytes64(new Uint8Array(await crypto.subtle.encrypt(params(id,iv),p.key,plain)));
    if(!body)fail('Aucune donnée chiffrée');
    if((await schedule(uid))?.job!==id)return;
    await remote(uid,id,{v:1,salt:p.salt,iv:bytes64(iv),body});
    const copy=await remote(uid,id);
    if(copy?.body!==body||copy.iv!==bytes64(iv)||copy.salt!==p.salt||copy.v!==1)fail('Copie non confirmée');
    await schedule(uid,current=>current?.job!==id?undefined:current.left===1?null:{...current,day:today,left:current.left-1,failed:false});
  }
  if(!box){
    Promise.resolve(Auth.accessReady).then(ok=>{
      if(ok && Auth.role==='administrateur')setTimeout(()=>daily().catch(()=>console.warn('Coffre : vérifiez les copies dans Sauvegardes.')),12000);
    });
    return;
  }
  Promise.resolve(Auth.accessReady).then(follow).catch(()=>{ $('suivi').textContent='Planification indisponible sur cet appareil.'; });
  $('stop').onclick=async()=>{
    try{await schedule(Auth.user.uid,()=>null);$('auto').checked=false;await follow();}catch{say('Arrêt non confirmé.');}
  };
  let pending=null, timer, busy=false;
  function clearPreview(){
    pending=null;clearTimeout(timer);$('detail').replaceChildren();$('apercu').hidden=true;
  }
  function clearFields(){ $('cle').value=''; $('confirm').value=''; }
  window.addEventListener('pagehide',()=>{clearFields();clearPreview();});
  $('choix').onchange=()=>{clearPreview();say('Entrez la phrase de cette copie puis vérifiez-la.');};
  $('fermer').onclick=()=>{clearPreview();clearFields();say('Aperçu fermé. Aucune restauration.');};
  function action(id,fn){
    $(id).onclick=async()=>{
      if(busy) return;
      busy=true;
      const controls=box.querySelectorAll('input,select,button');
      controls.forEach(c=>c.disabled=true);
      try{
        if(!window.crypto?.subtle) fail('Le coffre nécessite un navigateur récent et une connexion HTTPS.');
        say('Vérification en cours…');
        await fn();
      }catch(e){
        say(e.coffre ? e.message : 'Opération non confirmée. Vérifiez la connexion et l’historique avant de réessayer.');
      }finally{
        busy=false;
        controls.forEach(c=>c.disabled=false);
      }
    };
  }
  function showVersions(ids) {
    $('choix').replaceChildren();
    for (const id of ids) $('choix').add(new Option(date(id)+' · '+id.slice(-5),id));
    $('versions').hidden=!ids.length;
  }
  action('liste',async()=>{
    clearPreview();
    const user=await admin();
    const ids=Object.keys(await remote(user.uid)||{}).filter(id=>version.test(id)).sort().reverse();
    showVersions(ids);
    say(ids.length?ids.length+' copie(s) en ligne. Sélectionnez une version à vérifier.':'Aucune copie dans ce coffre.');
  });
  function phrase(confirm){
    const pass=$('cle').value;
    if(pass.trim().length<16) fail('Utilisez au moins 16 caractères.');
    if(confirm && pass!==$('confirm').value) fail('Les deux phrases ne correspondent pas.');
    clearFields();
    return pass;
  }
  action('creer',async()=>{
    clearPreview();
    const pass=phrase(true),user=await admin(),data=collect();
    const id=Date.now()+'_'+Array.from(random(12),b=>b.toString(16).padStart(2,'0')).join('');
    say('Chiffrement sur cet appareil…');
    const packet=await seal(id,pass,data);
    say('Envoi et contrôle de la copie…');
    await remote(user.uid,id,packet);
    const copy=await open(id,pass,await remote(user.uid,id));
    if(JSON.stringify(copy)!==JSON.stringify(data)) fail('Copie non vérifiée. Rechargez l’historique.');
    if($('auto').checked){
      try{
        const salt=random(16),key=await keyFor(pass,salt,['encrypt']);
        await schedule(user.uid,()=>({key,salt:bytes64(salt),day:day(),left:7}));
        $('auto').checked=false;
        await follow();
      }catch{fail('Copie en ligne vérifiée, mais planification non confirmée sur cet appareil.');}
    }
    showVersions([id,...Array.from($('choix').options,o=>o.value).filter(x=>x!==id)]);
    say('Copie chiffrée et vérifiée le '+date(id)+' · '+Object.keys(copy).length+' rubriques. Rechargez l’historique pour toutes les versions.');
  });
  action('verifier',async()=>{
    clearPreview();
    const pass=phrase(false),id=$('choix').value,user=await admin();
    const data=await open(id,pass,await remote(user.uid,id));
    const missing=[];
    for(const [k,v] of Object.entries(data)){
      const here=localStorage.getItem(k);
      if(here===null) missing.push(k);
      const li=document.createElement('li');
      li.textContent=k.replace(/^_?samassa_/,'').replaceAll('_',' ')+' : '+(here===null?'à ajouter':here===v?'identique':'locale conservée');
      $('detail').append(li);
    }
    pending={data,missing,id,uid:user.uid};
    $('restaurer').hidden=!missing.length;
    $('apercu').hidden=false;
    say('Intégrité vérifiée · '+missing.length+' rubrique(s) absente(s) sur '+Object.keys(data).length+'. Rien n’a été modifié.');
    timer=setTimeout(()=>{clearPreview();say('Aperçu expiré. Vérifiez de nouveau la copie.');},180000);
  });
  action('restaurer',async()=>{
    const snapshot=pending;
    if(!snapshot || snapshot.uid!==(await admin()).uid || pending!==snapshot || snapshot.id!==$('choix').value)
      fail('Vérifiez à nouveau la copie.');
    if(!confirm('Ajouter uniquement les rubriques absentes depuis la copie du '+date(snapshot.id)+' ? Aucun remplacement.')){
      say('Restauration annulée.');return;
    }
    let count=0;
    try{
      for(const k of snapshot.missing){
        if(localStorage.getItem(k)!==null) continue;
        // N’émettre aucune écriture réseau pendant la restauration locale.
        Storage.prototype.setItem.call(localStorage,k,snapshot.data[k]);
        count++;
      }
    }catch{
      fail('Espace insuffisant ou stockage indisponible. '+count+' rubrique(s) ajoutée(s) avant interruption. Aucune remplacée.');
    }finally{clearPreview();}
    say(count+' rubrique(s) ajoutée(s) sur cet appareil, aucune remplacée.');
    loadStats();
  });
})();
