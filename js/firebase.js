/* ============================================================
   LLEGIR DE FIREBASE — firebase.js
   ------------------------------------------------------------
   Fase 1 de la mudança (1/12/2026): la llista d'alumnes d'un grup
   es llegeix de Firestore en lloc de passar per l'Apps Script, que
   triga ~1,1 s només a despertar-se. Tota la resta, com sempre.

   ⚠ NEIX APAGAT. No fa absolutament res si l'app no té
   `window.FIREBASE_ALUMNES = true` (al seu js/personal.js). S'encén
   d'una en una, com el login.

   COM FUNCIONA
   · L'app ja té el carnet de Google de la mestra (login.js). Amb aquell
     mateix carnet s'entra a Firebase: la mestra no fa res de nou.
   · Quan l'app demana `getGrupAlumnes`, es llegeix el document
     `grups/<grup>` i es converteix EXACTAMENT a la forma que torna el
     servidor (veure `getGrupAlumnes` al Code.gs). Ho vigila
     eines/comprova-firebase.js, que compara les dues sortides.
   · Si alguna cosa falla —no hi ha carnet, no hi ha xarxa, el grup no
     hi és, les regles diuen que no— es demana al servidor de sempre.
     La mestra no se n'adona.

   ⚠ EL FULL ENCARA MANA. Fins que l'app no escrigui a Firebase, qui
   omple Firestore és l'eina «Passa a Firebase» (migracio/eina-passa/)
   a partir del full «Grups». Si l'app ESCRIU alguna cosa dels alumnes
   (gènere, dades personals, sincronitzacions…), aquell grup es torna a
   llegir del servidor fins que Firestore porti una còpia feta DESPRÉS.
   Si no, la mestra canviaria una cosa i en recarregar veuria la vella.

   ⚠ SEGURETAT. La seguretat no és aquí: són les regles de Firestore
   (migracio/firebase/firestore.rules). El carnet de Firebase es guarda
   NOMÉS a la memòria, mai al navegador: l'app comparteix adreça amb el
   web de l'escola i no hi ha de quedar res que un altre pugui agafar.
   ============================================================ */
