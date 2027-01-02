/* Recherche transversale : toutes les lectures restent locales et dépendent du rôle. */
'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const input = byId('search-input'), box = byId('search-results'), pane = byId('search-results-content');
  const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,' ');
  const role = () => typeof Auth === 'undefined' ? null : Auth.role;
  const allowed = path => !!role() && (path === '#' || Auth.canPage(path));
  const sources = [
    ['clients','Client','clients.html'],
    ['recus','Reçu NINA','recu.html'],
    ['recus_vente','Reçu de vente','recu_vente.html'],
    ['factures','Facture','facture.html'],
    ['factures_mat','Facture matériel','facture_materiel.html'],
    ['factures_cyber','Facture cyber','facture_cyber.html'],
    ['devis','Devis','devis.html'],
    ['interventions','Intervention','intervention.html'],
    ['bons_reparation','Bon de réparation','bon_reparation.html'],
    ['recus_cyber','Reçu cyber','recu_cyber.html',true],
    ['recus_photo','Reçu photo','recu_photo.html',true],
    ['docs_admin','Document administratif','redacteur-ia-mali/index.html',true]
  ];
  function el(tag,cls,txt) {
    const n = document.createElement(tag); n.className=cls;
    if(txt != null)n.textContent=txt; return n;
  }
  function close() {
    clearTimeout(timer); box.style.display='none'; pane.replaceChildren();
    input.setAttribute('aria-expanded','false');
  }
  function row(label,details,act) {
    const b=el('button','st-result'); b.type='button';
    const a=el('span','',label);
    if(details)a.append(el('small','',details));
    b.append(a,el('span','','›')); b.addEventListener('click',act); pane.append(b);
  }
  function summary(d,title,link) {
    pane.replaceChildren();
    row('‹ Résultats',null,()=>{render();input.focus()});
    const phone=d.phone||d.telephone||d.tel;
    const lines=[title,d.client||d.nom||d.name,phone,d.date||d.rdvDate,d.statut];
    if(d.total != null && d.total !== '' && Number.isFinite(Number(d.total)))lines.push(fmtNum(Number(d.total))+' FCFA');
    if(Array.isArray(d.services))lines.push(...d.services.slice(0,8).map(s=>s?.desc));
    pane.append(el('div','st-preview',lines.filter(v=>typeof v==='string'||typeof v==='number').join('\n')));
    row('Ouvrir le module',null,()=>{if(allowed(link))location.assign(link)});
    pane.firstElementChild.focus();box.scrollTop=0;
  }
  function render(){
    const q=norm(input.value).trim();
    if(!q||!role()){close();return;}
    pane.replaceChildren();box.style.display='block';box.scrollTop=0;input.setAttribute('aria-expanded','true');
    const words=q.split(/\s+/);
    const match=text=>{const target=norm(text);return words.every(w=>target.includes(w))};
    let count=0;
    for(const a of document.querySelectorAll('.cat a.qa')){
      if(!allowed(a.getAttribute('href'))||a.hidden||a.dataset.cache==='1')continue;
      const title=a.querySelector('.qa-label')?.textContent?.trim()||a.textContent.trim();
      if(!match(title+' '+a.dataset.k))continue;
      if(!count)pane.append(el('div','st-sgroup','Fonctions'));
      row(title,a.closest('.cat').querySelector('.cat-t')?.textContent,()=>{close();input.value='';a.click()});
      if(++count===5)break;
    }
    let hits=0;
    if(q.length>1)for(const [key,label,path,admin] of sources){
      if(!allowed(path)||(admin&&role()!=='administrateur'))continue;
      const items=getData('samassa_'+key); if(!Array.isArray(items))continue;
      for(const d of items){
        if(!d||typeof d!=='object')continue;
        const tel=d.phone||d.telephone||d.tel||'', name=d.client||d.nom||d.name||'';
        const title=[label,d.number||d.numero||d.recuNumber].filter(Boolean).join(' · ');
        if(!match([title,name,tel,String(tel).replace(/\D/g,''),d.date].join(' ')))continue;
        if(!hits)pane.append(el('div','st-sgroup','Fiches sur cet appareil'));
        row(title,[name,tel,d.date].filter(Boolean).join(' · '),()=>summary(d,title,path));
        if(++hits===12)break;
      }
      if(hits===12)break;
    }
    if(!count&&!hits)pane.append(el('div','st-sgroup',q.length<2?'Saisissez deux caractères pour rechercher une fiche.':'Aucun résultat. Essayez un nom ou un numéro.'));
    if(hits===12)pane.append(el('div','st-sgroup','12 fiches affichées. Précisez votre recherche.'));
  }
  let timer;
  input.addEventListener('input',()=>{close();timer=setTimeout(render,140)});
  input.addEventListener('focus',()=>{if(input.value)render()});
  document.addEventListener('click',e=>{if(!box.contains(e.target)&&!e.target.closest('.tb-search')&&!e.target.closest('.st-result'))close()});
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();input.focus();input.select();return}
    if(e.key==='Escape'&&box.style.display==='block'){input.focus();close();return}
    if(e.target!==input&&!box.contains(e.target))return;
    if(e.key==='Enter'&&e.target===input){e.preventDefault();clearTimeout(timer);render();pane.querySelector('button')?.focus();return}
    if(!['ArrowUp','ArrowDown'].includes(e.key))return;
    const list=[input,...pane.querySelectorAll('button')];
    if(list.length>1){e.preventDefault();list[(list.indexOf(e.target)+(e.key==='ArrowUp'?-1:1)+list.length)%list.length].focus()}
  });
  byId('st-jump').onclick=()=>{byId('cat-q').focus({preventScroll:true});byId('st-tools').scrollIntoView({block:'start'})};
  for(const n of document.querySelectorAll('.bn-item:not(a),.sb-item:not(a),.sb-logout,.tb-icon-btn')){
    n.tabIndex=0;n.setAttribute('role','button');
    n.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();n.click()}});
    const title=n.querySelector('.sb-item-label')?.textContent||n.title;
    if(title){n.title=title;n.setAttribute('aria-label',title)}
  }
  function initRole(){
    const cash=['administrateur','caissier'].includes(role());
    document.body.classList.toggle('st-cash',cash);
    document.body.classList.toggle('st-admin',role()==='administrateur');
    if(!role())return;
    const label=Auth.roleInfo().label;
    document.querySelectorAll('.tb-prole,.sb-user-role').forEach(n=>n.textContent=label);
    byId('wb-greeting').textContent=role()==='administrateur'?'Tableau de bord':'Espace '+label.toLowerCase();
    for(const a of document.querySelectorAll('.sidebar a[href],.st-quick a[href],.cat a[href]')){
      const href=a.getAttribute('href');
      if(href.endsWith('.html'))a.hidden=!allowed(href);
      if(href==='#' && /mouvements|retraits/.test(a.getAttribute('onclick')))a.hidden=!cash;
    }
    if(input.value)render();
  }
  window.addEventListener('samassa:role',initRole);initRole();
  const status=byId('cloud-status'),mirror=byId('st-sync');
  const refresh=()=>{mirror.textContent=status.textContent.trim();mirror.className=status.className};
  new MutationObserver(refresh).observe(status,{attributes:true,childList:true,subtree:true,characterData:true});refresh();
  const out=byId('logout-btn');if(out){out.title='Se déconnecter';out.setAttribute('aria-label',out.title)}
})();

