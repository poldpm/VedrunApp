/* ============================================================
   LLEGIR DE FIREBASE — firebase.js
   ------------------------------------------------------------
   Fase 1 de la mudança (1/12/2026): la llista d'alumnes d'un grup i
   les seves observacions es llegeixen de Firestore en lloc de passar
   per l'Apps Script, que triga ~1,1 s només a despertar-se. Tota la
   resta, com sempre.

   ⚠ NEIX APAGAT. No fa absolutament res si l'app no té, al seu
   js/personal.js, `window.FIREBASE_ALUMNES = true` (alumnes) i/o
   `window.FIREBASE_OBS = true` (observacions). S'encén d'una en una,
   com el login.

   COM FUNCIONA
   · L'app ja té el carnet de Google de la mestra (login.js). Amb aquell
     mateix carnet s'entra a Firebase: la mestra no fa res de nou.
   · Quan l'app demana `getGrupAlumnes`, es llegeix el document
     `grups/<grup>` i es converteix EXACTAMENT a la forma que torna el
     servidor (veure `getGrupAlumnes` al Code.gs). Amb `getGrupObs`, el
     document `grups/<grup>/dades/obs`, que ja porta les observacions
     tal com les tornaria `_getGrupObsWith`. Ho vigila
     eines/comprova-firebase.js, que compara les sortides.
   · Si alguna cosa falla —no hi ha carnet, no hi ha xarxa, el grup no
     hi és, les regles diuen que no— es demana al servidor de sempre.
     La mestra no se n'adona.

   ⚠ EL FULL ENCARA MANA. Fins que l'app no escrigui a Firebase, qui
   omple Firestore és l'eina «Passa a Firebase» (migracio/eina-passa/)
   a partir del full «Grups», cada quart d'hora. Si l'app ESCRIU alguna
   cosa d'un grup (un alumne, una observació…), aquell grup es torna a
   llegir del servidor fins que Firestore porti una còpia feta DESPRÉS.
   Si no, la mestra escriuria una cosa i en recarregar veuria la vella.

   ESCRIURE OBSERVACIONS (v396, apagat: `window.FIREBASE_OBS_ESCRIU = true`)
   · `saveGrupObs` s'escriu PRIMER a Firestore (grups/<grup>/dades/obs), amb
     les mateixes comprovacions que el servidor (l'alumne és del grup; si
     algú hi ha escrit mentre l'editaves, no es trepitja; dues que hi
     afegeixen alhora se sumen). Dues mestres alhora: Firestore les posa en
     fila (es desa només si el document no ha canviat des que s'ha llegit;
     si ha canviat, es torna a llegir i a provar).
   · Tot seguit, en segon pla, s'envia al servidor de sempre amb el text
     final, per la cua de desats (`_desaAlFull`): el full «Grups» continua
     sent una CÒPIA de seguretat completa, i la còpia a la pestanya de notes
     de la mestra es continua fent. La mestra no ho espera.
   · Si Firestore falla, es desa pel servidor com sempre.

   ELS REGISTRES D'AULA (v397, apagat: `window.FIREBASE_REGISTRES = true`)
   · Són del full PERSONAL de la mestra: a Firestore, a
     `privat/<correu>/registres/<pestanya>`, i les regles només els deixen
     veure i tocar a ella.
   · `getRegistre` es llegeix d'allà, amb EXACTAMENT la forma del servidor.
   · DESAR NO CANVIA: la casella va al servidor per la cua de sempre. Quan
     el servidor contesta que l'ha desada —i a quina fila—, aquí es copia el
     mateix a Firestore. Firebase SEGUEIX el full, mai no se n'avança: no cal
     copiar cap regla del servidor per saber on va cada creu.
   · Columna nova o esborrada, alumnes reordenats, o qualsevol cosa que no
     es pugui copiar exacta: aquell registre torna al servidor, i amb la
     seva resposta es fa la còpia nova (v399, veure llegeixPersonal).
   · CADA APP ES COPIA SOLA LES SEVES DADES (v399): si una pestanya no és a
     Firebase, es llegeix del servidor i la resposta s'hi desa; si la còpia
     té més de 4 hores, se'n demana una de nova en segon pla. L'eina no ha
     de poder llegir el full personal de ningú.

   LES NOTES (v398, apagat: `window.FIREBASE_NOTES = true`)
   · `privat/<correu>/notes/<pestanya>`, amb el que tornaria `getNotes`.
   · Desar no canvia (cua → servidor). Quan el servidor diu quines ha desat,
     es col·loquen a Firestore a la fila de l'alumne, buscant-lo pel nom amb
     la MATEIXA regla que el servidor (`_normNom`, copiada aquí). Alumne no
     trobat, fila nova, activitat nova o esborrada, comentaris, categories,
     actitud, la Carpeta (que s'escampa a Mates i Català)…: aquella pestanya
     CADUCA (marca al document, per a tots els aparells) i es torna a llegir
     del servidor, que en fa la còpia nova.
   · Mig minut després de l'últim desat copiat, la pestanya es torna a
     demanar al servidor en segon pla i es deixa la seva resposta: el full
     mana, i qualsevol diferència s'arregla sola.

   ⚠ SEGURETAT. La seguretat no és aquí: són les regles de Firestore
   (migracio/firebase/firestore.rules). El carnet de Firebase es guarda
   NOMÉS a la memòria, mai al navegador: l'app comparteix adreça amb el
   web de l'escola i no hi ha de quedar res que un altre pugui agafar.
   ============================================================ */
