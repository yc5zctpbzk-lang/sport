/* Lien de Sport : même compte, même clé et même chiffrement que le planner (même moteur que planner/sync.js, sans les photos).
   Documents : planners/{uid}/s/sport (résumé pour le planner) et planners/{uid}/s/sportd (données de Sport). */
(() => {
  const CONFIG = { // identifiants publics du projet Firebase : l'accès est protégé par la connexion et les règles
    apiKey: 'AIzaSyCPCMrmWo6W1NSmY9Q3GM50Uzl1Tgam-OU', authDomain: 'budget-a1575.firebaseapp.com', projectId: 'budget-a1575',
    storageBucket: 'budget-a1575.firebasestorage.app', messagingSenderId: '506084450652', appId: '1:506084450652:web:26179a522e1d15f5c72199'
  };
  const SDK = 'https://www.gstatic.com/firebasejs/12.11.0/', STORE = 'sport-sync-v1', OFF = 'sport-lien-off', ITER = 210000;
  const copy = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
  const norm = o => o && typeof o === 'object' ? Array.isArray(o) ? o.map(norm) : Object.keys(o).sort().filter(k => o[k] !== undefined).map(k => [k, norm(o[k])]) : o;
  const eq = (a, b) => a === b || JSON.stringify(norm(a)) === JSON.stringify(norm(b));
  const plain = o => o && typeof o === 'object' && !Array.isArray(o);
  const listed = a => Array.isArray(a) && a.every(x => x && x.id !== undefined);

  /* fusion à trois : b = dernière version commune, l = cet appareil, r = en ligne */
  function merge(b, l, r) {
    if (eq(l, r) || eq(r, b)) return l;
    if (eq(l, b)) return r;
    if (listed(l) && listed(r)) {
      const map = a => new Map((listed(a) ? a : []).map(x => [x.id, x])), B = map(b), L = map(l), R = map(r), out = [];
      for (const x of l) { if (R.has(x.id)) out.push(merge(B.get(x.id), x, R.get(x.id))); else if (!B.has(x.id) || !eq(B.get(x.id), x)) out.push(x); }
      for (const x of r) if (!L.has(x.id) && (!B.has(x.id) || !eq(B.get(x.id), x))) out.push(x);
      return out;
    }
    if (plain(l) && plain(r)) {
      const o = {}, B = plain(b) ? b : {};
      for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) {
        if (k in l && k in r) o[k] = merge(B[k], l[k], r[k]);
        else { const v = k in l ? l[k] : r[k]; if (!(k in B) || !eq(B[k], v)) o[k] = v; }
      }
      return o;
    }
    return l;
  }

  /* petites aides */
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  const un64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const txt = new TextEncoder(), tdec = new TextDecoder();
  let idb; const open = () => idb ||= new Promise((ok, ko) => { const q = indexedDB.open('planner-web', 1); q.onupgradeneeded = () => { q.result.createObjectStore('kv'); q.result.createObjectStore('photos'); }; q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); });
  const dbop = async (store, mode, f) => { const d = await open(); return new Promise((ok, ko) => { const t = d.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => ko(t.error); }); };
  const kget = (s, k) => dbop(s, 'readonly', o => o.get(k)), kput = (s, k, v) => dbop(s, 'readwrite', o => o.put(v, k)), kdel = (s, k) => dbop(s, 'readwrite', o => o.delete(k));

  let keys = [], start = {}, S = {}, B = {}, N = {}, hooks = {}, sdk, auth, fs, uid = '', key = null, live = false, stops = [];
  const timers = {}, busy = {}, held = {}, vu = {};
  const status = { kind: 'off', text: '', email: '', google: false };
  const say = (kind, text = '') => { if (status.kind === kind && status.text === text) return; status.kind = kind; status.text = text; hooks.status && hooks.status(status); };
  const dirty = () => keys.filter(k => !eq(S[k], B[k]));
  const settle = () => { if (!live) return; say(navigator.onLine === false ? 'offline' : dirty().length ? 'wait' : 'ok'); };

  let saveT; function persist(now) { clearTimeout(saveT); const go = () => { try { localStorage.setItem(STORE, JSON.stringify({ S, B, N })); hooks.full && hooks.full(false); } catch (e) { hooks.full && hooks.full(true); } }; if (now) go(); else saveT = setTimeout(go, 120); }
  addEventListener('pagehide', () => persist(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { persist(true); dirty().forEach(k => push(k)); } });

  function load(k0, s0) {
    keys = k0; start = s0; let o = null;
    try { o = JSON.parse(localStorage.getItem(STORE)); } catch (e) { /* illisible : on repart des valeurs de départ */ }
    for (const k of keys) { S[k] = { ...copy(start[k]), ...(o && o.S && o.S[k]) }; B[k] = (o && o.B && o.B[k]) || copy(start[k]); N[k] = (o && o.N && o.N[k]) || 0; }
    return S;
  }
  function touch(k) { persist(); if (!live) return; say(navigator.onLine === false ? 'offline' : 'wait'); clearTimeout(timers[k]); timers[k] = setTimeout(() => push(k), 500); }

  /* chiffrement */
  async function derive(phrase, id) {
    const salt = new Uint8Array(await crypto.subtle.digest('SHA-256', txt.encode('planner-2027|' + id))).slice(0, 16);
    const raw = await crypto.subtle.importKey('raw', txt.encode(phrase), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function seal(bytes, name) { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv: b64(iv), data: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: txt.encode(name) }, key, bytes))) }; }
  async function unseal(d, name) { try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(d.iv), additionalData: txt.encode(name) }, key, un64(d.data))); } catch (e) { throw new Error('BAD_PHRASE'); } }
  const sealO = (o, n) => seal(txt.encode(JSON.stringify(o)), n), unsealO = async (d, n) => JSON.parse(tdec.decode(await unseal(d, n)));
  const ref = (c, id) => sdk.doc(fs, 'planners', uid, c, id);

  /* envoi : relit la version en ligne et fusionne si elle a changé */
  async function push(k) {
    clearTimeout(timers[k]);
    if (!live || navigator.onLine === false) return settle();
    if (busy[k]) { timers[k] = setTimeout(() => push(k), 300); return; }
    if (eq(S[k], B[k])) return settle();
    busy[k] = 1; const mine = copy(S[k]), who = uid;
    try {
      const res = await sdk.runTransaction(fs, async t => {
        const s = await t.get(ref('s', k)), d = s.exists() ? s.data() : null; let out = mine;
        if (d && d.n !== N[k]) { const r = await unsealO(d, k); out = N[k] ? merge(B[k], mine, r) : merge({}, r, mine); } // première fois : la version en ligne l'emporte, les séances s'additionnent
        const n = (d ? d.n : 0) + 1; t.set(ref('s', k), { ...(await sealO(out, k)), n, at: new Date().toISOString() });
        return { out, n };
      });
      if (who !== uid) return;
      const changed = !eq(S[k], mine); B[k] = copy(res.out); N[k] = res.n;
      const next = changed ? merge(mine, S[k], res.out) : res.out, show = !eq(next, S[k]);
      S[k] = { ...copy(start[k]), ...copy(next) }; persist(); if (show) hooks.change(k);
      if (!eq(S[k], B[k])) timers[k] = setTimeout(() => push(k), 300);
    } catch (e) { fail(e); timers[k] = setTimeout(() => push(k), 8000); }
    finally { busy[k] = 0; if (held[k]) { const d = held[k]; held[k] = null; receive(k, d); } }
    settle();
  }
  async function receive(k, d) {
    if (busy[k]) { held[k] = d; return; }
    if (!(d.n > N[k])) return;
    busy[k] = 1;
    try {
      const r = await unsealO(d, k); const next = { ...copy(start[k]), ...copy(N[k] ? merge(B[k], S[k], r) : merge({}, r, S[k])) }, show = !eq(next, S[k]);
      B[k] = r; N[k] = d.n; S[k] = next; persist(); if (show) hooks.change(k);
    } catch (e) { fail(e); }
    finally { busy[k] = 0; if (held[k]) { const x = held[k]; held[k] = null; receive(k, x); } }
    if (!eq(S[k], B[k])) { clearTimeout(timers[k]); timers[k] = setTimeout(() => push(k), 300); }
    settle();
  }

  const NOLINK = 'Ce compte Google n’est pas encore associé. Dans le planner, connecte-toi avec e-mail et mot de passe, puis touche « Associer mon compte Google ».';
  const MSG = {
    'auth/invalid-credential': 'E-mail ou mot de passe incorrect.', 'auth/wrong-password': 'Mot de passe incorrect.', 'auth/user-not-found': 'Aucun compte avec cet e-mail.', 'auth/invalid-email': 'Adresse e-mail invalide.',
    'auth/too-many-requests': 'Trop de tentatives. Attends quelques minutes.', 'auth/network-request-failed': 'Pas de connexion internet.',
    'auth/popup-blocked': 'La fenêtre Google est bloquée. Autorise les fenêtres pour ce site, ou utilise e-mail et mot de passe.', 'auth/popup-closed-by-user': 'Connexion Google annulée.', 'auth/cancelled-popup-request': 'Connexion Google annulée.', 'auth/user-cancelled': 'Connexion Google annulée.',
    'auth/operation-not-supported-in-this-environment': 'La fenêtre Google ne s’ouvre pas ici. Utilise e-mail et mot de passe.',
    'auth/operation-not-allowed': 'La connexion Google n’est pas encore activée dans Firebase.', 'auth/unauthorized-domain': 'Ce site n’est pas encore autorisé dans Firebase.',
    'auth/credential-already-in-use': 'Ce compte Google est déjà associé à un autre compte.', 'auth/provider-already-linked': 'Un compte Google est déjà associé.', 'auth/user-mismatch': 'Ce n’est pas le compte Google associé. Choisis le bon.',
    'auth/admin-restricted-operation': NOLINK, NOLINK, CODE: 'Ce code a expiré. Crée-en un nouveau.', CODE2: 'Ce n’est pas le bon code. Il faut celui créé dans le planner ou le budget.', PHRASE: 'Écris d’abord ta phrase secrète.',
    'permission-denied': 'Firebase refuse l’accès : la règle « planners » n’est pas encore ajoutée.', 'unavailable': 'Firebase est injoignable. Nouvel essai automatique.',
    BAD_PHRASE: 'Phrase secrète incorrecte.', VIDE: 'Connecte d’abord ton planner à ce compte, puis reviens ici.', SDK: 'Impossible de charger Firebase. Vérifie la connexion internet.', NO_CRYPTO: 'Ouvre Sport depuis son adresse https.'
  };
  const explain = e => MSG[(e && (e.code || e.message)) || ''] || MSG[String((e && e.code) || '').replace('firestore/', '')] || 'Erreur de synchronisation : ' + ((e && e.message) || e);
  const fail = e => { const c = String((e && e.code) || ''); if (navigator.onLine === false || c.includes('unavailable')) say('offline'); else say('error', explain(e)); };

  async function sdkLoad() {
    if (sdk) return; if (!(window.crypto && crypto.subtle)) throw new Error('NO_CRYPTO');
    let m; try { m = await Promise.all(['app', 'auth', 'firestore'].map(x => import(SDK + 'firebase-' + x + '.js'))); } catch (e) { throw new Error('SDK'); }
    sdk = Object.assign({}, ...m); const app = sdk.initializeApp(CONFIG, 'planner'); auth = sdk.getAuth(app); fs = sdk.getFirestore(app);
  }
  function listen() {
    stops.forEach(f => f()); stops = []; live = true; settle();
    for (const k of keys) stops.push(sdk.onSnapshot(ref('s', k), s => { if (s.exists()) receive(k, s.data()); else { vu[k] = 1; if (!eq(S[k], B[k])) push(k); else settle(); } }, e => { fail(e); setTimeout(() => { if (live && key) listen(); }, 30000); }));
    dirty().forEach(k => touch(k));
  }
  const who = u => { uid = u.uid; status.email = u.email || ''; status.google = (u.providerData || []).some(p => p.providerId === 'google.com'); };
  const google = () => { const p = new sdk.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return p; };
  /* une seule porte d'entrée : signe() connecte le compte, la phrase secrète ouvre ensuite les données */
  async function enter(signe, phrase, connu) {
    if (!phrase) throw new Error(MSG.PHRASE);
    say('connect');
    try {
      await sdkLoad(); who((await signe()).user); key = await derive(phrase, uid);
      const r = ref('s', '_check'), s = await sdk.getDoc(r);
      if (s.exists()) await unseal(s.data(), '_check');
      else throw new Error(connu ? 'NOLINK' : 'VIDE');
      const old = await kget('kv', 'sportuid').catch(() => ''); if (old && old !== uid) for (const k of keys) { B[k] = copy(start[k]); N[k] = 0; }
      await kput('kv', 'key', key); await kput('kv', 'uid', uid); await kput('kv', 'sportuid', uid); try { localStorage.removeItem(OFF); } catch (e) { /* ignore */ } listen();
    } catch (e) { key = null; live = false; try { await sdk.signOut(auth); } catch (x) { /* déjà sorti */ } say('off'); throw new Error(explain(e)); }
  }
  const login = (email, pwd, phrase) => enter(() => sdk.signInWithEmailAndPassword(auth, email, pwd), phrase);
  const loginGoogle = phrase => enter(() => sdk.signInWithPopup(auth, google()), phrase, true);
  /* code de connexion (1 heure) : créé dans un navigateur connecté, collé dans une appli du Dock où la fenêtre Google marche mal */
  const loginCode = (code, phrase) => enter(async () => {
    const m = /^PB1\.([A-Za-z0-9+/=]+)$/.exec(String(code).trim()); if (!m) throw new Error('CODE2');
    let t; try { t = JSON.parse(atob(m[1])); } catch (e) { throw new Error('CODE2'); }
    try { return await sdk.signInWithCredential(auth, sdk.GoogleAuthProvider.credential(t[0] || null, t[1] || null)); } catch (e) { throw /network|restricted|not-allowed/.test(e.code || '') ? e : new Error('CODE'); }
  }, phrase, true);
  const prep = () => { if (navigator.onLine !== false) sdkLoad().catch(() => {}); }; // à l'avance : sinon Safari bloque la fenêtre Google
  async function resume() { // au démarrage : la clé reste sur l'appareil, sous une forme qui ne peut pas être relue
    let k0, u0; try { k0 = await kget('kv', 'key'); u0 = await kget('kv', 'uid'); } catch (e) { /* pas d'IndexedDB */ }
    let off = null; try { off = localStorage.getItem(OFF); } catch (e) { /* ignore */ }
    if (!k0 || off) { say('off'); return false; }
    say('connect');
    const go = async () => {
      try { await sdkLoad(); } catch (e) { say('offline'); setTimeout(go, 15000); return; }
      const stop = sdk.onAuthStateChanged(auth, u => { stop(); if (u && u.uid === u0) { who(u); key = k0; listen(); } else say('off', 'Reconnecte Sport dans Réglages, « Connexion ».'); });
    };
    go(); return true;
  }
  async function logout() { live = false; stops.forEach(f => f()); stops = []; Object.values(timers).forEach(clearTimeout); key = null; uid = ''; status.email = ''; status.google = false; 
    let p = null; try { localStorage.setItem(OFF, '1'); p = localStorage.getItem('planner-web-v1'); } catch (e) { /* ignore */ }
    if (!p) { await kdel('kv', 'key').catch(() => {}); try { await sdk.signOut(auth); } catch (e) { /* ignore */ } } // le planner est dans ce navigateur : on ne le déconnecte pas
    say('off'); }
  addEventListener('online', () => { if (live) { settle(); dirty().forEach(k => push(k)); } }); addEventListener('offline', settle);
  setInterval(() => { if (live && !document.hidden) { dirty().forEach(k => { if (!busy[k]) push(k); }); } }, 30000);

  const neuf = () => live && !N.sportd && !vu.sportd; // connecté, mais la version en ligne n'est pas encore lue
  const oublie = () => { clearTimeout(saveT); persist = () => {}; try { localStorage.removeItem(STORE); } catch (e) { /* ignore */ } };
  window.Lien = { load, touch, login, loginGoogle, loginCode, prep, logout, resume, status, neuf, oublie, on: h => { hooks = h; } };
})();