// Pictogrammes locaux : aucune police ni connexion requise.
(()=>{
 const paths={
 home:'M3 10 12 3l9 7v11h-7v-7h-4v7H3Z',
 cash:'M21 8H5a2 2 0 0 1 0-4h13v4M3 6v12a2 2 0 0 0 2 2h16V8m0 4h-5v4h5',
 date:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-11 5 2 2 4-4',
 folder:'M3 5h7l2 3h9v12H3zM3 11h18',
 scan:'M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5m0-4h18M8 8h8m-8 8h8',
 doc:'M5 3h10l4 4v14H5zM14 3v5h5m-11 5h8m-8 4h5',
 sale:'M4 8h16l1 13H3zM9 10V6a3 3 0 1 1 6 0v4',
 receipt:'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6m-6 4h4',
 pc:'M3 4h18v13H3zM12 17v4m-5 0h10',
 photo:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 stock:'M3 7 12 2l9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
 people:'M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 20a8 7 0 0 1 16 0M18 5q6 3 0 6m1 3q3 1 3 5',
 chart:'M3 3v18h18M7 16v-4m5 4V8m5 8V5',
 tool:'M14 4a5 5 0 0 0-2 6L3 19l2 2 9-9a5 5 0 0 0 7-6l-4 3-3-2 2-4z',
 spark:'M10 3q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v6m-3-3h6',
 save:'M5 18a4 4 0 0 1 0-8 7 7 0 0 1 14 0 4 4 0 0 1 0 8M12 21V11m-4 4 4-4 4 4',
 bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 2 4 0',
 exit:'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
 sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zm6 10h4v4h-4z'
 };
 function icon(n,k){
   if(!n)return;
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   for(const [a,v] of Object.entries({viewBox:'0 0 24 24',width:20,height:20,fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(a,v);
   const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',paths[k]);svg.append(p);
   for(const t of [...n.childNodes])if(t.nodeType===3)t.remove();
   n.prepend(svg);
 }
 const kinds={dashboard:'home',mouvements:'cash',retraits:'date',historique:'folder',recu_photo:'photo','photo-identite':'photo',recu_vente:'sale',recu_cyber:'pc',recu:'receipt',clients:'people',utilisateurs:'people',employes:'people',stock:'stock',inventaire:'stock',commandes:'sale',assistant:'spark','redacteur-ia-mali/index':'spark',analytics:'chart',rentabilite:'chart',rapports:'chart',compta:'chart',scanner:'scan',iloveapi:'scan',backup:'save',postes:'pc',parc:'pc',bon_reparation:'tool',suivi_reparations:'tool',settings:'sliders',gestion:'sliders'};
 document.querySelectorAll('.sb-item-icon,.cat .qa-icon,.bn-icon').forEach(n=>{
   const a=n.parentElement,key=(a.id||'').replace(/^(sb|bn)-/,'')||a.getAttribute('onclick')?.match(/showTab\('([^']+)/)?.[1]||a.getAttribute('href')?.split('.html')[0];
   icon(n,kinds[key]||(/PDF/.test(a.textContent)?'scan':'doc'));
 });
 icon(document.querySelector('.tb-icon-btn'),'bell');
 const logout=()=>{const n=document.getElementById('logout-btn');if(n&&!n.querySelector('svg')){icon(n,'exit');n.title='Se déconnecter';n.setAttribute('aria-label',n.title);}};
 logout();new MutationObserver(logout).observe(document.querySelector('.topbar'),{childList:true});
})();
