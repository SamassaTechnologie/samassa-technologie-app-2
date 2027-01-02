/* Lecture seule : caisse et ventes de stock sont deux vues, jamais additionnées. */
(() => {
  'use strict';
  const jour = d => d.toISOString().slice(0, 10);
  const plus = (d, n) => new Date(d.getTime() + n * 86400000);
  const date = d => new Date(d + 'T00:00:00Z');
  const valide = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(date(d)) && jour(date(d)) === d;
  const lib = (d, opt) => date(d).toLocaleDateString('fr-FR', {timeZone:'UTC', ...opt});
  const court = d => lib(d,{day:'numeric',month:'short'});
  const montant = n => Math.round(n).toLocaleString('fr-FR').replace(/[\u00A0\u202F]/g,' ');
  const nombre = x => typeof x==='number' || (typeof x==='string' && x.trim()) ? Number(x) : NaN;
  const jourDe = x => String(x?.date || x?.timestamp || '').slice(0,10);
  function periode(mode, offset, aujourd) {
    const d=date(aujourd), an=d.getUTCFullYear(), mois=d.getUTCMonth();
    let debut, fin;
    if (mode==='an') {
      debut=new Date(Date.UTC(an+offset,0,1)); fin=new Date(Date.UTC(an+offset,11,31));
    } else if (mode==='mois') {
      debut=new Date(Date.UTC(an,mois+offset,1)); fin=new Date(Date.UTC(an,mois+offset+1,0));
    } else {
      const duree=mode==='jour'?1:7;
      fin=plus(d,duree*offset); debut=plus(fin,1-duree);
    }
    return {debut:jour(debut),fin:jour(fin>d?d:fin),mode};
  }
  function bilan(p,caisse,articles,ventes,onMovement) {
    const inclus=d=>d>=p.debut && d<=p.fin;
    const points=new Map(), cle=d=>p.mode==='an'?d.slice(0,7):d;
    for(let d=date(p.debut);jour(d)<=p.fin;d=plus(d,1))
      points.set(cle(jour(d)),{date:jour(d),entree:0,sortie:0});
    const r={entree:0,sortie:0,n:0,ecart:0,stock:0,marge:0,incomplet:false,points:[...points.values()]};
    const vus=new Set();
    for (const m of caisse) {
      const d=jourDe(m);
      if (!valide(d)) {r.ecart++; continue;}
      if (!inclus(d)) continue;
      const v=nombre(m.amount??m.montant);
      if (!['entree','sortie'].includes(m.type) || !Number.isFinite(v) || v<=0) {r.ecart++; continue;}
      if(m.id!=null && m.id!=='') {
        if(vus.has(String(m.id))){r.ecart++;continue;}
        vus.add(String(m.id));
      }
      if(onMovement)onMovement(m,d,v);
      r.n++; r[m.type]+=v; points.get(cle(d))[m.type]+=v;
    }
    const pa=new Map(articles.filter(Boolean).map(a=>[String(a.id),nombre(a.pa)]));
    const ids=new Set();
    for (const m of ventes) {
      if(m?.type!=='sortie'||!/vente/i.test(m.motif||'')||!inclus(jourDe(m)))continue;
      const q=nombre(m.qty),prix=nombre(m.prix),achat=pa.get(String(m.articleId));
      if(!valide(jourDe(m)) || !(q>0 && prix>=0 && Number.isFinite(q*prix)) || (m.id!=null&&ids.has(String(m.id)))) {
        r.incomplet=true;continue;
      }
      if(m.id!=null)ids.add(String(m.id));
      r.stock+=q*prix;
      if(!(achat>0 && Number.isFinite(q*achat)))r.incomplet=true;
      else r.marge+=q*(prix-achat);
    }
    r.net=r.entree-r.sortie;
    return r;
  }
  if(typeof module!=='undefined' && module.exports){module.exports={periode,bilan};return;}
  const root=document.getElementById('finance-pilotage');
  if(!root || root.dataset.init)return;
  root.dataset.init='1';
  const css=document.createElement('style');
  css.textContent=`
  #finance-pilotage{--in:#047c74;--out:#c24f32;--ink:var(--text,#112c40);font-variant-numeric:tabular-nums;color:var(--ink);container-type:inline-size}
  #finance-pilotage .fp-box{padding:16px;border:1px solid var(--border,#d6e0e9);border-radius:16px;background:var(--white,#fff);margin:0 0 16px}
  #finance-pilotage .fp-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
  #finance-pilotage h2{font-size:16px;margin:0;color:inherit}
  #finance-pilotage .fp-actions{display:flex;align-items:center;gap:4px}
  #finance-pilotage button,#finance-pilotage select{cursor:pointer;background:var(--bg2,#f7fafc);color:inherit;font:inherit;font-weight:600;border:1px solid var(--border,#d6e0e9);border-radius:10px;min-width:42px;min-height:42px;padding:0 9px;margin:0;width:auto}
  #finance-pilotage select{font-size:16px;max-width:150px}
  #finance-pilotage button{font-size:20px}
  #finance-pilotage button:disabled{opacity:.4;cursor:default}
  #finance-pilotage small{color:var(--text2,#456);display:block;font-size:12px;line-height:1.5}
  #finance-pilotage .fp-values{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:12px 0}
  #finance-pilotage .fp-values div{border-inline-start:3px solid currentColor;padding-inline-start:10px}
  #finance-pilotage .fp-values strong{font-size:clamp(16px,3cqw,24px);overflow-wrap:anywhere;line-height:1.35}
  #finance-pilotage .fp-in{color:var(--in)}
  #finance-pilotage .fp-out{color:var(--out)}
  #finance-pilotage .fp-warn{background:#fff5dc;color:#814006;padding:9px 12px;border-radius:8px;font-size:13px;margin:6px 0}
  #finance-pilotage a{color:inherit;text-decoration:underline;text-underline-offset:3px;font-size:13px}
  #finance-pilotage summary{cursor:pointer;font-weight:650;font-size:13px;padding:10px 0}
  #finance-pilotage .fp-plot{display:flex;gap:3px;height:76px;margin:6px 0;border-bottom:1px solid var(--border,#ddd)}
  #finance-pilotage .fp-plot button{display:flex;align-items:flex-end;justify-content:center;gap:1px;flex:1;min-width:0;background:transparent;padding:0;border:0;border-radius:2px}
  #finance-pilotage .fp-plot button:focus-visible,#finance-pilotage .fp-plot button[aria-pressed=true]{outline:2px solid var(--blue,#0088cc);outline-offset:0}
  #finance-pilotage .fp-plot i{background:currentColor;display:block;width:40%;max-width:24px;border-radius:3px 3px 0 0}
  #finance-pilotage .fp-detail{margin-top:10px;line-height:1.55;font-size:13px;overflow-wrap:anywhere}
  #finance-pilotage input[type=range]{width:100%;min-height:35px;accent-color:var(--in)}
  @container(max-width:460px){#finance-pilotage .fp-box{padding:12px}#finance-pilotage .fp-actions{width:100%}#finance-pilotage select{max-width:none;flex:1}#finance-pilotage .fp-values{grid-template-columns:repeat(2,minmax(0,1fr))}#finance-pilotage .fp-values div:last-child{grid-column:1/-1}#finance-pilotage .fp-values div{padding-inline-start:6px}}
  html[data-theme=dark] #finance-pilotage,body.dark #finance-pilotage{--in:#54d9bd;--out:#ff977a}
  @media print{#finance-pilotage{display:none}}
  `;
  document.head.appendChild(css);
  let mode='semaine', offset=0, actif=false;
  const admin=()=>typeof Auth!=='undefined' && Auth.user && Auth.role==='administrateur' && document.documentElement.dataset.role==='administrateur';
  const get=s=>root.querySelector(s);
  function initialiser(){
    root.innerHTML=`<section class="fp-box" aria-label="Pilotage financier">
      <div class="fp-row"><div><h2>Trésorerie · FCFA</h2><small class="fp-period"></small></div>
      <div class="fp-actions"><button type="button" class="fp-prev" aria-label="Période précédente">‹</button>
      <select aria-label="Durée de la période"><option value="jour">Jour</option><option value="semaine" selected>7 jours</option><option value="mois">Mois</option><option value="an">Année</option></select>
      <button type="button" class="fp-next" aria-label="Période suivante">›</button></div></div>
      <div class="fp-main" aria-live="polite"></div>
      <div class="fp-short"><button type="button" class="fp-count" aria-expanded="false" aria-controls="fp-lines"></button><button type="button" class="fp-cash">Ouvrir la caisse →</button></div>
      <div id="fp-lines" class="fp-lines"></div>
      <details><summary>Évolution et marge sur les ventes de stock</summary>
      <div class="fp-chart"></div><div class="fp-stock fp-detail"></div>
      <div class="fp-row fp-detail"><a href="rentabilite.html">Analyse de rentabilité</a><a href="compta.html">Bilan comptable</a></div></details>
    </section>`;
    get('.fp-count').onclick=()=>{
      const toggle=get('.fp-count');
      toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
      render();
    };
    get('.fp-cash').onclick=()=>{if(admin()&&typeof showTab==='function')showTab('mouvements')};
    get('select').value=mode;
    get('select').onchange=e=>{mode=e.target.value;offset=0;render();};
    get('.fp-prev').onclick=()=>{offset--;render();};
    get('.fp-next').onclick=()=>{offset=Math.min(0,offset+1);render();};
    get('details').ontoggle=()=>{if(get('details')?.open)render();};
    actif=true;
  }
  function courbe(points) {
    const chart=get('.fp-chart');
    chart.replaceChildren();
    if(points.length===1)return;
    const max=Math.max(1,...points.map(p=>Math.max(p.entree,p.sortie)));
    const label=p=>mode==='an'?lib(p.date,{month:'long'}):court(p.date);
    const phrase=p=>label(p)+' : entrées '+montant(p.entree)+' F, sorties '+montant(p.sortie)+' F';
    chart.innerHTML='<div class="fp-plot"></div><small class="fp-row"><span></span><span></span></small><input type="range" min="0" aria-label="Explorer la période"><small class="fp-focus" aria-live="polite"></small>';
    const bars=get('.fp-plot'), slider=get('input');
    slider.max=points.length-1;
    const ends=chart.querySelectorAll('span');
    ends[0].textContent=label(points[0]); ends[1].textContent=label(points[points.length-1]);
    const pick=i=>{
      slider.value=i;
      slider.setAttribute('aria-valuetext',phrase(points[i]));
      get('.fp-focus').textContent=phrase(points[i]);
      Array.from(bars.children).forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
    };
    points.forEach((p,i)=>{
      const btn=document.createElement('button');btn.type='button';btn.tabIndex=-1;
      btn.setAttribute('aria-label',phrase(p));btn.title=phrase(p);
      for (const k of ['entree','sortie']) {
        const bar=document.createElement('i');bar.className=k==='entree'?'fp-in':'fp-out';
        bar.style.height=(p[k]?Math.max(2,100*p[k]/max):0)+'%';btn.appendChild(bar);
      }
      btn.onclick=()=>pick(i);bars.appendChild(btn);
    });
    slider.oninput=()=>pick(Number(slider.value));pick(points.length-1);
  }
  function render(){
    if(!admin()){root.replaceChildren();actif=false;return;}
    if(!actif)initialiser();
    const p=periode(mode,offset,jour(new Date())); // Kayes : UTC toute l'année
    const long=d=>lib(d,{day:'numeric',month:'short',year:'numeric'});
    get('.fp-period').textContent=p.debut===p.fin?long(p.fin):long(p.debut)+' – '+long(p.fin);
    get('.fp-next').disabled=offset===0;
    const read=k=>{const a=JSON.parse(localStorage.getItem(k)??'[]');if(!Array.isArray(a))throw Error();return a;};
    const main=get('.fp-main'),open=get('details').open;
    const lines=get('.fp-lines'),count=get('.fp-count'),expanded=count.getAttribute('aria-expanded')==='true';
    lines.replaceChildren();count.disabled=true;
    get('.fp-count').textContent='';get('.fp-chart').replaceChildren();get('.fp-stock').textContent='';
    try {
      const valid=[];
      const r=bilan(p,read('samassa_mouvements'),open?read('samassa_stock_v2'):[],open?read('samassa_stock_mouvements'):[],expanded?(m,d,v)=>valid.push({m,d,v}):null);
      count.disabled=!r.n;
      count.textContent=r.n+' mouvement'+(r.n===1?'':'s')+(r.n?(expanded?' ▴':' ▾'):'');
      if(expanded&&valid.length){
        valid.sort((a,b)=>b.d.localeCompare(a.d));
        let next=0;
        function more(){
          for(const {m,d,v} of valid.slice(next,next+25)){
            const row=document.createElement('div');row.className='fp-line';
            const date=document.createElement('small'),label=document.createElement('span'),sum=document.createElement('strong');
            date.textContent=court(d);label.textContent=m.desc||m.cat||'Mouvement';
            sum.className=m.type==='entree'?'fp-in':'fp-out';
            sum.textContent=(m.type==='entree'?'+':'−')+montant(v)+' F';
            row.append(date,label,sum);lines.append(row);
          }
          next+=25;
          if(next<valid.length){
            const b=document.createElement('button');b.type='button';b.textContent='Afficher la suite';
            b.onclick=()=>{b.remove();more()};lines.append(b);
          }
        }
        more();lines.scrollTop=0;
      }
      const cell=(titre,n,cls)=>'<div class="'+cls+'"><small>'+titre+'</small><strong>'+montant(n)+'</strong></div>';
      main.innerHTML=r.n?'<div class="fp-values">'+cell('Entrées',r.entree,'fp-in')+cell('Sorties',r.sortie,'fp-out')+cell('Flux net',r.net,r.net<0?'fp-out':'')+'</div>':'<small>Aucun mouvement de caisse sur cette période.</small>';
      const warning=s=>{const el=document.createElement('p');el.className='fp-warn';el.textContent=s;main.appendChild(el);};
      if(r.net<0)warning('Sorties supérieures aux entrées de '+montant(-r.net)+' FCFA. Vérifiez les mouvements de caisse.');
      if(r.ecart)warning('Mouvements écartés : '+r.ecart+' (date invalide, montant, type ou identifiant en double).');
      if(open){
        if(r.n)courbe(r.points);
        get('.fp-stock').textContent=(r.incomplet?'Historique ou coût incomplet : marge non calculée.':r.stock?'Ventes de stock : '+montant(r.stock)+' F · Marge brute estimée : '+montant(r.marge)+' F, au coût d’achat actuel.':'Aucune vente de stock enregistrée sur la période.')+' Historique de stock disponible uniquement. Les ventes ne sont pas ajoutées aux entrées de caisse. Le flux net n’est pas le bénéfice.';
      }
    }catch{main.textContent='Données locales illisibles. Vérifiez la sauvegarde avant de modifier la caisse.';}
  }
  let timer;
  const refresh=()=>{clearTimeout(timer);timer=setTimeout(render,70);};
  new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['data-role']});
  const dashboard=document.getElementById('tab-dashboard');
  if(dashboard)new MutationObserver(refresh).observe(dashboard,{attributes:true,attributeFilter:['class']});
  for(const event of ['storage','pageshow','focus'])window.addEventListener(event,refresh);
  document.addEventListener('samassa:sync',refresh);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  render();
})();
