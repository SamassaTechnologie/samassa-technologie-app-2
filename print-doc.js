/* Impression des documents : appel direct dans le geste de l'utilisateur, avec repli fiable
   (page d'impression dédiée) pour iPhone/iPad et applications installées où window.print() ne répond pas. */
'use strict';
(function () {
  function iosOuInstallee() {
    var ua = navigator.userAgent || '', ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    return ios || standalone;
  }
  function copieDocument() {
    var src = document.getElementById('docInner'); if (!src) return null;
    var clone = src.cloneNode(true);
    var cs = src.querySelectorAll('canvas'), cc = clone.querySelectorAll('canvas');
    cs.forEach(function (c, i) { try { var im = document.createElement('img'); im.src = c.toDataURL('image/png'); im.width = c.width; im.height = c.height; im.style.cssText = c.style.cssText; cc[i].replaceWith(im); } catch (e) {} });
    clone.style.display = 'block';
    return clone;
  }
  function ouvrirPageImpression() {
    var clone = copieDocument(); if (!clone) { window.print(); return; }
    var w = window.open('', '_blank'); if (!w) { alert('Autorisez les fenêtres pop-up pour imprimer ce document.'); return; }
    var styles = Array.prototype.map.call(document.querySelectorAll('link[rel="stylesheet"]'), function (l) { return '<link rel="stylesheet" href="' + l.href + '">'; }).join('') +
      Array.prototype.map.call(document.querySelectorAll('style'), function (s) { return '<style>' + s.textContent + '</style>'; }).join('');
    w.document.open();
    w.document.write('<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="' + location.href + '"><title>' + (document.title || 'Document').replace(/</g, '') + '</title>' + styles +
      '<style>.pd-bar{position:sticky;top:0;z-index:99;background:#0A1628;color:#fff;padding:10px 14px;display:flex;gap:10px;align-items:center;justify-content:space-between;font:14px system-ui}.pd-bar button{background:#16A34A;color:#fff;border:0;border-radius:8px;padding:10px 16px;font-weight:800;font-size:14px}.doc-inner{display:block!important;margin:0 auto}@media print{.pd-bar{display:none!important}}</style></head><body>' +
      '<div class="pd-bar"><span>Sur iPhone : Imprimer, ou Partager → Imprimer / Enregistrer en PDF</span><button onclick="window.print()">🖨️ Imprimer</button></div>' + clone.outerHTML + '</body></html>');
    w.document.close(); w.focus();
  }
  /* Appelée par chaque bouton « Imprimer » après la génération du document.
     iPhone / application installée : panneau dans la page (PDF + feuille de partage), jamais de fenêtre à part sans retour. */
  window.SamassaPrint = function () {
    var src = document.getElementById('docInner');
    if (iosOuInstallee() && window.ImpressionMobile && src) {
      var t80 = document.getElementById('t80'), num = (document.querySelector('#receiptNumber, #invoiceNumber, #quoteNumber, #docNumber, #bonNumber, #interventionNumber') || {}).value || '';
      window.ImpressionMobile.ouvrir({ source: t80 || src, largeurMm: t80 ? 80 : 210, titre: (document.title.split('—')[0].trim() + ' ' + num).trim(), image: t80 && window.Ticket80 && window.Ticket80.image ? window.Ticket80.image() : null });
      return;
    }
    try { window.print(); } catch (e) { ouvrirPageImpression(); }
  };
})();

/* Documents commerciaux : export A4 distinct du ticket 80 mm et historique
   du module actif. Les enregistrements partiels restent des résumés :
   ne jamais reconstruire une facture à partir d'un montant seul. */
