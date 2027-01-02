/* ============================================================
   SAMASSA TECHNOLOGIE — sync.js v4.1
   Synchronisation Firebase — STRATÉGIE SANS PERTE

   RÈGLE ABSOLUE :
   Les données locales ne sont JAMAIS écrasées.
   On ne fait que AJOUTER les nouveaux enregistrements
   distants qui n'existent pas encore en local.

   Identification unique par : number | id | recuNumber
============================================================ */
'use strict';

const SYNC_KEYS = [
  'samassa_recus',
  'samassa_recus_vente',
  'samassa_factures',
  'samassa_factures_mat',
  'samassa_devis',
  'samassa_interventions',
  'samassa_bons_reparation',
  'samassa_mouvements',
  'samassa_stock',
  'samassa_recus_cyber',
  'samassa_recus_photo','samassa_campagnes','samassa_abonnements','samassa_catalogue','samassa_prospects','samassa_parc','samassa_projets','samassa_employes','samassa_compta_cfg',
  'samassa_factures_cyber',
  'samassa_retraits',
  'samassa_docs_admin',
  'samassa_clients',
  'samassa_stock_v2',
  '_samassa_docs',
  'samassa_audit_log',
  'samassa_clotures',
  'samassa_charges_fixes',
  'samassa_sessions_cyber',
  'samassa_contrats',
  'samassa_commandes',
  'samassa_mm_releves',
  'samassa_postes_config',
  'samassa_stock_mouvements',
  'samassa_fournisseurs',
  'samassa_creances'
];
const LEGACY_MOVEMENTS_KEY = '_samassa_mouvements';