(function () {
  const ID_API = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=';
  const FS_API = 'https://firestore.googleapis.com/v1';
  const CLAU_BRUT = 'fb_brut';

  // Les accions que ESCRIUEN al full «Grups» la llista d'alumnes
  const ESCRIUEN_GRUPS = new Set(['saveGrupPersonal', 'saveGrupGenere', 'grupsSincronitza',
    'fitxesAplica', 'fitxesAraSiCal', 'fitxesPosaAlies', 'contactesAplica', 'setupGrups',
    'grupsAfegeixColumnes']);

  function cfg() { return window.FIREBASE_CONFIG || null; }
  function encesa() {
    return window.FIREBASE_ALUMNES === true && !!cfg() && typeof loginToken === 'function';
  }
  // Per a les proves: el simulador de Firebase en lloc del de debò
  function bases() {
    const e = window.FIREBASE_EMULADOR;
    if (e && e.auth && e.firestore) {
      return { id: e.auth + '/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=', fs: e.firestore + '/v1' };
    }
    return { id: ID_API, fs: FS_API };
  }

  /* ---------- Entrar a Firebase amb el carnet de Google ---------- */
  let _tok = '', _tokExp = 0, _tokDe = '';
  async function fbToken() {
    const jwt = loginToken();
    if (!jwt) throw new Error('sense carnet de Google');
    if (_tok && _tokDe === jwt && Date.now() < _tokExp - 60000) return _tok;
    const r = await fetch(bases().id + encodeURIComponent(cfg().apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        postBody: 'id_token=' + encodeURIComponent(jwt) + '&providerId=google.com',
        requestUri: location.origin,
        returnSecureToken: true,
      }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.idToken) throw new Error('Firebase no ha deixat entrar: ' + ((d.error && d.error.message) || r.status));
    _tok = d.idToken;
    _tokExp = Date.now() + Number(d.expiresIn || 3600) * 1000;
    _tokDe = jwt;
    return _tok;
  }

  /* ---------- Llegir un document ---------- */
  function _desvalor(f) {
    if (!f) return undefined;
    if ('nullValue' in f) return null;
    if ('stringValue' in f) return f.stringValue;
    if ('booleanValue' in f) return f.booleanValue;
    if ('integerValue' in f) return Number(f.integerValue);
    if ('doubleValue' in f) return f.doubleValue;
    if ('timestampValue' in f) return new Date(f.timestampValue);
    if ('arrayValue' in f) return (f.arrayValue.values || []).map(_desvalor);
    if ('mapValue' in f) return _descamps(f.mapValue.fields);
    return undefined;
  }
  function _descamps(fields) {
    const o = {};
    Object.keys(fields || {}).forEach(k => { o[k] = _desvalor(fields[k]); });
    return o;
  }

  async function fbDoc(cami) {
    const token = await fbToken();
    const url = bases().fs + '/projects/' + encodeURIComponent(cfg().projectId) +
      '/databases/(default)/documents/' + cami.split('/').map(encodeURIComponent).join('/');
    const r = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('Firestore ha dit ' + r.status);
    const d = await r.json();
    return _descamps(d.fields);
  }

  /* ---------- El document del grup → el que tornaria el servidor ----------
     ⚠ Ha de ser IDÈNTIC a `getGrupAlumnes` del Code.gs. Si un dia allà
     canvia un camp, aquí també (ho detecta eines/comprova-firebase.js). */
  function _dataNaix(dn) {
    if (dn instanceof Date && !isNaN(dn.getTime())) {
      return dn.getFullYear() + '-' + ('0' + (dn.getMonth() + 1)).slice(-2) + '-' + ('0' + dn.getDate()).slice(-2);
    }
    return dn ? String(dn) : '';
  }
  function alumnesComServidor(doc, grup) {
    const ordre = doc.ordre || [], tots = doc.alumnes || {};
    const perFila = {};
    ordre.forEach(uid => { const a = tots[uid]; if (a && a.fila) perFila[String(a.fila)] = uid; });
    const alumnes = [];
    let idx = 0;
    ordre.forEach(uid => {
      const a = tots[uid];
      if (!a) return;
      const nom = String(a.nom || '').trim(), cognom = String(a.cognom || '').trim();
      if (!nom && !cognom) return;
      const g = String(a.genere || '').trim().toLowerCase().charAt(0);
      let seient = null;
      try {
        seient = a.condicionsSeient ? JSON.parse(a.condicionsSeient) : null;
        if (seient && seient.noAmb && seient.noAmb.length) {
          seient.noAmb = seient.noAmb.map(x => (/^\d+$/.test(String(x)) && perFila[String(x)]) ? perFila[String(x)] : x);
        }
      } catch (e) { seient = null; }
      alumnes.push({
        id: idx,
        rowId: String(a.id || uid).trim() || a.fila,
        fila: a.fila,
        uid: String(a.id || uid).trim(),
        nom: (nom + ' ' + cognom).trim(),
        nomPila: nom,
        cognom: cognom,
        dataNaix: _dataNaix(a.dataNaixement),
        genere: g === 'f' ? 'f' : 'm',
        tutor1: a.tutor1 || '', correu1: a.correu1 || '',
        tutor2: a.tutor2 || '', correu2: a.correu2 || '',
        telefons: a.telefons || '',
        obs: a.observacioImportant || '',
        pi: a.pi || '', am: a.am || '', especific: a.aspectesEspecifics || '', eap: a.informeEap || '',
        trastorns: a.trastorns || '', acollida: a.aulaAcollida || '',
        drets: a.dretsImatge || '', emvic: a.emvic || '',
        seient: seient,
      });
      idx++;
    });
    return { ok: true, alumnes: alumnes, grup: grup, existeix: true };
  }

  /* ---------- Quins grups s'han d'anar a buscar al servidor ---------- */
  function _brut() {
    try { return JSON.parse(localStorage.getItem(CLAU_BRUT) || '{}') || {}; } catch (e) { return {}; }
  }
  function marcaBrut(grup) {
    try {
      const b = _brut();
      b[grup || '*'] = Date.now();
      localStorage.setItem(CLAU_BRUT, JSON.stringify(b));
    } catch (e) {}
  }
  function esBrut(grup, passat) {
    const b = _brut();
    const quan = Math.max(b[grup] || 0, b['*'] || 0);
    const copia = passat instanceof Date ? passat.getTime() : 0;
    return quan > 0 && copia <= quan;
  }

  async function grupDeFirebase(grup) {
    const t0 = Date.now();
    const doc = await fbDoc('grups/' + grup);
    if (!doc) throw new Error('el grup no és a Firebase');
    if (doc.senseCodi) throw new Error('al full hi ha alumnes sense codi que a Firebase no hi són');
    if (esBrut(grup, doc.passat)) throw new Error('el grup ha canviat després de la darrera còpia');
    const r = alumnesComServidor(doc, grup);
    window.FIREBASE_DARRERA = { grup: grup, ms: Date.now() - t0, quan: new Date() };
    return r;
  }

  /* ---------- Enganxar-se a l'app ---------- */
  function enganxa() {
    if (typeof window.appsScriptGet !== 'function' || window.appsScriptGet.__firebase) return;
    const origGet = window.appsScriptGet;
    const nouGet = async function (params) {
      if (encesa() && params && params.action === 'getGrupAlumnes' && params.grup) {
        try { return await grupDeFirebase(String(params.grup)); }
        catch (e) { try { console.info('[Firebase] ' + params.grup + ': ' + e.message + ' — es demana al servidor'); } catch (x) {} }
      }
      return origGet.apply(this, arguments);
    };
    nouGet.__firebase = true;
    window.appsScriptGet = nouGet;

    if (typeof window.appsScriptPost === 'function' && !window.appsScriptPost.__firebase) {
      const origPost = window.appsScriptPost;
      const nouPost = async function (body) {
        if (body && ESCRIUEN_GRUPS.has(body.action)) marcaBrut(body.grup || '*');
        return origPost.apply(this, arguments);
      };
      nouPost.__firebase = true;
      window.appsScriptPost = nouPost;
    }
  }

  window.VedrunaFirebase = { encesa, fbToken, fbDoc, alumnesComServidor, grupDeFirebase, marcaBrut, esBrut, enganxa };
  enganxa();
})();