(function () {
  if (typeof document === 'undefined') return;
  const page = location.pathname.split('/').pop().replace(/\.html$/, '');
  const modules = {
    facture: ['factures', 'Facture'], facture_materiel: ['factures_mat', 'Facture matériel'],
    facture_cyber: ['factures_cyber', 'Facture cyber'], devis: ['devis', 'Devis'],
    recu: ['recus', 'Reçu'], recu_vente: ['recus_vente', 'Reçu de vente'],
    recu_cyber: ['recus_cyber', 'Reçu cyber']
  };
  if (!Object.prototype.hasOwnProperty.call(modules, page)) return;
  const [suffix, label] = modules[page], key = 'samassa_' + suffix;
  const norm = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  function dateKey(r) {
    const date = norm(r.date);
    if (/^\d{4}-\d\d-\d\d/.test(date)) return date.slice(0, 10);
    const match = /^(\d{1,2})[\/\s.-]+([a-z]+|\d{1,2})[\/\s.-]+(\d{4})/.exec(date);
    if (match) {
      const month = +match[2] || 'janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre'.split(' ').indexOf(match[2]) + 1;
      if (month && month <= 12) return match[3] + '-' + String(month).padStart(2,'0') + '-' + match[1].padStart(2,'0');
    }
    return /^\d{4}-\d\d-\d\d/.test(r.timestamp) ? r.timestamp.slice(0,10) : '';
  }
  function init() {
    const actions = document.querySelector('.form-panel .actions'), doc = document.getElementById('docInner');
    if (!actions || !doc || document.getElementById('st-doc-tools')) return;
    const css = document.createElement('style');
    css.textContent = `
      #docInner:not(.is-t80){--st-ink:#102b46;--st-rule:#d4dfe9;background:#fff;color:var(--st-ink);font-variant-numeric:tabular-nums}
      #docInner:not(.is-t80) .doc-z{border-top:4px solid #11649b;padding-top:14px}
      #docInner:not(.is-t80) .doc-table th{background:#123455;color:white;letter-spacing:.035em}
      #docInner:not(.is-t80) .doc-table td{border-bottom:1px solid var(--st-rule);overflow-wrap:anywhere}
      #docInner:not(.is-t80) .doc-table tbody tr:nth-child(even){background:#f3f7fa}
      #docInner:not(.is-t80) .doc-footer{border-top:1px solid var(--st-rule)}
      #docInner:not(.is-t80) .doc-client-box{background:#f3f7fa;border-left:3px solid #11649b}
      #st-doc-tools{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px 14px;flex:none}
      #st-doc-tools button,#st-doc-history button{font:600 14px system-ui;color:#143757;background:#eef5fc;border:1px solid #cadcea;border-radius:10px;min-height:44px;padding:6px 10px;cursor:pointer}
      #st-doc-tools button:first-child{color:#fff;background:#124573;border-color:#124573}
      #st-doc-history{width:min(540px,94vw);max-height:85vh;max-height:85dvh;margin:auto;border:0;border-radius:18px;padding:18px;background:#fff;color:#102b46;box-shadow:0 18px 66px #0f244139;font:14px/1.4 system-ui;box-sizing:border-box;overscroll-behavior:contain}
      #st-doc-history::backdrop{background:#081b30a8}
      #st-doc-history .st-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
      #st-doc-history h2{font-size:18px;margin:0;color:#102b46}
      #st-doc-history label{display:block;flex:1;min-width:0;color:#375671;font:600 13px system-ui;margin-top:10px}
      #st-doc-history input{display:block;box-sizing:border-box;width:100%;min-width:0;min-height:44px;font:16px system-ui;margin:5px 0;padding:6px;border:1px solid #bacedf;background:#fff;color:#122d49;border-radius:8px;color-scheme:light}
      #st-doc-history ul{padding:0;margin:6px 0;list-style:none}
      #st-doc-history li{padding:12px 0;border-top:1px solid #dde6ed;overflow-wrap:anywhere}
      #st-doc-history small,#st-doc-history p{display:block;color:#496278;font-size:13px;margin:6px 0}
      #st-doc-history b{white-space:nowrap;font-variant-numeric:tabular-nums}
      #st-doc-history button[hidden]{display:none!important}
      @media print{
        #st-doc-tools,#st-doc-history{display:none!important}
        #docInner:not(.is-t80){page:st-commercial;width:100%!important;max-width:none!important;box-sizing:border-box;overflow:visible!important;padding:0!important;print-color-adjust:exact;-webkit-print-color-adjust:exact}
        #docInner:not(.is-t80) .doc-z{break-inside:auto!important;page-break-inside:auto!important}
        #docInner:not(.is-t80) :is(.doc-head,.doc-footer,.totals-wrap,.doc-client-box,tr){break-inside:avoid;page-break-inside:avoid}
        #docInner:not(.is-t80) thead{display:table-header-group}
        #docInner:not(.is-t80) tfoot{display:table-row-group}
        #docInner:not(.is-t80) .doc-table{display:table!important;white-space:normal!important;width:100%!important;min-width:0!important}
        #docInner:not(.is-t80) .doc-table :is(th,td){padding:6px 5px!important;font-size:9pt!important}
      }
      @page st-commercial{size:A4 portrait;margin:12mm}
    `;
    document.head.appendChild(css);
    const tools = document.createElement('div');
    tools.id = 'st-doc-tools'; tools.className = 'no-print';
    tools.innerHTML = '<button type="button">PDF A4</button><button type="button" aria-haspopup="dialog">Historique</button>';
    actions.before(tools);
    const [pdf, history] = tools.querySelectorAll('button');
    const message = text => typeof ST !== 'undefined' && ST.toast ? ST.toast(text,'info') : alert(text);
    pdf.onclick = () => {
      if (doc.style.display === 'none') actions.querySelector('.btn-generate')?.click();
      if (doc.style.display === 'none') return message('Générez le document avant de créer le PDF.');
      if (!window.ImpressionMobile?.ouvrir) return message('Module PDF indisponible. Utilisez Imprimer.');
      const n = doc.querySelector('#d-num')?.textContent.trim() || '';
      window.ImpressionMobile.ouvrir({source:doc,largeurMm:210,titre:label+' '+n});
    };
    history.onclick = () => {
      if (typeof Auth === 'undefined' || !Auth.role || !Auth.canPage(page+'.html') ||
          (page === 'recu_cyber' && Auth.role !== 'administrateur'))
        return message('Historique indisponible pour ce profil ou connexion en cours.');
      let records;
      try {
        const data = JSON.parse(localStorage.getItem(key) || '[]');
        if (!Array.isArray(data)) throw new Error();
        records = data.filter(r=>r && typeof r==='object').map(r=>({
          number:String(r.number || 'Sans référence'),client:String(r.client || 'Client non précisé'),
          date:dateKey(r),status:String(r.paymentStatus || r.statut || ''),
          total:typeof r.total==='number' && Number.isFinite(r.total) ? Math.round(r.total).toLocaleString('fr-FR')+' F CFA' : '—'
        })).reverse().sort((a,b)=>b.date.localeCompare(a.date));
      } catch {return message('Lecture impossible. Aucun enregistrement n’a été modifié.');}
      const dlg = document.createElement('dialog');
      dlg.id = 'st-doc-history';dlg.setAttribute('aria-labelledby','st-doc-title');
      dlg.innerHTML = `<div class="st-row"><h2 id="st-doc-title"></h2><button type="button">Fermer</button></div>
        <label>Numéro, client ou statut<input type="search" placeholder="Rechercher…" autocomplete="off" autofocus></label>
        <div class="st-row"><label>Du<input type="date"></label><label>Au<input type="date"></label></div>
        <p aria-live="polite"></p><ul></ul><button type="button" hidden>Afficher la suite</button>`;
      dlg.querySelector('h2').textContent = 'Historique · '+label;
      const [query,from,to]=dlg.querySelectorAll('input'), [close,more]=dlg.querySelectorAll('button');
      const list=dlg.querySelector('ul'), count=dlg.querySelector('p');
      let results=[],offset=0;
      function show() {
        for (const r of results.slice(offset,offset+25)) {
          const item=document.createElement('li');
          item.innerHTML='<div class="st-row"><strong></strong><b></b></div><span></span><small></small>';
          item.querySelector('strong').textContent=r.number;
          item.querySelector('b').textContent=r.total;
          item.querySelector('span').textContent=r.client;
          item.querySelector('small').textContent=[r.date ? r.date.split('-').reverse().join('/') : 'Date non précisée',r.status].filter(Boolean).join(' · ');
          list.appendChild(item);
        }
        offset+=25;more.hidden=offset>=results.length;
      }
      function filter() {
        const words=norm(query.value).split(/\s+/);
        results=records.filter(r=>(!from.value || r.date>=from.value) && (!to.value || (r.date && r.date<=to.value)) &&
          words.every(w=>norm([r.number,r.client,r.status].join(' ')).includes(w)));
        list.replaceChildren();offset=0;
        count.textContent=from.value && to.value && from.value>to.value ? 'La date de début doit précéder la date de fin.' :
          results.length ? results.length+' sur '+records.length+' · sur cet appareil' : 'Aucun document correspondant sur cet appareil.';
        show();
      }
      dlg.oninput=filter;more.onclick=show;close.onclick=()=>dlg.close();
      dlg.onclose=()=>{dlg.remove();history.focus()};document.body.appendChild(dlg);filter();dlg.showModal();
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
