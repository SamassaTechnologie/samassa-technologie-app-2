'use strict';
(function () {
  var K = 'samassa_catalogue', H = window.escHtml || function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function $(i) { return document.getElementById(i); }
  function stock() { try { return JSON.parse(localStorage.getItem('samassa_stock_v2') || '[]'); } catch (e) { return []; } }
  var cfg; try { cfg = JSON.parse(localStorage.getItem(K) || '{}'); } catch (e) { cfg = {}; } cfg.exclus = cfg.exclus || []; cfg.services = cfg.services || [];
  var TOUS = [
    ['Cyber & bureautique', ['Impression noir & blanc (page)', 'Impression couleur (page)', 'Photocopie (page)', 'Scan de documents', 'Saisie / dactylographie de documents', 'Ressaisie de documents manuscrits', 'Création de CV', 'Accès internet (cyber, à l\'heure)', 'Assistance clients (démarches en ligne)']],
    ['Documents administratifs', ['Photos d\'identité (tous formats, tous pays)', 'Carte NINA (assistance et reçu)', 'Scan de carte NINA', 'Scan de carte biométrique', 'Attestations et lettres administratives', 'Formulaires et démarches administratives', 'Contrats simples']],
    ['Maintenance informatique', ['Diagnostic et dépannage ordinateur', 'Installation Windows', 'Optimisation et nettoyage PC', 'Installation de pilotes', 'Dépannage imprimante', 'Installation réseau / Wi-Fi', 'Antivirus et licences logicielles']],
    ['Développement web', ['Site vitrine', 'Boutique en ligne', 'Application web (PWA)', 'Nom de domaine', 'Hébergement web', 'Maintenance de site web', 'Logo et identité visuelle']],
    ['Vente de matériel', ['Vente de matériel informatique et accessoires']]
  ];
  function completer() { var ex = {}; cfg.services.forEach(function (x) { ex[x.n] = 1; }); var n = 0; TOUS.forEach(function (g) { g[1].forEach(function (nom) { if (!ex[nom]) { cfg.services.push({ n: nom, p: 0, c: g[0] }); n++; } }); }); return n; }
  if (!cfg.init2) { cfg.init2 = 1; cfg.services = cfg.services.filter(function (x) { return !(/^(Photos d'identité \(4 photos\)|Impression \/ photocopie|Réparation ordinateur \(diagnostic\))/.test(x.n) && x.c === 'Services'); }); completer(); }
  var CH = ['nom', 'tel', 'adr', 'slogan', 'horaires', 'promo', 'email'];
  if (!cfg.horaires) cfg.horaires = 'Lundi – Samedi, 07h00 – 19h00';
  CH.forEach(function (k) { if (cfg[k] != null) $('cg-' + k).value = cfg[k]; });
  function sauver() { CH.forEach(function (k) { cfg[k] = $('cg-' + k).value.trim(); }); try { localStorage.setItem(K, JSON.stringify(cfg)); } catch (e) {} }
  function rendre() {
    var st = stock().filter(function (s) { return Number(s.pv) > 0 && Number(s.qty) > 0; });
    $('cg-stock').innerHTML = st.length ? st.map(function (s) { return '<div class="row"><label><input type="checkbox" data-s="' + s.id + '"' + (cfg.exclus.indexOf(s.id) < 0 ? ' checked' : '') + '> ' + H(s.name) + '</label><span>' + Number(s.pv).toLocaleString('fr-FR') + ' F · ' + s.qty + ' en stock</span></div>'; }).join('') : '<div class="note">Aucun produit en stock avec un prix de vente. Ajoutez-en dans Stock.</div>';
    var cats = {}; cfg.services.forEach(function (x, i) { (cats[x.c || 'Services'] = cats[x.c || 'Services'] || []).push([x, i]); });
    var pub = cfg.services.filter(function (x) { return !x.off; }).length;
    $('cg-serv').innerHTML = (cfg.services.length ? '<div class="note" id="cg-compte" style="margin:0 0 6px;font-weight:700">' + pub + ' service(s) publié(s) sur ' + cfg.services.length + ' — décochez ceux que vous ne voulez pas afficher.</div>' : '') + Object.keys(cats).map(function (c) {
      var tous = cats[c].every(function (e) { return !e[0].off; });
      return '<div class="cat-h"><label><input type="checkbox" data-cat="' + H(c) + '"' + (tous ? ' checked' : '') + '> ' + H(c) + '</label><small>' + cats[c].filter(function (e) { return !e[0].off; }).length + '/' + cats[c].length + '</small></div>' + cats[c].map(function (e) {
        var x = e[0], i = e[1];
        return '<div class="srv' + (x.off ? ' off' : '') + '"><label class="srv-n"><input type="checkbox" data-on="' + i + '"' + (x.off ? '' : ' checked') + '> <span>' + H(x.n) + '</span></label>'
          + '<input type="text" class="dsc" data-d="' + i + '" maxlength="140" value="' + H(x.d != null ? x.d : (Catalogue.DESCRIPTIONS[x.n] || '')) + '" placeholder="Description courte (facultatif)" aria-label="Description de ' + H(x.n) + '">'
          + '<div class="srv-b"><input type="number" class="pxs" data-p="' + i + '" value="' + (Number(x.p) || '') + '" placeholder="Prix sur demande" inputmode="numeric" aria-label="Prix de ' + H(x.n) + '"><span>F CFA</span><button class="b g2" data-x="' + i + '" aria-label="Supprimer ' + H(x.n) + '">🗑️</button></div></div>';
      }).join('');
    }).join('') || '<div class="note">Aucun service.</div>';
  }
  document.addEventListener('input', function (e) { var k = e.target.dataset && e.target.dataset.d; if (k === undefined || !e.target.classList.contains('dsc')) return; cfg.services[Number(k)].d = e.target.value; sauver(); });
  document.addEventListener('input', function (e) { var i = e.target.dataset && e.target.dataset.p; if (i === undefined || !e.target.classList.contains('pxs')) return; cfg.services[Number(i)].p = Number(e.target.value) || 0; sauver(); });
  document.addEventListener('change', function (e) {
    var d = e.target.dataset || {};
    if (d.on !== undefined) { cfg.services[Number(d.on)].off = !e.target.checked; sauver(); rendre(); return; }
    if (d.cat !== undefined) { cfg.services.forEach(function (x) { if ((x.c || 'Services') === d.cat) x.off = !e.target.checked; }); sauver(); rendre(); }
  });
  document.addEventListener('change', function (e) { var s = e.target.dataset && e.target.dataset.s; if (s === undefined) return; var id = isNaN(s) ? s : Number(s), i = cfg.exclus.indexOf(id); if (e.target.checked && i >= 0) cfg.exclus.splice(i, 1); if (!e.target.checked && i < 0) cfg.exclus.push(id); sauver(); });
  document.addEventListener('click', async function (e) {
    var t = e.target; if (t.dataset && t.dataset.x !== undefined) { cfg.services.splice(Number(t.dataset.x), 1); sauver(); rendre(); return; }
    if (t.id === 'cg-tous') { var k = completer(); sauver(); rendre(); alert(k ? k + ' service(s) ajouté(s). Renseignez vos prix (laissez vide = « Prix sur demande »).' : 'Tous vos services sont déjà dans la liste.'); return; }
    if (t.id === 'cg-add') { var n = $('cg-sn').value.trim(), p = Number($('cg-sp').value); if (!n || !(p >= 0)) return; cfg.services.push({ n: n, p: p, c: 'Services' }); $('cg-sn').value = ''; $('cg-sp').value = ''; sauver(); rendre(); return; }
    if (t.id === 'cg-gen') {
      sauver(); var l = Catalogue.articles(stock(), cfg); if (!l.length) { alert('Rien à publier : cochez des produits ou ajoutez un service.'); return; }
      var data = { s: { n: cfg.nom, t: cfg.tel, a: cfg.adr, g: cfg.slogan, h: cfg.horaires, p: cfg.promo, e: cfg.email }, i: l }; t.disabled = true; t.textContent = 'Création du lien…';
      var url = '', note = '';
      try {
        var tok = typeof Auth !== 'undefined' ? await Auth.idToken() : null, id = cfg.lienId || Catalogue.idCourt();
        if (tok) { var r = await Catalogue.publier(FIREBASE_CONFIG.databaseURL, id, data, tok); if (r.ok) { cfg.lienId = id; sauver(); url = location.origin + '/c/' + id; note = '✅ Lien court. Il reste le même : après un changement de prix ou de stock, régénérez-le et le lien déjà envoyé se met à jour tout seul.'; } else note = r.etape === 'lecture' ? 'Lien court impossible : la base n\'autorise pas la lecture publique. Dans Firebase › Realtime Database › Règles, ajoutez : "samassa_catalogues": { ".read": true, ".write": "auth != null" } — en attendant, voici le lien long.' : 'Lien court impossible (écriture refusée, code ' + r.statut + '). Voici le lien long.'; }
      } catch (x) { note = 'Lien court indisponible (réseau). Voici le lien long.'; }
      if (!url) { url = location.origin + '/catalogue.html#c=' + await Catalogue.encoder(data); }
      t.disabled = false; t.textContent = 'Générer le lien du catalogue';
      $('cg-lien').style.display = 'block'; $('cg-lien').value = url; $('cg-act').style.display = 'block'; $('cg-open').href = url;
      $('cg-note').textContent = l.length + ' article(s). ' + note;
      var q = $('cg-qr'); q.innerHTML = ''; try { if (url.length < 2000) new QRCode(q, { text: url, width: 160, height: 160 }); } catch (x) {}
    }
    if (t.id === 'cg-copy') { try { await navigator.clipboard.writeText($('cg-lien').value); t.textContent = '✔ Copié'; } catch (x) { $('cg-lien').select(); } }
    if (t.id === 'cg-wa') window.open('https://wa.me/?text=' + encodeURIComponent('Bonjour 👋 Découvrez les services et produits de ' + cfg.nom + (cfg.slogan ? ' — ' + cfg.slogan : '') + '. Prix et commande par WhatsApp : ' + $('cg-lien').value), '_blank');
  });
  CH.forEach(function (k) { $('cg-' + k).addEventListener('input', sauver); });
  rendre();
})();
