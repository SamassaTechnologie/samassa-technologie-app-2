/* SAMASSA • comparaison des conflits sur l'appareil, sans envoi vers un tiers */
'use strict';
(()=>{
  if(typeof SyncEngine==='undefined'||typeof SyncEngine._explain!=='function')return;
  const S=SyncEngine, cat='samassa_catalogue',rep='samassa_bons_reparation';
  const receipts='samassa_recus';
  const labels={[receipts]:'Reçus',[cat]:'Catalogue',[rep]:'Bons de réparation'};
  const fields={statut:'Statut',mode:'Paiement',retrieved:'Carte récupérée',retrievedDate:'Date de retrait',rdvDate:'Rendez-vous',note:'Note',number:'Numéro',client:'Client',phone:'Téléphone',total:'Total',advance:'Avance',balance:'Solde',status:'Statut',historique:'Historique',returnDate:'Date de retour',date:'Date',notes:'Notes',device:'Appareil',technician:'Technicien',timestamp:'Création',services:'Services',exclus:'Articles exclus',nom:'Nom',tel:'Téléphone',adr:'Adresse',horaires:'Horaires',slogan:'Slogan',promo:'Promotion',warranty:'Garantie',diagnosis:'Diagnostic',work:'Travail',labor:'Main-d’œuvre',parts:'Pièces',restitue:'Restitué le',cloture:'Clôturé le'};
  const same=(a,b)=>S._canonical(a)===S._canonical(b);
  function plan(key,raw,remote){
    if(!raw||!remote||!Object.hasOwn(remote,'data'))throw Error('changed');
    const rows=[];
    if(key===cat){
      const here=S._settings(raw),there=S._settings(remote.data);
      if(!here||!there)throw Error('changed');
      if(!same(here,there))rows.push({label:'Catalogue complet',here,there});
      return {rows,build:()=>rows[0]?.choice==='local'?here:there};
    }
    if(key===receipts){
      const lists=[raw,remote.data].map(data=>S._strictList(data,key));
      const [local,cloud]=S._records(key,lists).map(pairs=>new Map(pairs));
      let blocked=false;
      for(const list of lists){
        const ids=new Set();
        for(const x of list){
          const n=String(x.number??'').trim().toUpperCase();
          const identity=JSON.stringify([n,x.timestamp||null]);
          if(!n||ids.has(identity)||(!x.timestamp&&list.some(y=>y!==x&&y.number===x.number)))blocked=true;
          ids.add(identity);
        }
      }
      for(const [id,a] of local){
        const b=cloud.get(id);
        if(!b||same(a,b))continue;
        const different=(x,y)=>typeof x==='string'&&typeof y==='string'&&x.trim()&&y.trim()&&x.trim().toLowerCase()!==y.trim().toLowerCase();
        const separate=!!(a.number===b.number&&different(a.timestamp,b.timestamp)&&
          different(a.date,b.date)&&different(a.client,b.client)&&
          (different(a.nina,b.nina)||different(a.phone,b.phone))&&
          lists.every(list=>list.filter(x=>x.number===a.number).length===1));
        if(!separate&&(!a.timestamp||a.timestamp!==b.timestamp||a.number!==b.number||
          different(a.client,b.client)||different(a.nina,b.nina)))blocked=true;
        rows.push({label:'Reçu '+S._id(a),here:a,there:b,id,receipt:true,separate});
      }
      return {rows,blocked,build(){
        if(blocked||!rows.length||rows.some(r=>!r.choice))throw Error('ambiguous');
        const result=new Map(cloud);
        for(const [id,a] of local)if(!result.has(id))result.set(id,a);
        const extra=[];
        for(const r of rows){
          if(r.separate){
            if(r.choice!=='both')throw Error('distinct');
            extra.push(r.here);
          }else result.set(r.id,r.choice==='local'?r.here:r.there);
        }
        return [...result.values(),...extra];
      }};
    }
    if(key!==rep)throw Error('key');
    const here=S._strictList(raw,key),there=S._strictList(remote.data,key);
    const number=x=>{if(!x||!String(x.number??'').trim())throw Error('number');return String(x.number)};
    const local=new Map(here.map(x=>[number(x),x])),cloud=new Map(there.map(x=>[number(x),x]));
    if(local.size!==here.length||cloud.size!==there.length)throw Error('number');
    for(const [id,a] of local){
      const b=cloud.get(id);
      if(b&&!same(a,b))rows.push({label:'Bon '+id,here:a,there:b,id});
    }
    return {rows,build:()=>{
      const result=new Map(cloud);
      for(const [id,a] of local)if(!result.has(id))result.set(id,a);
      for(const r of rows)result.set(r.id,r.choice==='local'?r.here:r.there);
      return [...result.values()];
    }};
  }
  async function archive(uid,entry){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('samassa-versions-v1',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('copies',{autoIncrement:true}).createIndex('owner','owner');
      req.onerror=req.onblocked=()=>reject(Error('archive'));
      req.onsuccess=()=>{
        const db=req.result, tx=db.transaction('copies',entry?'readwrite':'readonly');
        const store=tx.objectStore('copies'), owner=JSON.stringify([Auth.storeId,uid]);
        const op=entry?store.add({...entry,owner,at:Date.now()}):store.index('owner').getAll(owner);
        tx.oncomplete=()=>{db.close();resolve(op.result)};
        tx.onabort=()=>{db.close();reject(Error('archive'))};
      };
    });
  }
  function showValue(x){
    if(typeof x==='boolean')return x?'Oui':'Non';
    if(x===undefined)return 'Non renseigné';
    if(x===null||x==='')return 'Vide';
    if(Array.isArray(x)&&x.length&&x.every(i=>i&&typeof i.n==='string'))
      return x.map(i=>i.n+' · '+(i.p??'—')+' F'+(i.off?' · masqué':'')+(i.d?' · '+i.d:'')).join('\n');
    return typeof x==='object'?JSON.stringify(x,null,2):String(x);
  }
  function build(tag,parent,txt,cls){
    const n=document.createElement(tag);if(cls)n.className=cls;
    if(txt!==undefined)n.textContent=txt;parent.append(n);return n;
  }
  function button(parent,txt,on,primary=false){
    const n=build('button',parent,txt,primary?'vc-primary':'');n.type='button';n.onclick=on;return n;
  }
  const css=build('style',document.head);
  css.textContent=`
  #version-dialog{font:15px/1.45 system-ui,sans-serif;color:#152c44;background:#fff;border:0;border-radius:18px;padding:0;width:min(620px,94vw);max-height:88vh;max-height:88dvh;margin:auto;box-shadow:0 16px 60px #001b3640;overflow:auto;overscroll-behavior:contain}
  #version-dialog::backdrop{background:#06182999}
  #version-dialog header{position:sticky;top:0;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 16px;border-bottom:1px solid #dde6f0;background:white;z-index:2}
  #version-dialog main{display:block;margin:0;padding:16px;min-height:0;width:auto;background:white}
  #version-dialog p{margin:0 0 12px;color:#38556c;font:inherit}
  #version-dialog button{min-height:44px;border-radius:10px;background:#f2f7fc;color:#124976;border:1px solid #c9deec;padding:9px 12px;font:600 14px system-ui;white-space:normal;cursor:pointer}
  #version-dialog main>button{width:100%;margin:5px 0}
  #version-dialog .vc-primary,#version-dialog [aria-pressed=true]{color:white;background:#075b91;border-color:#075b91}
  #version-dialog button:disabled{opacity:.55;cursor:default}
  #version-dialog section{padding:12px;border-radius:12px;margin:12px 0;background:#f4f8fb;color:#102e48;display:block}
  #version-dialog pre{font:14px/1.5 system-ui;overflow-wrap:anywhere;white-space:pre-wrap;word-break:break-word;background:white;color:#132d41;padding:10px;border-radius:8px;margin:4px 0 12px;max-height:35vh;overflow:auto}
  #version-dialog h3{margin:0 0 10px;font-size:17px}#version-dialog summary{cursor:pointer;padding:9px 0;overflow-wrap:anywhere}
  #version-dialog .vc-options{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  #version-dialog small{color:#426077;font-weight:600}
  `;
  const admin=()=>Auth.role==='administrateur'&&Auth.user?.uid&&Auth.currentUser()?.uid===Auth.user.uid;
  function compare(){
    if(!admin()||document.getElementById('version-dialog'))return;
    const uid=Auth.user.uid;
    const dlg=build('dialog',document.body,undefined);dlg.id='version-dialog';dlg.setAttribute('aria-label','Comparer les versions');
    const head=build('header',dlg),title=build('strong',head,'Synchronisation · 11.0');
    const close=button(head,'Fermer',()=>dlg.close());
    const main=build('main',dlg);
    let busy=false;
    dlg.oncancel=e=>{if(busy)e.preventDefault()};
    dlg.onclose=()=>dlg.remove();
    dlg.showModal();
    function reset(text){title.textContent=text;main.replaceChildren();dlg.scrollTop=0;}
    const say=txt=>build('p',main,txt);
    function menu(){
      reset('Synchronisation · 11.0');
      const pending=[...new Set([...S._queue,...S._errors.keys()])];
      if(!pending.length)say('Aucune rubrique en attente.');
      for(const k of pending){
        const why=S._errors.get(k)||'en attente';
        if(labels[k]&&why==='conflit de versions')button(main,'Comparer · '+labels[k],()=>load(k),true);
        else say((labels[k]||k.replace(/^samassa_/,'').replaceAll('_',' '))+' : '+why);
      }
      button(main,'Consulter les copies locales',async()=>{
        reset('Copies avant modification');
        try{
          const all=await archive(uid);
          if(!all.length)say('Aucune copie de conflit sur cet appareil.');
          for(const e of all.reverse()){
            const d=build('details',main);build('summary',d,labels[e.key]+' · '+new Date(e.at).toLocaleString('fr-FR'));
            for(const r of e.rows)show(d,r,false);
          }
        }catch{say('Copies locales indisponibles.')}
        button(main,'Retour',menu);
      });
    }
    function show(parent,row,live,changed){
      const sec=build('section',parent);build('h3',sec,row.label);
      for(const k of new Set([...Object.keys(row.here),...Object.keys(row.there)])){
        if(same(row.here[k],row.there[k]))continue;
        if(row.receipt&&['client','phone','nina','note'].includes(k))continue;
        const field=build('details',sec);field.open=true;
        build('summary',field,fields[k]||k);
        for(const [name,v] of [[row.receipt?'Cet appareil':'Ce téléphone',row.here[k]],['En ligne',row.there[k]]]){
          build('small',field,name);build('pre',field,showValue(v));
        }
      }
      if(row.receipt)build('small',sec,'Coordonnées et identité masquées ici. Les fiches complètes sont confidentielles.');
      const raw=build('details',sec);build('summary',raw,'Voir les deux fiches complètes');
      for(const [name,v] of [[row.receipt?'Cet appareil':'Ce téléphone',row.here],['En ligne',row.there]]){
        build('small',raw,name);build('pre',raw,JSON.stringify(v,null,2));
      }
      if(!live)return;
      if(row.separate){
        build('p',sec,'Deux clients et deux dates différents. Les deux originaux garderont leur numéro. Vérifie les fiches avant de confirmer.');
        const keep=button(sec,'Conserver les deux',()=>{
          row.choice=row.choice?null:'both';
          keep.setAttribute('aria-pressed',String(!!row.choice));changed();
        });keep.setAttribute('aria-pressed','false');
        return;
      }
      const group=build('div',sec,undefined,'vc-options');
      for(const [value,label] of [['local',row.receipt?'Cet appareil':'Ce téléphone'],['cloud','En ligne']]){
        const n=button(group,label,()=>{
          row.choice=value;
          for(const b of group.children)b.setAttribute('aria-pressed',String(n===b));
          changed();
        });n.setAttribute('aria-pressed','false');
      }
    }
    async function load(key){
      reset(labels[key]);say('Lecture des versions…');
      try{
        const raw=localStorage.getItem(key), snap={},remote=await S._restGet(key,snap);
        if(!snap.etag)throw Error('etag');
        const p=plan(key,raw,remote);
        if(!dlg.open)return;
        reset(labels[key]);
        if(p.blocked){
          say('Lecture seule : numéro manquant ou réutilisé, ou création différente. Il peut s’agir de deux reçus distincts. Aucune version ne sera remplacée.');
          for(const r of p.rows)show(main,r,false);
          button(main,'Retour sans modifier',menu);return;
        }
        if(!p.rows.length){say('Les différences ne sont plus présentes. Actualisez la page pour relancer la synchronisation.');button(main,'Retour',menu);return;}
        say('Choisis la version à utiliser pour chaque fiche. « En ligne » désigne la copie du magasin, pas forcément la plus récente. Les deux versions seront conservées sur cet appareil avant tout changement.');
        say(key===receipts?'Vérifie le montant et le statut avec le justificatif avant de choisir. Les reçus présents d’un seul côté seront conservés. Les mouvements de caisse ne seront pas modifiés.':key===cat?'Le choix concerne tout le catalogue.':'Les bons présents d’un seul côté sont conservés. La caisse ne sera pas modifiée.');
        const update=()=>{apply.disabled=!p.rows.every(r=>r.choice)};
        for(const r of p.rows)show(main,r,true,update);
        const apply=button(main,'Appliquer mes choix',async()=>{
          if(busy||!admin()||Auth.user.uid!==uid||!p.rows.every(r=>r.choice))return;
          const result=p.build(),data=JSON.stringify(result);
          const publish=!same(result,typeof remote.data==='string'?JSON.parse(remote.data):remote.data);
          if(!confirm((publish?'La copie du magasin sera mise à jour.':'La copie en ligne restera intacte.')+' Les deux versions en conflit seront archivées sur cet appareil. Confirmer ?'))return;
          busy=true;close.disabled=true;main.inert=true;
          try{
            if(localStorage.getItem(key)!==raw)throw Error('changed');
            await archive(uid,{key,rows:p.rows});
            const latest={};await S._restGet(key,latest);
            if(!admin()||Auth.user.uid!==uid||latest.etag!==snap.etag||localStorage.getItem(key)!==raw)throw Error('changed');
            if(publish)await S._restPut(key,{...remote,data,device:S._deviceId(),updatedAt:Date.now(),count:key===cat?1:result.length},snap.etag);
            if(localStorage.getItem(key)!==raw||!admin()||Auth.user.uid!==uid)throw Error('changed');
            S._origSet(key,data);
            S._queue=S._queue.filter(k=>k!==key);S._errors.delete(key);
            S._status('synced');
            document.dispatchEvent(new CustomEvent('samassa:sync',{detail:{merged:true}}));
            reset('Choix appliqués');say('Les deux versions restent consultables sur cet appareil dans « Copies locales ».');
          }catch{
            reset('Vérification nécessaire');say('Opération non confirmée. Une version a pu changer, ou le stockage est indisponible. Vérifie les copies avant de réessayer.');
          }finally{busy=false;close.disabled=false;main.inert=false;button(main,'Retour à la synchronisation',menu);}
        },true);
        update();button(main,'Retour sans modifier',menu);
      }catch{reset(labels[key]);say('Comparaison indisponible. Garde les deux copies et actualise la page.');button(main,'Retour',menu);}
    }
    menu();
  }
  const original=S._explain.bind(S);
  S._explain=()=>{if(admin()&&typeof HTMLDialogElement!=='undefined'&&HTMLDialogElement.prototype.showModal)compare();else original()};
})();