const SYNC_ROLES = {
  "caissier": [
    "samassa_recus",
    "samassa_recus_vente",
    "samassa_factures",
    "samassa_factures_cyber",
    "samassa_mouvements",
    "samassa_clotures",
    "samassa_audit_log",
    "samassa_clients",
    "samassa_retraits",
    "samassa_creances",
    "samassa_devis"
  ],
  "technicien": [
    "samassa_interventions",
    "samassa_bons_reparation",
    "samassa_devis",
    "samassa_stock",
    "samassa_stock_v2",
    "samassa_stock_mouvements",
    "samassa_clients",
    "samassa_audit_log"
  ],
  "responsable_stock": [
    "samassa_stock",
    "samassa_stock_v2",
    "samassa_stock_mouvements",
    "samassa_factures_mat",
    "samassa_factures",
    "samassa_fournisseurs",
    "samassa_clients",
    "samassa_audit_log"
  ]
};
const SyncEngine = {
  _errors: new Map(),
  _keys() {
    if (typeof Auth==='undefined' || !Auth.role) return [];
    return Auth.role==='administrateur' ? SYNC_KEYS : (SYNC_ROLES[Auth.role] || []);
  },
  async _batch(keys, task) {
    let i=0;
    const results=[];
    const work=async()=>{
      while(i<keys.length){
        const n=i++;
        try{results[n]={status:'fulfilled',value:await task(keys[n])};}
        catch(error){results[n]={status:'rejected'};this._errors.set(keys[n],'Réessayer plus tard');}
      }
    };
    await Promise.all(Array.from({length:Math.min(keys.length,5)},work));
    return results;
  },
  _explain() {
    const labels={samassa_recus:'Reçus',samassa_retraits:'Retraits',samassa_catalogue:'Catalogue',samassa_postes_config:'Réglages cyber',samassa_compta_cfg:'Réglages comptables',samassa_clients:'Clients',samassa_stock_v2:'Stock',samassa_mouvements:'Mouvements'};
    const pending=[...new Set([...this._queue,...this._errors.keys()])];
    const summary=pending.map(k=>(labels[k]||k.replace(/^_?samassa_/,'').replaceAll('_',' '))+' : '+(this._errors.get(k)||'en attente'));
    if(!summary.length){alert('Aucune rubrique en attente. Si le voyant est rouge, vérifiez votre connexion et votre session.');return;}
    alert('Synchronisation à vérifier (v11.0)\n\n'+summary.join('\n')+'\n\nGardez les données des deux appareils. Ne supprimez aucune copie. En cas de conflit, comparez les fiches avant toute correction.');
  },
  db:      null,
  ready:   false,
  online:  navigator.onLine,
  _block:  false,  /* bloque l'intercepteur pendant les écritures internes */
  _queue:  [],     /* file d'attente hors-ligne */
  _origSet: null,
  _origRemove: null,

  /* ══════════════════════════════════════════
     1. INITIALISATION
  ══════════════════════════════════════════ */
  async init() {
    this._migrateLegacyKeys();
    this._status('init');

    if (typeof FIREBASE_ENABLED === 'undefined' || !FIREBASE_ENABLED) {
      this._status('offline'); return;
    }
    if (typeof FIREBASE_CONFIG === 'undefined' ||
        FIREBASE_CONFIG.apiKey === 'VOTRE_API_KEY') {
      this._status('not-configured');
      this._banner(); return;
    }

    try {
      if (typeof Auth==='undefined' || (Auth.accessReady && !await Auth.accessReady)) return;
      if (!Auth.role) {this._status('error');return;}
      await this._loadSDK();
      this._status('syncing');

      // Une seule lecture par collection au démarrage, pas de réécriture à blanc.
      const initial = await this._batch(this._keys(), async key=>{
        if(localStorage.getItem(key)===null) return this._mergeKey(key);
        const before=localStorage.getItem(key);
        await this._push(key,0,true);
        return localStorage.getItem(key)!==before;
      });
      if(initial.some(x=>x.value===true))document.dispatchEvent(new CustomEvent('samassa:sync',{detail:{merged:true}}));

      this._status('synced');
      this.ready = true;

      /* Écoute temps réel */
      this._listen();

    } catch (e) {
      console.error('[Sync v4.1] init:', e.message);
      this._status('error');
      setTimeout(() => this.init(), 30000);
    }

    window.addEventListener('online', () => {
      this.online = true;
      this._flush().then(() => this._status('synced'));
    });
    window.addEventListener('offline', () => {
      this.online = false;
      this._status('offline');
    });

    /* Retour sur l'onglet → merge uniquement (jamais écraser) */
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.ready) {
        this._mergeAll();
        this._flush();
      }
    });
  },

  _migrateLegacyKeys() {
    try {
      const legacy = this._parse(localStorage.getItem(LEGACY_MOVEMENTS_KEY) || '[]');
      if (!legacy.length) return;
      const current = this._parse(localStorage.getItem('samassa_mouvements') || '[]');
      const ids = new Set(current.map(item => this._id(item)));
      const merged = [...current, ...legacy.filter(item => !ids.has(this._id(item)))];
      this._block = true;
      localStorage.setItem('samassa_mouvements', JSON.stringify(merged));
      localStorage.removeItem(LEGACY_MOVEMENTS_KEY);
      this._block = false;
      console.info(`[Sync] Migration caisse : +${merged.length - current.length} mouvements`);
    } catch (e) {
      this._block = false;
      console.warn('[Sync] Migration caisse impossible:', e.message);
    }
  },

  /* ══════════════════════════════════════════
     2. CHARGEMENT SDK FIREBASE
  ══════════════════════════════════════════ */
  /*
     Transport REST Firebase : plus fiable sur mobile/PWA que le SDK
     Realtime Database (qui peut rester bloqué sur une connexion WebSocket).
  */
  async _loadSDK() {
    this._initDB();
  },

  _initDB() {
    const url = FIREBASE_CONFIG && FIREBASE_CONFIG.databaseURL;
    if (!url) throw new Error('databaseURL Firebase absente.');
    this.db = { rest: true, baseUrl: url.replace(/\/$/, '') };
  },

  _restUrl(key, token) {
    const base = `${this.db.baseUrl}/${encodeURIComponent(SAMASSA_STORE_ID)}/${encodeURIComponent(key)}.json`;
    return token ? `${base}?auth=${encodeURIComponent(token)}` : base;
  },

  async _authToken() {
    try {
      if (typeof Auth === 'undefined' || !Auth.ready) return null;
      const auth = await Auth.ready();
      const user = auth.currentUser;
      return user ? await user.getIdToken() : null;
    } catch (e) {
      console.warn('[Sync] jeton Firebase indisponible:', e.message);
      return null;
    }
  },

  async _restGet(key, snapshot) {
    const token = await this._authToken();
    if (!token) throw new Error('Authentification Firebase requise');
    const response = await fetch(this._restUrl(key, token), {
      headers: snapshot ? { 'X-Firebase-ETag': 'true' } : {},
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error(`Firebase GET ${response.status}`);
    if (snapshot) snapshot.etag = response.headers.get('ETag');
    return response.json();
  },

  async _restPut(key, value, etag) {
    if (!etag) throw new Error('Version Firebase absente : écriture suspendue');
    const token = await this._authToken();
    if (!token) throw new Error('Authentification Firebase requise');
    const response = await fetch(this._restUrl(key, token), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'if-match': etag },
      body: JSON.stringify(value),
      signal: AbortSignal.timeout(12000)
    });
    if (response.status === 412) throw Object.assign(new Error('Modification concurrente'), { conflict: true });
    if (!response.ok) throw new Error(`Firebase PUT ${response.status}`);
    return response.json();
  },

  /* ══════════════════════════════════════════
     3. PUSH — Envoyer local → Firebase
     (ne touche pas au contenu local)
  ══════════════════════════════════════════ */
  _settingsKey(key) {
    return ['samassa_compta_cfg','samassa_catalogue','samassa_postes_config'].includes(key);
  },
  _settings(raw) {
    const value=typeof raw==='string'?JSON.parse(raw):raw;
    // Les anciennes versions ont parfois remplacé une configuration par [].
    if(Array.isArray(value)&&!value.length)return null;
    if(!value||Array.isArray(value)||typeof value!=='object')throw new Error('Format de configuration inattendu');
    return value;
  },
  _canonical(data) {
    return JSON.stringify(data,(_,x)=>x && typeof x==='object' && !Array.isArray(x)
      ? Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])) : x);
  },
  _reason(e) {
    const message=String(e?.message||'');
    if(e.conflict||/Versions différentes|concurrente/.test(message))return 'conflit de versions';
    if(/double/.test(message))return 'identifiants en double';
    if(/Format|JSON/.test(message)||e.name==='SyntaxError')return 'format à vérifier';
    if(/401|403|Authentification/.test(message))return 'accès refusé ou session expirée';
    if(/Version Firebase/.test(message))return 'version Firebase indisponible';
    if(e.name==='QuotaExceededError')return 'stockage du téléphone plein';
    if(e.name==='TimeoutError'||e.name==='AbortError')return 'délai dépassé';
    return /Firebase (GET|PUT) \d+/.test(message)?message:'connexion interrompue';
  },
  _history(key){return key==='samassa_recus'||key==='samassa_retraits';},
  // Les anciens numéros peuvent être réutilisés. L'identité de synchronisation
  // est interne : ne jamais renuméroter les justificatifs ou toucher à la caisse.
  _records(key, lists){
    if(!this._history(key))return lists.map(rows=>rows.map(item=>[this._id(item),item]));
    const repeated=new Set();
    for(const rows of lists){
      const seen=new Set();
      for(const row of rows){
        if(!row||typeof row!=='object'||Array.isArray(row))throw new Error('Format de pièce incorrect');
        const id=this._id(row);
        if(seen.has(id))repeated.add(id);
        seen.add(id);
      }
    }
    return lists.map(rows=>{
      const counts=new Map();
      return rows.map(item=>{
        const id=this._id(item);
        if(!repeated.has(id))return [JSON.stringify([id]),item];
        const stamp=item.timestamp??item.createdAt??null;
        const base=JSON.stringify([id,stamp]);
        const n=counts.get(base)||0;
        counts.set(base,n+1);
        return [JSON.stringify([id,stamp,n]),item];
      });
    });
  },
  _strictList(raw,key) {
    const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(list)) throw new Error('Format non reconnu : aucune écriture');
    if (!this._history(key) && new Set(list.map(x => this._id(x))).size !== list.length)
      throw new Error('Identifiants en double : aucune écriture');
    return list;
  },

  async _push(key, attempt = 0, initial = false, previous = undefined) {
    if(typeof Auth!=='undefined' && Auth.role && !this._keys().includes(key))return;
    if (!this.db || !this.online) {
      if (!this._queue.includes(key)) this._queue.push(key);
      return;
    }
    if (localStorage.getItem(key) === null) {
      this._queue=this._queue.filter(k=>k!==key);
      this._errors.delete(key);
      return;
    }
    try {
      const snapshot = {};
      const remote = await this._restGet(key, snapshot);

      // Relire après le GET : la saisie a pu changer entre-temps.
      const raw = localStorage.getItem(key);
      if (raw === null) return;
      if(this._settingsKey(key)){
        const local=this._settings(raw),cloud=remote===null?null:this._settings(remote.data);
        if(!local && cloud)this._origSet(key,JSON.stringify(cloud));
        else if(local && this._canonical(local)!==this._canonical(cloud)){
          if(cloud && (previous==null||this._canonical(this._settings(previous))!==this._canonical(cloud)))
            throw new Error('Versions différentes');
          await this._restPut(key,{data:JSON.stringify(local),device:this._deviceId(),updatedAt:Date.now(),count:1},snapshot.etag);
          if(localStorage.getItem(key)!==raw)throw new Error('Modifications locales en cours');
        }
        this._errors.delete(key);
        this._queue=this._queue.filter(k=>k!==key);
        return;
      }
      const remoteList = remote === null ? [] : this._strictList(remote.data,key);
      const localList = this._strictList(raw,key);
      const [remoteRows,localRows,oldRows]=this._records(key,[
        remoteList,localList,previous==null?[]:this._strictList(previous,key)
      ]);
      const before=previous===undefined?null:new Map(oldRows.map(([id,x])=>[id,this._canonical(x)]));
      const merged=new Map(remoteRows);
      for(const [id,item] of localRows){
        if (merged.has(id) && (initial || attempt > 0 ||
            (before && before.get(id) !== this._canonical(merged.get(id)))) &&
            this._canonical(merged.get(id)) !== this._canonical(item))
          throw new Error('Versions différentes : vérification nécessaire');
        merged.set(id, item);
      }
      const data = JSON.stringify([...merged.values()]);
      if (this._canonical([...merged.values()]) !== this._canonical(remoteList)) {
        await this._restPut(key, {
          data, device: this._deviceId(), updatedAt: Date.now(), count: merged.size
        }, snapshot.etag);
      }
      if (localStorage.getItem(key) !== raw) {
        if (attempt < 2) return this._push(key, attempt + 1, initial, previous);
        throw new Error('Modifications locales en cours');
      }
      if(this._history(key)){
        const localIds=new Set(localRows.map(([id])=>id));
        const additions=remoteRows.filter(([id])=>!localIds.has(id)).map(([,item])=>item);
        if(additions.length&&this._origSet)this._origSet(key,JSON.stringify([...localList,...additions]));
      }else if (data !== raw && this._origSet) this._origSet(key, data);
      this._errors.delete(key);
      this._queue = this._queue.filter(k => k !== key);
    } catch (e) {
      if (e.conflict && attempt < 2) return this._push(key, attempt + 1, initial, previous);
      this._errors.set(key,this._reason(e));
      console.warn('[Sync] push suspendu:', key, e.message);
      if (!this._queue.includes(key)) this._queue.push(key);
    }
  },

  async _pushAll() {
    if (!this.online) return;
    await this._batch(this._keys(),k=>this._push(k,0,true));
  },

  /* ══════════════════════════════════════════
     4. FLUSH — Vider la file d'attente
  ══════════════════════════════════════════ */
  async _flush() {
    if (!this.online || !this._queue.length) return;
    this._status('syncing');
    const todo = this._queue.filter(k=>this._keys().includes(k));
    this._queue = [];
    await Promise.allSettled(todo.map(k => this._push(k, 0, true)));
    this._status('synced');
  },

  /* ══════════════════════════════════════════
     5. MERGE — LE CŒUR DU CORRECTIF
     
     Stratégie :
     ✅ Lire les données Firebase (distantes)
     ✅ Lire les données locales
     ✅ Identifier chaque item par son ID unique
     ✅ Ajouter en local SEULEMENT ce qui est absent
     ❌ Ne JAMAIS écraser, supprimer ou remplacer
        des données locales existantes
  ══════════════════════════════════════════ */
  async _mergeKey(key) {
    if (!this.db) return false;
    try {
      const remote = await this._restGet(key);
      if (!this._queue.includes(key)) this._errors.delete(key);
      if (!remote || typeof remote !== 'object' || !('data' in remote)) return false;

      if(this._settingsKey(key)){
        const cloud=this._settings(remote.data);
        if(!cloud)return false;
        const raw=localStorage.getItem(key);
        if(raw!==null&&this._settings(raw)){
          if(this._canonical(this._settings(raw))!==this._canonical(cloud))throw new Error('Versions différentes');
          return false;
        }
        this._origSet(key,JSON.stringify(cloud));
        return true;
      }
      const remoteList = this._strictList(remote.data,key);
      if (!remoteList.length) return false;

      const localRaw  = localStorage.getItem(key) || '[]';
      const localList=this._strictList(localRaw,key);
      const [here,there]=this._records(key,[localList,remoteList]);
      const localIds=new Map(here);
      const newItems=there.filter(([id])=>!localIds.has(id)).map(([,item])=>item);
      if((this._history(key)||key==='samassa_bons_reparation')&&there.some(([id,item])=>localIds.has(id)&&
         this._canonical(localIds.get(id))!==this._canonical(item))){
        throw new Error('Versions différentes');
      }
      if (!newItems.length) return false;

      /* Ajouter les nouveaux items SANS toucher aux existants */
      const merged = [...localList, ...newItems];

      this._block = true;
      try { this._origSet(key, JSON.stringify(merged)); }
      finally { this._block = false; }

      console.log(`[Sync] Merge ${key}: +${newItems.length} nouveaux items`);
      return true;

    } catch (e) {
      if(!this._queue.includes(key))this._errors.set(key,this._reason(e));
      console.warn('[Sync] merge échoué:', key, e.message);
      return false;
    }
  },

  async _mergeAll() {
    if (!this.db) return;
    if(this._polling)return;
    this._polling=true;
    let results;
    try {results=await this._batch(this._keys(),k=>this._mergeKey(k));}
    finally{this._polling=false;}
    this._status(this.online?'synced':'offline');
    const anyNew = results.some(r => r.value === true);
    if (anyNew) {
      document.dispatchEvent(
        new CustomEvent('samassa:sync', { detail: { merged: true } })
      );
    }
  },

  /* ══════════════════════════════════════════
     6. ÉCOUTE TEMPS RÉEL — Autres appareils
     Utilise aussi la stratégie MERGE
  ══════════════════════════════════════════ */
  _listen() {
    if (!this.db || this._pollTimer) return;
    /* REST n’a pas d’écoute WebSocket : polling léger multi-appareils. */
    this._pollTimer = setInterval(() => {
      if (!document.hidden && this.online && !this._polling) {
        this._mergeAll().then(async()=>{
          // Ne relancer que les interruptions temporaires, jamais forcer un conflit.
          const retry=this._queue.filter(k=>['délai dépassé','connexion interrompue'].includes(this._errors.get(k)));
          if(retry.length){
            await this._batch(retry,k=>this._push(k,0,true));
            this._status(this.online?'synced':'offline');
          }
        });
      }
    }, 30000);
  },

  /* ══════════════════════════════════════════
     7. INTERCEPTION localStorage.setItem
     → Déclenche un push à chaque sauvegarde
     → Respecte le flag _block pour éviter
       les boucles infinies
  ══════════════════════════════════════════ */
  _audit(key, action) {
    if (this._block || key === 'samassa_audit_log' || !this._origSet) return;
    try {
      const logs = this._parse(localStorage.getItem('samassa_audit_log') || '[]');
      const user = (typeof Auth !== 'undefined' && Auth.currentUser && Auth.currentUser()) || null;
      logs.push({ id:'audit-'+Date.now()+'-'+Math.random().toString(36).slice(2,7), key, action, page:location.pathname.split('/').pop()||'index.html', user:user?.email||'Utilisateur connecté', role:typeof Auth!=='undefined'?(Auth.role||'—'):'—', timestamp:new Date().toISOString() });
      this._block = true;
      this._origSet('samassa_audit_log', JSON.stringify(logs.slice(-500)));
      this._block = false;
      if (this.ready && this.online) this._push('samassa_audit_log'); else if (!this._queue.includes('samassa_audit_log')) this._queue.push('samassa_audit_log');
    } catch(e) { this._block = false; console.warn('[Audit]', e.message); }
  },

  _intercept() {
    const engine = this;
    this._origSet = localStorage.setItem.bind(localStorage);
    this._origRemove = localStorage.removeItem.bind(localStorage);
    localStorage.setItem = function(key, value) {
      const previous = SYNC_KEYS.includes(key) ? localStorage.getItem(key) : undefined;
      engine._origSet(key, value);
      if (!engine._block && SYNC_KEYS.includes(key)) {
        engine._audit(key, 'Enregistrement ou modification');
        if (engine.ready && engine.online) { engine._status('syncing'); engine._push(key, 0, false, previous).then(() => engine._status('synced')).catch(() => engine._status('error')); }
        else if (!engine._queue.includes(key)) engine._queue.push(key);
      }
    };
    localStorage.removeItem = function(key) {
      engine._origRemove(key);
      if (!engine._block && SYNC_KEYS.includes(key)) {
        engine._audit(key, 'Suppression');
        if (engine.ready && engine.online) engine._push(key); else if (!engine._queue.includes(key)) engine._queue.push(key);
      }
    };
  },

  /* ══════════════════════════════════════════
     HELPERS
  ══════════════════════════════════════════ */

  /* Identifier un item de façon unique */
  _id(item) {
    if (!item || typeof item !== 'object') return String(item);
    const primary = item.number || item.id || item.recuNumber;
    if (primary !== undefined && primary !== null && String(primary).trim() !== '') {
      return String(primary);
    }
    /* N'utiliser la clé composite que si elle contient une vraie donnée.
       En JavaScript, undefined + '_' produit une chaîne truthy et faisait
       entrer des objets incomplets en collision. */
    const date = item.date || item.createdAt || item.timestamp;
    const desc = item.desc || item.description || item.name;
    const amount = item.amount ?? item.total ?? item.montant;
    if (date != null || desc != null || amount != null) {
      return [date ?? '', desc ?? '', amount ?? ''].join('_');
    }
    return JSON.stringify(item);
  },

  /* Parser JSON de façon sûre */
  _parse(raw) {
    try {
      const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return Array.isArray(p) ? p : [];
    } catch { return []; }
  },

  /* ID unique de l'appareil courant */
  _deviceId() {
    let id = localStorage.getItem('_samassa_device_id');
    if (!id) {
      id = 'dev-' + Math.random().toString(36).substr(2, 9);
      const orig = localStorage._orig || localStorage.setItem;
      try { orig.call(localStorage, '_samassa_device_id', id); } catch { /* silent */ }
    }
    return id;
  },

  /* ══════════════════════════════════════════
     UI — Badge de synchronisation
  ══════════════════════════════════════════ */
  _status(state) {
    if (state === 'synced' && (this._queue.length || this._errors.size)) state = 'error';
    const MAP = {
      'init'          : ['☁',  'Connexion...',  '#D97706'],
      'syncing'       : ['🔄', 'Sync...',        '#D97706'],
      'synced'        : ['☁',  'Synchronisé',   '#16A34A'],
      'offline'       : ['📵', 'Hors-ligne',     '#8099B0'],
      'error'         : ['⚠',  'Erreur sync',   '#DC2626'],
      'not-configured': ['⚙',  'Non configuré', '#D97706']
    };
    const [icon, label, dot] = MAP[state] || MAP['offline'];
    const txt = icon + ' ' + label;
    const details=document.getElementById('st-sync')?.parentElement;
    if(details && !details.dataset.syncExplain){details.dataset.syncExplain='1';details.addEventListener('click',ev=>{if(ev.target===details)this._explain();});}

    document.querySelectorAll('.sync-pill, #cloud-status, #st-sync').forEach(el => {
      el.textContent = txt;
      if ((el.id==='cloud-status'||el.id==='st-sync') && !el.dataset.syncDetails) {
        el.dataset.syncDetails='1';
        el.addEventListener('click',()=>this._explain());
        el.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();this._explain();}});
      }
      if(el.id==='cloud-status'||el.id==='st-sync'){
        el.title=state==='error'?'Afficher les rubriques à vérifier':label;
        el.tabIndex=state==='error'?0:-1;
        el.setAttribute('role',state==='error'?'button':'status');
      }
      el.className   = el.className
        .replace(/sync-(ok|ing|off|err|warn)/g, '').trim()
        + ' sync-pill '
        + (state==='synced'  ? 'sync-ok'
          : state==='syncing'? 'sync-ing'
          : state==='error'  ? 'sync-err'
          : 'sync-off');
    });

    const d = document.getElementById('sync-dot');
    if (d) d.style.background = dot;
  },

  /* Bannière si non configuré */
  _banner() {
    if (document.getElementById('fb-banner')) return;
    const b = document.createElement('div');
    b.id = 'fb-banner';
    b.style.cssText = [
      'position:fixed;bottom:0;left:0;right:0;z-index:9999',
      'background:#1E1B4B;color:white;padding:11px 18px',
      'display:flex;align-items:center;gap:12px;flex-wrap:wrap',
      'font-family:Segoe UI,sans-serif;font-size:13px',
      'box-shadow:0 -4px 20px rgba(0,0,0,.3)'
    ].join(';');
    b.innerHTML = `
      <span>⚙️</span>
      <div style="flex:1">
        <strong>Sync non configurée</strong> —
        <span style="opacity:.8">Éditez firebase-config.js</span>
      </div>
      <a href="setup-firebase.html"
         style="background:#4338CA;color:white;padding:7px 14px;
                border-radius:8px;text-decoration:none;font-weight:700;font-size:12px">
        📋 Guide
      </a>
      <button onclick="this.parentElement.remove()"
              style="background:rgba(255,255,255,.15);border:none;color:white;
                     width:26px;height:26px;border-radius:50%;cursor:pointer">✕</button>`;
    document.body.appendChild(b);
  }
};