(function () {
  const ID_API = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=';
  const FS_API = 'https://firestore.googleapis.com/v1';
  const CLAU_BRUT = 'fb_brut';

  // Les accions que ESCRIUEN al full «Grups» la llista d'alumnes…
  const ESCRIUEN_GRUPS = new Set(['saveGrupPersonal', 'saveGrupGenere', 'grupsSincronitza',
    'fitxesAplica', 'fitxesAraSiCal', 'fitxesPosaAlies', 'contactesAplica', 'setupGrups',
    'grupsAfegeixColumnes']);
  // …i les que hi escriuen observacions
  const ESCRIUEN_OBS = new Set(['saveGrupObs', 'obsArreglaGrups']);

  function cfg() { return window.FIREBASE_CONFIG || null; }
  function _base() { return !!cfg() && typeof loginToken === 'function'; }
  function encesa() { return _base() && (window.FIREBASE_ALUMNES === true || window.FIREBASE_OBS === true ||
                                          window.FIREBASE_PERSONAL === true); }
  function alumnesEncesos() { return _base() && window.FIREBASE_ALUMNES === true; }
  function obsEncesa() { return _base() && window.FIREBASE_OBS === true; }
  function obsEscriuEncesa() { return obsEncesa() && window.FIREBASE_OBS_ESCRIU === true; }
  function registresEncesos() { return _base() && window.FIREBASE_REGISTRES === true; }
  function notesEncesos() { return _base() && window.FIREBASE_NOTES === true; }
  function personalEnces() { return _base() && window.FIREBASE_PERSONAL === true; }

  /* EXACTAMENT el que fa el Code.gs: MATERIA_NOM, _materiaNomBase,
     _notesTabName, _normNom, MATERIES_AMB_CARPETA, _esCarpeta_. */
  const MATERIA_NOM = { general: 'General', matematiques: 'Matemàtiques', catala: 'Català',
    medi: 'Medi Natural', musica: 'Música', angles: 'Anglès', carpeta: 'Carpeta Viatgera',
    carpetaviatgera: 'Carpeta Viatgera' };
  const MATERIES_AMB_CARPETA = ['matematiques', 'catala'];
  function _materiaNomBase(m) {
    if (MATERIA_NOM[m]) return MATERIA_NOM[m];
    if (!m) return '';
    return m.charAt(0).toUpperCase() + m.slice(1);
  }
  function nomPestanyaNotes(materia, trimestre, grup) {
    const base = _materiaNomBase(materia);
    if (grup && grup.toString().trim()) return trimestre + 'T_' + base + '_' + grup.toString().trim();
    return trimestre + 'T_' + base;
  }
  function _normNom(s) {
    if (!s) return '';
    s = s.toString();
    s = s.replace(/\([^)]*\)/g, '');
    s = s.replace(/[*⭐⚠]/g, '');
    s = s.replace(/([a-zàèéíòóúçñ])([A-ZÀÈÉÍÒÓÚÇÑ])/g, '$1 $2');
    s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    s = s.toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
    return s;
  }
  function _esCarpeta(m) { return m === 'carpeta' || m === 'carpetaviatgera'; }
  function _correu() { return String((typeof loginQui === 'function' && loginQui()) || '').trim().toLowerCase(); }
  /* El nom de la pestanya de registre: EXACTAMENT `_nomFullRegistre` del Code.gs */
  function nomFullRegistre(grup) {
    let g = (grup || '').toString().trim();
    if (!g) return 'Registres d\'aula';
    g = g.replace(/[:\\\/\?\*\[\]]/g, '-');
    const nom = 'Registres ' + g;
    return nom.length > 99 ? nom.slice(0, 99) : nom;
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
    const r = await fetch(_url(cami), { headers: { Authorization: 'Bearer ' + token } });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('Firestore ha dit ' + r.status);
    const d = await r.json();
    return _descamps(d.fields);
  }

  /* El document amb la seva data de canvi, per poder escriure-hi «només si
     no ha canviat des que l'he llegit». null si no existeix. */
  async function fbDocRaw(cami) {
    const token = await fbToken();
    const r = await fetch(_url(cami), { headers: { Authorization: 'Bearer ' + token } });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('Firestore ha dit ' + r.status);
    const d = await r.json();
    return { dades: _descamps(d.fields), updateTime: d.updateTime };
  }
  function _url(cami) {
    return bases().fs + '/projects/' + encodeURIComponent(cfg().projectId) +
      '/databases/(default)/documents/' + cami.split('/').map(encodeURIComponent).join('/');
  }
  function _nom(cami) {
    return 'projects/' + cfg().projectId + '/databases/(default)/documents/' + cami;
  }
  /* Escriu uns camps d'un document, NOMÉS si no ha canviat des de `updateTime`
     (o, sense, només si encara no existeix). Torna false si algú hi ha escrit
     pel mig. `passat` el posa el servidor de Firestore (no el rellotge de
     l'ordinador), i les regles ho exigeixen. */
  const EXISTEIX = { existeix: true };     // «només si el document ja hi és»
  async function fbEscriuSiNoHaCanviat(cami, camps, updateTime) {
    const token = await fbToken();
    const fields = {};
    Object.keys(camps).forEach(k => { fields[k] = _valor(camps[k]); });
    const body = { writes: [{
      update: { name: _nom(cami), fields: fields },
      updateMask: { fieldPaths: Object.keys(camps) },
      updateTransforms: [{ fieldPath: 'passat', setToServerValue: 'REQUEST_TIME' }],
      currentDocument: updateTime === EXISTEIX ? { exists: true }
                     : updateTime ? { updateTime: updateTime } : { exists: false },
    }] };
    const url = bases().fs + '/projects/' + encodeURIComponent(cfg().projectId) + '/databases/(default)/documents:commit';
    const r = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
                                 body: JSON.stringify(body) });
    if (r.ok) return true;
    const d = await r.json().catch(() => ({}));
    const st = d && d.error && d.error.status;
    if (st === 'FAILED_PRECONDITION' || st === 'ABORTED' || st === 'NOT_FOUND' || st === 'ALREADY_EXISTS') return false;
    throw new Error('Firestore no ho ha desat: ' + (st || r.status));
  }
  function _valor(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (typeof v === 'boolean') return { booleanValue: v };
    return { stringValue: String(v) };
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
  /* Les claus: «5è A» (la llista d'alumnes) i «obs:5è A» (observacions).
     «*» i «obs:*» = tots els grups. */
  function marcaBrut(clau) {
    try {
      const b = _brut();
      b[clau || '*'] = Date.now();
      localStorage.setItem(CLAU_BRUT, JSON.stringify(b));
    } catch (e) {}
  }
  function esBrut(clau, passat) {
    const b = _brut();
    const tots = /^obs:/.test(clau) ? 'obs:*' : '*';
    const quan = Math.max(b[clau] || 0, b[tots] || 0);
    const copia = passat instanceof Date ? passat.getTime() : 0;
    /* `quan` és l'hora d'AQUEST aparell i `copia` la del servidor de Firebase.
       Si el rellotge de l'aparell va endarrerit, una còpia feta ABANS del
       canvi semblaria de després. Per això la còpia ha de ser clarament
       posterior (2 minuts): com a molt, s'espera una passada més de l'eina. */
    const marge = (typeof window.FIREBASE_MARGE_MS === 'number') ? window.FIREBASE_MARGE_MS : 120000;
    return quan > 0 && copia <= quan + marge;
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

  async function obsDeFirebase(grup) {
    const t0 = Date.now();
    const doc = await fbDoc('grups/' + grup + '/dades/obs');
    if (!doc) throw new Error('les observacions no són a Firebase');
    if (esBrut('obs:' + grup, doc.passat)) throw new Error('hi ha observacions escrites després de la darrera còpia');
    const obs = JSON.parse(doc.json || '{}');
    window.FIREBASE_DARRERA_OBS = { grup: grup, ms: Date.now() - t0, quan: new Date() };
    return { ok: true, obs: obs };
  }

  /* ---------- Desar una observació a Firestore ----------
     ⚠ Fa EXACTAMENT el que fa `saveGrupObs` del Code.gs (ho vigila
     eines/comprova-firebase.js, que fa córrer el de debò i compara). */
  const ERR_NO_ES_DEL_GRUP = g => 'Aquest alumne no surt a la llista de "' + g +
    '" del full de l\'escola, i una observació desada en un grup que no és el seu ' +
    'no la tornaria a trobar ningú. NO s\'ha desat. Torna a carregar el grup i, ' +
    'si continua, digues-ho en Pol.';

  async function obsDesaAFirebase(body) {
    const grup = String(body.grup || ''), uid = String(body.rowId == null ? '' : body.rowId).trim();
    const materia = body.materia;
    if (!grup || !uid || /^\d+$/.test(uid) || !materia) throw new Error('cas que fa el servidor (fila antiga o dades incompletes)');
    const qui = (typeof loginQui === 'function' && loginQui()) || '';
    for (let intent = 0; intent < 6; intent++) {
      const [o, g] = await Promise.all([fbDocRaw('grups/' + grup + '/dades/obs'), fbDocRaw('grups/' + grup)]);
      if (!g) throw new Error('el grup no és a Firebase');
      // Pendent de posar-se al dia (s'hi ha escrit pel servidor): pel servidor, i que l'eina ho refaci
      if (esBrut('obs:' + grup, o && o.dades && o.dades.passat)) throw new Error('les observacions estan pendents de la còpia nova');
      const alumnes = (g.dades && g.dades.alumnes) || {};
      if (Object.keys(alumnes).length && !alumnes[uid]) return { ok: false, error: ERR_NO_ES_DEL_GRUP(grup) };
      let obj = {};
      try { obj = JSON.parse((o && o.dades && o.dades.json) || '{}') || {}; } catch (e) { obj = {}; }
      const d = Object.assign({}, obj[uid] || {});
      let text = body.text, fusionat = false;
      const ara = String(d[materia] || '').trim();
      const afegit = body.afegit && String(body.afegit).trim();
      if (body.vist !== undefined && body.vist !== null && !afegit && ara !== String(body.vist).trim()) {
        return { ok: false, _conflicte: true, text: ara, error: 'Mentre ho editaves, algú altre hi ha escrit. No s\'ha desat.' };
      }
      if (body.base !== undefined && body.base !== null && afegit) {
        if (ara !== String(body.base).trim()) {
          text = ara ? (ara + ' · ' + afegit) : afegit;
          fusionat = true;
        }
      }
      if (text && String(text).trim()) d[materia] = String(text).trim();
      else delete d[materia];
      if (Object.keys(d).length) obj[uid] = d; else delete obj[uid];
      const json = JSON.stringify(obj);
      const ok = await fbEscriuSiNoHaCanviat('grups/' + grup + '/dades/obs',
        { nom: grup, json: json, quants: Object.keys(obj).length, qui: qui }, o && o.updateTime);
      if (!ok) continue;                       // algú hi ha escrit pel mig: torna-ho a llegir
      const final = d[materia] || '';
      // La còpia al full, en segon pla i per la cua (sobreviu a tancar l'app)
      try {
        if (typeof _desaAlFull === 'function') {
          _desaAlFull({ action: 'saveGrupObs', grup: grup, rowId: uid, materia: materia, text: final,
                        nomAlumne: body.nomAlumne, _nomesFull: true }, { callat: true });
        }
      } catch (e) {}
      return { ok: true, fusionat: fusionat, text: final };
    }
    throw new Error('massa escriptures alhora');
  }

  /* El que l'app fa servir per no trepitjar el que s'acaba d'escriure
     (js/app.js: _escriptObs, _escriptEnMarxa, _escriptTs): amb el camí de
     Firebase s'ha de mantenir igual, perquè ja no passa per appsScriptPost. */
  async function _ambComptadorsObs(fn) {
    let eo = null;
    try { eo = (typeof _escriptObs !== 'undefined') ? _escriptObs : null; } catch (e) {}
    try { _escriptEnMarxa++; _escriptTs = Date.now(); } catch (e) {}
    if (eo) { eo.enMarxa++; eo.ts = Date.now(); }
    try { return await fn(); }
    finally {
      try { _escriptEnMarxa--; _escriptTs = Date.now(); } catch (e) {}
      if (eo) { eo.enMarxa--; eo.ts = Date.now(); }
    }
  }

  /* ---------- Els registres d'aula ---------- */
  /* Copia a Firestore les caselles que el servidor ACABA DE DESAR, a la
     fila que ell diu. Si alguna cosa no quadra, el registre queda «brut» i
     es tornarà a llegir del servidor. */
  async function registreSegueixElServidor(body, r) {
    const tab = nomFullRegistre(body.grup);
    const correu = _correu();
    if (!correu) throw new Error('no sé qui és la mestra');
    const cami = 'privat/' + correu + '/registres/' + tab;
    const bons = ((r && r.resultats) || []).filter(x => x && x.ok && x.fila && body.canvis && body.canvis[x.i]);
    if (!bons.length) return;
    for (let intent = 0; intent < 6; intent++) {
      const d = await fbDocRaw(cami);
      if (!d) throw new Error('aquest registre encara no és a Firebase');
      /* Si ja estava pendent de posar-se al dia (una columna nova…), no s'hi
         copia res: escriure-hi faria creure que torna a estar al dia, i li
         faltaria allò. Es queda caducat fins que es torni a llegir del
         servidor i se'n faci la còpia nova. */
      if (caducat('reg:' + tab, d.dades)) throw new Error('el registre està pendent de la còpia nova');
      const obj = JSON.parse((d.dades && d.dades.json) || '{}');
      const items = obj.items || [], data = obj.data || {}, rowNoms = obj.rowNoms || [];
      for (const x of bons) {
        const c = body.canvis[x.i];
        const id = String(parseInt(c.itemId, 10));
        const it = items.filter(t => String(t.id) === id).pop();
        const pos = x.fila - 2;
        if (!it || !data[id] || pos < 0 || pos >= rowNoms.length) throw new Error('no sé on va la casella (columna o fila nova)');
        data[id][pos] = it.tipus === 'checkbox' ? (c.value === true) : (c.value ? String(c.value) : '');
      }
      const ok = await fbEscriuSiNoHaCanviat(cami, { nom: tab, json: JSON.stringify(obj), qui: correu }, d.updateTime);
      if (ok) return;
    }
    throw new Error('massa escriptures alhora');
  }

  /* ---------- Les notes ---------- */
  /* Col·loca a Firestore les notes que el servidor ACABA DE DESAR, a la fila
     de l'alumne, buscat pel nom com fa ell. Si alguna no es pot col·locar
     amb seguretat, error → la pestanya queda bruta. */
  async function notesSegueixenElServidor(body, r) {
    const tab = nomPestanyaNotes(body.materia, body.trimestre, body.grup);
    const correu = _correu();
    if (!correu) throw new Error('no sé qui és la mestra');
    const cami = 'privat/' + correu + '/notes/' + tab;
    const bons = ((r && r.resultats) || []).filter(x => x && x.ok && body.canvis && body.canvis[x.i]);
    if (!bons.length) return;
    for (let intent = 0; intent < 6; intent++) {
      const d = await fbDocRaw(cami);
      if (!d) throw new Error('aquestes notes encara no són a Firebase');
      if (caducat('not:' + tab, d.dades)) throw new Error('les notes estan pendents de la còpia nova');
      const obj = JSON.parse((d.dades && d.dades.json) || '{}');
      if (obj._filesSenars) throw new Error('pestanya amb noms a files on el servidor els trobaria i jo no');
      const items = obj.items || [], valors = obj.valors || {}, ne = obj.noEntregats || {}, rowNoms = obj.rowNoms || [];
      const filesDe = {};
      rowNoms.forEach((n, pos) => { const k = _normNom(n); if (!k) return; (filesDe[k] = filesDe[k] || []).push(pos); });
      for (const x of bons) {
        const c = body.canvis[x.i];
        const id = String(parseInt(c.itemId, 10));
        if (!items.some(t => String(t.id) === id) || !valors[id]) throw new Error('activitat que Firebase no té');
        const k = c.nom ? _normNom(c.nom) : '';
        let oc = parseInt(c.oc, 10); if (isNaN(oc) || oc < 0) oc = 0;
        if (!k || !filesDe[k] || filesDe[k][oc] === undefined) throw new Error('alumne que no sé on és: ' + (c.nom || '(sense nom)'));
        const pos = filesDe[k][oc];
        const eraNE = !!(ne[id] && ne[id][pos]);
        if (c.ne === true) {
          valors[id][pos] = 0; (ne[id] = ne[id] || {})[pos] = true;
        } else {
          const p = c.punts;
          if (c.ne !== false && eraNE && (p === 0 || p === '' || p === null || p === undefined)) continue;  // com el servidor
          let val = (p === '' || p === null || p === undefined) ? '' : parseFloat(p);
          if (val !== '' && isNaN(val)) val = '';
          valors[id][pos] = val;
          if (ne[id]) { delete ne[id][pos]; if (!Object.keys(ne[id]).length) delete ne[id]; }
        }
      }
      obj.valors = valors; obj.noEntregats = ne;
      const ok = await fbEscriuSiNoHaCanviat(cami, { nom: tab, json: JSON.stringify(obj), qui: correu }, d.updateTime);
      if (ok) return;
    }
    throw new Error('massa escriptures alhora');
  }
  // Les accions de notes que canvien la forma de la pestanya: tornar al servidor
  const NOTES_ESTRUCTURA = new Set(['addNotaItem', 'deleteNotaItem', 'saveNotaCats', 'saveNotaComentari',
    'updateActitudBatch', 'updateActitud', 'updateNota', 'setNoEntregat']);

  /* ---------- El full personal (notes, registres): quan val la còpia ----------
     Per a les dades que l'eina copia cada quart d'hora (alumnes,
     observacions) es comparen hores. Aquí NO: cada app es fa les seves
     còpies, i la còpia val o no val amb una marca explícita.

     · `caducat: true` AL DOCUMENT de Firestore: el veuen TOTS els aparells
       de la mestra. Es posa quan passa una cosa que no se sap copiar (una
       activitat nova, la Carpeta, un alumne que no es troba…).
     · I una marca en AQUEST aparell (`fb_caducat`), per si el senyal a
       Firestore encara no ha arribat o no hi ha xarxa: `marques[clau]` és
       quan s'ha marcat, `sembres[clau]` quan s'ha demanat al servidor la
       darrera còpia bona. Caducat = marcat després de la darrera sembra.
       Tot amb el rellotge d'aquest aparell: no es compara amb cap altre.

     Una còpia nova NOMÉS es desa si mentre es demanava al servidor no hi
     havia cap desat d'aquella pestanya viatjant (`_enVol`, `_darrerPost`):
     si n'hi havia, la resposta pot ser d'abans del desat i es llença. */
  const CLAU_CADUCAT = 'fb_caducat';
  const _enVol = {}, _darrerPost = {};
  function _estat() {
    try { const e = JSON.parse(localStorage.getItem(CLAU_CADUCAT) || '{}') || {}; e.m = e.m || {}; e.s = e.s || {}; return e; }
    catch (x) { return { m: {}, s: {} }; }
  }
  function _desaEstat(e) { try { localStorage.setItem(CLAU_CADUCAT, JSON.stringify(e)); } catch (x) {} }
  function _estrella(clau) { return clau.slice(0, 4) + '*'; }        // «reg:*», «not:*»
  function _marcaLocal(clau) {
    const e = _estat();
    e.m[clau] = Math.max(Date.now(), (e.m[clau] || 0) + 1);
    _desaEstat(e);
  }
  function _caducatLocal(clau) {
    const e = _estat();
    return Math.max(e.m[clau] || 0, e.m[_estrella(clau)] || 0) > (e.s[clau] || 0);
  }
  function caducat(clau, dades) { return !!(dades && dades.caducat === true) || _caducatLocal(clau); }
  // «not:» → notes, «reg:» → registres, «res:» → respostes (el paquet A)
  function _colDe(clau) { return clau.indexOf('not:') === 0 ? 'notes' : clau.indexOf('res:') === 0 ? 'respostes' : 'registres'; }
  function _camiDe(clau) {
    const correu = _correu();
    if (!correu || clau.slice(4) === '*') return '';
    return 'privat/' + correu + '/' + _colDe(clau) + '/' + clau.slice(4);
  }
  /* Marca una pestanya com a caducada: aquí, i a Firestore per als altres
     aparells (si el document hi és; si no, no cal). */
  function caduca(clau) {
    _marcaLocal(clau);
    const cami = _camiDe(clau);
    if (!cami || cami.split('/').length !== 4 || /\/\//.test(cami)) return;
    fbEscriuSiNoHaCanviat(cami, { caducat: true, qui: _correu() }, EXISTEIX).catch(() => {});
  }
  /* Totes les d'una mena («reg:*»): es llisten i es marquen una per una. */
  async function caducaTots(estrella) {
    _marcaLocal(estrella);
    try {
      const correu = _correu(); if (!correu) return;
      const col = _colDe(estrella);
      const token = await fbToken();
      let pagina = '';
      for (let volta = 0; volta < 10; volta++) {
        const r = await fetch(_url('privat/' + correu + '/' + col) + '?pageSize=300&mask.fieldPaths=nom&mask.fieldPaths=caducat' +
                              (pagina ? '&pageToken=' + encodeURIComponent(pagina) : ''),
                              { headers: { Authorization: 'Bearer ' + token } });
        if (!r.ok) return;
        const d = await r.json();
        await Promise.all((d.documents || []).map(doc => {
          // Ja ho està: no cal tornar-hi a escriure (les còpies velles s'hi queden per sempre)
          if (doc.fields && doc.fields.caducat && doc.fields.caducat.booleanValue === true) return null;
          // `name` ve tal com és (sense codificar): l'últim tros és la pestanya
          return fbEscriuSiNoHaCanviat('privat/' + correu + '/' + col + '/' + doc.name.split('/').pop(),
                                       { caducat: true, qui: correu }, EXISTEIX).catch(() => {});
        }));
        pagina = d.nextPageToken || '';
        if (!pagina) break;
      }
    } catch (e) {}
  }
  function _viatja(claus, n) {
    claus.forEach(c => { _enVol[c] = Math.max(0, (_enVol[c] || 0) + n); if (n < 0) _darrerPost[c] = Date.now(); });
  }
  function _esPotSembrar(clau, t0) {
    const st = _estrella(clau);
    return !(_enVol[clau] > 0) && !(_enVol[st] > 0) &&
           !((_darrerPost[clau] || 0) >= t0) && !((_darrerPost[st] || 0) >= t0);
  }

  /* Desa a Firestore el que ha contestat el servidor (demanat a `t0`), si es
     pot donar per bo. `updateTimeAbans`: el document tal com era abans de
     demanar-ho; si ha canviat pel mig, no es trepitja. */
  async function sembra(cami, tab, clau, r, updateTimeAbans, t0) {
    if (!r || r.ok !== true) return false;
    if (!_esPotSembrar(clau, t0)) return false;
    const obj = Object.assign({}, r); delete obj.ok;
    const json = JSON.stringify(obj);
    if (json.length > 900000) return false;
    const ok = await fbEscriuSiNoHaCanviat(cami, { nom: tab, json: json, qui: _correu(), caducat: false }, updateTimeAbans || null);
    if (ok) { const e = _estat(); e.s[clau] = Math.max(e.s[clau] || 0, t0); _desaEstat(e); }
    return ok;
  }

  /* Llegir una pestanya del full personal.
     · Si la còpia de Firebase val: d'allà. I si té més de REFRESC_MS, se'n
       demana una de nova al servidor en segon pla (per si algú ha tocat el
       full a mà).
     · Si no hi és o ha caducat: al servidor com sempre, i amb la seva
       resposta es fa la còpia. Així cada app es copia sola les seves dades:
       l'eina no ha de poder llegir el full de ningú. */
  const REFRESC_MS = 4 * 60 * 60 * 1000;
  const _refrescant = new Set();

  async function _refresca(cami, tab, clau, demanaServidorDeFons) {
    if (_refrescant.has(cami)) return;
    _refrescant.add(cami);
    try {
      const raw = await fbDocRaw(cami);
      const t0 = Date.now();
      const rs = await demanaServidorDeFons();
      await sembra(cami, tab, clau, rs, raw ? raw.updateTime : null, t0);
    } catch (e) {} finally { _refrescant.delete(cami); }
  }

  async function llegeixPersonal(col, tab, clau, demanaServidor, demanaServidorDeFons) {
    const correu = _correu();
    if (!correu || !tab || tab.indexOf('/') !== -1) return demanaServidor();
    const cami = 'privat/' + correu + '/' + col + '/' + tab;
    let raw;
    try { raw = await fbDocRaw(cami); }
    catch (e) { try { console.info('[Firebase] ' + col + ': ' + e.message + ' — al servidor'); } catch (x) {} return demanaServidor(); }
    const d = raw && raw.dades;
    if (d && !caducat(clau, d)) {
      const r = Object.assign({ ok: true }, JSON.parse(d.json || '{}'));
      delete r._filesSenars;               // marca antiga de l'eina, no és del servidor
      const passat = d.passat instanceof Date ? d.passat.getTime() : 0;
      if (Date.now() - passat > REFRESC_MS) _refresca(cami, tab, clau, demanaServidorDeFons);
      return r;
    }
    const t0 = Date.now();
    const r = await demanaServidor();
    sembra(cami, tab, clau, r, raw ? raw.updateTime : null, t0).catch(() => {});
    return r;
  }

  /* DESPRÉS DE COPIAR UN DESAT, ES COMPROVA. Les notes es col·loquen a
     Firestore amb la mateixa regla de noms que el servidor, però qui mana és
     el full: uns segons després de l'últim desat es torna a demanar la
     pestanya al servidor, en segon pla, i es deixa la seva resposta. Si mai
     les dues regles no coincidissin, s'arregla sol en mig minut. */
  const _verifiques = {};
  function programaVerifica(col, tab, clau, demanaServidorDeFons) {
    const correu = _correu(); if (!correu) return;
    const cami = 'privat/' + correu + '/' + col + '/' + tab;
    const ms = (typeof window.FIREBASE_VERIFICA_MS === 'number') ? window.FIREBASE_VERIFICA_MS : 30000;
    if (ms < 0) return;
    clearTimeout(_verifiques[cami]);
    _verifiques[cami] = setTimeout(() => {
      delete _verifiques[cami];
      if (_enVol[clau] > 0) { programaVerifica(col, tab, clau, demanaServidorDeFons); return; }
      _refresca(cami, tab, clau, demanaServidorDeFons);
    }, ms);
  }

  /* ---------- PAQUET A: la resta del full personal (v401) ----------
     Tot el que la mestra es desa al SEU full (perfil, planning, tasques,
     calendari, assoliments, actitud, rúbriques, seients, post-its, horari,
     llibreta, comentaris, entrevistes, ajustos, fitxes…) i, sobretot,
     l'ARRENCADA (`bootstrap`), que ho porta tot d'una vegada i és el que fa
     esperar la mestra cada cop que obre l'app.

     ⚠ NEIX APAGAT: `window.FIREBASE_PERSONAL = true` al js/personal.js.

     COM: exactament com les notes, però sense copiar res a mà. Quan l'app
     llegeix una d'aquestes coses del servidor, la resposta es desa tal qual a
     `privat/<correu>/respostes/<acció~paràmetres>`, i el cop següent es
     contesta d'allà. Firebase NO sap com és cap d'aquestes dades: no n'hi ha
     cap regla copiada del servidor que es pugui desquadrar.

     QUAN DEIXA DE VALER: la mestra desa QUALSEVOL COSA (des de qualsevol
     aparell) → totes les respostes queden caducades (marca `caducat` a cada
     document, que veuen tots els aparells, i una marca en aquest), abans
     d'enviar-ho i un altre cop quan el servidor ha contestat: si un altre
     aparell n'havia desat una còpia pel mig, d'abans del desat, també cau.
     Després es tornen a llegir del servidor i se'n fa la còpia nova. O sigui:
     Firebase mai no s'avança al full, només l'accelera.

     L'ARRENCADA, a més:
     · Només la PRIMERA de cada vegada que s'obre l'app surt de Firebase. Uns
       segons després, l'app la torna a demanar al servidor en segon pla (el
       seu refresc de sempre), que la confirma i en desa la còpia nova. Les
       reserves de reunions de les famílies, o el que algú hagi tocat a mà al
       full, arriben així.
     · Els alumnes i les observacions del grup de tutoria no són del full
       personal: es posen els de Firebase (grups/…), que l'eina i les altres
       mestres mantenen al dia. Si no es poden posar, tota l'arrencada va al
       servidor. */
  const RESPOSTES = new Set(['bootstrap', 'loadAppData', 'loadPlanning', 'loadTasques', 'loadCalendari',
    'loadCalendariCats', 'loadAssimObjectius', 'loadAssimValors', 'loadActitud', 'loadActitudAspectes',
    'loadComentEstil', 'loadRubrica', 'loadSeients', 'loadPostits', 'loadHorari', 'loadLlibreta',
    'loadComentaris', 'loadEntrevistes', 'loadProfile', 'loadAjustosPropis', 'getPersonal', 'getAllPersonal',
    'getAlumnes']);
  /* Les úniques que NO escriuen res al full de la mestra (veure
     `_POST_NOMES_LLEGEIX` a js/app.js). Totes les altres caduquen les
     respostes: val més llegir del servidor un cop de més que no pas un de menys. */
  const NO_TOCA_RESPOSTES = new Set(['gemini', 'claude', 'fitxesDubtes', 'reunionsPreview']);

  /* De quina app és (el servidor al qual parla): una mestra amb dues apps té
     dos fulls personals, i les respostes de l'un no són les de l'altre. */
  function _app() {
    try {
      const u = (typeof config !== 'undefined' && config && config.scriptUrl) || '';
      const m = String(u).match(/\/s\/([^/]+)\//);
      return m ? m[1].slice(-12) : '';
    } catch (e) { return ''; }
  }
  function idResposta(params) {
    const p = {};
    Object.keys(params || {}).filter(k => k !== 'action' && k.charAt(0) !== '_').sort()
      .forEach(k => { p[k] = params[k]; });
    const app = _app();
    if (app) p['@'] = app;
    return String(params.action) + (Object.keys(p).length ? '~' + encodeURIComponent(JSON.stringify(p)) : '');
  }

  /* Caducar-les totes a Firestore. Si ja s'hi està, es torna a fer quan
     acabi (una tirallonga de desats no fa una tirallonga de voltes). */
  let _cadEnMarxa = null, _cadAltra = false;
  function caducaRespostes() {
    _marcaLocal('res:*');
    if (_cadEnMarxa) { _cadAltra = true; return _cadEnMarxa; }
    _cadEnMarxa = caducaTots('res:*').finally(() => {
      _cadEnMarxa = null;
      if (_cadAltra) { _cadAltra = false; caducaRespostes(); }
    });
    return _cadEnMarxa;
  }

  // Els alumnes i les observacions del grup de tutoria, els de Firebase
  async function _grupDeTutoriaAlDia(r) {
    if (!r.tutorGrup) return;
    if (!r.grupAlumnesOk) throw new Error('la còpia no porta el grup de tutoria');
    if (!alumnesEncesos() || !obsEncesa()) throw new Error('sense els alumnes i les observacions a Firebase');
    const [ga, go] = await Promise.all([grupDeFirebase(String(r.tutorGrup)), obsDeFirebase(String(r.tutorGrup))]);
    r.grupAlumnes = ga.alumnes || [];
    r.grupObs = go.obs || {};
  }

  let _primeraArrencada = true;
  async function arrencada(params, alServidor) {
    const primera = _primeraArrencada;
    _primeraArrencada = false;
    const correu = _correu();
    const tab = idResposta(params), clau = 'res:' + tab;
    if (!correu) return alServidor();
    const cami = 'privat/' + correu + '/respostes/' + tab;
    let raw = null;
    try {
      /* Si Firebase no contesta de seguida, l'arrencada no l'espera: al servidor */
      const max = (typeof window.FIREBASE_ESPERA_MS === 'number') ? window.FIREBASE_ESPERA_MS : 3000;
      let rellotge;
      try {
        raw = await Promise.race([fbDocRaw(cami),
          new Promise((_, no) => { rellotge = setTimeout(() => no(new Error('Firebase triga massa')), max); })]);
      } finally { clearTimeout(rellotge); }
    }
    catch (e) { try { console.info('[Firebase] arrencada: ' + e.message + ' — al servidor'); } catch (x) {} return alServidor(); }
    const d = raw && raw.dades;
    if (primera && d && !caducat(clau, d)) {
      try {
        const t0 = Date.now();
        const r = Object.assign({ ok: true }, JSON.parse(d.json || '{}'));
        await _grupDeTutoriaAlDia(r);
        window.FIREBASE_DARRERA_ARRENCADA = { ms: Date.now() - t0, mida: (d.json || '').length, quan: new Date() };
        // Que el servidor ho confirmi, en segon pla, d'aquí a uns segons
        const ms = (typeof window.FIREBASE_CONFIRMA_MS === 'number') ? window.FIREBASE_CONFIRMA_MS : 4000;
        if (ms >= 0) setTimeout(() => {
          try { if (typeof window._backgroundRefresh === 'function') window._backgroundRefresh(); } catch (e) {}
        }, ms);
        return r;
      } catch (e) { try { console.info('[Firebase] arrencada: ' + e.message + ' — al servidor'); } catch (x) {} }
    }
    const t0 = Date.now();
    const r = await alServidor();
    sembra(cami, tab, clau, r, raw ? raw.updateTime : null, t0)
      .then(ok => { if (!ok && r && r.ok) { try { console.info('[Firebase] arrencada: no se n\'ha desat la còpia (' + JSON.stringify(r).length + ' caràcters)'); } catch (x) {} } })
      .catch(() => {});
    return r;
  }

  /* ---------- Enganxar-se a l'app ---------- */
  function enganxa() {
    if (typeof window.appsScriptGet !== 'function' || window.appsScriptGet.__firebase) return;
    const origGet = window.appsScriptGet;
    const nouGet = async function (params) {
      if (alumnesEncesos() && params && params.action === 'getGrupAlumnes' && params.grup) {
        try { return await grupDeFirebase(String(params.grup)); }
        catch (e) { try { console.info('[Firebase] ' + params.grup + ': ' + e.message + ' — es demana al servidor'); } catch (x) {} }
      }
      const self = this, args = arguments;
      const alServidor = () => origGet.apply(self, args);
      const alServidorDeFons = () => origGet.apply(self, [Object.assign({}, params, { _fons: true })].concat([].slice.call(args, 1)));
      if (personalEnces() && params && RESPOSTES.has(params.action)) {
        if (params.action === 'bootstrap') return arrencada(params, alServidor);
        const tab = idResposta(params);
        return llegeixPersonal('respostes', tab, 'res:' + tab, alServidor, alServidorDeFons);
      }
      if (notesEncesos() && params && params.action === 'getNotes' && params.materia && params.trimestre) {
        const tab = nomPestanyaNotes(params.materia, params.trimestre, params.grup);
        return llegeixPersonal('notes', tab, 'not:' + tab, alServidor, alServidorDeFons);
      }
      if (registresEncesos() && params && params.action === 'getRegistre') {
        const tab = nomFullRegistre(params.grup);
        return llegeixPersonal('registres', tab, 'reg:' + tab, alServidor, alServidorDeFons);
      }
      if (obsEncesa() && params && params.action === 'getGrupObs' && params.grup) {
        try { return await obsDeFirebase(String(params.grup)); }
        catch (e) { try { console.info('[Firebase] obs ' + params.grup + ': ' + e.message + ' — es demana al servidor'); } catch (x) {} }
      }
      return origGet.apply(this, arguments);
    };
    nouGet.__firebase = true;
    window.appsScriptGet = nouGet;

    if (typeof window.appsScriptPost === 'function' && !window.appsScriptPost.__firebase) {
      const origPost = window.appsScriptPost;
      const postBase = async function (body) {
        if (obsEscriuEncesa() && body && body.action === 'saveGrupObs' && !body._nomesFull) {
          try { return await _ambComptadorsObs(() => obsDesaAFirebase(body)); }
          catch (e) { try { console.info('[Firebase] desar observació: ' + e.message + ' — pel servidor'); } catch (x) {} }
        }
        if (body && body._nomesFull) {
          // La còpia al full d'una observació que ja és a Firestore: no la
          // tornis bruta (Firestore ja és més nou que el full).
          const b = Object.assign({}, body); delete b._nomesFull;
          return origPost.apply(this, [b].concat([].slice.call(arguments, 1)));
        }
        /* El full personal: notes i registres */
        if (body && (notesEncesos() || registresEncesos())) {
          const self = this, args = arguments;
          const fons = p => () => origGet.call(window, Object.assign({ _fons: true }, p));
          let claus = null, copia = null;
          if (notesEncesos() && body.materia !== undefined &&
              (NOTES_ESTRUCTURA.has(body.action) || (body.action === 'desaCaselles' && body.tipus === 'notes'))) {
            const tab = nomPestanyaNotes(body.materia, body.trimestre, body.grup);
            claus = ['not:' + tab];
            // La Carpeta s'escampa a Mates i Català del mateix trimestre i grup
            if (_esCarpeta(body.materia)) MATERIES_AMB_CARPETA.forEach(m => claus.push('not:' + nomPestanyaNotes(m, body.trimestre, body.grup)));
            if (body.action === 'desaCaselles' && !_esCarpeta(body.materia)) {
              copia = { fn: notesSegueixenElServidor, col: 'notes', tab: tab,
                        fons: fons({ action: 'getNotes', materia: body.materia, trimestre: body.trimestre, grup: body.grup }) };
            }
          } else if (registresEncesos() && body.action === 'desaCaselles' && body.tipus === 'registre') {
            const tab = nomFullRegistre(body.grup);
            claus = ['reg:' + tab];
            copia = { fn: registreSegueixElServidor, col: 'registres', tab: tab, fons: fons({ action: 'getRegistre', grup: body.grup }) };
          } else if (registresEncesos() && (body.action === 'addRegistreItem' || body.action === 'deleteRegistreItem')) {
            claus = ['reg:' + nomFullRegistre(body.grup)];
          } else if (registresEncesos() && (body.action === 'updateRegistreCell' || body.action === 'syncAlumnesARegistre')) {
            claus = ['reg:*'];
          }
          if (claus) {
            const marcaTot = () => claus.forEach(c => (c.slice(4) === '*' ? caducaTots(c) : caduca(c)));
            if (!copia) marcaTot();                 // no se sap copiar: caducat ja, abans d'enviar
            _viatja(claus, +1);
            try {
              const r = await origPost.apply(self, args);
              if (copia) {
                try {
                  if (r && r.ok) {
                    await copia.fn(body, r);
                    try { programaVerifica(copia.col, copia.tab, claus[0], copia.fons); } catch (e) {}
                  } else marcaTot();
                } catch (e) {
                  marcaTot();
                  try { console.info('[Firebase] ' + copia.col + ': ' + e.message + ' — es llegirà del servidor'); } catch (x) {}
                }
              }
              return r;
            } finally { _viatja(claus, -1); }
          }
        }
        if (body && ESCRIUEN_GRUPS.has(body.action)) marcaBrut(body.grup || '*');
        if (body && ESCRIUEN_OBS.has(body.action)) marcaBrut('obs:' + (body.grup || '*'));
        return origPost.apply(this, arguments);
      };
      /* Paquet A: tot el que s'escriu caduca les respostes desades, abans
         d'enviar-ho i quan el servidor ha contestat (veure més amunt). */
      const nouPost = async function (body) {
        const toca = personalEnces() && body && body.action && !NO_TOCA_RESPOSTES.has(body.action);
        if (!toca) return postBase.apply(this, arguments);
        caducaRespostes();
        _viatja(['res:*'], +1);
        try { return await postBase.apply(this, arguments); }
        finally { _viatja(['res:*'], -1); caducaRespostes(); }
      };
      nouPost.__firebase = true;
      window.appsScriptPost = nouPost;
    }
  }

  window.VedrunaFirebase = { encesa, fbToken, fbDoc, fbDocRaw, alumnesComServidor, grupDeFirebase, obsDeFirebase,
                             obsDesaAFirebase, registreSegueixElServidor, nomFullRegistre,
                             notesSegueixenElServidor, nomPestanyaNotes, _normNom, llegeixPersonal,
                             caduca, caducat, idResposta, caducaRespostes,
                             marcaBrut, esBrut, enganxa };
  enganxa();

  /* Entrar a Firebase en segon pla tot just obrir l'app. Provat a l'app
     d'en Pol l'1/12/2026: entrant en el moment de demanar els alumnes, la
     primera llista trigava ~1 s; entrant abans, 0,01 s + 0,10 s de llegir. */
  if (encesa()) setTimeout(() => { fbToken().catch(() => {}); }, 2500);
})();