/* ══════════════════════════════════════════
   STYLES DU BADGE
══════════════════════════════════════════ */
(function injectCSS() {
  const s = document.createElement('style');
  s.id = 'sync-styles';
  if (document.getElementById('sync-styles')) return;
  s.textContent = `
    .sync-pill{display:inline-flex;align-items:center;gap:4px;font-size:10px;
      padding:4px 9px;border-radius:14px;font-weight:600;transition:all .3s;white-space:nowrap}
    .sync-ok {background:rgba(22,163,74,.2);color:#86EFAC;border:1px solid rgba(22,163,74,.3)}
    .sync-ing{background:rgba(217,119,6,.2);color:#FCD34D;border:1px solid rgba(217,119,6,.3);
      animation:sp 1s infinite}
    .sync-off{background:rgba(128,153,176,.15);color:#94A3B8;border:1px solid rgba(128,153,176,.2)}
    .sync-err{background:rgba(220,38,38,.2);color:#FCA5A5;border:1px solid rgba(220,38,38,.3)}
    @keyframes sp{0%,100%{opacity:1}50%{opacity:.4}}
  `;
  document.head.appendChild(s);
})();

/* ══════════════════════════════════════════
   DÉMARRAGE
   L'intercepteur est mis en place AVANT
   l'initialisation pour ne rien manquer
══════════════════════════════════════════ */
SyncEngine._block = false;
SyncEngine._intercept();

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => SyncEngine.init());
} else {
  SyncEngine.init();
}
