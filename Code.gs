/* ============================================================
   Vedruna Escorial Vic — Code.gs  (versió optimitzada)
   PRINCIPI: mínimes crides a Sheets. Llegir/escriure per rangs.
   ============================================================ */

/* ============================================================
   CONFIGURACIÓ / CREDENCIALS
   ------------------------------------------------------------
   Les credencials (IDs de fulls, clau de Gemini, token) NO s'escriuen
   aquí al codi. Es guarden a les PROPIETATS DEL SCRIPT, un magatzem
   privat dins del teu Apps Script. Així:
     · No apareixen mai al codi (ni al que es puja a GitHub).
     · Quan actualitzis el codi, es mantenen intactes: no les has de
       tornar a posar mai més.

   COM POSAR-LES (només un cop, a l'Apps Script):
     1. Obre el projecte d'Apps Script.
     2. Executa la funció  configuraCredencials  un sol cop (posant-hi
        els valors), o ves a  Configuració del projecte (engranatge) →
        Propietats del script → i afegeix aquestes claus:
          GRUPS_ID     → ID del full de grups
          DESDOB_ID    → ID del full de desdoblaments
          GEMINI_KEY   → clau de Gemini
          APP_TOKEN    → token secret (el mateix que a js/app.js)
     3. Ja està. No ho has de tornar a tocar.
   ============================================================ */

// Llegeix una propietat del script (credencial guardada de forma privada)
function _prop(clau) {
  try { return PropertiesService.getScriptProperties().getProperty(clau) || ''; }
  catch(e) { return ''; }
}

/* ============================================================
   EL PANY DE LES EINES DE MANTENIMENT
   ------------------------------------------------------------
   Trobat a l'auditoria del 6/9/2026, i és el forat més gros que hi havia.

   La pàgina que reserven les famílies (`?r=…`) la serveix HtmlService des
   d'AQUEST mateix projecte. Google, a qualsevol pàgina servida així, hi
   posa `google.script.run`, que deixa cridar **qualsevol funció global del
   projecte** des del navegador de qui té la pàgina oberta — i aquella
   pàgina no demana token a posta, perquè qui reserva no en té.

   O sigui que, obrint la consola del navegador a l'enllaç que reben les
   famílies, es podia escriure `google.script.run.buidaLesDades()` i deixar
   el full de la mestra en blanc, o `configuraTot({APP_TOKEN:'…'})` i
   quedar-se les claus de tot.

   Les funcions que porten `ss` de primer argument ja estaven protegides
   sense voler: `google.script.run` només sap enviar text i números, no un
   Spreadsheet, i els arriba `null`. Les que quedaven despenjades són les
   que no demanen res: n'hi havia 30.

   AIXÒ HO TANCA AIXÍ: qui crida des de la pàgina pública és un visitant
   anònim, i llavors `Session.getActiveUser().getEmail()` és buit. Quan ho
   executa la mestra des de l'editor —o un disparador seu— l'usuari actiu i
   l'efectiu són ella mateixa. Si no es pot dir del cert que sigui ella, no
   es fa.

   ⚠ AIXÒ NO ÉS LA CURA DE FONS, i convé saber-ho: `google.script.run`
   segueix existint a la pàgina mentre la serveixi aquest projecte. La cura
   de debò és que la pàgina de les famílies no surti d'aquí (que sigui una
   pàgina estàtica que parli amb el `doPost`, com fa l'app). Això canvia
   l'enllaç que ja tenen les famílies i s'ha de decidir a part.
   ============================================================ */
/* ⚠ NOMÉS ATURA EL QUE POT DEMOSTRAR QUE VE DE FORA, i això és a posta.

   Hi ha tres casos, i el del mig és l'únic que s'atura:

   · la mestra (editor o disparador seu): l'usuari actiu i l'efectiu són ella
     → passa;
   · un visitant de la pàgina pública: l'actiu és BUIT i l'efectiu és ella,
     perquè el desplegament corre com qui el va publicar → S'ATURA;
   · no se sap (falta el permís `userinfo.email` al manifest, o és un entorn
     que no en té): tots dos buits → passa.

   El tercer cas passa a posta. Si aturés el que no pot identificar, un
   manifest endarrerit —que és cosa que passa aquí, el `appsscript.json` no
   viatja amb el `Code.gs`— deixaria una mestra sense cap de les seves eines
   i amb un missatge que no li diria què fer. Val més tapar el forat allà on
   se sap del cert que hi és, que trencar-li la casa per si de cas.

   El `appsscript.json` d'aquest projecte JA porta `userinfo.email`, o sigui
   que a una instal·lació al dia el pany sí que hi és. */
/* Una cadena per encastar DINS d'un <script> d'una pàgina. `JSON.stringify`
   sol no n'hi ha prou: no escapa `</script>`, i el navegador tanca el bloc
   allà mateix encara que sigui enmig d'un text entre cometes. */
function _jsSegur_(s) {
  var b = String.fromCharCode(92);   // la barra invertida, sense haver-la d'escapar
  return JSON.stringify(String(s == null ? '' : s))
    .split('<').join(b + 'u003c')
    .split('>').join(b + 'u003e')
    .split('&').join(b + 'u0026');
}

function _nomesJo_(quina) {
  var actiu = '', efectiu = '';
  try { actiu   = String(Session.getActiveUser().getEmail()    || '').trim(); } catch (e) {}
  try { efectiu = String(Session.getEffectiveUser().getEmail() || '').trim(); } catch (e) {}
  if (!actiu && efectiu) {
    throw new Error(
      '"' + (quina || 'Aquesta eina') + '" només es pot executar des de l\'editor ' +
      'd\'Apps Script, amb el teu compte. No s\'ha fet res.');
  }
  if (actiu && efectiu && actiu.toLowerCase() !== efectiu.toLowerCase()) {
    throw new Error(
      '"' + (quina || 'Aquesta eina') + '" només la pot executar qui és propietari ' +
      'd\'aquest projecte. No s\'ha fet res.');
  }
  return true;
}

// FUNCIÓ D'AJUDA: executa-la UN COP per desar totes les credencials de cop.
// Posa els teus valors aquí, executa-la des de l'editor d'Apps Script, i
// després pots ESBORRAR els valors d'aquí (queden desats a les propietats).


/* ============================================================
   NOTES COMPARTIDES AMB EL TUTOR
   ------------------------------------------------------------
   Cada mestra té el seu full, i les notes que hi entra són
   seves. Però un tutor ha de poder veure com va el seu alumne
   a TOTES les assignatures, també a les que li fa un altre.

   COM ES FA (sense canviar l'arquitectura):
   cada mestra PUBLICA un resum de les seves notes al full
   "Grups" COMPARTIT, pel mateix camí que ja fan servir les
   observacions i la fitxa. El tutor el llegeix d'allà.

   ⚠ NOMÉS SI ELLA HO VOL. Hi ha una casella a les notes de cada
   assignatura ("Compartir amb el tutor"). Ve DESMARCADA:
     · desmarcada → NO es publica cap nota. El tutor només veu
       que aquella assignatura existeix i que no estan compartides.
     · marcada    → es publica la nota final de cada trimestre.
   Si la desmarca, les notes ja publicades s'esborren del full
   compartit: no es queden allà "per si de cas".

   Es publica NOMÉS la nota final de cada trimestre, mai el
   detall dels exàmens: el tutor ha de poder veure com va
   l'alumne, no revisar la feina d'una companya.

   Els alumnes es lliguen PEL NOM entre el full de la mestra i el
   full compartit, i es desen amb el rowId del compartit, que és
   l'identificador que tothom comparteix.
   ============================================================ */


/* Normalitza un nom per casar-lo entre fulls diferents. Ha de fer EL MATEIX
   que _normNomSimple del frontend: si no, els alumnes no es lligarien.
   Els rangs es construeixen amb codis perquè cap editor no els espatlli. */
var _RE_ACCENTS = new RegExp('[' + String.fromCharCode(0x300) + '-' + String.fromCharCode(0x36f) + ']', 'g');
function _normNomComp_(s) {
  return (s || '').toString()
    .normalize('NFD').replace(_RE_ACCENTS, '')
    .toLowerCase()
    .split(/[ \t\r\n]+/).join(' ')
    .trim();
}

var NOTESCOMP_PREFIX = 'notescomp_';

function _notesCompClau_(grup, matKey) {
  return NOTESCOMP_PREFIX + grup + '|' + matKey;
}

/* La preferència d'ella, al SEU full (no al compartit) */
function _compartirClau_(grup, matKey) { return 'compartir_' + grup + '|' + matKey; }

function loadCompartirNotes(ss, grup, matKey) {
  if (!grup || !matKey) return { ok: true, compartir: false };
  var v = sheetGetJSON(ss, '_AppData', _compartirClau_(grup, matKey));
  return { ok: true, compartir: v === 'si' };
}

/* Marca o desmarca, i publica o esborra en conseqüència. */
function saveCompartirNotes(ss, grup, matKey, nomAssig, nomMestra, compartir) {
  if (!grup || !matKey) return { ok: false, error: 'Falta el grup o l\'assignatura' };
  sheetSetJSON(ss, '_AppData', _compartirClau_(grup, matKey), compartir ? 'si' : 'no');
  return publicaNotesResum(ss, grup, matKey, nomAssig, nomMestra);
}

/* Les notes finals d'UNA assignatura, per trimestre, del full d'ella.
   Torna { rowNoms: [...], notes: {1:{pos:nota}, 2:…, 3:…} } */
function _notesUnaAssig_(ss, grup, nomBase) {
  var out = { rowNoms: null, trims: {} };
  [1, 2, 3].forEach(function (t) {
    var nom = _notesTabName(t, nomBase, grup);
    var sh = ss.getSheetByName(nom);
    if (!sh) { sh = ss.getSheetByName(_notesTabName(t, nomBase, '')); }  // llegat sense grup
    if (!sh) return;
    var r = _resumOneSheet(sh);
    if (!r) return;
    out.trims[t] = r;
    if (!out.rowNoms && r.rowNoms) out.rowNoms = r.rowNoms;
  });
  return out;
}

/* PUBLICAR (o esborrar) el resum al full compartit. */
function publicaNotesResum(ss, grup, matKey, nomAssig, nomMestra) {
  if (!grup || !matKey) return { ok: false, error: 'Falta el grup o l\'assignatura' };
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };

  var clau = _notesCompClau_(grup, matKey);
  var ara = Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm');

  /* ⚠ JA NO HI HA PERMÍS: ES PUBLICA SEMPRE (7/11/2026).

     Abans hi havia una casella per assignatura («Compartir amb el tutor/a»)
     que venia desmarcada, i mentre no es marqués aquí no s'escrivia ni una
     nota: el tutor veia «Notes no compartides».

     La direcció ho ha decidit al revés: el tutor i la direcció han de poder
     veure la nota final de cada trimestre de TOTES les assignatures d'un
     alumne, sense dependre de si la mestra ho ha activat. Per tant aquesta
     funció publica sempre.

     ⚠ EL QUE NO CANVIA: es publica NOMÉS LA NOTA FINAL de cada trimestre,
     mai el detall dels exàmens ni els comentaris. El tutor ha de poder
     veure com va l'alumne, no revisar la feina d'una companya. Si algun dia
     es vol publicar més, és una altra decisió i s'ha de tornar a parlar.

     La preferència antiga (`compartir_<grup>|<matKey>`) es queda escrita al
     full de cada mestra però ja no la mira ningú: esborrar-la no aportava
     res i, si algun dia es torna enrere, hi és. */

  /* Es calculen les notes finals i es lliguen pel nom amb els alumnes del
     full compartit, per desar-les amb el seu rowId. */
  /* ⚠ EL NOM DE LA PESTANYA, NO L'ETIQUETA DEL MENÚ.

     Trobat a l'auditoria del 6/9/2026: aquí es feia servir `nomAssig`, que és
     el que es veu a la pantalla («Música»), i per tant es buscava la pestanya
     `1T_Música_2n C`. La pestanya de debò es diu `1T_Musica__2nc_2n C`, que
     surt de la CLAU (`matKey`) passada per `_materiaNomBase`, igual que fa
     `getNotes`. Com que no la trobava, publicava el resum buit i deia
     «Compartides amb el tutor/a ✓»: el tutor ho veia tot amb guions, com si
     encara no hi hagués notes. */
  var nomBase = _materiaNomBase(matKey) || String(nomAssig || matKey);
  var dades = _notesUnaAssig_(ss, grup, nomBase);
  /* I si amb la clau no hi ha res, es prova amb l'etiqueta: hi ha mestres amb
     pestanyes antigues fetes amb el nom que es veia a la pantalla. */
  if (!dades || !dades.trims || !Object.keys(dades.trims).length) {
    var altre = String(nomAssig || '');
    if (altre && altre !== nomBase) dades = _notesUnaAssig_(ss, grup, altre);
  }

  // El llistat del grup és al full COMPARTIT (gss), no al d'ella: és d'allà
  // que surten els rowId que tothom comparteix.
  var roster = getGrupAlumnes(gss, grup);
  var perNom = {}, repetits = {};
  if (roster && roster.ok && roster.alumnes) {
    roster.alumnes.forEach(function (a) {
      var k = _normNomComp_(a.nom);
      // Dos alumnes del mateix grup amb el MATEIX nom: no es pot saber de
      // qui és la nota. Es marca com a ambigu i no se n'assigna cap.
      // Posar-la a un dels dos seria una nota a l'expedient del nen
      // equivocat, i això no es pot fer mai.
      if (perNom[k] !== undefined) { repetits[k] = true; }
      else { perNom[k] = a.rowId; }
    });
  }

  var alumnes = {}, sensePar = 0, ambigus = 0;
  if (dades.rowNoms) {
    dades.rowNoms.forEach(function (nomAl, pos) {
      if (!nomAl) return;
      var k = _normNomComp_(nomAl);
      if (repetits[k]) { ambigus++; return; }            // dos alumnes igual: no s'endevina
      var rowId = perNom[k];
      if (rowId === undefined) { sensePar++; return; }   // no és al full compartit
      var fila = {};
      [1, 2, 3].forEach(function (t) {
        var d = dades.trims[t];
        fila[t] = (d && d.notes && d.notes[pos] !== undefined) ? d.notes[pos] : null;
      });
      alumnes[String(rowId)] = fila;
    });
  }

  /* ⚠ EL NOM, EL DE LA PANTALLA, NO EL DE LA PESTANYA.

     Aquí hi havia `nomBase`, que surt de la clau de l'assignatura i porta el
     grup enganxat: al tutor, a «Altres assignatures», hi sortia
     «Musica__5ea» com a nom d'assignatura. I només quan ESTAVA compartida:
     quan no ho estava, la mateixa funció hi desava el nom net, o sigui que el
     rètol canviava segons si es compartia o no. */
  sheetSetJSON(gss, '_AppData', clau, JSON.stringify({
    nom: String(nomAssig || nomBase), mestra: String(nomMestra || ''),
    compartit: true, actualitzat: ara, alumnes: alumnes
  }));
  return { ok: true, compartit: true, alumnes: Object.keys(alumnes).length,
           sensePar: sensePar, ambigus: ambigus };
}

/* Qui fa servir aquesta app, és el tutor/a d'aquest grup?
   Ho decideix el seu perfil, que és al SEU full. */
function _esTutorDe_(ss, grup) {
  try {
    var v = sheetGetJSON(ss, '_AppData', 'profile');
    if (!v) return false;
    var p = JSON.parse(v);
    if (!p || !p.tutorCurs || !p.tutorLinia) return false;   // especialista
    return (p.tutorCurs + ' ' + p.tutorLinia) === String(grup);
  } catch (e) { return false; }
}

/* ============================================================
   QUI FA SERVIR AQUESTA APP, ÉS DE DIRECCIÓ?
   ------------------------------------------------------------
   En Pol, 23/10/2026: «fes que direcció també ho vegi». La
   directora, obrint la fitxa d'un nen de 5è A, només hi veia les
   assignatures que ella fa.

   ⚠ NO ES POT PREGUNTAR AL NAVEGADOR. L'app sap el seu rol
   (`js/rol.js`), però si la pregunta es fes allà, qualsevol còpia
   de l'app podria dir que és de direcció i llegir les notes de
   les companyes. I justament el que protegeix aquestes notes és
   que cada mestra decideix si les comparteix. Per això es decideix
   aquí, com ja es feia amb el tutor.

   Ho sabem de dues maneres, cap de les dues passa pel navegador:

     · `Session.getEffectiveUser()` és el compte de QUI ÉS l'app
       (el projecte és seu), i es compara amb la llista de la
       BIBLIOTECA: una propietat `DIRECCIO_CORREUS` amb els
       correus de direcció, separats per comes. Una, per a totes
       les apps alhora, com el `LOGIN_DOMINI`.
     · O, si es prefereix app per app, la propietat `ROL` del seu
       projecte amb el valor `direccio`.

   Sense cap de les dues, això torna fals i tot queda com abans:
   direcció no veu res de les altres mestres. És el que toca, que
   el per defecte sigui el que no ensenya res.
   ============================================================ */
function _esDireccio_() {
  try {
    if ((_prop('ROL') || '').toString().trim().toLowerCase() === 'direccio') return true;
    var llista = (_propBiblioteca('DIRECCIO_CORREUS') || '').toLowerCase()
      .split(/[,;\s]+/)
      .filter(function (x) { return x.indexOf('@') !== -1; });
    if (!llista.length) return false;
    var amo = _loginAmo();
    return !!amo && llista.indexOf(amo) !== -1;
  } catch (e) { return false; }
}

/* LLEGIR-LES (EL TUTOR DEL GRUP I DIRECCIÓ). Torna una entrada per
   assignatura publicada d'aquell grup, amb les notes si estan compartides.

   ⚠ Veure les notes de les altres mestres és un privilegi del TUTOR del grup
   i de DIRECCIÓ. Una especialista no ha de poder veure les notes de les
   assignatures que no fa ella, ni demanant-ho directament. Al frontend ja no
   té per on demanar-ho (obre les fitxes per un camí a part que només carrega
   les seves assignatures), però la decisió es pren AQUÍ, que és l'únic lloc
   on no depèn de com estigui feta la pantalla. */
function getNotesCompartides(ss, grup) {
  if (!grup) return { ok: true, assignatures: [] };
  if (!_esTutorDe_(ss, grup) && !_esDireccio_()) {
    return { ok: true, assignatures: [], noEsTutor: true };
  }
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var tot = sheetGetAll(gss, '_AppData') || {};
  var pref = NOTESCOMP_PREFIX + grup + '|';
  var out = [];
  Object.keys(tot).forEach(function (k) {
    if (k.indexOf(pref) !== 0) return;
    var matKey = k.slice(pref.length);
    var v = null;
    try { v = JSON.parse(tot[k]); } catch (e) { return; }
    if (!v) return;
    out.push({
      /* El nom, net del sufix del grup: el que ja hi hagi publicat d'abans
         el porta enganxat («Musica__5ea») i no s'ha de tornar a publicar res
         per veure-ho bé. */
      key: matKey, nom: String(v.nom || matKey).split('__')[0] || matKey,
      mestra: v.mestra || '',
      compartit: !!v.compartit, actualitzat: v.actualitzat || '',
      // Les claus desades poden ser files (com sempre) o codis (ja migrat):
      // es tradueixen a la que el navegador espera ara.
      alumnes: v.compartit ? _reclau_(gss, grup, v.alumnes || {}) : null
    });
  });
  out.sort(function (a, b) { return String(a.nom).localeCompare(String(b.nom)); });
  return { ok: true, assignatures: out };
}


/* ============================================================
   ENTREVISTES AMB LES FAMÍLIES
   ------------------------------------------------------------
   Els tutors han de quedar com a mínim un cop amb cada família,
   i amb alguns casos van fent entrevistes de seguiment. Això no
   és el registre oficial (aquest va en una altra app): és per
   poder marcar-ho i veure d'un cop d'ull a qui li'n falta.

   ⚠ QUÈ ES COMPARTEIX I QUÈ NO — és la decisió important:

     · Al SEU full (privat):  cada entrevista amb la data, l'hora
       i el que hagi apuntat de com ha anat.
     · Al full COMPARTIT:     NOMÉS quantes n'ha fet i quan va ser
       l'última. Cap nota, mai.

   Així direcció pot portar el control de qui n'ha fet i qui no,
   sense llegir el que un tutor ha escrit d'una família. El que
   s'apunta d'una entrevista amb uns pares no ha de sortir del
   full de qui la va fer.
   ============================================================ */

function _entrClauDet_(grup) { return 'entrevistes_' + grup; }
function _entrClauPub_(grup) { return 'entrevistes_pub_' + grup; }

/* Totes les entrevistes del grup, del SEU full.
   { rowId: [ {id, data, hora, nota}, … ] } */
function _entrLlegeix_(ss, grup) {
  var r = _jsonDeCela_(ss, '_AppData', _entrClauDet_(grup));
  var d = (r.hi && r.dades) ? r.dades : {};
  var gss = getGrupsSpreadsheet(ss);
  return gss ? _reclau_(gss, grup, d) : d;
}
/* La mateixa lectura, però PETA si el que hi ha desat no es pot llegir.
   La fan servir les desades: val més un error a la pantalla que esborrar
   les entrevistes d'un grup sencer sense que ningú se n'assabenti. */
function _entrLlegeixSegur_(ss, grup) {
  var r = _capMalament_(_jsonDeCela_(ss, '_AppData', _entrClauDet_(grup)),
                        'les entrevistes de ' + grup);
  var d = (r.hi && r.dades) ? r.dades : {};
  /* ⚠ DEIA «LA MATEIXA LECTURA» I NO HO ERA: AQUÍ FALTAVA EL `_reclau_`.

     Trobat al QA de l'11/9/2026. `saveEntrevista` fa servir aquesta versió i
     hi escriu amb la clau nova (el codi de l'alumne). Si aquell grup encara
     tenia entrevistes indexades pel número de fila, el farcell es quedava
     amb LES DUES claus per al mateix nen; a la lectura següent `_reclau_`
     les col·lapsava i les velles desapareixien de la pantalla.

     Tradueix igual que `_entrLlegeix_`: així les dues lectures parteixen
     sempre del mateix i no hi ha manera de forquillar-les. */
  var gss = getGrupsSpreadsheet(ss);
  return gss ? _reclau_(gss, grup, d) : d;
}

function loadEntrevistes(ss, grup) {
  if (!grup) return { ok: true, entrevistes: {} };
  return { ok: true, entrevistes: _entrLlegeix_(ss, grup) };
}

/* El resum que SÍ que va al compartit: quantes i quan l'última.
   Es torna a calcular sencer cada vegada, així no pot quedar
   descompassat del detall. */
function _entrPublica_(ss, grup, detall) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return false;   // sense full compartit: el detall ja s'ha desat igual
  var pub = {};
  Object.keys(detall).forEach(function (rowId) {
    var l = detall[rowId] || [];
    if (!l.length) return;
    var ultima = '', dates = [];
    l.forEach(function (e) {
      var quan = String(e.data || '') + (e.hora ? ' ' + e.hora : '');
      if (quan > ultima) ultima = quan;
      if (e.data) dates.push(String(e.data));
    });
    dates.sort();
    /* Les DATES sí que hi van (direcció les necessita per portar el control);
       la NOTA de com ha anat, mai. Una data no diu res d'una família; el que
       el tutor hi hagi escrit, sí. */
    pub[rowId] = { quantes: l.length, ultima: ultima, dates: dates };
  });
  sheetSetJSON(gss, '_AppData', _entrClauPub_(grup), JSON.stringify({
    grup: grup,
    actualitzat: Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm'),
    alumnes: pub
  }));
  return true;
}

/* ---------- PREPARAR, FER I RESUMIR L'ENTREVISTA (eina opcional, v404) ----------

   En Pol, 3/12/2026: preparar-se què vol dir a la família, apuntar el que es
   parla i s'acorda mentre dura l'entrevista, i que en surti el resum per
   «entrar l'entrevista» a ClickEdu. L'eina és a js/preparaentrevistes.js.

   ⚠ ON VA EL TEXT, I PER QUÈ NO A LA LLISTA DE SEMPRE.

   Totes les entrevistes d'un grup viuen en UNA cel·la (`entrevistes_<grup>`),
   i una cel·la no passa de MAX_CELA (45.000 caràcters). Amb el guió, el que
   s'ha parlat i el resum de cada entrevista, una classe de 25 en passaria de
   llarg a mig curs, i a partir d'aquell dia NO es desaria cap entrevista del
   grup. Per això el text de cada entrevista va a la SEVA cel·la
   (`entrevistaDet_<grup>#<id>`), i a la llista hi van només quatre coses
   petites: el motiu, si té text a part (`det`) i el dia que es va entrar a
   ClickEdu. Cada entrevista té tot el límit per a ella sola.

   La clau és l'identificador de l'entrevista, no el de l'alumne: el de
   l'alumne pot canviar (`_reclau_`, `_migraClaus_`) i el de l'entrevista no.

   ⚠ ELS CAMPS NOUS ES CONSERVEN. El quadre d'entrevista de sempre envia
   {id, data, hora, nota} i prou. Abans `nova` es feia de zero amb aquests
   quatre: si s'editava des d'allà una entrevista preparada amb l'eina, se
   n'anaven el motiu, el «ja és a ClickEdu» i la marca que té text a part.
   Ara es parteix de l'entrevista que ja hi havia i només es canvia el que
   arriba. */
function _entrClauCont_(grup, id) { return 'entrevistaDet_' + grup + '#' + id; }
function _entrIdBo_(id) { return /^[A-Za-z0-9_-]{1,60}$/.test(String(id || '')); }

function _entrNetText_(v, max) { return String(v === null || v === undefined ? '' : v).slice(0, max); }
/* Només el que l'eina fa servir, amb la forma que espera. El que arriba del
   navegador no es desa tal qual. */
function _entrNetCont_(c) {
  c = (c && typeof c === 'object') ? c : {};
  var llista = function (l) { return Array.isArray(l) ? l.slice(0, 200) : []; };
  var ple = function (s) { return String(s).trim() !== ''; };
  return {
    punts: llista(c.punts).map(function (p) {
      p = (p && typeof p === 'object') ? p : { t: p };
      return { t: _entrNetText_(p.t, 4000), fet: p.fet === true };
    }).filter(function (p) { return ple(p.t); }),
    assistents: llista(c.assistents).map(function (a) { return _entrNetText_(a, 80).trim(); }).filter(ple),
    altres: _entrNetText_(c.altres, 400),
    parlat: _entrNetText_(c.parlat, 44000),
    acords: llista(c.acords).map(function (a) { return _entrNetText_(a, 4000); }).filter(ple),
    resum: _entrNetText_(c.resum, 44000),
    resumEditat: c.resumEditat === true
  };
}

/* El text d'una entrevista (el guió, el que s'ha parlat, els acords i el
   resum). Només del SEU full: no surt mai cap a direcció. */
function loadEntrevistaCont(ss, grup, id) {
  if (!grup || !_entrIdBo_(id)) return { ok: false, error: 'Falta alguna dada' };
  var r = _jsonDeCela_(ss, '_AppData', _entrClauCont_(grup, id));
  if (r.malament) {
    return { ok: false, error: 'El que hi ha desat d\'aquesta entrevista no es pot llegir (' + r.mida +
      ' caràcters). No hi escriguis res i avisa en Pol: si es desés, s\'esborraria.' };
  }
  return { ok: true, contingut: r.hi ? _entrNetCont_(r.dades) : null };
}

/* Desa una entrevista (nova o editada). */
function saveEntrevista(ss, grup, rowId, e) {
  if (!grup || rowId === undefined || rowId === null || rowId === '') {
    return { ok: false, error: 'Falta el grup o l\'alumne' };
  }
  e = e || {};
  var data = String(e.data || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { ok: false, error: 'Posa-hi el dia de l\'entrevista' };
  var hora = String(e.hora || '').trim();
  if (hora && !/^\d{2}:\d{2}$/.test(hora)) hora = '';

  var det = _entrLlegeixSegur_(ss, grup);
  var k = String(rowId);
  if (!det[k]) det[k] = [];

  var id = String(e.id || '').trim();
  var i = id ? _entrIndex_(det[k], id) : -1;
  var abans = i >= 0 ? det[k][i] : {};
  var nova = {
    id: id || ('e' + Date.now()), data: data, hora: hora,
    nota: (e.nota !== undefined) ? String(e.nota || '').trim() : String(abans.nota || '')
  };
  /* Els de l'eina: el que arriba, o el que ja hi havia (veure a dalt). */
  var motiu = (e.motiu !== undefined) ? _entrNetText_(e.motiu, 60).trim() : String(abans.motiu || '');
  if (motiu) nova.motiu = motiu;
  var ce = (e.clickedu !== undefined) ? String(e.clickedu || '').trim() : String(abans.clickedu || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(ce)) nova.clickedu = ce;
  if (abans.det) nova.det = true;

  /* El text va a la seva cel·la, i ABANS que la llista: si no hi cap o falla,
     no s'ha tocat res i la mestra ho veu a la pantalla. */
  var contDesat = false;
  if (e.contingut !== undefined && e.contingut !== null) {
    if (!_entrIdBo_(nova.id)) return { ok: false, error: 'Aquesta entrevista no té un identificador bo' };
    var clauC = _entrClauCont_(grup, nova.id);
    /* Si el que hi ha no es pot llegir, no s'hi escriu a sobre. */
    _capMalament_(_jsonDeCela_(ss, '_AppData', clauC), 'l\'entrevista');
    var txt = JSON.stringify(_entrNetCont_(e.contingut));
    if (txt.length > MAX_CELA) {
      return { ok: false, error: 'Aquesta entrevista té massa text per desar-la (' + Math.round(txt.length / 1000) +
        ' mil caràcters; el màxim són ' + Math.round(MAX_CELA / 1000) + ' mil). Escurça-la una mica. No s\'ha desat res.' };
    }
    sheetSetJSON(ss, '_AppData', clauC, txt);
    nova.det = true;
    contDesat = true;
  }

  if (i >= 0) det[k][i] = nova; else det[k].push(nova);

  // Ordenades de la més nova a la més vella: és com es volen mirar
  det[k].sort(function (a, b) {
    return String(b.data + (b.hora || '')).localeCompare(String(a.data + (a.hora || '')));
  });

  sheetSetJSON(ss, '_AppData', _entrClauDet_(grup), JSON.stringify(det));
  var compartit = _entrPublica_(ss, grup, det);
  SpreadsheetApp.flush();
  /* `contingut` diu al navegador que el text S'HA DESAT. Una biblioteca d'abans
     de la v404 no el contesta: el navegador ho veu i ho diu, en lloc de donar
     per desat un guió que el servidor ha llençat. */
  return { ok: true, id: nova.id, quantes: det[k].length, compartit: compartit, contingut: contDesat };
}

function _entrIndex_(llista, id) {
  for (var i = 0; i < llista.length; i++) if (String(llista[i].id) === String(id)) return i;
  return -1;
}

function deleteEntrevista(ss, grup, rowId, id) {
  if (!grup || rowId === undefined || !id) return { ok: false, error: 'Falta alguna dada' };
  var det = _entrLlegeix_(ss, grup);
  var k = String(rowId);
  if (!det[k]) return { ok: false, error: 'Aquest alumne no en té cap' };
  var i = _entrIndex_(det[k], id);
  if (i < 0) return { ok: false, error: 'Aquesta entrevista ja no hi és' };
  det[k].splice(i, 1);
  if (!det[k].length) delete det[k];
  sheetSetJSON(ss, '_AppData', _entrClauDet_(grup), JSON.stringify(det));
  /* I el seu text, si en tenia (eina d'entrevistes): que no quedi orfe. */
  if (_entrIdBo_(id) && sheetGetJSON(ss, '_AppData', _entrClauCont_(grup, id))) {
    sheetSetJSON(ss, '_AppData', _entrClauCont_(grup, id), '');
  }
  var compartit = _entrPublica_(ss, grup, det);
  SpreadsheetApp.flush();
  return { ok: true, quantes: (det[k] || []).length, compartit: compartit };
}

/* El resum del COMPARTIT. Aquí no hi ha cap nota: només qui n'ha fet
   i quan. És el que llegirà direcció per portar el control. */
function getEntrevistesPub(ss, grup) {
  if (!grup) return { ok: true, alumnes: {} };
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var v = sheetGetJSON(gss, '_AppData', _entrClauPub_(grup));
  if (!v) return { ok: true, alumnes: {}, actualitzat: '' };
  try {
    var o = JSON.parse(v) || {};
    return { ok: true, alumnes: o.alumnes || {}, actualitzat: o.actualitzat || '' };
  } catch (e) { return { ok: true, alumnes: {}, actualitzat: '' }; }
}

/* ============================================================
   COORDINACIÓ — ELS ESMORZARS
   ------------------------------------------------------------
   Cada setmana un membre de l'equip de coordinació porta
   l'esmorzar a la reunió. Aquí es desa qui li tocava, si l'ha
   portat i quina nota li han posat.

   Va al full "Grups" COMPARTIT, no al full personal de qui ho
   apunta. Si anés al personal, els dos directors tindrien cada
   un la seva llista i no coincidirien mai: és una dada de
   l'equip, no de ningú.

   Només l'app de direcció ho ensenya, però el que ho protegeix
   de debò és el token, com la resta d'accions.
   ============================================================ */

var ESMORZARS_CLAU = 'coord_esmorzars';

/* Tot el que se sap dels esmorzars viu en una sola clau del full compartit:

     registres → el que ja ha passat (qui, si el va portar, la nota)
     torns     → a qui li toca i quin dia és la reunió
     equip     → els 5 noms i els seus correus

   L'equip s'hi desa a posta encara que la llista de debò sigui a
   `js/docents.js`: el recordatori del dilluns el fa un disparador de
   l'Apps Script, que s'executa sol, sense navegador, i no té manera de
   llegir el fitxer del frontend. Cada cop que l'app hi desa res, l'hi torna
   a deixar actualitzat. */
function _esmLlegeix_(gss, exigent) {
  var r = _jsonDeCela_(gss, '_AppData', ESMORZARS_CLAU);
  if (exigent) _capMalament_(r, 'els esmorzars');
  var o = (r.hi && r.dades) ? r.dades : {};
  return { registres: o.registres || [], torns: o.torns || [], equip: o.equip || [],
           actualitzat: o.actualitzat || '', illegible: !!r.malament };
}

function _esmEscriu_(gss, dades) {
  sheetSetJSON(gss, '_AppData', ESMORZARS_CLAU, JSON.stringify({
    registres: dades.registres || [],
    torns: dades.torns || [],
    equip: dades.equip || [],
    actualitzat: Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm')
  }));
}

function loadEsmorzars(ss) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var d = _esmLlegeix_(gss);
  return { ok: true, registres: d.registres, torns: d.torns, actualitzat: d.actualitzat || '',
           ts: _marcaDeTemps_(gss, ESMORZARS_CLAU) };
}

/* ⚠ DOS DIRECTORS S'ESBORRAVEN LA FEINA L'UN A L'ALTRE.

   Trobat a la segona auditoria (8/9/2026). Els esmorzars i el registre del
   claustre s'escriuen com un BLOC SENCER a sobre, i els dos directors
   comparteixen el mateix full: qui desava l'últim s'enduia el que havia fet
   l'altre, sense que ho digués ningú.

   `base` és la marca de temps que el navegador va veure l'últim cop. Si al
   full n'hi ha una de més nova, algú altre hi ha escrit i aquí NO s'escriu:
   se li diu que recarregui. Val més fer-la recarregar que esborrar-li la
   feina a l'altre. Sense `base` (una app antiga) es fa com abans. */
function _marcaDeTemps_(gss, clau) {
  var v = sheetGetJSON(gss, '_AppData', clau + '__ts');
  return v ? String(v) : '';
}
function _posaMarcaDeTemps_(gss, clau) {
  var ts = String(Date.now());
  sheetSetJSON(gss, '_AppData', clau + '__ts', ts);
  return ts;
}
function _hiHaEscritAlgu_(gss, clau, base) {
  var ara = _marcaDeTemps_(gss, clau);
  if (!ara) return false;                                     // encara no n'hi ha cap
  if (base === undefined || base === null || base === '') return false;   // app antiga
  return String(base) !== ara;
}

function saveEsmorzars(ss, registres, torns, equip, base) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  if (_hiHaEscritAlgu_(gss, ESMORZARS_CLAU, base)) {
    return { ok: false, _desactualitzat: true,
             error: 'Algú altre ha tocat els esmorzars des que vas obrir la pantalla. ' +
                    'Recarrega-la per veure el que hi ha ara: si desessis, li esborraries la feina.' };
  }
  var _llista = function (x) {
    if (typeof x === 'string') { try { x = JSON.parse(x); } catch (e) { return null; } }
    return Object.prototype.toString.call(x) === '[object Array]' ? x : null;
  };
  var regs = _llista(registres);
  if (!regs) return { ok: false, error: 'La llista d\'esmorzars no és vàlida' };
  var t = _llista(torns);
  var eq = _llista(equip);
  var abans = _esmLlegeix_(gss, true);
  _esmEscriu_(gss, {
    registres: regs,
    torns: t || abans.torns,
    equip: eq && eq.length ? eq : abans.equip,
  });
  var _ts = _posaMarcaDeTemps_(gss, ESMORZARS_CLAU);
  return { ok: true, registres: regs.length, torns: (t || abans.torns).length, ts: _ts };
}

/* ============================================================
   SEGUIMENT D'ENTREVISTES (direcció)
   ------------------------------------------------------------
   El resum de TOTA la primària en UNA sola crida: per cada grup,
   quants alumnes hi ha i, de cada un, quantes entrevistes té i
   quan. D'aquí surten les dades quan els en demanen.

   Es fa al servidor a posta: fer-ho des del navegador serien 36
   crides (18 grups × llista d'alumnes + resum) i trigaria una
   eternitat. Aquí els resums es llegeixen TOTS d'una lectura del
   full `_AppData`, i només les llistes d'alumnes van pestanya a
   pestanya.

   ⚠ NOMÉS quantes i quan. La nota de com ha anat l'entrevista no
   surt mai del full del tutor que la va fer.
   ============================================================ */

function resumEntrevistes(ss) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };

  // Tots els resums publicats, d'una sola lectura.
  var tot = {};
  try { tot = sheetGetAll(gss, '_AppData') || {}; } catch (e) { tot = {}; }

  var grups = [];
  GRUPS_PRIMARIA.forEach(function (grup) {
    var pub = { alumnes: {}, actualitzat: '' };
    var v = tot[_entrClauPub_(grup)];
    if (v) { try { pub = JSON.parse(v) || pub; } catch (e) {} }

    var alumnes = [];
    try {
      var ga = getGrupAlumnes(gss, grup);
      (ga.alumnes || []).forEach(function (a) {
        var p = (pub.alumnes || {})[a.rowId] || (pub.alumnes || {})[String(a.rowId)] || null;
        alumnes.push({
          nom: a.nom,
          quantes: p ? (p.quantes || 0) : 0,
          ultima:  p ? (p.ultima || '') : '',
          // `dates` no hi és als resums publicats abans de la v135: llavors
          // només se'n sap el nombre i l'última, i l'app ho diu.
          dates:   (p && p.dates) ? p.dates : null,
        });
      });
    } catch (e) { /* un grup que no es pot llegir no ha de tombar la resta */ }

    grups.push({ grup: grup, actualitzat: pub.actualitzat || '', alumnes: alumnes });
  });

  return { ok: true, grups: grups };
}

/* ============================================================
   REGISTRE DE DOCENTS
   ------------------------------------------------------------
   El mateix que el registre d'aula, però les files són els
   mestres en comptes dels alumnes: qui ha entregat una cosa, qui
   ha fet una formació, el que calgui.

   Va al full "Grups" COMPARTIT perquè els dos directors hi vegin
   el mateix (cada un té la seva app i el seu full personal).

   ⚠ Això vol dir que qualsevol mestre que obri aquell full de
   càlcul també ho pot llegir. Està al full ocult `_AppData`, no
   en una pestanya a la vista, però no és cap secret. Si algun dia
   hi ha d'anar res delicat, s'ha de moure a un full de direcció a
   part (veure PROJECTE.md).

   Les cel·les es desen per NOM del docent, no per número de fila:
   si un any la llista canvia, el que hi ha apuntat no es desplaça
   a la persona equivocada.
   ============================================================ */

var REGDOC_CLAU = 'coord_registre_docents';

function loadRegistreDocents(ss) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var r = _jsonDeCela_(gss, '_AppData', REGDOC_CLAU);
  // Si hi ha alguna cosa desada i no es pot llegir, s'ha de DIR. Abans es
  // tornava la llista buida i la pantalla semblava acabada d'estrenar;
  // la primera desada s'ho enduia tot.
  if (r.malament) return { ok: false, error: 'Els registres del claustre que hi ha desats no es poden llegir (' +
    r.mida + ' caràcters). No hi desis res fins que en Pol ho hagi mirat, o els perdràs.' };
  var o = (r.hi && r.dades) ? r.dades : {};
  return { ok: true, items: o.items || [], data: o.data || {}, actualitzat: o.actualitzat || '',
           ts: _marcaDeTemps_(gss, REGDOC_CLAU) };
}

function saveRegistreDocents(ss, items, data, base) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  // Mateix pany que als esmorzars: els dos directors comparteixen el full.
  if (_hiHaEscritAlgu_(gss, REGDOC_CLAU, base)) {
    return { ok: false, _desactualitzat: true,
             error: 'Algú altre ha tocat el registre del claustre des que vas obrir la ' +
                    'pantalla. Clica Sincronitzar per veure el que hi ha ara i torna-hi.' };
  }
  if (typeof items === 'string') { try { items = JSON.parse(items); } catch (e) { items = null; } }
  if (typeof data === 'string')  { try { data  = JSON.parse(data);  } catch (e) { data  = null; } }
  if (Object.prototype.toString.call(items) !== '[object Array]') {
    return { ok: false, error: 'La llista d\'ítems no és vàlida' };
  }
  // Aquesta desada escriu el blob SENCER a sobre. Si el que hi ha desat no
  // es pot llegir, val més aturar-se que trepitjar-ho: fins ara la lectura
  // tornava una llista buida i la desada s'ho enduia tot sense dir res.
  _capMalament_(_jsonDeCela_(gss, '_AppData', REGDOC_CLAU), 'els registres del claustre');
  sheetSetJSON(gss, '_AppData', REGDOC_CLAU, JSON.stringify({
    items: items,
    data: data || {},
    actualitzat: Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm')
  }));
  var _ts = _posaMarcaDeTemps_(gss, REGDOC_CLAU);
  return { ok: true, items: items.length, ts: _ts };
}

/* ============================================================
   L'HORARI DEL CLAUSTRE
   ------------------------------------------------------------
   Qui fa classe a cada hora, de tot el claustre. Surt del PDF
   d'horaris que passa l'escola, que direcció adjunta un cop
   (el llegeix el NAVEGADOR, amb js/pdfhorari.js; aquí només
   s'hi desa el resultat).

   Va al full "Grups" COMPARTIT, com el registre de docents:
   l'adjunta un director i el veuen tots, sense tornar-ho a fer.

   ⚠ Això és la PLANTILLA del curs, no el dia a dia: no sap res
   de substitucions ni de sortides. Qui ho llegeixi ho ha de dir.

   ⚠ Qualsevol mestre que obri aquell full de càlcul ho pot
   llegir. Són els horaris que l'escola ja reparteix a tothom,
   o sigui que no hi ha res que no sàpiga ja (mateixa nota que
   al registre de docents).
   ============================================================ */

var HORCLA_CLAU = 'horari_claustre';

function loadHorariClaustre(ss) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var r = _jsonDeCela_(gss, '_AppData', HORCLA_CLAU);
  /* Si hi ha un horari desat i no es pot llegir, s'ha de DIR: tornar-ho
     buit faria pensar que encara no se n'ha adjuntat cap, i la primera
     desada se l'enduria (la mateixa pedra del registre de docents). */
  if (r.malament) return { ok: false, error: 'L\'horari del claustre que hi ha desat no es pot llegir (' +
    r.mida + ' caràcters). No n\'adjuntis cap altre fins que en Pol ho hagi mirat.' };
  var o = (r.hi && r.dades) ? r.dades : null;
  if (!o) return { ok: true, hi: false, mestres: [] };
  return { ok: true, hi: true, mestres: o.mestres || [], curs: o.curs || '',
           actualitzat: o.actualitzat || '', per: o.per || '' };
}

function saveHorariClaustre(ss, mestres, curs, per) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  if (typeof mestres === 'string') { try { mestres = JSON.parse(mestres); } catch (e) { mestres = null; } }
  if (Object.prototype.toString.call(mestres) !== '[object Array]' || !mestres.length) {
    return { ok: false, error: 'No m\'ha arribat cap horari per desar.' };
  }
  sheetSetJSON(gss, '_AppData', HORCLA_CLAU, JSON.stringify({
    mestres: mestres,
    curs: curs || '',
    per: per || '',
    actualitzat: Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm')
  }));
  return { ok: true, mestres: mestres.length };
}

/* ------------------------------------------------------------
   EL RECORDATORI DEL DILLUNS
   ------------------------------------------------------------
   Un disparador diari mira si aquesta setmana hi ha reunió i, si a qui li
   toca encara no se l'ha avisat, li envia el correu. Es marca `avisat` de
   seguida: si el disparador s'executés dos cops, no en rebria dos.

   Va des del dilluns fins al dia de la reunió a posta. Si un dilluns el
   disparador falla (Google també té mals dies), l'endemà encara hi arriba,
   que val més tard que mai.
   ------------------------------------------------------------ */

function _esmDataDe_(iso) {
  var p = String(iso || '').split('-');
  if (p.length < 3) return null;
  var d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
  return isNaN(d.getTime()) ? null : d;
}

// El dilluns de la setmana d'aquesta data.
function _esmDillunsDe_(d) {
  var x = new Date(d.getTime());
  var dia = x.getDay();               // 0 diumenge … 6 dissabte
  var enrere = (dia === 0) ? 6 : dia - 1;
  x.setDate(x.getDate() - enrere);
  x.setHours(0, 0, 0, 0);
  return x;
}

function _esmAvuiZero_() { var h = new Date(); h.setHours(0, 0, 0, 0); return h; }

var _ESM_DIES = ['diumenge','dilluns','dimarts','dimecres','dijous','divendres','dissabte'];
var _ESM_MESOS = ['gener','febrer','març','abril','maig','juny','juliol','agost','setembre','octubre','novembre','desembre'];

function _esmDataLlarga_(d) {
  return _ESM_DIES[d.getDay()] + ' ' + d.getDate() + ' de ' + _ESM_MESOS[d.getMonth()];
}

/* El text del correu. És una broma de l'equip: que ho sembli. */
function _esmCosCorreu_(nom, dataReunio, resum) {
  var pila = '';
  if (resum && resum.gomets > 0) {
    pila = '<p style="margin:0 0 14px">Per cert, que ja portes <strong style="color:#B3251A">' +
      resum.gomets + ' gomet' + (resum.gomets === 1 ? '' : 's') + ' vermell' + (resum.gomets === 1 ? '' : 's') +
      '</strong>. Als 3 hi ha penyora. Tu mateix.</p>';
  } else if (resum && resum.mitjana !== null && resum.mitjana !== undefined) {
    pila = '<p style="margin:0 0 14px">De moment vas per una mitjana de <strong>' +
      String(Math.round(resum.mitjana * 10) / 10).replace('.', ',') + ' de 10</strong>. Hi ha una reputació en joc.</p>';
  }
  return '' +
  '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1A1014;max-width:520px">' +
    '<div style="background:#4A1520;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0">' +
      '<div style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;opacity:.75">Equip de coordinació</div>' +
      '<div style="font-size:22px;font-weight:bold;margin-top:4px">Aquesta setmana l\'esmorzar el portes tu</div>' +
    '</div>' +
    '<div style="border:1px solid #E8DFE3;border-top:none;border-radius:0 0 12px 12px;padding:22px">' +
      '<p style="margin:0 0 14px">Bon dilluns, <strong>' + nom + '</strong>!</p>' +
      '<p style="margin:0 0 14px">Aquest <strong>' + _esmDataLlarga_(dataReunio) + '</strong> tenim reunió de coordinació, ' +
        'i et toca a tu portar l\'esmorzar. Ja ho saps: hi haurà nota.</p>' +
      pila +
      '<p style="margin:0 0 6px">Tens tota la setmana per pensar-t\'ho. Consells de la casa:</p>' +
      '<ul style="margin:0 0 16px;padding-left:20px">' +
        '<li>Res que s\'hagi de tallar amb ganivet i plat.</li>' +
        '<li>Que n\'hi hagi per a tothom, que després hi ha retrets.</li>' +
        '<li>Les galetes de paquet compten, però la nota ho notarà.</li>' +
      '</ul>' +
      '<p style="margin:0;color:#6B5560;font-size:13px">T\'ho recorda l\'app de Gestió de Curs, que no s\'oblida mai de res.</p>' +
    '</div>' +
  '</div>';
}

// El resum d'una persona (mitjana i gomets), calculat al servidor.
function _esmResumDe_(registres, nom) {
  var seus = (registres || []).filter(function (r) { return r.qui === nom; });
  var notes = seus.filter(function (r) { return r.portat && typeof r.nota === 'number'; })
                  .map(function (r) { return r.nota; });
  var suma = 0; notes.forEach(function (n) { suma += n; });
  return {
    gomets: seus.filter(function (r) { return !r.portat; }).length,
    mitjana: notes.length ? (suma / notes.length) : null,
  };
}

function _esmCorreuDe_(equip, nom) {
  var m = (equip || []).filter(function (e) { return e && e.nom === nom; })[0];
  return (m && m.email) ? String(m.email).trim() : '';
}

/* Envia l'avís d'un torn. `forcat` = l'han demanat des de l'app amb un botó;
   si no, és el disparador i només envia quan toca. */
function _esmEnvia_(gss, tornId, forcat) {
  var d = _esmLlegeix_(gss);
  var torn = d.torns.filter(function (t) { return t.id === tornId; })[0];
  if (!torn) return { ok: false, error: 'Aquest torn ja no hi és' };
  if (torn.avisat && !forcat) return { ok: true, enviats: 0, motiu: 'ja avisat' };

  var correu = _esmCorreuDe_(d.equip, torn.qui);
  if (!correu) return { ok: false, error: 'No sé el correu de ' + torn.qui + '. Posa-l\'hi al llistat de docents.' };
  var dataReunio = _esmDataDe_(torn.data);
  if (!dataReunio) return { ok: false, error: 'La data de la reunió no és vàlida' };

  MailApp.sendEmail({
    to: correu,
    subject: 'Aquesta setmana l\'esmorzar el portes tu (' + _esmDataLlarga_(dataReunio) + ')',
    htmlBody: _esmCosCorreu_(torn.qui, dataReunio, _esmResumDe_(d.registres, torn.qui)),
    name: 'Coordinació · Vedruna Escorial Vic',
  });

  torn.avisat = Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm');
  _esmEscriu_(gss, d);
  return { ok: true, enviats: 1, a: correu, torn: torn };
}

// Acció des de l'app: "envia-li l'avís ara".
function enviaAvisEsmorzar(ss, tornId) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  return _esmEnvia_(gss, tornId, true);
}

/* LA FUNCIÓ DEL DISPARADOR. S'executa sola cada dia al matí. */
function recordatoriEsmorzars() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return 'Sense full compartit: res a fer.';
  var d = _esmLlegeix_(gss);
  var avui = _esmAvuiZero_();
  var fets = [];

  d.torns.forEach(function (t) {
    if (t.avisat) return;
    var reunio = _esmDataDe_(t.data);
    if (!reunio) return;
    var dilluns = _esmDillunsDe_(reunio);
    // Des del dilluns de la seva setmana i fins al dia de la reunió.
    if (avui < dilluns || avui > reunio) return;
    try {
      var r = _esmEnvia_(gss, t.id, false);
      fets.push(r.ok ? (t.qui + ': enviat') : (t.qui + ': ' + r.error));
    } catch (e) { fets.push(t.qui + ': ha fallat (' + e.message + ')'); }
  });

  var resum = fets.length ? fets.join(' · ') : 'Avui no tocava avisar ningú.';
  Logger.log(resum);
  return resum;
}

/* Instal·la el disparador diari. S'executa UN COP des de l'editor.
   Es pot repetir sense por: primer treu el que ja hi hagués. */
function configuraRecordatoriEsmorzars() {
  _nomesJo_('Engegar el recordatori dels esmorzars');
  var fora = 0;
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'recordatoriEsmorzars') { ScriptApp.deleteTrigger(t); fora++; }
    });
    ScriptApp.newTrigger('recordatoriEsmorzars').timeBased().everyDays(1).atHour(7).create();
  } catch (e) {
    var err = _faltaPermisDisparadors_(e) ? _comManifestVell_()
                                         : 'No s ha pogut posar el disparador: ' + e.message;
    Logger.log(err);
    return err;
  }
  var txt = 'Recordatori dels esmorzars: disparador diari posat (cap a les 7 del mati).' +
            (fora ? ' N he tret ' + fora + ' de vell.' : '');
  Logger.log(txt);
  return txt;
}

/* ============================================================
   CONVOCAR REUNIONS
   ------------------------------------------------------------
   La mestra marca quines hores té lliures, l'app li dona un
   enllaç, l'envia per correu i cada família tria la seva hora.
   La reserva li entra al SEU Google Calendar.

   ⚠ LA REGLA QUE NO ES POT TRENCAR MAI: dues persones no poden
   quedar-se la mateixa hora, ni tenir reunions que se solapin.

   Com es garanteix (i per què no n'hi ha prou amb el navegador):
   dues famílies poden clicar el mateix segon des de dos mòbils.
   Qui decideix és NOMÉS el servidor, i ho fa així:

     1. LockService: mentre s'atén una reserva, cap altra hi entra.
        No és un "sembla que va bé": Apps Script garanteix que
        només una execució té el pany.
     2. Ja amb el pany posat, es torna a LLEGIR la fila del full
        (mai es fa cas del que digui el navegador, que pot tenir
        la pàgina oberta de fa mitja hora).
     3. Es comprova també el Google Calendar de la mestra, per si
        ella hi ha posat res des que va crear el calendari.
     4. Es marca la fila com a ocupada i es fa flush() ABANS de
        crear l'event: així la porta queda tancada encara que la
        crida al Calendar vagi lenta o falli.
     5. Si el Calendar falla, la fila ES QUEDA OCUPADA i s'apunta
        l'error. Val més una hora bloquejada de més (que la mestra
        pot alliberar) que dues famílies a la mateixa hora.

   Les franges es generen AL SERVIDOR i no se solapen mai per
   construcció: van una darrere l'altra, amb el descans (buffer)
   que hagi dit la mestra.
   ============================================================ */

var REU_CALS  = 'Reunions';
var REU_HORES = 'Reunions_Hores';
var REU_MAX_FRANGES = 500;   // barrera de seguretat

/* ⚠ L'ÚLTIMA, `hores`, SÓN LES HORES DE CADA SETMANA, EN JSON.
   En Pol, 22/10/2026: «les hores que he marcat com a disponibles han de
   continuar guardades, el que no vull és haver d'anar entrant les hores
   cada vegada que se m'acaba el plaç». Fins ara només es feien servir per
   generar les franges i es llençaven; reprogramar volia tornar a marcar
   dilluns de 17 a 18, dimecres de 17 a 18… cada cop. */
var REU_CAP_CALS  = ['id','titol','descripcio','durada','buffer','lloc','actiu','creat','avisar','maxPersona','desDe','finsA','missatge','hores'];
var REU_CAP_HORES = ['calId','slotId','data','inici','fi','estat','nom','email','gEventId','reservat','error'];

/* ── Dates i hores: text, sempre ─────────────────────────────────────────
   El Google Sheets NO desa "17:00" com a text: ho converteix en un valor
   d'hora, i en tornar-lo a llegir dona una data amb la data zero del full
   (30/12/1899) i el desfasament horari d'aquell any. Pintada tal qual, a la
   mestra li sortia "Sat Dec 30 1899 07:20:00 GMT+0014 (Hora estàndard
   d'Europa central)" en lloc de "17:00", i les hores no li quadraven.
   Aquests dos ajudants tornen sempre el text que toca, vingui com vingui. */
function _reuTxtHora_(v) {
  // Es mira si sap dir l hora en lloc d instanceof Date: aixi funciona
  // vingui d on vingui l objecte.
  if (v && typeof v.getTime === 'function') return Utilities.formatDate(v, _gTz_(), 'HH:mm');
  var s = String(v == null ? '' : v).trim();
  var m = s.match(/^(\d{1,2}):(\d{2})/);
  return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : s;
}
function _reuTxtData_(v) {
  if (v && typeof v.getTime === 'function') return Utilities.formatDate(v, _gTz_(), 'yyyy-MM-dd');
  var s = String(v == null ? '' : v).trim();
  var m = s.match(/^\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : s;
}

function _reuFull_(ss, nom, capcalera) {
  var sh = ss.getSheetByName(nom);
  if (!sh) {
    sh = ss.insertSheet(nom);
    sh.getRange(1, 1, 1, capcalera.length).setValues([capcalera]);
    sh.setFrozenRows(1);
    // Les columnes es formaten com a TEXT perquè el full no converteixi
    // "17:00" en un valor d'hora ni "2026-12-15" en una data (veure els
    // ajudants aquí sobre). Així el que s'hi escriu és el que se'n llegeix.
    try { sh.getRange(1, 1, sh.getMaxRows(), capcalera.length).setNumberFormat('@'); } catch (e) {}
    try {
      sh.getRange(1, 1, 1, capcalera.length)
        .setBackground('#7A1E2E').setFontColor('#FFFFFF').setFontWeight('bold');
    } catch (e) {}
  } else {
    /* El full ja hi era d'abans i potser li falten columnes noves. S'hi
       posen els títols que falten; les files velles les tindran buides,
       que és el que toca. Sense això, una mestra de fa temps es trobaria
       la columna sense nom i ningú no sabria què hi ha. */
    try {
      var lc = sh.getLastColumn();
      if (lc < capcalera.length) {
        sh.getRange(1, lc + 1, 1, capcalera.length - lc)
          .setValues([capcalera.slice(lc)])
          .setBackground('#7A1E2E').setFontColor('#FFFFFF').setFontWeight('bold');
        try { sh.getRange(1, lc + 1, sh.getMaxRows(), capcalera.length - lc).setNumberFormat('@'); } catch (e) {}
      }
    } catch (e) {}
  }
  return sh;
}
function _reuCals_(ss)  { return _reuFull_(ss, REU_CALS,  REU_CAP_CALS); }
function _reuHores_(ss) { return _reuFull_(ss, REU_HORES, REU_CAP_HORES); }

// Identificador llarg i impossible d'endevinar: l'enllaç és la clau.
function _reuId_() {
  var lletres = 'abcdefghijkmnopqrstuvwxyz23456789';
  var s = '';
  for (var i = 0; i < 22; i++) s += lletres.charAt(Math.floor(Math.random() * lletres.length));
  return s;
}

function _reuPad_(n) { return (n < 10 ? '0' : '') + n; }

// 'YYYY-MM-DD' + 'HH:MM' -> Date en la zona del script
function _reuData_(data, hora) {
  var d = String(data).split('-'), h = String(hora).split(':');
  return new Date(+d[0], +d[1] - 1, +d[2], +h[0], +h[1], 0, 0);
}
function _reuISO_(dt) {
  return Utilities.formatDate(dt, _gTz_(), "yyyy-MM-dd'T'HH:mm:ssXXX");
}
function _reuMinuts_(hora) {
  var h = String(hora).split(':');
  return (+h[0]) * 60 + (+h[1]);
}
function _reuHora_(minuts) {
  return _reuPad_(Math.floor(minuts / 60)) + ':' + _reuPad_(minuts % 60);
}

/* Xoca amb res que la mestra ja tingui al calendari?
   Torna el títol del que xoca, o null si està lliure. */
/* ⚠ UNA SOLA PREGUNTA AL GOOGLE CALENDAR, NO UNA PER HORA.

   En Pol, 22/10/2026, reprogramant una convocatòria de 144 hores: «ha
   tardat molt a fer-ho». I és clar: `_reuXoca_` pregunta al calendari
   CADA vegada que la criden, i la criden una vegada per cada tros de 15
   minuts. 144 hores = 144 viatges a Google, un darrere l'altre.

   Això se'n baixa tots els actes del tram de dates de cop i després els
   mira a la memòria. Val per a un reprogramar sencer i per a afegir
   hores, que és on es feia pesat.

   Si no es pot parlar amb el calendari, es torna `null` i qui ho faci
   servir cau a `_reuXoca_` d'una en una: val més lent que no pas oferir
   una hora a sobre d'una altra cosa. */
function _reuXocaLot_(desDe, finsA) {
  try {
    var ini = _reuData_(desDe, '00:00');
    var fi  = _reuData_(finsA, '23:59');
    var items = [], pagina = null, voltes = 0;
    do {
      var r = Calendar.Events.list('primary', {
        timeMin: _reuISO_(ini), timeMax: _reuISO_(fi),
        singleEvents: true, maxResults: 2500, pageToken: pagina || undefined,
      });
      items = items.concat(r.items || []);
      pagina = r.nextPageToken;
    } while (pagina && ++voltes < 10);

    var ocupats = [];
    items.forEach(function (it) {
      if (!it || it.status === 'cancelled') return;
      if (it.transparency === 'transparent') return;        // marcat com a "lliure"
      if (it.start && it.start.date) return;                // de tot el dia: no bloqueja una hora
      var jo = (it.attendees || []).filter(function (a) { return a.self; })[0];
      if (jo && jo.responseStatus === 'declined') return;   // ella hi ha dit que no hi va
      var d0 = it.start && it.start.dateTime, d1 = it.end && it.end.dateTime;
      if (!d0 || !d1) return;
      ocupats.push({ i: new Date(d0).getTime(), f: new Date(d1).getTime(),
                     nom: it.summary || 'una cosa que ja tens' });
    });

    return function (data, hIni, hFi) {
      var a = _reuData_(data, hIni).getTime(), b = _reuData_(data, hFi).getTime();
      for (var k = 0; k < ocupats.length; k++) {
        if (a < ocupats[k].f && ocupats[k].i < b) return ocupats[k].nom;
      }
      return null;
    };
  } catch (e) { return null; }
}

function _reuXoca_(data, inici, fi) {
  try {
    var r = Calendar.Events.list('primary', {
      timeMin: _reuISO_(_reuData_(data, inici)),
      timeMax: _reuISO_(_reuData_(data, fi)),
      singleEvents: true, maxResults: 20
    });
    var items = r.items || [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.status === 'cancelled') continue;
      if (it.transparency === 'transparent') continue;   // marcat com a "lliure"
      if (it.start && it.start.date) continue;           // de tot el dia: no bloqueja una hora
      // Si ella hi ha dit que no hi va, no compta
      var jo = (it.attendees || []).filter(function (a) { return a.self; })[0];
      if (jo && jo.responseStatus === 'declined') continue;
      return it.summary || 'una cosa que ja tens';
    }
    return null;
  } catch (e) {
    // Si no es pot consultar el calendari, val més NO oferir l'hora que
    // arriscar-se a una reunió a sobre d'una altra cosa.
    return '(no s\'ha pogut consultar el calendari)';
  }
}

/* ============================================================
   GENERADOR DE FRANGES — un sol lloc
   ------------------------------------------------------------
   Els horaris de debò no són iguals cada dia: dilluns pot ser a
   les 11, dimarts a les 15 i dimecres només al migdia. Per això
   les hores es diuen PER DIA DE LA SETMANA:

     perDia = { "1": [{inici:"11:00", fi:"12:00"}],   // dilluns
                "2": [{inici:"15:00", fi:"16:00"}],   // dimarts
                "3": [{inici:"13:00", fi:"15:00"}] }  // dimecres

   (1 = dilluns … 7 = diumenge, com tothom ho diria.)

   I `exclou` són les hores concretes que aquell dia no van bé:
     exclou = ["2026-09-12 17:00", ...]

   Aquesta funció la fan servir TANT el previsualitzat com la
   creació, així que el que la mestra repassa és exactament el que
   es crearà. Per construcció les franges d'un dia van una darrere
   l'altra: no se solapen mai.
   ============================================================ */
/* Parteix una estona (17:00–19:00) en franges de la durada demanada,
   amb el descans entremig. UN SOL LLOC: ho fan servir tant crear un
   calendari com afegir-hi hores després, així no poden divergir. */
/* La durada d'una convocatòria: minuts, o 0 si s'ofereix la franja sencera.
   Es llegeix SEMPRE des d'aquí perquè el 0 no es perdi pel camí: amb un
   `|| 15` qualsevol, la franja sencera es tornaria a partir en quarts. */
function _reuDurada_(v) {
  var n = parseInt(v, 10);
  if (isNaN(n) || n < 0) return 15;
  return n;
}

function _reuTrossos_(data, ini, fi, durada, buffer) {
  var out = [];
  var m0 = _reuMinuts_(ini), m1 = _reuMinuts_(fi);
  if (isNaN(m0) || isNaN(m1) || m1 <= m0) return out;
  /* ⚠ DURADA 0 = LA FRANJA SENCERA, EN UNA SOLA REUNIÓ.

     En Pol, 12/11/2026: «de durada de reunió també hi ha d'haver l'opció
     d'oferir la franja sencera». És per a allò que no es parteix: una
     xerrada de tot un vespre, una porta oberta de 17 a 19, una sortida.
     L'estona s'ofereix tal com està, sense trossejar i sense descans:
     qui la reserva se la queda tota.

     ⚠ El 0 no es pot comparar amb `||`: `parseInt(x,10) || 15` el
     converteix en 15 i la franja es tornaria a partir en quarts. Cada lloc
     que llegeix la durada ho ha de mirar amb `isNaN`. */
  if (!(durada > 0)) { out.push({ data: data, inici: _reuHora_(m0), fi: _reuHora_(m1) }); return out; }
  for (var m = m0; m + durada <= m1; m += durada + buffer) {
    out.push({ data: data, inici: _reuHora_(m), fi: _reuHora_(m + durada) });
  }
  return out;
}

function _reuGenera_(d) {
  var durada = _reuDurada_(d.durada);
  var buffer = parseInt(d.buffer, 10) || 0;
  if (buffer < 0 || buffer > 120) buffer = 0;
  var perDia = d.perDia || {};
  var exclou = {};
  (d.exclou || []).forEach(function (x) { exclou[String(x)] = true; });
  var mirarCalendari = d.evitarOcupats !== false;

  var out = [], avisos = 0;
  var des = String(d.desDe || ''), fins = String(d.finsA || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(des) || !/^\d{4}-\d{2}-\d{2}$/.test(fins)) return { franges: [], error: 'Dates mal posades' };
  if (fins < des) { var tmp = des; des = fins; fins = tmp; }

  /* ⚠ EL CALENDARI, UNA VEGADA PER A TOT EL TRAM.

     Aquí hi havia una pregunta a Google per CADA tros de quinze minuts.
     Convocar tres setmanes són un parell de centenars de viatges, un
     darrere l'altre: és el que feia que en Pol veiés «treballant en segon
     pla» i no s'acabés mai (22/10/2026). Això val per a crear-ne una de
     nova, per a la previsualització i per a reprogramar.

     Si no es pot baixar de cop, es torna a preguntar d'una en una: lent,
     però mai no s'ofereix una hora a sobre d'una altra cosa. */
  var miraLot = mirarCalendari ? _reuXocaLot_(des, fins) : null;
  var xocaAmb = miraLot || function (d, i, f) { return _reuXoca_(d, i, f); };

  var p = des.split('-');
  var dia = new Date(+p[0], +p[1] - 1, +p[2]);
  var q = fins.split('-');
  var ultim = new Date(+q[0], +q[1] - 1, +q[2]);
  var voltes = 0;
  /* ⚠ UN TRAM MASSA LLARG ES RETALLAVA EN SILENCI.

     Trobat a l auditoria del 6/9/2026: hi ha dues barreres, 400 dies i 500
     hores, i totes dues tallaven sense dir res. La mestra que hi posava tot
     el curs veia menys hores de les que esperava i no sabia per que.
     Ara es diu, i qui ho llegeix pot partir la convocatoria en dues. */
  var talladaPerDies = false, talladaPerHores = false;

  while (dia.getTime() <= ultim.getTime()) {
    if (voltes++ >= 400) { talladaPerDies = true; break; }
    var dow = dia.getDay() === 0 ? 7 : dia.getDay();     // 1..7, dilluns=1
    var trams = perDia[String(dow)] || [];
    if (trams.length) {
      var data = dia.getFullYear() + '-' + _reuPad_(dia.getMonth() + 1) + '-' + _reuPad_(dia.getDate());
      var tr = trams.slice().sort(function (a, b) { return _reuMinuts_(a.inici) - _reuMinuts_(b.inici); });
      var finsAra = -1;
      for (var t = 0; t < tr.length; t++) {
        var m0 = _reuMinuts_(tr[t].inici), m1 = _reuMinuts_(tr[t].fi);
        if (isNaN(m0) || isNaN(m1) || m1 <= m0) continue;
        if (m0 < finsAra) m0 = finsAra;                  // trams encavalcats: no repetim hores
        var trossos = _reuTrossos_(data, _reuHora_(m0), _reuHora_(m1), durada, buffer);
        for (var k = 0; k < trossos.length; k++) {
          if (out.length >= REU_MAX_FRANGES) { talladaPerHores = true; break; }
          var tt = trossos[k];
          if (exclou[data + ' ' + tt.inici]) continue;   // treta a mà per la mestra
          var xoc = mirarCalendari ? xocaAmb(data, tt.inici, tt.fi) : null;
          if (xoc) avisos++;
          out.push({ data: data, inici: tt.inici, fi: tt.fi, xoc: xoc || '' });
        }
        finsAra = m1;
      }
    }
    dia.setDate(dia.getDate() + 1);
  }
  var avisTall = '';
  if (talladaPerDies) avisTall = 'El tram de dates és massa llarg: només s’han preparat els primers 400 dies.';
  else if (talladaPerHores) avisTall = 'Hi cabien més hores de les que es poden crear de cop (' + REU_MAX_FRANGES +
    '): només s’han preparat les primeres. Fes-ne una altra convocatòria per a la resta.';
  return { franges: out, ambXoc: avisos, avisTall: avisTall };
}

/* Previsualitzat: el mateix que es crearà, per poder-hi treure hores. */
function reunionsPreview(ss, d) {
  d = d || {};
  var g = _reuGenera_(d);
  if (g.error) return { ok: false, error: g.error };
  return { ok: true, franges: g.franges, ambXoc: g.ambXoc, total: g.franges.length, avisTall: g.avisTall || '' };
}

/* Crear un calendari NO es pot fer dues vegades.
   El navegador reintenta un cop quan una crida falla o triga massa (45 s),
   i crear un calendari escriu moltes files: si la resposta es perdia pel
   camí, el servidor ja ho havia fet i el reintent en creava un SEGON.
   En Pol se'n va trobar dos de cop el setembre del 2026.

   Solució: el navegador envia una clau d'operació (opId) que NO canvia
   entre l'intent i el reintent. Aquí es mira si aquella clau ja s'ha
   servit i, si sí, es torna el mateix resultat sense refer res. El pany
   és perquè el reintent sol arribar amb el primer encara treballant:
   s'espera el torn i llavors ja hi troba el resultat.                    */
function reunionsCrea(ss, d) {
  var opId = (d && d.opId) ? String(d.opId).slice(0, 60) : '';
  if (!opId) return _reuCreaFer_(ss, d);

  var clau = 'reuCrea_' + opId;
  var cache = CacheService.getScriptCache();
  var lock = LockService.getScriptLock();
  var tinc = false;
  try { lock.waitLock(120000); tinc = true; } catch (e) {}
  try {
    var fet = cache.get(clau);
    if (fet) { try { return JSON.parse(fet); } catch (e) {} }
    var res = _reuCreaFer_(ss, d);
    if (res && res.ok) { try { cache.put(clau, JSON.stringify(res), 21600); } catch (e) {} }
    return res;
  } finally { if (tinc) { try { lock.releaseLock(); } catch (e) {} } }
}

function _reuCreaFer_(ss, d) {
  d = d || {};
  var titol = String(d.titol || '').trim();
  if (!titol) return { ok: false, error: 'Falta el títol' };
  var durada = _reuDurada_(d.durada);
  if (durada !== 0 && (durada < 5 || durada > 240)) return { ok: false, error: 'La durada ha de ser entre 5 i 240 minuts' };
  var perDia = d.perDia || {};
  var teCap = false;
  Object.keys(perDia).forEach(function (k) { if ((perDia[k] || []).length) teCap = true; });
  if (!teCap) return { ok: false, error: 'Digues a quines hores tens lliure com a mínim un dia' };

  var g = _reuGenera_(d);
  if (g.error) return { ok: false, error: g.error };

  // Les que xoquen amb el seu calendari no s'ofereixen (si ho ha demanat)
  var bones = g.franges.filter(function (f) { return !f.xoc; });

  /* ⚠ NI LES QUE JA HAN PASSAT.

     Trobat a l'auditoria del 6/9/2026: convocant per a un dia que ja havia
     passat, deia «4 hores creades ✓» i quedava una targeta morta que cap
     família no podia reservar (la pàgina pública les descarta per passades).
     La finestra d'«Afegir hores» sí que ho impedia; la de crear, no. */
  var _ara = Date.now();
  var _passades = 0;
  bones = bones.filter(function (f) {
    var q = _reuData_(f.data, f.inici);
    if (!q || isNaN(q.getTime())) { _passades++; return false; }
    if (q.getTime() < _ara) { _passades++; return false; }
    return true;
  });

  if (!bones.length) {
    if (_passades) {
      return { ok: false, error: 'Totes les hores que has posat ja han passat. ' +
               'Tria dies que encara siguin per venir.' };
    }
    return { ok: false, error: g.franges.length
      ? 'Totes les hores que has posat xoquen amb coses que ja tens al calendari.'
      : 'No ha quedat cap hora: comprova les dates, les hores i la durada.' };
  }

  var calId = _reuId_();
  var ara = Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm');
  var files = bones.map(function (f, i) {
    return [calId, calId + '-' + i, f.data, f.inici, f.fi, 'lliure', '', '', '', '', ''];
  });

  var shC = _reuCals_(ss), shH = _reuHores_(ss);
  /* ⚠ UN TÍTOL DE MIL CARÀCTERS OMPLIA MITJA PANTALLA A LA FAMÍLIA.

     Segona auditoria (8/9/2026): només `missatge` tenia límit. Un títol
     enganxat d'un correu es desava sencer i la pàgina que veuen les famílies
     quedava il·legible. Es retallen aquí, com ja es feia amb el missatge:
     així queda protegit vingui d'on vingui. */
  shC.appendRow([calId, String(titol).slice(0, 120), String(d.descripcio || '').slice(0, 500), durada,
                 parseInt(d.buffer, 10) || 0, String(d.lloc || '').slice(0, 120),
                 'si', ara, (d.avisar === false ? 'no' : 'si'),
                 parseInt(d.maxPersona, 10) || 0,
                 bones[0].data, bones[bones.length - 1].data,
                 String(d.missatge || '').slice(0, 600),
                 _reuPerDiaText_(perDia)]);
  shH.getRange(shH.getLastRow() + 1, 1, files.length, REU_CAP_HORES.length).setValues(files);
  SpreadsheetApp.flush();

  return { ok: true, calId: calId, franges: files.length,
           saltades: g.franges.length - bones.length, enllac: _reuEnllac_(calId) };
}

/* Treure una hora que encara NO té ningú.
   Cas típic: ja s'ha enviat l'enllaç i surt un imprevist un dia concret.
   Amb el pany posat, com tot el que toca les hores: si just en aquell
   moment algú l'està reservant, s'espera el torn i llavors veurà que
   ja té algú i no la traurà. Per treure una hora RESERVADA hi ha
   reunionsAllibera, que a més esborra l'event del calendari. */
function reunionsTreuHora(ss, calId, slotId) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (e) { return { ok: false, error: 'Torna-ho a provar en un moment' }; }
  try {
    var sh = _reuHores_(ss), n = sh.getLastRow();
    if (n < 2) return { ok: false, error: 'No hi ha hores' };
    var v = sh.getRange(2, 1, n - 1, REU_CAP_HORES.length).getValues();
    for (var i = 0; i < v.length; i++) {
      if (String(v[i][0]) !== String(calId) || String(v[i][1]) !== String(slotId)) continue;
      if (String(v[i][5]) === 'ocupat') {
        return { ok: false, error: 'Aquesta hora ja te algú: fes servir "Alliberar" si la vols treure.', ocupada: true };
      }
      sh.deleteRow(i + 2);
      SpreadsheetApp.flush();
      return { ok: true };
    }
    return { ok: false, error: 'Aquesta hora ja no hi és' };
  } finally { lock.releaseLock(); }
}

/* Afegir hores a un calendari que ja existeix, sense refer-lo.
   Respecta les que ja hi ha i no crea res que es trepitgi. */
/* Afegir hores a un calendari ja enviat.
   Rep estones concretes ([{data:'2026-09-18', inici:'10:00', fi:'11:00'}])
   i les parteix amb la durada i el descans que ja té aquell calendari.
   No crea res que trepitgi el que ja hi ha, ni res que xoqui amb el seu
   Google Calendar. Amb el pany posat, com tot el que toca les hores. */
function reunionsAfegeixHores(ss, calId, estones) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (e) { return { ok: false, error: 'Torna-ho a provar en un moment' }; }
  try {
    var f = _reuCalFila_(ss, calId);
    if (!f) return { ok: false, error: 'Aquest calendari no hi és' };
    var cal = _reuCalObj_(f.v);
    if (!estones || !estones.length) return { ok: false, error: 'Digues quin dia i a quina hora' };

    var sh = _reuHores_(ss), n = sh.getLastRow();
    var hi = [];
    if (n >= 2) {
      sh.getRange(2, 1, n - 1, REU_CAP_HORES.length).getValues().forEach(function (r) {
        /* ⚠ AIXÒ COMPARAVA UNA DATA AMB UN TEXT, I NO COINCIDIA MAI.

           En Pol, 22/10/2026: «ara em surten les hores duplicades». El
           full torna la data com a DATA i l'hora com a hora, no com a
           "2026-10-28" i "08:00". Amb `String(...)` en sortia «Wed Oct 28
           2026 00:00:00 GMT+0100…», que no s'assembla a cap data que
           arribi del navegador, i `_reuMinuts_` d'una hora així dona
           `NaN` —i qualsevol comparació amb NaN és falsa—. Resultat: la
           comprovació de «aquesta hora ja la tenies» no deia que sí MAI, i
           cada vegada que s'afegien hores es tornaven a crear totes.

           Hi era des que existeix «+ Afegir hores»; amb reprogramar, que
           en posa un centenar de cop, s'ha vist de seguida. */
        if (String(r[0]) === String(calId)) {
          hi.push({ data: _reuTxtData_(r[2]),
                    i: _reuMinuts_(_reuTxtHora_(r[3])),
                    f: _reuMinuts_(_reuTxtHora_(r[4])) });
        }
      });
    }

    /* El tram que es mira al Google Calendar: d'aquí ve la rapidesa. */
    var totesD = estones.map(function (e) { return String(e.data || ''); })
      .filter(function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x); }).sort();
    var mira = totesD.length ? _reuXocaLot_(totesD[0], totesD[totesD.length - 1]) : null;
    var xocaAmb = mira || function (d, i, f) { return _reuXoca_(d, i, f); };

    var noves = [], seg = Date.now() % 100000, jaHiEren = 0, xoquen = 0;
    estones.forEach(function (e) {
      var data = String(e.data || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return;
      _reuTrossos_(data, String(e.inici || ''), String(e.fi || ''), cal.durada, cal.buffer).forEach(function (t) {
        var m0 = _reuMinuts_(t.inici), m1 = _reuMinuts_(t.fi);
        for (var k = 0; k < hi.length; k++) {
          if (hi[k].data === data && m0 < hi[k].f && hi[k].i < m1) { jaHiEren++; return; }
        }
        if (xocaAmb(data, t.inici, t.fi)) { xoquen++; return; }
        hi.push({ data: data, i: m0, f: m1 });
        noves.push([calId, calId + '-x' + (seg++), data, t.inici, t.fi, 'lliure', '', '', '', '', '']);
      });
    });

    if (!noves.length) {
      /* Els comptes també quan no s'hi afegeix res: qui ho crida ha de
         poder distingir «ja les tenia totes» d'una errada de debò. */
      return { ok: false, jaHiEren: jaHiEren, xoquen: xoquen, error: jaHiEren || xoquen
        ? 'Cap hora nova: ' + (jaHiEren ? jaHiEren + ' ja les tenies al calendari de reunions' : '') +
          (jaHiEren && xoquen ? ' i ' : '') + (xoquen ? xoquen + ' xoquen amb el teu Google Calendar' : '') + '.'
        : (cal.durada ? 'Amb aquesta estona i una durada de ' + cal.durada + ' minuts no hi cap cap reunió.'
                      : 'Aquesta estona no s\'entén: mira que l\'hora de començar sigui abans que la d\'acabar.') };
    }
    sh.getRange(sh.getLastRow() + 1, 1, noves.length, REU_CAP_HORES.length).setValues(noves);

    /* ⚠ I LES DATES DE LA CONVOCATÒRIA, AL DIA.

       En Pol, 22/10/2026: hi va posar dies d'octubre i novembre i la
       targeta seguia dient «JA HA PASSAT» i amagant-li l'enllaç. El
       `finsA` de la fila es quedava al 9/10 —les hores noves s'escrivien
       i ningú no el tornava a calcular— i `acabat` es mira amb ell. O
       sigui que reprogramar semblava no fer res.

       Es tornen a calcular de les hores que hi ha de debò: així també
       queden bé si se n'ha tret alguna. */
    _reuDatesAlDia_(ss, calId);
    SpreadsheetApp.flush();
    return { ok: true, afegides: noves.length, jaHiEren: jaHiEren, xoquen: xoquen };
  } finally { lock.releaseLock(); }
}

/* ============================================================
   REPROGRAMAR UNA CONVOCATÒRIA
   ------------------------------------------------------------
   En Pol, 22/10/2026: «que si ja ha passat, pugui editar-la per afegir
   més dies, o canviar de quin dia a quin dia».

   Fins ara, una convocatòria amb totes les hores passades era un carreró
   sense sortida: la targeta deia «Ja ha passat», s'hi amagaven tots els
   botons i l'únic que quedava era esborrar-la i tornar a escriure-ho tot
   —títol, durada, lloc, missatge de confirmació—. I amb ella es perdia
   el rastre de qui hi havia vingut.

   Ara s'hi afegeix un tram nou de dates amb les mateixes hores de cada
   setmana, i la convocatòria reviu: el `finsA` torna a ser futur, o sigui
   que deixa d'estar acabada i l'enllaç torna a servir. El títol, la
   durada, el lloc i el missatge es queden tal com estaven.

   ⚠ I LES HORES LLIURES QUE JA HAN PASSAT, FORA. En Pol: «si el dia ja ha
   passat, ja no hi han de ser... no puc viatjar en el temps». Són hores
   que ningú no pot reservar i que només fan soroll a la graella.

   ⚠ LES QUE JA TENIEN ALGÚ, NO ES TOQUEN MAI, hagin passat o no: són el
   rastre de qui va venir, i és l'únic lloc on consta.
   ============================================================ */
function reunionsReprograma(ss, calId, dades) {
  var d = dades || {};
  var lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (e) { return { ok: false, error: 'Torna-ho a provar en un moment' }; }
  var tretes = 0, repetides = 0;
  try {
    var f = _reuCalFila_(ss, calId);
    if (!f) return { ok: false, error: 'Aquest calendari no hi és' };
    var cal = _reuCalObj_(f.v);

    var perDia = d.perDia || {};
    var teCap = false;
    Object.keys(perDia).forEach(function (k) { if ((perDia[k] || []).length) teCap = true; });
    if (!teCap) return { ok: false, error: 'Digues a quines hores tens lliure com a mínim un dia' };

    /* Les hores lliures que ja han passat, fora. Es van esborrant de baix
       cap a dalt: fent-ho del dret, cada fila esborrada mouria les de sota
       i se'n saltaria una de cada dues. */
    var sh = _reuHores_(ss), n = sh.getLastRow();
    if (n >= 2) {
      var v = sh.getRange(2, 1, n - 1, REU_CAP_HORES.length).getValues();
      var avui = _reuAvuiTxt_();
      /* Les que s'han duplicat mentre la comprovació estava espatllada.
         Es recorre de baix cap a dalt, o sigui que la que es queda és la
         PRIMERA de totes: la de sempre, amb el seu identificador. */
      var vistes = {};
      for (var j = 0; j < v.length; j++) {
        if (String(v[j][0]) !== String(calId)) continue;
        if (String(v[j][5]) === 'ocupat') continue;
        var cl = _reuTxtData_(v[j][2]) + ' ' + _reuTxtHora_(v[j][3]) + '-' + _reuTxtHora_(v[j][4]);
        if (vistes[cl] === undefined) vistes[cl] = j;      // la primera es queda
      }
      for (var i = v.length - 1; i >= 0; i--) {
        if (String(v[i][0]) !== String(calId)) continue;
        if (String(v[i][5]) === 'ocupat') continue;        // qui va venir no es toca
        /* ⚠ La data que torna el full pot ser un objecte Date, no pas
           "2026-06-10". Comparant-la en cru, "Wed Jun 10 2025…" mai no és
           més petita que "2026-10-22" i no s'hauria tret mai res. */
        if (_reuTxtData_(v[i][2]) < avui) { sh.deleteRow(i + 2); tretes++; continue; }
        var cl2 = _reuTxtData_(v[i][2]) + ' ' + _reuTxtHora_(v[i][3]) + '-' + _reuTxtHora_(v[i][4]);
        if (vistes[cl2] !== i) { sh.deleteRow(i + 2); repetides++; }
      }
      if (tretes || repetides) SpreadsheetApp.flush();
    }
  } finally { lock.releaseLock(); }

  /* El tram nou. Es fa servir el mateix generador que en crear-la, amb la
     durada i el descans que ja té: així les hores surten igual que les
     d'abans i no se'n barregen de mides diferents. */
  var g = _reuGenera_({
    perDia: perDia,
    desDe: d.desDe, finsA: d.finsA,
    durada: cal.durada, buffer: cal.buffer,
    /* ⚠ SEMPRE. No es deixa triar, perquè no es podria complir: qui acaba
       escrivint les hores és `reunionsAfegeixHores`, i aquella mira el
       Google Calendar sempre, digui el que digui el que arribi d'aquí.
       Oferir-ho seria una casella que no fa res. */
    evitarOcupats: true,
  });
  if (g.error) return { ok: false, error: g.error, tretes: tretes, repetides: repetides };

  /* ⚠ I NO S'HI POSEN HORES QUE JA HAN PASSAT. Posar-ne faria una
     convocatòria que sembla viva i que cap família no pot reservar: la
     pàgina pública les descarta. És el mateix que ja guarda el crear-ne
     una de nova, que aquí faltava. */
  var avuiTxt = _reuAvuiTxt_();
  var estones = [], passades = 0;
  g.franges.forEach(function (fr) {
    if (fr.xoc) return;                                   // xoca amb el seu Google Calendar
    if (fr.data < avuiTxt) { passades++; return; }
    estones.push({ data: fr.data, inici: fr.inici, fi: fr.fi });
  });
  if (!estones.length) {
    return { ok: false, tretes: tretes, repetides: repetides, passades: passades,
             error: passades
               ? 'Aquest tram de dates ja ha passat: cap família no hi podria reservar res. Tria dies d\'avui endavant.'
               : 'Amb aquests dies i aquestes hores no surt cap reunió nova.' };
  }

  var r = reunionsAfegeixHores(ss, calId, estones);
  if (!r || r.ok !== true) {
    /* Encara que no hi hagi cap hora nova —perquè ja les tenia totes—, les
       dates de la fila s'han de quedar bé: si no, la targeta seguiria dient
       «ja ha passat» i no hi hauria manera de treure-la d'aquí. */
    try { _reuDatesAlDia_(ss, calId); SpreadsheetApp.flush(); } catch (e) {}
    return { ok: false, tretes: tretes, repetides: repetides,
             error: (r && r.error) || 'No s\'han pogut afegir les hores' };
  }
  /* Les hores de cada setmana que acaba de fer servir es queden desades:
     la propera vegada que se li acabi el termini, només haurà de dir els
     dies nous (en Pol, 22/10/2026). */
  try {
    var f2 = _reuCalFila_(ss, calId);
    if (f2) {
      _reuCals_(ss).getRange(f2.fila, REU_CAP_CALS.length).setValue(_reuPerDiaText_(perDia));
      SpreadsheetApp.flush();
    }
  } catch (e) {}

  return { ok: true, afegides: r.afegides, jaHiEren: r.jaHiEren, xoquen: r.xoquen,
           tretes: tretes, repetides: repetides, avisTall: g.avisTall || '' };
}

/* Avui, en text, amb la zona horària del projecte. */
function _reuAvuiTxt_() {
  try {
    return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Europe/Madrid', 'yyyy-MM-dd');
  } catch (e) {
    var d = new Date();
    return d.getFullYear() + '-' + _reuPad_(d.getMonth() + 1) + '-' + _reuPad_(d.getDate());
  }
}

/* El primer i l'últim dia que té hores, tal com són ara. Es mira sempre
   del full i no del que hi hagués escrit abans: si s'han afegit dies o
   se n'han tret, el que mana són les hores. */
function _reuDatesAlDia_(ss, calId) {
  try {
    var sh = _reuHores_(ss), n = sh.getLastRow();
    var min = '', max = '';
    if (n >= 2) {
      sh.getRange(2, 1, n - 1, 5).getValues().forEach(function (r) {
        if (String(r[0]) !== String(calId)) return;
        var d = _reuTxtData_(r[2]);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
        if (!min || d < min) min = d;
        if (!max || d > max) max = d;
      });
    }
    var f = _reuCalFila_(ss, calId);
    if (!f) return;
    _reuCals_(ss).getRange(f.fila, 11, 1, 2).setValues([[min, max]]);
  } catch (e) {}
}

/* El missatge que veu qui reserva quan ja ha triat l'hora.
   Buit = el de sempre ("Ho hem apuntat…"). */
function reunionsMissatge(ss, calId, text) {
  var f = _reuCalFila_(ss, calId);
  if (!f) return { ok: false, error: 'Aquest calendari no hi és' };
  _reuCals_(ss).getRange(f.fila, 13).setValue(String(text || '').slice(0, 600));
  SpreadsheetApp.flush();
  return { ok: true };
}

function _reuEnllac_(calId) {
  var url = '';
  try { url = ScriptApp.getService().getUrl(); } catch (e) {}
  if (!url) return '';
  return url + '?r=' + calId;
}

/* ---------- llegir ---------- */
function _reuCalFila_(ss, calId) {
  var sh = _reuCals_(ss), n = sh.getLastRow();
  if (n < 2) return null;
  var v = sh.getRange(2, 1, n - 1, REU_CAP_CALS.length).getValues();
  for (var i = 0; i < v.length; i++) {
    if (String(v[i][0]) === String(calId)) return { fila: i + 2, v: v[i] };
  }
  return null;
}
function _reuCalObj_(f) {
  return { id: String(f[0]), titol: String(f[1]), descripcio: String(f[2]),
           durada: _reuDurada_(f[3]), buffer: +f[4] || 0, lloc: String(f[5]),
           actiu: String(f[6]) !== 'no', creat: String(f[7]),
           avisar: String(f[8]) !== 'no', maxPersona: +f[9] || 0,
           desDe: _reuTxtData_(f[10]), finsA: _reuTxtData_(f[11]),
           missatge: String(f[12] || ''),
           perDia: _reuPerDiaLlegeix_(f[13]) };
}

/* Les hores de cada setmana, tal com es van desar. Si no hi ha res o està
   malmès, no es llença res: es torna buit i qui ho faci servir ja ho
   resoldrà (veure `_reuPerDiaDeLesHores_`). */
function _reuPerDiaLlegeix_(v) {
  try {
    var o = JSON.parse(String(v || '') || '{}');
    return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
  } catch (e) { return {}; }
}
function _reuPerDiaText_(perDia) {
  try {
    var net = {};
    Object.keys(perDia || {}).forEach(function (k) {
      var trams = (perDia[k] || []).filter(function (t) { return t && t.inici && t.fi; })
        .map(function (t) { return { inici: String(t.inici), fi: String(t.fi) }; });
      if (trams.length) net[String(k)] = trams;
    });
    return Object.keys(net).length ? JSON.stringify(net) : '';
  } catch (e) { return ''; }
}

/* ⚠ PER A LES CONVOCATÒRIES D'ABANS, QUE NO EN TENEN DE DESADES.
   Es dedueixen de les hores que ja té: per a cada dia de la setmana, els
   trossos seguits es tornen a ajuntar en una estona. Així una mestra que
   ja en tingués de fetes tampoc no ha de tornar a marcar res.

   Es miren les hores SEGUIDES i no només la primera i l'última del dia:
   qui ofereix de 9 a 10 i de 17 a 18 no ha de trobar-se, en reprogramar,
   que també ofereix tot el migdia. */
function _reuPerDiaDeLesHores_(files, durada, buffer) {
  /* Amb la franja sencera (durada 0) el que separa dues estones és només el
     descans: dues franges del mateix dia (de 9 a 10 i de 17 a 18) no s'han
     d'ajuntar mai en una sola de 9 a 18. */
  var descans = parseInt(buffer, 10) || 0;
  var perDow = {};
  files.forEach(function (h) {
    var data = _reuTxtData_(h[2]), ini = _reuTxtHora_(h[3]), fi = _reuTxtHora_(h[4]);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !ini || !fi) return;
    var p = data.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    var dow = d.getDay() === 0 ? 7 : d.getDay();
    (perDow[dow] = perDow[dow] || []).push({ i: _reuMinuts_(ini), f: _reuMinuts_(fi) });
  });
  var out = {};
  Object.keys(perDow).forEach(function (dow) {
    var l = perDow[dow].filter(function (x) { return !isNaN(x.i) && !isNaN(x.f); })
      .sort(function (a, b) { return a.i - b.i; });
    var trams = [];
    l.forEach(function (x) {
      var ultim = trams[trams.length - 1];
      // el mateix tros repetit (dues setmanes) no obre cap estona nova
      if (ultim && x.i >= ultim.i && x.f <= ultim.f) return;
      if (ultim && x.i <= ultim.f + descans) { ultim.f = Math.max(ultim.f, x.f); return; }
      trams.push({ i: x.i, f: x.f });
    });
    if (trams.length) {
      out[String(dow)] = trams.map(function (t) {
        return { inici: _reuHora_(t.i), fi: _reuHora_(t.f) };
      });
    }
  });
  return out;
}

function reunionsLlista(ss) {
  var shC = _reuCals_(ss), shH = _reuHores_(ss);
  var cals = [], hores = [];
  if (shC.getLastRow() >= 2) cals = shC.getRange(2, 1, shC.getLastRow() - 1, REU_CAP_CALS.length).getValues();
  if (shH.getLastRow() >= 2) hores = shH.getRange(2, 1, shH.getLastRow() - 1, REU_CAP_HORES.length).getValues();

  var avui = Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd');
  var perCal = {};
  hores.forEach(function (h) {
    var id = String(h[0]);
    if (!perCal[id]) perCal[id] = { lliures: 0, ocupades: 0, reserves: [], passades: 0, horesLliures: [] };
    var passada = _reuTxtData_(h[2]) < avui;
    if (passada) { perCal[id].passades++; }
    if (String(h[5]) === 'ocupat') {
      /* ⚠ LA TARGETA DEIA «2 RESERVADES» I NOMÉS N'ENSENYAVA UNA.

         Segona auditoria (8/9/2026): `ocupades++` es feia sempre, però la
         reserva només entrava a la llista si el dia encara no havia passat.
         La mestra veia un número que no quadrava amb el que hi havia sota i
         no hi havia manera de saber què faltava. Ara les reserves passades
         també viatgen, marcades amb `passada`, i el número les compta a
         part: la llista i els números diuen el mateix. */
      if (!passada) perCal[id].ocupades++;
      else perCal[id].ocupadesPassades = (perCal[id].ocupadesPassades || 0) + 1;
      perCal[id].reserves.push({ slotId: String(h[1]), data: _reuTxtData_(h[2]), inici: _reuTxtHora_(h[3]), fi: _reuTxtHora_(h[4]),
                                 nom: String(h[6]), email: String(h[7]), gEventId: String(h[8]),
                                 quan: String(h[9]), error: String(h[10]), passada: passada });
    } else if (!passada) {
      perCal[id].lliures++;
      // La llista de les que encara son lliures: fa falta per poder treure
      // una hora si a la mestra li surt un imprevist un dia concret.
      perCal[id].horesLliures.push({ slotId: String(h[1]), data: _reuTxtData_(h[2]),
                                     inici: _reuTxtHora_(h[3]), fi: _reuTxtHora_(h[4]) });
    }
  });

  /* Les hores de cada setmana de cada convocatòria, per poder reprogramar
     sense tornar-les a marcar. Les d'abans no en tenen de desades: es
     dedueixen de les hores que ja tenen. */
  var totesPerCal = {};
  hores.forEach(function (h) { (totesPerCal[String(h[0])] = totesPerCal[String(h[0])] || []).push(h); });

  var out = cals.map(function (f) {
    var c = _reuCalObj_(f);

    /* ⚠ EL PRIMER I L'ÚLTIM DIA ES MIREN DE LES HORES, NO DE LA FILA.

       En Pol, 22/10/2026, amb la v310 ja posada: «segueix sortint-me amb
       ja ha passat». I tenia raó. La fila guarda aquests dos dies, i
       només es tornaven a calcular en AFEGIR hores; la seva convocatòria
       ja tenia les d'octubre i novembre d'abans, o sigui que reprogramar
       no n'afegia cap de nova i la reparació no s'arribava a executar mai.

       Ara el que mana són les hores que hi ha de debò. Així s'adoba sola
       a la primera càrrega, sense que ningú hagi de tornar a fer res, i
       una fila endarrerida no pot tornar a deixar una convocatòria morta
       tenint hores lliures al davant. La fila es continua escrivint
       (veure `_reuDatesAlDia_`) perquè no quedi dient una cosa que no és. */
    var sevesH = totesPerCal[c.id] || [];
    if (sevesH.length) {
      var min = '', max = '';
      sevesH.forEach(function (h) {
        var d = _reuTxtData_(h[2]);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
        if (!min || d < min) min = d;
        if (!max || d > max) max = d;
      });
      if (min) c.desDe = min;
      if (max) c.finsA = max;
    }

    if (!c.perDia || !Object.keys(c.perDia).length) {
      c.perDia = _reuPerDiaDeLesHores_(totesPerCal[c.id] || [], c.durada, c.buffer);
      c.perDiaDeduit = Object.keys(c.perDia).length > 0;
    }
    var e = perCal[c.id] || { lliures: 0, ocupades: 0, reserves: [], passades: 0, horesLliures: [] };
    c.lliures = e.lliures; c.ocupades = e.ocupades; c.passades = e.passades;
    c.horesLliures = (e.horesLliures || []).sort(function (a, b) {
      return (a.data + a.inici).localeCompare(b.data + b.inici);
    });
    c.reserves = e.reserves.sort(function (a, b) {
      return (a.data + a.inici).localeCompare(b.data + b.inici);
    });
    c.enllac = _reuEnllac_(c.id);
    c.acabat = c.finsA && c.finsA < avui;
    return c;
  });
  // Els que ja han passat, al final
  out.sort(function (a, b) {
    if (a.acabat !== b.acabat) return a.acabat ? 1 : -1;
    return String(b.creat).localeCompare(String(a.creat));
  });
  return { ok: true, calendaris: out, avui: avui };
}

/* ---------- accions de la mestra ---------- */
function reunionsActiva(ss, calId, actiu) {
  var f = _reuCalFila_(ss, calId);
  if (!f) return { ok: false, error: 'Aquest calendari no hi és' };
  _reuCals_(ss).getRange(f.fila, 7).setValue(actiu ? 'si' : 'no');
  return { ok: true };
}

/* Allibera una hora reservada: treu l'event del calendari i la torna a
   deixar lliure. Ho fa amb el pany posat, com les reserves. */
function reunionsAllibera(ss, calId, slotId) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (e) { return { ok: false, error: 'Torna-ho a provar en un moment' }; }
  try {
    var sh = _reuHores_(ss), n = sh.getLastRow();
    if (n < 2) return { ok: false, error: 'No hi ha hores' };
    var v = sh.getRange(2, 1, n - 1, REU_CAP_HORES.length).getValues();
    for (var i = 0; i < v.length; i++) {
      if (String(v[i][0]) !== String(calId) || String(v[i][1]) !== String(slotId)) continue;
      /* El mateix al revés: alliberar una hora que ja era lliure deia «Hora
         alliberada» i no havia fet res (segona auditoria, 8/9/2026). */
      if (String(v[i][5]) !== 'ocupat') {
        return { ok: false, error: 'Aquesta hora ja estava lliure. Refresca la pàgina per veure-la tal com és ara.' };
      }
      var gId = String(v[i][8]);
      if (gId) { try { Calendar.Events.remove('primary', gId); } catch (e) {} }
      sh.getRange(i + 2, 6, 1, 6).setValues([['lliure', '', '', '', '', '']]);
      SpreadsheetApp.flush();
      return { ok: true };
    }
    return { ok: false, error: 'Aquesta hora no hi és' };
  } finally { lock.releaseLock(); }
}

/* Torna a intentar posar al calendari una reserva que va fallar. */
function reunionsReintenta(ss, calId, slotId) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (e) { return { ok: false, error: 'Torna-ho a provar en un moment' }; }
  try {
    var f = _reuCalFila_(ss, calId);
    if (!f) return { ok: false, error: 'Aquest calendari no hi és' };
    var cal = _reuCalObj_(f.v);
    var sh = _reuHores_(ss), n = sh.getLastRow();
    var v = sh.getRange(2, 1, n - 1, REU_CAP_HORES.length).getValues();
    for (var i = 0; i < v.length; i++) {
      if (String(v[i][0]) !== String(calId) || String(v[i][1]) !== String(slotId)) continue;
      if (String(v[i][8])) return { ok: true, ja: true };
      /* ⚠ CREAVA UNA REUNIÓ FANTASMA AMB UNA HORA QUE JA ERA LLIURE.

         Segona auditoria (8/9/2026). Aquí només es mirava si ja hi havia
         event, no si l'hora encara estava reservada. Si entremig la família
         havia anul·lat —o la mestra l'havia alliberada en una altra
         pestanya—, «Tornar-ho a provar» posava igualment una reunió al
         Google Calendar, amb el nom d'algú que ja no ve, i deixava l'hora
         mig ocupada sense que ningú la pogués tornar a reservar. */
      if (String(v[i][5]) !== 'ocupat') {
        return { ok: false, error: 'Aquesta hora ja no té ningú: o l\'has alliberada tu, o ' +
                 'la família l\'ha deixada. No hi he posat res al calendari.' };
      }
      // Pels ajudants també: si no, el "Tornar-ho a provar" tornaria a
      // muntar l'event amb el text de 1899 i tornaria a fallar sempre.
      var r = _reuCreaEvent_(cal, _reuTxtData_(v[i][2]), _reuTxtHora_(v[i][3]),
                             _reuTxtHora_(v[i][4]), String(v[i][6]), String(v[i][7]));
      sh.getRange(i + 2, 9).setValue(r.gEventId || '');
      sh.getRange(i + 2, 11).setValue(r.error || '');
      SpreadsheetApp.flush();
      return r.gEventId ? { ok: true } : { ok: false, error: r.error || 'No s\'ha pogut posar al calendari' };
    }
    return { ok: false, error: 'Aquesta hora no hi és' };
  } finally { lock.releaseLock(); }
}

/* Esborra un calendari sencer. Les hores reservades i els seus events del
   Google Calendar també, perquè si no li quedarien reunions fantasma. */
function reunionsEsborra(ss, calId) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (e) { return { ok: false, error: 'Torna-ho a provar en un moment' }; }
  try {
    var shH = _reuHores_(ss), n = shH.getLastRow(), esborratsEvents = 0;
    if (n >= 2) {
      var v = shH.getRange(2, 1, n - 1, REU_CAP_HORES.length).getValues();
      // Abans es feia deleteRow() DINS del bucle: amb 16 hores eren 16
      // viatges a Google d'un en un i l'esborrat trigava una eternitat.
      // Ara es queda el que NO s'esborra i es reescriu el bloc sencer:
      // dues crides, tant si són 16 hores com si en són 300.
      var queden = [];
      for (var i = 0; i < v.length; i++) {
        if (String(v[i][0]) === String(calId)) {
          var gId = String(v[i][8]);
          if (gId) { try { Calendar.Events.remove('primary', gId); esborratsEvents++; } catch (e) {} }
          continue;
        }
        queden.push(v[i]);
      }
      if (queden.length !== v.length) {
        if (queden.length) shH.getRange(2, 1, queden.length, REU_CAP_HORES.length).setValues(queden);
        var sobren = v.length - queden.length;
        if (sobren > 0) shH.deleteRows(2 + queden.length, sobren);
      }
    }
    var f = _reuCalFila_(ss, calId);
    if (f) _reuCals_(ss).deleteRow(f.fila);
    SpreadsheetApp.flush();
    /* ⚠ Amb una convocatòria que ja no hi era (esborrada des d'un altre
       dispositiu) es tornava un ok pelat i l'app deia «Calendari esborrat»:
       la mestra es pensava que acabava d'esborrar hores que ja no existien
       (auditoria 6/9/2026). */
    return { ok: true, eventsEsborrats: esborratsEvents, jaNoHiEra: !f };
  } finally { lock.releaseLock(); }
}

/* ---------- crear l'event al Google Calendar ---------- */
function _reuCreaEvent_(cal, data, inici, fi, nom, email) {
  var tz = _gTz_();
  var ev = {
    summary: cal.titol + ' — ' + nom,
    description: 'Reunió reservada des de l\'app.\n\nPersona: ' + nom +
                 (email ? '\nCorreu: ' + email : '') +
                 (cal.descripcio ? '\n\n' + cal.descripcio : ''),
    start: { dateTime: data + 'T' + inici + ':00', timeZone: tz },
    end:   { dateTime: data + 'T' + fi + ':00',    timeZone: tz },
    /* ⚠ SENSE RECORDATORI, LA REUNIÓ PASSAVA DE LLARG (en Pol, 14/11/2026:
       «si no em presento a les reunions em portarà molts problemes»). Un
       event que es crea al teu propi calendari no avisa de res si no porta
       recordatoris: un correu el dia abans i un avís al mòbil mitja hora
       abans. */
    reminders: { useDefault: false, overrides: [
      { method: 'email', minutes: 24 * 60 },
      { method: 'popup', minutes: 30 }
    ] }
  };
  if (cal.lloc) ev.location = cal.lloc;
  if (email && cal.avisar) ev.attendees = [{ email: email }];
  try {
    var creat = _gRetry_(function () {
      return Calendar.Events.insert(ev, 'primary',
        (email && cal.avisar) ? { sendUpdates: 'all' } : { sendUpdates: 'none' });
    });
    return { gEventId: creat.id };
  } catch (e) {
    /* Si Google diu que no, guardem PROU informació per saber per què. Amb
       un "Bad Request" pelat no es pot fer res: cal saber què li enviàvem.
       I si el problema és el convidat, es torna a provar SENSE convidat:
       val més que l'event hi sigui i la família no rebi la invitació, que
       no que no hi hagi res al calendari de la mestra. */
    var msg = String((e && e.message) || e);
    if (ev.attendees) {
      try {
        var creat2 = _gRetry_(function () {
          var sense = {};
          Object.keys(ev).forEach(function (k) { if (k !== 'attendees') sense[k] = ev[k]; });
          return Calendar.Events.insert(sense, 'primary', { sendUpdates: 'none' });
        });
        return { gEventId: creat2.id,
                 error: 'L\'event és al teu calendari, però NO s\'ha pogut convidar ' +
                        (email || 'la família') + ': ' + msg.slice(0, 150) };
      } catch (e2) { msg += ' | i sense convidat també falla: ' + String((e2 && e2.message) || e2); }
    }
    /* I si el que no li agrada són els recordatoris, val més l'event sense
       recordatoris que cap event: el correu de la reserva ja li diu igual. */
    if (ev.reminders) {
      try {
        var creat3 = _gRetry_(function () {
          var nu = {};
          Object.keys(ev).forEach(function (k) { if (k !== 'attendees' && k !== 'reminders') nu[k] = ev[k]; });
          return Calendar.Events.insert(nu, 'primary', { sendUpdates: 'none' });
        });
        return { gEventId: creat3.id,
                 error: 'L\'event és al teu calendari, però sense recordatoris' +
                        (ev.attendees ? ' ni invitació a la família' : '') + ': ' + msg.slice(0, 150) };
      } catch (e3) { msg += ' | i sense recordatoris també falla: ' + String((e3 && e3.message) || e3); }
    }
    return { error: (msg + '  [' + ev.start.dateTime + ' → ' + ev.end.dateTime +
                     ', zona ' + tz + ']').slice(0, 400) };
  }
}

/* ============================================================
   RESERVAR — la part on no hi pot haver cap error
   Crida't NOMÉS des de reuPublicReserva (pàgina pública).
   ============================================================ */
function _reuReserva_(calId, slotId, nom, email) {
  nom = String(nom || '').trim();
  email = String(email || '').trim();
  if (nom.length < 3) return { ok: false, error: 'Escriu el teu nom i cognoms.' };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'Escriu un correu electrònic vàlid.' };

  var lock = LockService.getScriptLock();
  // waitLock, no tryLock: si hi ha algú reservant, s'espera el torn.
  try { lock.waitLock(28000); }
  catch (e) { return { ok: false, error: 'Hi ha algú altre reservant en aquest moment. Torna-ho a provar en uns segons.' }; }

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var f = _reuCalFila_(ss, calId);
    if (!f) return { ok: false, error: 'Aquest calendari de reunions no existeix.' };
    var cal = _reuCalObj_(f.v);
    if (!cal.actiu) return { ok: false, error: 'Aquest calendari està tancat: ja no s\'hi poden reservar hores.' };

    var sh = _reuHores_(ss), n = sh.getLastRow();
    if (n < 2) return { ok: false, error: 'Aquest calendari no té hores.' };
    var v = sh.getRange(2, 1, n - 1, REU_CAP_HORES.length).getValues();

    // La fila d'aquesta franja, LLEGIDA ARA (no el que digui el navegador)
    var idx = -1;
    for (var i = 0; i < v.length; i++) {
      if (String(v[i][0]) === String(calId) && String(v[i][1]) === String(slotId)) { idx = i; break; }
    }
    if (idx === -1) return { ok: false, error: 'Aquesta hora ja no hi és.' };

    /* ⚠ EL LÍMIT PER PERSONA ES MENJAVA EL MISSATGE TRANQUIL·LITZADOR.

       Segona auditoria (8/9/2026). Això era ABANS de mirar si la franja ja
       era d'aquesta mateixa família. Amb el límit per defecte (1 hora per
       persona), una família que tornés a prémer «Reservar» sobre la SEVA
       hora —perquè el mòbil ha canviat de wifi a dades i no ha vist la
       confirmació— rebia «Ja tens 1 hora reservada» com un ERROR vermell, i
       la resposta `jaEraTeva` que es va escriure el 6/9 no s'executava mai:
       era codi mort.

       El límit s'ha de comprovar DESPRÉS de saber si aquesta hora ja és
       seva: si ho és, no n'està demanant cap de nova. */
    var jaEsSeva = String(v[idx][5]) === 'ocupat' &&
                   String(v[idx][7]).toLowerCase() === String(email).toLowerCase();
    if (cal.maxPersona > 0 && !jaEsSeva) {
      var seves = 0;
      for (var k = 0; k < v.length; k++) {
        if (String(v[k][0]) === String(calId) && String(v[k][5]) === 'ocupat' &&
            String(v[k][7]).toLowerCase() === email.toLowerCase()) seves++;
      }
      if (seves >= cal.maxPersona) {
        return { ok: false, error: 'Ja tens ' + seves + ' hora' + (seves > 1 ? 'es' : '') +
                 ' reservada' + (seves > 1 ? 'es' : '') + ' amb aquest correu.' };
      }
    }
    if (String(v[idx][5]) === 'ocupat') {
      /* ⚠ «L'ACABA D'AGAFAR UNA ALTRA PERSONA» QUAN ERA LA SEVA.

         Trobat a l'auditoria del 6/9/2026. Si la resposta es perdia pel camí
         (el mòbil canvia de wifi a dades, la pàgina es refà) la família tornava
         a prémer «Reservar» damunt de la SEVA hora, ja desada, i se li deia que
         algú altre l'hi havia pres. Es quedava sense reservar-ne cap altra —
         perquè creia que ja no en tenia— o en reservava una segona.

         La reserva porta el correu al costat: si el correu és el mateix, l'hora
         és SEVA i se li ha de dir així. */
      if (String(v[idx][7] || '').trim().toLowerCase() === email.toLowerCase()) {
        return { ok: true, jaEraTeva: true, slotId: slotId,
                 data: _reuTxtData_(v[idx][2]), inici: _reuTxtHora_(v[idx][3]),
                 fi: _reuTxtHora_(v[idx][4]), nom: String(v[idx][6] || nom),
                 missatge: 'Aquesta hora ja la teníeu reservada amb aquest correu: ' +
                           'no cal que feu res més. Si no hi podeu venir, responeu el correu ' +
                           'amb què us han enviat l\'enllaç.' };
      }
      return { ok: false, error: 'Ho sentim: aquesta hora l\'acaba d\'agafar una altra persona. Tria\'n una altra.', ocupada: true };
    }

    // Han de passar pels ajudants SÍ O SÍ: amb aquests valors s'hi munta
    // l'event del Google Calendar (data + "T" + hora). Si hi arriba el text
    // que el full torna per a un valor d'hora ("Sat Dec 30 1899 17:00:00
    // GMT+0014 …"), l'event no es pot crear: la família es pensa que té
    // hora i a la mestra no li surt res al calendari.
    var data = _reuTxtData_(v[idx][2]), inici = _reuTxtHora_(v[idx][3]), fi = _reuTxtHora_(v[idx][4]);

    /* ⚠ Una hora que l'app no sap a quin dia va NO es pot reservar.
       Amb una data que no s'entén, `_reuData_` dona una data invàlida i
       totes les comprovacions de sota (ja ha passat, solapament) passen
       de llarg amb un NaN: la família rebia «✅ Hora reservada» sense dia,
       i a la mestra no li sortia res al calendari (auditoria 6/9/2026). */
    var _quan = _reuData_(data, inici);
    if (!_quan || isNaN(_quan.getTime())) {
      return { ok: false, error: 'Aquesta hora no té una data que es pugui llegir. ' +
               'Tria\'n una altra i avisa qui t\'ha enviat l\'enllaç.' };
    }

    // Ja ha passat?
    if (_quan.getTime() < Date.now()) {
      return { ok: false, error: 'Aquesta hora ja ha passat.' };
    }

    // Cap altra franja ocupada d'aquest calendari s'hi pot solapar.
    // (Per construcció no hi hauria d'haver solapaments, però això ho
    //  comprova de debò en comptes de confiar-hi.)
    var iniM = _reuMinuts_(inici), fiM = _reuMinuts_(fi);
    for (var j = 0; j < v.length; j++) {
      if (j === idx) continue;
      if (String(v[j][5]) !== 'ocupat') continue;
      if (_reuTxtData_(v[j][2]) !== data) continue;   // comparar text amb text
      var a0 = _reuMinuts_(_reuTxtHora_(v[j][3])), a1 = _reuMinuts_(_reuTxtHora_(v[j][4]));
      if (iniM < a1 && a0 < fiM) {
        return { ok: false, error: 'Aquesta hora es trepitja amb una reunió ja reservada. Tria\'n una altra.', ocupada: true };
      }
    }

    // I res del calendari de la mestra s'hi pot solapar tampoc
    var xoc = _reuXoca_(data, inici, fi);
    if (xoc) return { ok: false, error: 'Aquesta hora ja no està disponible. Tria\'n una altra.', ocupada: true };

    /* PORTA TANCADA: es marca ocupada i es confirma al full ABANS de
       tocar el Google Calendar. Si el Calendar falla, l'hora es queda
       ocupada i s'apunta l'error: mai dues persones a la mateixa hora. */
    var ara = Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm');
    sh.getRange(idx + 2, 6, 1, 5).setValues([['ocupat', nom, email, '', ara]]);
    SpreadsheetApp.flush();

    var r = _reuCreaEvent_(cal, data, inici, fi, nom, email);
    sh.getRange(idx + 2, 9).setValue(r.gEventId || '');
    sh.getRange(idx + 2, 11).setValue(r.error || '');
    SpreadsheetApp.flush();

    return { ok: true, data: data, inici: inici, fi: fi, titol: cal.titol, lloc: cal.lloc,
             missatge: cal.missatge, alCalendari: !!r.gEventId };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================
   PÀGINA PÚBLICA
   Qui reserva no té l'app ni cap token: l'enllaç ja és la clau
   (l'id del calendari són 22 caràcters a l'atzar).
   Es serveix des de l'Apps Script, així que funciona per a
   qualsevol, sense instal·lar res.
   ============================================================ */

// Crides que fa la pàgina pública (google.script.run). NO demanen token.
/* ⚠ LA PÀGINA DE LES FAMÍLIES TRIGAVA UNA ETERNITAT A CARREGAR.

   En Pol, 12/11/2026: «la persona que ho rep, la família, rep un llistat
   enorme, primer de tot que tarda moltíssim a carregar».

   El perquè era aquí: per a CADA hora lliure es preguntava al Google
   Calendar si xocava amb res (`_reuXoca_`), i cada pregunta és un viatge a
   Google. Amb tres setmanes d'hores de deu minuts són dues-centes crides
   abans de poder ensenyar res: minuts d'espera mirant una pàgina en blanc.

   Ara es demana el calendari UNA vegada per a tot el període i els
   solapaments es miren a la memòria. De dues-centes crides a una.

   Torna una llista d'estones ocupades en mil·lisegons, o `null` si el
   calendari no s'ha pogut llegir —que NO és el mateix que «no hi ha res»:
   qui ho cridi ha de distingir-ho. */
function _reuOcupades_(desDe, finsA) {
  var out = [];
  try {
    var pagina = null, voltes = 0;
    do {
      var q = {
        timeMin: _reuISO_(desDe), timeMax: _reuISO_(finsA),
        singleEvents: true, maxResults: 2500, orderBy: 'startTime'
      };
      if (pagina) q.pageToken = pagina;
      var r = Calendar.Events.list('primary', q);
      (r.items || []).forEach(function (it) {
        if (it.status === 'cancelled') return;
        if (it.transparency === 'transparent') return;       // marcat com a "lliure"
        if (it.start && it.start.date) return;                // de tot el dia: no bloqueja una hora
        // Si ella hi ha dit que no hi va, no compta
        var jo = (it.attendees || []).filter(function (a) { return a.self; })[0];
        if (jo && jo.responseStatus === 'declined') return;
        var i = new Date(it.start.dateTime).getTime();
        var f = new Date(it.end.dateTime).getTime();
        if (isNaN(i) || isNaN(f)) return;
        out.push({ i: i, f: f });
      });
      pagina = r.nextPageToken;
      voltes++;
    } while (pagina && voltes < 10);
    return out;
  } catch (e) {
    return null;   // no s'ha pogut llegir: ho ha de saber qui ho crida
  }
}

function reuPublicInfo(calId) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var f = _reuCalFila_(ss, calId);
    if (!f) return { ok: false, error: 'Aquest enllaç no és vàlid.' };
    var cal = _reuCalObj_(f.v);
    var sh = _reuHores_(ss), n = sh.getLastRow();
    var lliures = [];
    /* Primer es recullen les candidates del full (sense tocar el calendari) i
       després es demana el calendari UNA sola vegada per a tot el període.
       Veure `_reuOcupades_`. */
    var caps = [];
    if (n >= 2) {
      var v = sh.getRange(2, 1, n - 1, REU_CAP_HORES.length).getValues();
      var ara = Date.now();
      v.forEach(function (h) {
        if (String(h[0]) !== String(calId)) return;
        if (String(h[5]) !== 'lliure') return;                 // ocupada: no es mostra
        var _data = _reuTxtData_(h[2]), _ini = _reuTxtHora_(h[3]), _fi = _reuTxtHora_(h[4]);

        /* ⚠ NO S'OFEREIX EL QUE NO ES POT RESERVAR (auditoria 6/9/2026).

           1. Hores que l'app no sap a quin dia van. Si la fila del full té
              una data que no s'entén, `_reuData_` dona una data invàlida:
              abans passaven totes les comprovacions (ni «ja ha passat» ni el
              solapament no valen amb un NaN), s'oferien com a «Sense data» i
              la família rebia una confirmació sense dia. Ara no surten.
           2. Hores que xoquen amb una cosa que la mestra ja té al calendari.
              S'oferien igualment i, en triar-les, el servidor les rebutjava:
              la família tornava a la llista, hi tornava a sortir la mateixa
              hora, i així sense sortida. */
        var _quan = _reuData_(_data, _ini);
        if (!_quan || isNaN(_quan.getTime())) return;          // data que no s'entén
        if (_quan.getTime() < ara) return;                     // ja passada
        var _fins = _reuData_(_data, _fi);
        if (!_fins || isNaN(_fins.getTime())) return;

        caps.push({ slotId: String(h[1]), data: _data, inici: _ini, fi: _fi,
                    i: _quan.getTime(), f: _fins.getTime() });
      });
    }

    /* ⚠ SI EL CALENDARI NO ES POT LLEGIR, NO S'OFEREIX RES.

       És la decisió de sempre (abans era per hora): val més no oferir una
       hora que posar-li a la mestra una reunió a sobre d'una altra cosa. El
       que canvia és que ara, amb una sola crida, un error ho tapa tot: per
       això es diu a la pàgina amb `calendariKO`, i aquella explica que es
       torni a provar d'aquí a una estona. Abans la família no sabia per què
       havien desaparegut les hores. */
    var calendariKO = false;
    if (caps.length) {
      var minI = caps[0].i, maxF = caps[0].f;
      caps.forEach(function (c) { if (c.i < minI) minI = c.i; if (c.f > maxF) maxF = c.f; });
      var ocupades = _reuOcupades_(new Date(minI), new Date(maxF));
      if (ocupades === null) {
        // Un segon intent: una fallada de xarxa sol ser cosa d'un moment.
        Utilities.sleep(700);
        ocupades = _reuOcupades_(new Date(minI), new Date(maxF));
      }
      if (ocupades === null) { calendariKO = true; caps = []; }
      else {
        caps.forEach(function (c) {
          for (var k = 0; k < ocupades.length; k++) {
            if (c.i < ocupades[k].f && ocupades[k].i < c.f) return;   // se solapen
          }
          lliures.push({ slotId: c.slotId, data: c.data, inici: c.inici, fi: c.fi });
        });
      }
    }
    lliures.sort(function (a, b) { return (a.data + a.inici).localeCompare(b.data + b.inici); });
    /* ⚠ AMB EL CALENDARI TANCAT ENCARA S'ENVIAVEN TOTES LES HORES.

       Trobat a l'auditoria del 6/9/2026: quan la mestra tancava les reserves,
       la pàgina ho deia però el servidor seguia enviant al navegador la
       llista sencera d'hores lliures. Qui mirés la resposta veia l'agenda de
       la mestra igualment. Si està tancat, no hi ha res a triar: no s'envia. */
    if (!cal.actiu) lliures = [];
    return { ok: true, titol: cal.titol, descripcio: cal.descripcio, lloc: cal.lloc,
             durada: cal.durada, actiu: cal.actiu, hores: lliures,
             calendariKO: calendariKO, missatge: cal.missatge };
  } catch (e) {
    return { ok: false, error: 'Hi ha hagut un problema. Torna-ho a provar.' };
  }
}

function reuPublicReserva(calId, slotId, nom, email) {
  var r;
  try { r = _reuReserva_(calId, slotId, nom, email); }
  catch (e) { return { ok: false, error: 'Hi ha hagut un problema. Torna-ho a provar.' }; }
  /* Fora del pany: el correu triga un segon i la família que reserva després
     no ha d'esperar-lo. Si el correu falla, la reserva ja és feta igual. */
  if (r && r.ok && !r.jaEraTeva) {
    try { _reuAvisaMestra_(r, String(nom || '').trim(), String(email || '').trim()); } catch (e) {}
  }
  return r;
}

/* ============================================================
   AVISAR LA MESTRA DE CADA RESERVA
   ------------------------------------------------------------
   ⚠ NO SE N'ASSABENTAVA FINS QUE NO OBRIA L'EINA (en Pol, 14/11/2026:
   «em reserven hores de reunió i no rebo ni correus ni res… si no entro a
   dins de l'eina no ho veig»). La reserva es desava i l'event anava al seu
   calendari, però un event que es crea al teu propi calendari no t'envia
   cap correu. Ara, a cada reserva nova, li arriba un correu; si li respon,
   la resposta va a la família.
   ============================================================ */
function _reuDiaLlarg_(data) {
  var m = String(data || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(data || '');
  var d = new Date(+m[1], +m[2] - 1, +m[3], 12, 0, 0);
  return _ESM_DIES[d.getDay()] + ' ' + (+m[3]) + ' ' +
         (/^[aeiouà]/.test(_ESM_MESOS[d.getMonth()]) ? 'd\'' : 'de ') + _ESM_MESOS[d.getMonth()];
}
function _reuAvisaMestra_(r, nom, email) {
  var a = _loginAmo();
  if (!a || a.indexOf('@') === -1) return false;
  var dia = _reuDiaLlarg_(r.data);
  var esc = function (t) { return String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var calTxt = r.alCalendari
    ? 'Ja la tens al teu Google Calendar, amb un recordatori el dia abans i mitja hora abans.'
    : '⚠ No s\'ha pogut posar al teu Google Calendar: apunta-te-la a mà. A l\'app, a Convocar reunions, la veuràs marcada.';
  var html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#2A2124;line-height:1.55">' +
    '<p><strong>' + esc(nom) + '</strong> ha reservat una hora' + (r.titol ? ' de <strong>' + esc(r.titol) + '</strong>' : '') + '.</p>' +
    '<table style="border-collapse:collapse;margin:8px 0 14px">' +
    '<tr><td style="padding:3px 14px 3px 0;color:#7E6070">Dia</td><td style="padding:3px 0"><strong>' + esc(dia) + '</strong></td></tr>' +
    '<tr><td style="padding:3px 14px 3px 0;color:#7E6070">Hora</td><td style="padding:3px 0"><strong>' + esc(r.inici) + ' – ' + esc(r.fi) + '</strong></td></tr>' +
    (r.lloc ? '<tr><td style="padding:3px 14px 3px 0;color:#7E6070">Lloc</td><td style="padding:3px 0">' + esc(r.lloc) + '</td></tr>' : '') +
    '<tr><td style="padding:3px 14px 3px 0;color:#7E6070">Correu</td><td style="padding:3px 0">' + esc(email) + '</td></tr>' +
    '</table>' +
    '<p>' + esc(calTxt) + '</p>' +
    '<p style="color:#7E6070;font-size:13px">Si li respons aquest correu, la resposta li arriba a la família.</p>' +
    '</div>';
  MailApp.sendEmail({
    to: a,
    replyTo: email || a,
    subject: 'Reunió reservada: ' + nom + ' · ' + dia + ' a les ' + r.inici,
    htmlBody: html,
    body: nom + ' ha reservat una hora' + (r.titol ? ' de «' + r.titol + '»' : '') + '.\n\n' +
          'Dia: ' + dia + '\nHora: ' + r.inici + ' – ' + r.fi + (r.lloc ? '\nLloc: ' + r.lloc : '') +
          '\nCorreu: ' + email + '\n\n' + calTxt,
    name: 'Reunions · Vedruna Escorial Vic'
  });
  return true;
}

/* Les reserves que encara han de venir, per a l'avís de l'Inici. Només es
   llegeix: si el full no hi és, no es crea. */
function _reuProperes_(ss) {
  var sh = ss.getSheetByName(REU_HORES);
  if (!sh || sh.getLastRow() < 2) return [];
  var v = sh.getRange(2, 1, sh.getLastRow() - 1, REU_CAP_HORES.length).getValues();
  var tz = _gTz_();
  var avui = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var titols = {};
  try {
    var shc = ss.getSheetByName(REU_CALS);
    if (shc && shc.getLastRow() >= 2) {
      shc.getRange(2, 1, shc.getLastRow() - 1, 2).getValues()
        .forEach(function (f) { titols[String(f[0])] = String(f[1] || ''); });
    }
  } catch (e) {}
  var out = [];
  for (var i = 0; i < v.length; i++) {
    if (String(v[i][5]) !== 'ocupat') continue;
    var d = _reuTxtData_(v[i][2]);
    if (!d || d < avui) continue;
    var res = v[i][9];
    res = (res instanceof Date) ? Utilities.formatDate(res, tz, 'yyyy-MM-dd HH:mm') : String(res || '');
    out.push({ calId: String(v[i][0]), slotId: String(v[i][1]), data: d,
               inici: _reuTxtHora_(v[i][3]), fi: _reuTxtHora_(v[i][4]),
               nom: String(v[i][6] || ''), titol: titols[String(v[i][0])] || '',
               reservat: res, alCalendari: !!String(v[i][8] || '') });
  }
  out.sort(function (a, b) { return (a.data + a.inici) < (b.data + b.inici) ? -1 : 1; });
  return out.slice(0, 60);
}

/* La pagina que es veu quan l enllac ha arribat tallat. Ha de dir que fer, no
   ensenyar un error tecnic. */
function _reuPaginaTallada_() {
  return '<!DOCTYPE html><html lang="ca"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Enllaç incomplet</title><style>' +
    'body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;' +
    'background:#FAF7F8;color:#2A2124;line-height:1.6;padding:26px}' +
    '.c{max-width:520px;margin:0 auto;background:#fff;border:1px solid #EADFE2;' +
    'border-radius:14px;padding:26px}' +
    'h1{font-size:21px;color:#4A1520;margin:0 0 10px}p{margin:0 0 10px}' +
    '</style></head><body><div class="c">' +
    '<h1>Aquest enllaç ha arribat tallat</h1>' +
    '<p>No hi ha manera de saber quina reunió és: al final de l’adreça hi falta el codi.</p>' +
    '<p>Copieu tot l’enllaç del correu (de vegades el correu el parteix en dues línies) ' +
    'o demaneu-lo un altre cop a la mestra.</p>' +
    '</div></body></html>';
}

function _reuPaginaHtml_(calId) {
  var h = ''
  + '<!DOCTYPE html><html lang="ca"><head><meta charset="utf-8">'
  + '<meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<title>Reservar hora</title><style>'
  /* ⚠ El gris de la pàgina de les famílies era #8A7F82: 3,86:1 sobre blanc,
     per sota del 4,5:1 que demana la norma, i s'hi fa servir per a la
     descripció, les metadades i les pistes —o sigui, per a mig text de la
     pàgina— a 12,5-13 px. Aquest arriba a 5,3:1 (segona auditoria, 8/9/2026). */
  + ':root{--g:#7A1E2E;--c:#C01E4B;--gd:#4A1520;--soft:#FBEAED;--bd:#EADFE2;--tx:#2A2124;--mu:#6E6367}'
  + '*{box-sizing:border-box;margin:0;padding:0}'
  + 'body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#FAF7F8;color:var(--tx);line-height:1.6;padding:18px}'
  + '.w{max-width:620px;margin:0 auto}'
  /* ⚠ UNA SETMANA SENCERA NO HI CAP EN 620 PÍXELS.

     Amb l'amplada de sempre, a un ordinador la graella sortia tallada i
     s'havia de rellliscar de costat per veure el divendres —justament el que
     es volia evitar—. Mentre es veu la graella la targeta s'eixampla; el
     formulari i la confirmació es queden estrets, que és on es llegeix
     millor. Al mòbil no canvia res: ja no hi arriba. */
  + '.w.ample{max-width:1000px}'
  + '#sota{max-width:560px}'
  + '.card{background:#fff;border:1px solid var(--bd);border-radius:14px;padding:22px;box-shadow:0 1px 3px rgba(0,0,0,.04)}'
  + 'h1{font-size:23px;color:var(--gd);line-height:1.25;margin-bottom:6px}'
  + '.desc{color:var(--mu);margin-bottom:4px;white-space:pre-wrap}'
  /* ⚠ El missatge que escriu la mestra sortia tot en un bloc: els salts de
     linia es perdien i les instruccions («porteu el carnet», «entreu per la
     porta del carrer») quedaven enganxades (auditoria 6/9/2026). */
  + '.hint{white-space:pre-wrap}'
  + '.meta{font-size:13px;color:var(--mu);margin-top:10px;padding-top:10px;border-top:1px solid var(--bd)}'
  + '.dia{margin-top:20px}'
  + '.dia h2{font-size:14px;color:var(--g);text-transform:uppercase;letter-spacing:.05em;margin-bottom:9px}'
  + '.hores{display:flex;flex-wrap:wrap;gap:8px}'
  + 'button.h{font:inherit;font-weight:700;font-size:15px;background:#fff;color:var(--g);border:1.5px solid var(--bd);'
  + 'border-radius:9px;padding:11px 15px;cursor:pointer;min-width:88px;min-height:46px}'
  + 'button.h:hover{border-color:var(--c);background:var(--soft)}'
  + 'button.h:focus-visible{outline:3px solid var(--c);outline-offset:2px}'
  + '.btn{font:inherit;font-weight:700;background:var(--c);color:#fff;border:0;border-radius:9px;padding:13px 20px;cursor:pointer;min-height:48px;width:100%}'
  + '.btn[disabled]{opacity:.55;cursor:not-allowed}'
  + '.btn2{background:#fff;color:var(--g);border:1.5px solid var(--bd)}'
  + 'label{display:block;font-weight:700;font-size:14px;margin:14px 0 5px}'
  + 'input{font:inherit;width:100%;padding:12px;border:1.5px solid var(--bd);border-radius:9px;min-height:46px}'
  + 'input:focus{outline:3px solid var(--c);outline-offset:1px;border-color:var(--c)}'
  + '.tria{background:var(--soft);border-left:4px solid var(--c);padding:12px 15px;border-radius:0 9px 9px 0;margin-bottom:6px;font-weight:700;color:var(--gd)}'
  + '.err{background:#FEF3C7;border-left:4px solid #D97706;padding:12px 15px;border-radius:0 9px 9px 0;margin:14px 0;color:#92400E}'
  + '.ok{text-align:center;padding:10px 0}.ok .tic{font-size:44px;line-height:1}'
  + '.buit{text-align:center;color:var(--mu);padding:26px 0}'
  + '.carregant{text-align:center;color:var(--mu);padding:30px 0}'
  + '.hint{font-size:12.5px;color:var(--mu);margin-top:6px}'
  + 'button.d{font:inherit;display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;'
  + 'background:#fff;color:var(--gd);border:1.5px solid var(--bd);border-radius:9px;padding:13px 15px;'
  + 'cursor:pointer;min-height:52px;margin-bottom:8px;text-align:left;font-weight:700;font-size:15px}'
  + 'button.d:hover{border-color:var(--c);background:var(--soft)}'
  + 'button.d:focus-visible{outline:3px solid var(--c);outline-offset:2px}'
  + 'button.d em{font-style:normal;font-weight:400;font-size:13px;color:var(--mu);white-space:nowrap}'
  /* ⚠ AMB LECTOR DE PANTALLA NO ES SABIA QUE L HORA HAVIA QUEDAT RESERVADA.

     Segona auditoria (8/9/2026): a cada pas es refa `app.innerHTML` sencer,
     el focus se n va al principi del document i res no anuncia el canvi. La
     familia que fa servir un lector premia «Reservar» i no sentia res: ni
     que anava be, ni que hi havia un error.

     `aria-live="polite"` fa que el lector llegeixi el que hi apareix, i
     `tabindex="-1"` permet posar-hi el focus des del codi despres de cada
     pas. Aixo no canvia res del que es veu. */
  /* ============================================================
     LA GRAELLA DE LA SETMANA
     ------------------------------------------------------------
     En Pol, 12/11/2026: «vull que la persona que rebi l'horari disponible ho
     vegi en el mateix format que el planning setmanal […] com si fos un
     Google Calendar […] si durant tot aquell dia no hi ha cap opció, que
     estigui tota d'un color com si estigués bloquejat».

     Abans era una llista de dies: s'obria un dia, es miraven les hores, es
     tancava, s'obria el següent… Amb tres setmanes, trobar un forat era
     anar obrint i tancant.

     ⚠ TRES COSES QUE DECIDEIXEN COM ESTÀ FET:
     · Les hores NO són de 9 a 5. La mestra n'ofereix fora del seu horari, i
       la graella es fa amb les hores que hi ha de debò, de la primera a
       l'última.
     · Dins d'una hora hi pot haver deu opcions (reunions de 10 minuts), i hi
       han de cabre totes: per això cada casella és una llista de pastilles
       que creix cap avall, no una sola casella.
     · Al mòbil no hi caben cinc dies. La graella rellisca de costat i la
       columna de les hores es queda enganxada, com a qualsevol calendari.
       No hi ha una segona pantalla per al mòbil: una de sola, que s'hi
       adapta, és una de sola per mantenir. */
  + '.setm{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:18px 0 10px}'
  + '.setm b{font-size:15px;color:var(--gd)}'
  + '.nav{font:inherit;font-weight:700;background:#fff;color:var(--g);border:1.5px solid var(--bd);'
  + 'border-radius:9px;min-width:46px;min-height:46px;cursor:pointer;font-size:17px}'
  + '.nav[disabled]{opacity:.35;cursor:not-allowed}'
  + '.nav:hover:not([disabled]){border-color:var(--c);background:var(--soft)}'
  + '.gscroll{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid var(--bd);border-radius:12px;background:#fff}'
  + '.g{display:grid;min-width:max-content}'
  + '.gc{border-bottom:1px solid #F0E8EA;border-right:1px solid #F0E8EA;padding:5px;min-height:48px}'
  + '.gh{position:sticky;top:0;z-index:3;background:var(--soft);font-weight:700;font-size:12.5px;color:var(--gd);'
  + 'text-align:center;padding:8px 5px;line-height:1.25;border-bottom:1px solid var(--bd)}'
  + '.gh small{display:block;font-weight:400;font-size:11px;color:var(--mu)}'
  + '.gh.capbuit{color:var(--mu);background:#F4F1F2}'
  + '.gt{position:sticky;left:0;z-index:2;background:#fff;font-size:12px;color:var(--mu);font-weight:700;'
  + 'text-align:right;padding:7px 8px;border-right:1px solid var(--bd);white-space:nowrap}'
  + '.gh.gt{z-index:4}'
  /* Les caselles sense cap opcio i els dies sencers sense cap hora: el mateix
     gris ratllat, perque es vegi d un cop d ull que alla no hi ha res a mirar. */
  /* Quan entre una fila i la següent hi ha hores saltades (de les 10 a les
     16, posem), la fila de sota porta una ratlla per sobre: es veu que allà
     al mig hi ha un tros de dia que no s'ofereix. */
  + '.gc.salt,.gt.salt{border-top:2px solid var(--bd)}'
  + '.gc.buida{background:repeating-linear-gradient(45deg,#F7F4F5,#F7F4F5 6px,#F2EDEE 6px,#F2EDEE 12px)}'
  + '.gc.diabuit{background:repeating-linear-gradient(45deg,#F2EDEE,#F2EDEE 6px,#EAE3E5 6px,#EAE3E5 12px)}'
  + '.pastilles{display:flex;flex-direction:column;gap:4px}'
  + 'button.p{font:inherit;font-weight:700;font-size:13px;background:#E8F6EE;color:#15603A;'
  + 'border:1.5px solid #BBE3CC;border-radius:7px;padding:7px 4px;cursor:pointer;min-height:36px;width:100%}'
  + 'button.p small{display:block;font-weight:400;font-size:10.5px;opacity:.9}'
  + 'button.p:hover{background:#D6EFE1;border-color:#15603A}'
  + 'button.p:focus-visible{outline:3px solid var(--c);outline-offset:2px}'
  + 'button.p.triat{background:var(--c);border-color:var(--c);color:#fff}'
  + '.llegenda{display:flex;flex-wrap:wrap;gap:10px 16px;margin-top:10px;font-size:12.5px;color:var(--mu)}'
  + '.llegenda i{display:inline-block;width:13px;height:13px;border-radius:4px;vertical-align:-2px;margin-right:5px;border:1.5px solid}'
  + '.l1{background:#E8F6EE;border-color:#BBE3CC}'
  + '.l2{background:var(--c);border-color:var(--c)}'
  + '.l3{background:#F2EDEE;border-color:#E3DADC}'
  + '.rellisca{font-size:12.5px;color:var(--mu);margin-top:8px}'
  + '.espera{text-align:center;padding:26px 6px}'
  + '.espera .rodona{width:38px;height:38px;border:4px solid var(--soft);border-top-color:var(--c);'
  + 'border-radius:50%;margin:0 auto 14px;animation:gira 1s linear infinite}'
  + '@keyframes gira{to{transform:rotate(360deg)}}'
  + '@media (prefers-reduced-motion:reduce){.espera .rodona{animation:none}}'
  + '.espera b{display:block;color:var(--gd);font-size:16px;margin-bottom:6px}'
  + '.espera p{color:var(--mu);font-size:13.5px;margin:6px auto 0;max-width:330px}'
  + '</style></head><body><div class="w"><div class="card" id="app" role="status" aria-live="polite" tabindex="-1">'
  + '<div class="espera"><div class="rodona"></div><b>Estem buscant les hores lliures</b>'
  + '<p id="espera2"></p></div>'
  + '</div></div><script>'
  /* ⚠ XSS REFLECTIT A L'ENLLAÇ QUE REBEN LES FAMÍLIES (auditoria 6/9/2026).

     `JSON.stringify` escapa les cometes, però NO escapa `</script>`: dins
     d'un bloc `<script>` el navegador tanca el bloc en veure aquella
     seqüència, digui el que digui el JSON. Amb un `?r=</script><script>…`
     s'executava el que volguessis a la pàgina de reserva, que és la que la
     mestra envia per correu a totes les famílies.

     Es tanca escapant també `<`, `>` i `&` a la cadena que s'hi encasta. El
     valor segueix sent el mateix per al JavaScript: `<` i `<` són el
     mateix caràcter. */
  /* DADES: el nom i el correu que la família ja ha escrit. Viuen només en
     aquesta pestanya i no s'envien enlloc; serveixen perquè, si ha de tornar
     a triar hora, no ho hagi de picar tot un altre cop. */
  + 'var CAL=' + _jsSegur_(String(calId)) + ';var INFO=null,TRIA=null,DADES={n:"",e:""};'
  + 'var PERDIA={},ORDRE=[],CAP="";'
  /* «15 d'octubre», no «15 de octubre». La pàgina de la família té la seva
     pròpia còpia de les dates i també hi sortia malament (auditoria 6/9/2026). */
  + 'function prep(m){return /^[aeiouàèéíòóú]/i.test(String(m||""))?"d\'"+m:"de "+m;}'
  + 'var DIES=["Diumenge","Dilluns","Dimarts","Dimecres","Dijous","Divendres","Dissabte"];'
  + 'var MESOS=["gener","febrer","març","abril","maig","juny","juliol","agost","setembre","octubre","novembre","desembre"];'
  + 'function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(m){return {"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[m];});}'
  // Les dates poden arribar com "2026-09-10" o, si aquest Apps Script encara
  // no s'ha redesplegat, com "Wed Sep 10 2026 00:00:00 GMT+0200 (…)". A una
  // família li sortia "Undefined NaN" com a nom del dia. Aquí s'entenen les
  // dues, i el que no s'entengui no s'ensenya malament.
  + 'function normData(v){var s=String(v==null?"":v).trim();'
  + 'if(/^\\d{4}-\\d{2}-\\d{2}$/.test(s))return s;'
  + 'var d=new Date(s);if(!isNaN(d.getTime())&&d.getFullYear()>2000){'
  + 'var p=function(n){return (n<10?"0":"")+n;};'
  + 'return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate());}return "";}'
  // L'hora es LLEGEIX del text, no s'interpreta: fer new Date() amb
  // "Sat Dec 30 1899 15:00:00 GMT+0014" i treure'n l'hora la mou mitja hora
  // pel desfasament horari d'aquell any (les 15:00 sortien com a 14:31).
  + 'function normHora(v){var s=String(v==null?"":v).trim();var m=s.match(/(\\d{1,2}):(\\d{2})/);'
  + 'if(m){var hh=Math.min(23,parseInt(m[1],10));return ("0"+hh).slice(-2)+":"+m[2];}return s;}'
  + 'function dataText(d){var s=normData(d);if(!s)return "";var p=s.split("-");'
  + 'var dt=new Date(+p[0],+p[1]-1,+p[2]);'
  + 'return DIES[dt.getDay()]+", "+(+p[2])+" "+prep(MESOS[+p[1]-1]);}'
  + 'function diaCurt(d){var s=normData(d);if(!s)return "";var p=s.split("-");'
  + 'var dt=new Date(+p[0],+p[1]-1,+p[2]);'
  + 'return DIES[dt.getDay()]+" "+(+p[2])+" "+prep(MESOS[+p[1]-1]);}'
  + 'var app=document.getElementById("app");'
  /* ⚠ L'ESPERA S'HA D'EXPLICAR.

     En Pol, 12/11/2026: «que surti un missatge maco, clar, vistós, que digui
     que és una cosa que tarda molt perquè està carregant moltes dades […]
     has de pensar que això ho solen rebre famílies amb poca experiència en
     el món online».

     Una pantalla quieta vol dir «està penjat». Aquí el text va canviant sol:
     als 3 segons diu per què triga, als 10 diu que no es tanqui i als 20 que
     de vegades Google va lent. No és una barra de progrés falsa: és dir el
     que passa. */
  + 'var tempsEspera=[];'
  + 'function diuEspera(t){var e=document.getElementById("espera2");if(e)e.textContent=t;}'
  + 'function esperaNeta(){tempsEspera.forEach(clearTimeout);tempsEspera=[];}'
  + 'function esperaComenca(){esperaNeta();'
  + 'tempsEspera.push(setTimeout(function(){diuEspera("Estem mirant hora per hora quines són lliures de debò. Triga uns segons.");},3000));'
  + 'tempsEspera.push(setTimeout(function(){diuEspera("Encara hi som. No tanquis la pàgina: quan acabi, et sortiran totes les hores de cop.");},10000));'
  + 'tempsEspera.push(setTimeout(function(){diuEspera("De vegades Google va lent. Tranquil·la: no s\'ha espatllat res, només cal esperar una mica més.");},20000));}'
  + 'function esperaPinta(){esperaComenca();'
  + 'app.innerHTML="<div class=\'espera\'><div class=\'rodona\'></div><b>Estem buscant les hores lliures</b><p id=\'espera2\'></p></div>";}'
  + 'function carrega(){esperaPinta();'
  + 'google.script.run.withSuccessHandler(function(r){esperaNeta();pinta(r);}).withFailureHandler(function(){'
  + 'esperaNeta();'
  + 'app.innerHTML="<div class=\'err\'>No s\'han pogut carregar les hores. Pot ser la connexió: espera uns segons i torna-ho a provar.</div>"'
  + '+"<button class=\'btn\' id=\'retry\' style=\'margin-top:12px\'>Torna-ho a provar</button>";'
  + 'var b=document.getElementById("retry");if(b)b.addEventListener("click",carrega);'
  + '}).reuPublicInfo(CAL);}'
  + 'function pinta(r){INFO=r;if(!r||!r.ok){app.innerHTML="<div class=\'err\'>"+esc((r&&r.error)||"Enllaç no vàlid")+"</div>";return;}'
  + 'var h="<h1>"+esc(r.titol)+"</h1>";'
  + 'if(r.descripcio)h+="<div class=\'desc\'>"+esc(r.descripcio)+"</div>";'
  + 'if(!r.actiu){h+="<div class=\'err\'>Aquest calendari està tancat: ja no s\'hi poden reservar hores.</div>";app.innerHTML=h;return;}'
  /* El calendari de la mestra no s'ha pogut llegir: no és que no hi hagi
     hores, és que ara mateix no se sap quines són lliures. Dir-ho. */
  + 'if(r.calendariKO){h+="<div class=\'err\'><strong>Ara mateix no podem saber quines hores queden lliures.</strong><br>'
  + 'No és culpa teva ni s\'ha espatllat res: no hem pogut consultar l\'agenda. Prova-ho d\'aquí a uns minuts.</div>"'
  + '+"<button class=\'btn\' id=\'retry2\' style=\'margin-top:12px\'>Torna-ho a provar</button>";app.innerHTML=h;'
  + 'var rb=document.getElementById("retry2");if(rb)rb.addEventListener("click",carrega);return;}'
  + 'if(!r.hores.length){h+="<div class=\'buit\'><strong>Ara mateix no queda cap hora lliure.</strong><br>Si necessites una altra hora, respon el correu amb què t\'han enviat aquest enllaç.</div>";app.innerHTML=h;return;}'
  /* Amb la franja sencera cada estona té la seva llargada: dir-ne «reunions
     de 0 minuts» no voldria dir res. Es diu que cada una és tota l'estona i
     a cada pastilla hi surt fins a quina hora va. */
  + 'h+="<div class=\'meta\'>"+(r.durada?("Reunions de "+r.durada+" minuts"):"Cada hora que tries és l\'estona sencera")'
  + '+(r.lloc?" &middot; "+esc(r.lloc):"")+" &middot; queden "+r.hores.length+" hores lliures</div>";'
  + 'PERDIA={};ORDRE=[];'
  + 'r.hores.forEach(function(s){var d=normData(s.data)||"?";'
  + 'if(!PERDIA[d]){PERDIA[d]=[];ORDRE.push(d);}'
  + 'PERDIA[d].push({slotId:s.slotId,data:d,inici:normHora(s.inici),fi:normHora(s.fi)});});'
  + 'ORDRE.sort();'
  + 'ORDRE.forEach(function(d){PERDIA[d].sort(function(a,b){return a.inici.localeCompare(b.inici);});});'
  + 'CAP=h;preparaGraella();pintaSetmana();}'

  /* ---- La graella: quines columnes i quines files hi ha ----
     Es decideix UNA vegada amb totes les hores, no setmana a setmana: si
     cada setmana tingués la seva amplada i les seves files, passar d'una a
     l'altra ho mouria tot de lloc i costaria de seguir. */
  + 'var SETMANES=[],SET=0,COLS=[],FILES=[],SEL=null;'
  + 'function dilluns(d){var p=d.split("-");var dt=new Date(+p[0],+p[1]-1,+p[2]);'
  + 'var n=dt.getDay();dt.setDate(dt.getDate()-((n+6)%7));return dt;}'
  + 'function aIso(dt){var p=function(n){return (n<10?"0":"")+n;};'
  + 'return dt.getFullYear()+"-"+p(dt.getMonth()+1)+"-"+p(dt.getDate());}'
  + 'function preparaGraella(){'
  + 'var dies=ORDRE.filter(function(d){return d!=="?";});'
  + 'if(!dies.length){SETMANES=[];return;}'
  /* Quins dies de la setmana surten: de dilluns a divendres sempre, i el cap
     de setmana NOMES si hi ha alguna hora. Una mestra pot oferir un dissabte
     i aquella hora no es pot perdre. */
  + 'var teCap=false;dies.forEach(function(d){var p=d.split("-");'
  + 'var n=new Date(+p[0],+p[1]-1,+p[2]).getDay();if(n===0||n===6)teCap=true;});'
  + 'COLS=teCap?[1,2,3,4,5,6,0]:[1,2,3,4,5];'
  /* ⚠ LES HORES SÓN LES QUE HI HA, NI DE 9 A 5 NI TOTES LES DEL MIG.

     Dues coses alhora. La primera: la mestra ofereix hores fora del seu
     horari laboral («moltes altres vegades també poso hores fora»), o sigui
     que res de 9 a 17: si una hora no hi surt, no es pot triar.

     La segona: si n'ofereix a les 9 i a les 19, posar-hi totes les files del
     mig deixa deu files ratllades seguides, i el divendres a les 19 queda
     tan avall que ningú no hi arriba. Només hi surten les hores on hi ha
     alguna cosa, les mateixes a totes les setmanes perquè passar de setmana
     no ho mogui tot de lloc. Quan se'n salta alguna, la fila següent porta
     una ratlla per sobre: es veu que allà hi ha un buit. */
  + 'var teHora={};ORDRE.forEach(function(d){(PERDIA[d]||[]).forEach(function(s){'
  + 'var hh=parseInt(s.inici.slice(0,2),10);if(!isNaN(hh))teHora[hh]=1;});});'
  + 'FILES=Object.keys(teHora).map(Number).sort(function(a,b){return a-b;});'
  + 'if(!FILES.length)FILES=[9];'
  + 'var pri=dilluns(dies[0]),ult=dilluns(dies[dies.length-1]);'
  + 'SETMANES=[];var c=new Date(pri.getTime());'
  + 'while(c.getTime()<=ult.getTime()&&SETMANES.length<60){SETMANES.push(aIso(c));c.setDate(c.getDate()+7);}'
  /* S obre a la setmana de la primera hora lliure, no a la d avui: si la
     primera es d aqui a tres setmanes, ningu no ha de clicar tres cops. */
  + 'SET=0;}'

  + 'function mesCurt(m){return ["gen.","febr.","març","abr.","maig","juny","jul.","ag.","set.","oct.","nov.","des."][m];}'
  + 'function titolSetmana(iso){var p=iso.split("-");var a=new Date(+p[0],+p[1]-1,+p[2]);'
  + 'var b=new Date(a.getTime());b.setDate(b.getDate()+(COLS.length>5?6:4));'
  + 'return a.getDate()+" "+mesCurt(a.getMonth())+" &ndash; "+b.getDate()+" "+mesCurt(b.getMonth())+" "+b.getFullYear();}'

  + 'function pintaSetmana(){'
  + 'if(!SETMANES.length){app.innerHTML=CAP+"<div class=\'buit\'>No hi ha cap hora amb data.</div>";return;}'
  + 'var base=SETMANES[SET].split("-");'
  + 'var dl=new Date(+base[0],+base[1]-1,+base[2]);'
  + 'var h=CAP;'
  + 'h+="<div class=\'setm\'><button class=\'nav\' id=\'ant\' aria-label=\'Setmana anterior\'"+(SET<=0?" disabled":"")+">&#8249;</button>"'
  + '+"<b>"+titolSetmana(SETMANES[SET])+"</b>"'
  + '+"<button class=\'nav\' id=\'seg\' aria-label=\'Setmana següent\'"+(SET>=SETMANES.length-1?" disabled":"")+">&#8250;</button></div>";'
  /* La graella: una columna per a les hores i una per dia. */
  + 'var dates=[],buitDia=[];'
  + 'COLS.forEach(function(n,i){var dt=new Date(dl.getTime());'
  + 'dt.setDate(dt.getDate()+((n===0?7:n)-1));var iso=aIso(dt);'
  + 'dates.push({iso:iso,dt:dt});buitDia.push(!(PERDIA[iso]&&PERDIA[iso].length));});'
  + 'h+="<div class=\'gscroll\'><div class=\'g\' style=\'grid-template-columns:auto repeat("+COLS.length+",minmax(84px,1fr))\'>";'
  + 'h+="<div class=\'gh gt\'></div>";'
  + 'dates.forEach(function(x,i){'
  + 'h+="<div class=\'gh"+(buitDia[i]?" capbuit":"")+"\'>"+DIES[x.dt.getDay()].slice(0,2)+" "+x.dt.getDate()'
  + '+"<small>"+(buitDia[i]?"sense hores":((PERDIA[x.iso]||[]).length+(PERDIA[x.iso].length===1?" hora":" hores")))+"</small></div>";});'
  + 'for(var fi=0;fi<FILES.length;fi++){var hh=FILES[fi];'
  + 'var salt=(fi>0&&hh>FILES[fi-1]+1)?" salt":"";'
  + 'h+="<div class=\'gt"+salt+"\'>"+("0"+hh).slice(-2)+":00</div>";'
  + 'for(var k=0;k<dates.length;k++){'
  + 'var l=(PERDIA[dates[k].iso]||[]).filter(function(s){return parseInt(s.inici.slice(0,2),10)===hh;});'
  + 'if(!l.length){h+="<div class=\'gc"+salt+" "+(buitDia[k]?"diabuit":"buida")+"\'></div>";continue;}'
  + 'h+="<div class=\'gc"+salt+"\'><div class=\'pastilles\'>";'
  + 'l.forEach(function(s){'
  + 'h+="<button class=\'p"+(SEL&&SEL===s.slotId?" triat":"")+"\' data-s=\'"+esc(s.slotId)+"\'"'
  + '+" aria-label=\'"+esc(dataText(s.data))+", de "+esc(s.inici)+" a "+esc(s.fi)+"\'>"+esc(s.inici)'
  + '+(INFO&&INFO.durada?"":"<small>fins "+esc(s.fi)+"</small>")+"</button>";});'
  + 'h+="</div></div>";}}'
  + 'h+="</div></div>";'
  + 'h+="<div class=\'llegenda\'><span><i class=\'l1\'></i>Hora lliure</span>"'
  + '+"<span><i class=\'l2\'></i>La que has triat</span>"'
  + '+"<span><i class=\'l3\'></i>Sense opcions</span></div>";'
  + 'if(COLS.length>3)h+="<div class=\'rellisca\'>Si no hi caben tots els dies, rellisca la graella cap als costats amb el dit.</div>";'
  + 'h+="<div id=\'sota\'></div>";'
  + 'app.innerHTML=h;'
  + 'var cont=document.querySelector(".w");if(cont)cont.classList.add("ample");'
  + 'var a=document.getElementById("ant");if(a)a.addEventListener("click",function(){if(SET>0){SET--;SEL=null;pintaSetmana();}});'
  + 'var g=document.getElementById("seg");if(g)g.addEventListener("click",function(){if(SET<SETMANES.length-1){SET++;SEL=null;pintaSetmana();}});'
  + 'app.querySelectorAll("button.p").forEach(function(b){b.addEventListener("click",function(){'
  + 'var id=b.getAttribute("data-s");var s=null;'
  + 'ORDRE.forEach(function(d){(PERDIA[d]||[]).forEach(function(x){if(x.slotId===id)s=x;});});'
  + 'if(s){SEL=id;formulari(s);}});});}'
  /* ⚠ EL FORMULARI VA SOTA LA GRAELLA, NO AL SEU LLOC.

     Si la substituís, l'hora triada deixaria de veure's i no es podria
     comparar amb les altres («i si millor la del dijous?»). Posant-lo a
     sota, la pastilla es queda marcada d'un altre color —que és el que es
     demanava— i la graella continua a la vista. */
  + 'function formulari(s){TRIA=s;'
  + 'app.querySelectorAll("button.p").forEach(function(b){'
  + 'b.classList.toggle("triat",b.getAttribute("data-s")===s.slotId);});'
  + 'var sota=document.getElementById("sota");'
  + 'if(!sota){app.innerHTML="<h1>"+esc(INFO.titol)+"</h1>";sota=document.createElement("div");'
  + 'sota.id="sota";app.appendChild(sota);}'
  + 'sota.innerHTML='
  + '"<div class=\'tria\' style=\'margin-top:18px\'>"+esc(dataText(s.data))+" &middot; "+esc(normHora(s.inici))+" - "+esc(normHora(s.fi))+"</div>"'
  + '+(INFO.lloc?"<div class=\'hint\'>On: "+esc(INFO.lloc)+"</div>":"")'
  /* ⚠ EL NOM I EL CORREU QUE ES PERDIEN.

     Trobat a l'auditoria del 6/9/2026: quan una hora l'acabava d'agafar algú
     altre, la pàgina es refeia des de zero i el nom i el correu que la
     família acabava d'escriure s'esborraven. Ara es recorden (només en
     aquesta pestanya, i no van enlloc) i tornen sols al formulari següent. */
  + '+"<label for=\'n\'>Nom i cognoms</label><input id=\'n\' maxlength=\'80\' autocomplete=\'name\' value=\\""+esc(DADES.n||"")+"\\">"'
  + '+"<label for=\'e\'>Correu electrònic</label><input id=\'e\' type=\'email\' maxlength=\'120\' autocomplete=\'email\' value=\\""+esc(DADES.e||"")+"\\">"'
  + '+"<div class=\'hint\'>Hi rebràs la confirmació i l\'avís al calendari.</div>"'
  /* role=alert: qui va amb lector de pantalla ha de saber que hi ha hagut un
     error, i abans no se n'assabentava (auditoria 6/9/2026). */
  + '+"<div id=\'msg\' role=\'alert\' aria-live=\'assertive\'></div>"'
  + '+"<div style=\'margin-top:16px;display:flex;gap:9px;flex-direction:column\'>"'
  + '+"<button class=\'btn\' id=\'ok\'>Reservar aquesta hora</button>"'
  + '+"<button class=\'btn btn2\' id=\'no\'>Triar-ne una altra</button></div>";'
  /* «Triar-ne una altra» no torna a demanar-ho tot al servidor: les hores ja
     les tenim i tornar-les a demanar són vint segons d'espera per res. Es
     treu la marca i la graella es queda on era. */
  + 'document.getElementById("no").addEventListener("click",function(){'
  + 'TRIA=null;SEL=null;'
  + 'app.querySelectorAll("button.p").forEach(function(b){b.classList.remove("triat");});'
  + 'var st=document.getElementById("sota");if(st)st.innerHTML="";'
  + 'try{app.scrollIntoView({block:"start",behavior:"smooth"});}catch(e){}});'
  + 'document.getElementById("ok").addEventListener("click",envia);'
  + 'try{sota.scrollIntoView({block:"nearest",behavior:"smooth"});}catch(e){}'
  + 'document.getElementById("n").focus();}'
  + 'function envia(){var n=document.getElementById("n").value.trim();var e=document.getElementById("e").value.trim();'
  + 'var msg=document.getElementById("msg");'
  + 'if(n.length<3){msg.innerHTML="<div class=\'err\'>Escriu el teu nom i cognoms.</div>";document.getElementById("n").focus();return;}'
  + 'if(!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(e)){msg.innerHTML="<div class=\'err\'>Escriu un correu electrònic vàlid.</div>";document.getElementById("e").focus();return;}'
  + 'var b=document.getElementById("ok");b.disabled=true;b.textContent="Reservant\\u2026";msg.innerHTML="";'
  + 'google.script.run.withSuccessHandler(function(r){'
  + 'if(r&&r.ok){fet(r);return;}'
  + 'b.disabled=false;b.textContent="Reservar aquesta hora";'
  + 'msg.innerHTML="<div class=\'err\'>"+esc((r&&r.error)||"No s\'ha pogut reservar.")+"</div>";'
  /* ⚠ L'AVÍS QUE MARXAVA ABANS DE PODER-LO LLEGIR, I EL NOM PERDUT.

     Trobat a l'auditoria del 6/9/2026: quan una hora l'acabava d'agafar algú
     altre, l'avís sortia 2,2 segons i tot seguit la pàgina es refeia des de
     zero: el nom i el correu que la família acabava d'escriure s'esborraven i
     ho havia de tornar a picar tot. Ara l'avís es queda fins que tria una
     altra hora, i el que havia escrit torna sol.

     ⚠ El comentari va ABANS del `+`, no entremig: entremig, el `+` es llegeix
     com a signe i tot el tros es torna NaN. Ho va caçar la prova nova que
     compila el JavaScript d'aquesta pàgina. */
  + 'if(r&&r.ocupada){DADES.n=n;DADES.e=e;'
  + 'msg.innerHTML+="<div class=\'hint\' style=\'margin-top:8px\'>Tria una altra hora: el teu nom i el teu correu els guardo jo.</div>";'
  + 'setTimeout(carrega,4500);}'
  + '}).withFailureHandler(function(){b.disabled=false;b.textContent="Reservar aquesta hora";'
  + 'msg.innerHTML="<div class=\'err\'>No s\'ha pogut reservar. Comprova la connexió i torna-ho a provar.</div>";'
  + '}).reuPublicReserva(CAL,TRIA.slotId,n,e);}'
  + 'function fet(r){var cw=document.querySelector(".w");if(cw)cw.classList.remove("ample");'
  + 'app.innerHTML="<div class=\'ok\'><div class=\'tic\'>\\u2705</div>"'
  + '+"<h1 style=\'margin-top:8px\'>Hora reservada</h1>"'
  // Les hores també passen pel normHora aquí: aquesta pantalla la veu la
  // família just després de reservar, i és l'última impressió que s'endú.
  + '+"<p style=\'margin:10px 0\'><strong>"+esc(dataText(r.data))+"</strong><br>"+esc(normHora(r.inici))+" - "+esc(normHora(r.fi))+"</p>"'
  + '+(r.lloc?"<p class=\'hint\'>On: "+esc(r.lloc)+"</p>":"")'
  + '+"<p class=\'hint\' style=\'margin-top:12px\'>"+esc(r.missatge||"Ho hem apuntat. Si no hi pots venir, respon el correu amb què t\'han enviat l\'enllaç.")+"</p></div>";'
  // El focus va a la confirmació: amb lector de pantalla, és el que la fa llegir.
  + 'try{app.focus();}catch(e){}}'
  + 'carrega();'
  + '</script></body></html>';
  return h;
}


/* ============================================================
   DEIXAR EL FULL EN BLANC (per fer-ne la plantilla)
   ------------------------------------------------------------
   Serveix per tenir UN full net del qual cada mestra en faci una
   còpia al seu Drive. Treu totes les dades de proves i deixa
   l'estructura a punt.

   COM ES FA:
     1. Tria "buidaLesDades" al desplegable de dalt.
     2. Prem Executar.
     3. Llegeix el registre: diu exactament què ha buidat.

   ⚠ QUÈ *NO* TOCA MAI, i és a posta:
     · El full "Grups" COMPARTIT (alumnes de tota l'escola).
     · El full "Desdoblaments" COMPARTIT.
       Aquests dos són d'un altre document: aquesta funció només
       toca el full on viu aquest script.
     · Les credencials (Script Properties). Es queden, que és el
       que vols per a la plantilla.
     · El Google Calendar i el Google Tasks. Res d'això s'esborra.

   ⚠ NO ES POT DESFER. Fes-ho només al full que vols de plantilla.
      Si vols conservar les teves dades, fes-ne una còpia abans
      (Fitxer > Fes-ne una còpia).
   ============================================================ */
/* ⚠ LA CONFIRMACIÓ ARA ÉS UN ARGUMENT, I NO ÉS CAP CAPRICI.

   Abans la constant ja portava el valor bo escrit («SI, BUIDA-HO») des del
   dia que es va fer, o sigui que el guard de sota passava SEMPRE i la funció
   buidava el full a la primera. Totes les apps repartides la porten així.
   El comentari deia que s'aturava sola; no era veritat.

   Ara s'ha d'executar com `buidaLesDades('SI, BUIDA-HO')`. Sense res, o amb
   qualsevol altra cosa, no toca res. Això, a més del pany de _nomesJo_(),
   vol dir que ni una crida a cegues des de fora ni una execució per error
   des de l'editor no poden buidar el full de ningú.

   PER FER-LA SERVIR: a l'editor d'Apps Script, tria `buidaLesDades` i, a la
   consola, escriu `buidaLesDades('SI, BUIDA-HO')`. */
function buidaLesDades(CONFIRMA) {
  _nomesJo_('Deixar el full en blanc');

  var linies = [];
  var diu = function (t) { linies.push(t); Logger.log(t); };

  diu('DEIXAR EL FULL EN BLANC');
  diu('=======================');

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  diu('Full: "' + ss.getName() + '"');
  diu('');

  if (CONFIRMA !== 'SI, BUIDA-HO') {
    diu('ATURAT: no s\'ha tocat res.');
    diu('Per buidar-lo de debo, executa: buidaLesDades(\'SI, BUIDA-HO\')');
    return linies.join('\n');
  }

  /* Aquests fulls es buiden PER COMPLET (dades de proves) */
  var BUIDA_TOT = ['_AppData', '_AppData_Planning', '_AppData_Assim', '_AppData_Actitud',
                   'Reunions', 'Reunions_Hores'];

  /* D'aquests es deixa la primera fila (la capçalera) i prou */
  /* D'aquests es deixa la capçalera i prou. Els registres d'una mestra amb
     tutoria no es diuen "Registres d'aula" sinó "Registres 2n C" (un per
     grup), o sigui que s'han de mirar pel començament del nom i no per la
     llista: si no, es quedarien amb totes les dades a dins. */
  var DEIXA_CAPCALERA = ['Alumnes'];
  var esDeRegistres = function (n) { return /^Registres( |$)/.test(n); };

  var esborrats = 0, buidats = 0, pestanyes = 0;

  ss.getSheets().forEach(function (sh) {
    var nom = sh.getName();
    pestanyes++;

    /* 1) Les pestanyes de notes i assoliments d'un grup: fora senceres.
          Es tornen a crear soles quan la mestra hi entri. */
    var esDeGrup = /^(1T|2T|3T)[_ ]/.test(nom) || /_(1r|2n|3r|4t|5è|6è) [ABC]$/.test(nom) ||
                   /^Assoliments/i.test(nom) || /^Actitud/i.test(nom);
    if (esDeGrup) {
      try { ss.deleteSheet(sh); esborrats++; diu('   esborrada  ' + nom); }
      catch (e) { diu('   NO s\'ha pogut esborrar ' + nom + ': ' + e.message); }
      return;
    }

    /* 2) Els magatzems de dades: buits del tot */
    if (BUIDA_TOT.indexOf(nom) !== -1) {
      try { sh.clearContents(); buidats++; diu('   buidada    ' + nom); }
      catch (e) { diu('   NO s\'ha pogut buidar ' + nom + ': ' + e.message); }
      return;
    }

    /* 3) Alumnes i Registres: es queda la capçalera */
    if (DEIXA_CAPCALERA.indexOf(nom) !== -1 || esDeRegistres(nom)) {
      try {
        var n = sh.getLastRow();
        if (n > 1) sh.getRange(2, 1, n - 1, Math.max(sh.getLastColumn(), 1)).clearContent();
        buidats++;
        diu('   buidada    ' + nom + ' (capçalera conservada)');
      } catch (e) { diu('   NO s\'ha pogut buidar ' + nom + ': ' + e.message); }
      return;
    }

    diu('   intacta    ' + nom);
  });

  SpreadsheetApp.flush();

  diu('');
  diu('=======================');
  diu('Pestanyes mirades: ' + pestanyes + ' · buidades: ' + buidats + ' · esborrades: ' + esborrats);
  diu('');
  diu('NO s\'ha tocat: el full "Grups" ni el de "Desdoblaments" (son documents');
  diu('a part), ni les credencials, ni el Calendar, ni el Tasks.');
  diu('');
  diu('El full ja et serveix de plantilla. Per a cada mestra nova:');
  diu('  1. Fitxer > Fes-ne una còpia, al Drive D\'ELLA.');
  diu('  2. Que ELLA executi configuraTot() i desplegui (veure INSTALLACIO.md).');
  return linies.join('\n');
}

/* ============================================================
   CONFIGURAR UNA APP NOVA — TOT EN UNA SOLA EXECUCIO
   ------------------------------------------------------------
   Per donar d'alta una mestra: omple els 4 valors d'aqui sota,
   tria "configuraTot" al desplegable de dalt i prem Executar.

   Fa tot això sol:
     · Desa les credencials a les propietats del script
     · Crea les pestanyes que calen (Alumnes, Registres d'aula, _AppData…)
     · Protegeix els fulls i ajusta les columnes
     · Comprova que pot escriure al Calendar i a Tasks
     · Et diu què queda per fer

   Els 3 primers valors son ELS MATEIXOS per a totes les mestres:
   copia'ls una vegada i reaprofita'ls. Nomes canvia si vols un token
   diferent per a cadascuna (no cal: pot ser el mateix).

   NOTA: si deixes un valor buit, NO s'esborra el que ja hi hagi.
   Aixi pots tornar-la a executar sense por.
   ============================================================ */
/* ⚠ Les credencials poden venir de fora.
   Quan el codi viu en una BIBLIOTECA compartida, aquest bloc no hi pot
   viure: seria el mateix per a totes les mestres. Llavors les porta el
   pont de cada una i arriben aquí com a argument. Enganxant el Code.gs
   sencer (com sempre), s'omple el bloc d'aquí sota i ja està. */
function configuraTot(CONFIG) {
  _nomesJo_('Configurar-ho tot');
  // ▼▼▼ OMPLE AIXO ▼▼▼
  CONFIG = CONFIG || {
    GRUPS_ID:   '',   // ID del full "Grups" compartit
    DESDOB_ID:  '',   // ID del full "Desdoblaments" compartit
    GEMINI_KEY: '',   // la SEVA clau de Gemini (una per mestre, no es comparteix)
    APP_TOKEN:  '',   // ha de coincidir amb el de js/config.local.js de la seva app
  };
  // ▲▲▲ OMPLE AIXO ▲▲▲

  var linies = [];
  var diu = function (t) { linies.push(t); Logger.log(t); };
  var pendents = [];

  diu('CONFIGURACIO DE L APP');
  diu('=====================');

  /* 1) Credencials */
  diu('');
  diu('1) Credencials');
  var props = PropertiesService.getScriptProperties();
  var posades = 0, mantingudes = 0;
  Object.keys(CONFIG).forEach(function (k) {
    var v = (CONFIG[k] || '').toString().trim();
    if (v) { props.setProperty(k, v); posades++; }
    else {
      var actual = props.getProperty(k);
      if (actual) { mantingudes++; }
      else { pendents.push('Falta ' + k + ': omple-la aqui dalt i torna a executar.'); }
    }
  });
  diu('   Desades: ' + posades + ' · ja hi eren: ' + mantingudes);
  if (pendents.length) pendents.forEach(function (p) { diu('   FALTA: ' + p); });

  /* 2) Pestanyes del full */
  diu('');
  diu('2) Pestanyes del full de calcul');
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  try {
    getOrCreateAlumnesSheet(ss);
    diu('   Alumnes ................ OK');
  } catch (e) { diu('   Alumnes ................ HA FALLAT: ' + e.message); }
  try {
    getOrCreateRegistreSheet(ss, []);
    diu('   Registres d aula ....... OK');
  } catch (e) { diu('   Registres d aula ....... HA FALLAT: ' + e.message); }
  // Els fulls de dades ocults es creen sols en escriure-hi la primera clau
  try { _reuCals_(ss); _reuHores_(ss); diu('   Reunions .............. OK'); }
  catch (e) { diu('   Reunions .............. HA FALLAT: ' + e.message); }
  ['_AppData', '_AppData_Planning', '_AppData_Assim', '_AppData_Actitud'].forEach(function (nom) {
    try {
      var sh = ss.getSheetByName(nom);
      if (!sh) { sh = ss.insertSheet(nom); sh.hideSheet(); }
      diu('   ' + nom + (nom.length < 16 ? ' ' : '') + ' ....... OK');
    } catch (e) { diu('   ' + nom + ' HA FALLAT: ' + e.message); }
  });

  /* 3) Proteccio i format */
  diu('');
  diu('3) Proteccio i amplada de columnes');
  try { protegirTotsElsFullsDeCalcul(ss); diu('   Fulls protegits ........ OK'); }
  catch (e) { diu('   Proteccio .............. HA FALLAT: ' + e.message); }
  try { autoAjustaTotsElsFulls(ss); diu('   Columnes ajustades ..... OK'); }
  catch (e) { diu('   Columnes ............... HA FALLAT: ' + e.message); }

  /* 4) Acces al full compartit de Grups */
  diu('');
  diu('4) Full "Grups" compartit');
  try {
    var gss = getGrupsSpreadsheet(ss);
    if (gss) diu('   Accedeix a: "' + gss.getName() + '" OK');
    else { diu('   NO s hi pot accedir.'); pendents.push('Comprova el GRUPS_ID i que aquest compte hi tingui perms.'); }
  } catch (e) {
    diu('   NO s hi pot accedir: ' + e.message);
    pendents.push('Comprova el GRUPS_ID i els permisos del full Grups.');
  }

  /* 5) Escriptura al Calendar i a Tasks (i autoritzacio) */
  diu('');
  diu('5) Google Calendar i Google Tasks');
  var idProva = 'provavedruna' + String(Date.now()).slice(-8);
  try {
    var dema = new Date(); dema.setDate(dema.getDate() + 1);
    var pad = function (x) { return (x < 10 ? '0' : '') + x; };
    var d = dema.getFullYear() + '-' + pad(dema.getMonth() + 1) + '-' + pad(dema.getDate());
    Calendar.Events.insert({
      id: idProva, summary: 'PROVA app (s esborra sola)',
      start: { dateTime: d + 'T09:00:00', timeZone: 'Europe/Madrid' },
      end:   { dateTime: d + 'T10:00:00', timeZone: 'Europe/Madrid' }
    }, 'primary');
    Calendar.Events.remove('primary', idProva);
    diu('   Calendar ............... OK (pot escriure-hi)');
  } catch (e) {
    diu('   Calendar ............... HA FALLAT: ' + e.message);
    pendents.push('Calendar: revisa el servei avancat i els permisos.');
    try { Calendar.Events.remove('primary', idProva); } catch (e2) {}
  }
  try {
    var t = Tasks.Tasks.insert({ title: 'PROVA app (s esborra sola)' }, '@default');
    Tasks.Tasks.remove('@default', t.id);
    diu('   Tasks .................. OK (pot escriure-hi)');
  } catch (e) {
    diu('   Tasks .................. HA FALLAT: ' + e.message);
    pendents.push('Tasks: revisa el servei avancat i els permisos.');
  }

  /* 6) Recordatori dels esmorzars (només a l'app de direcció) */
  diu('');
  diu('6) Recordatori dels esmorzars de coordinacio');
  diu('   NOMES cal a l app de DIRECCIO. A la resta, salta-t ho.');
  try {
    var jaHiEs = ScriptApp.getProjectTriggers().filter(function (t) {
      return t.getHandlerFunction() === 'recordatoriEsmorzars';
    }).length;
    diu(jaHiEs ? '   Disparador diari ....... ja hi es' : '   Disparador diari ....... NO hi es');
    if (!jaHiEs) pendents.push('Si es l app de direccio: executa configuraRecordatoriEsmorzars() un cop.');
  } catch (e) {
    diu(_faltaPermisDisparadors_(e) ? '   NO s han pogut mirar: el appsscript.json es vell.' 
                                    : '   No s han pogut mirar els disparadors: ' + e.message);
    if (_faltaPermisDisparadors_(e)) pendents.push('El appsscript.json d aquest projecte es vell. ' + _comManifestVell_());
  }

  /* 7) Sincronitzacio constant de les llistes d'alumnes */
  diu('');
  diu('7) Sincronitzacio constant de les llistes de l escola');
  diu('   NOMES ha d estar engegada en UNA app (la de DIRECCIO).');
  diu('   Si s engega a mes d una, dos scripts escriurien el mateix full alhora.');
  try {
    var permisSync = String(PropertiesService.getScriptProperties()
      .getProperty('SYNC_LLISTES') || '').toLowerCase() === 'si';
    var dispSync = ScriptApp.getProjectTriggers().filter(function (t) {
      return t.getHandlerFunction() === 'grupsSincronitzaAuto';
    }).length;
    diu('   Permis (SYNC_LLISTES) .. ' + (permisSync ? 'si' : 'no'));
    diu('   Disparador ............. ' + (dispSync ? 'posat (cada ' + SYNC_CADA_MINUTS + ' min)' : 'NO hi es'));
    if (permisSync && !dispSync) pendents.push('Te el permis pero NO el disparador: executa configuraSincronitzacioLlistes().');
    if (!permisSync && dispSync) pendents.push('Te el disparador pero NO el permis: no fara res. Executa configuraSincronitzacioLlistes() o treuSincronitzacioLlistes().');
    if (!permisSync && !dispSync) diu('   Si es l app de DIRECCIO: executa configuraSincronitzacioLlistes() un cop.');
  } catch (e) {
    diu(_faltaPermisDisparadors_(e) ? '   NO s ha pogut mirar: el appsscript.json es vell.'
                                    : '   No s ha pogut mirar: ' + e.message);
    if (_faltaPermisDisparadors_(e)) pendents.push('El appsscript.json d aquest projecte es vell. ' + _comManifestVell_());
  }

  /* Resum */
  diu('');
  diu('=====================');
  if (!pendents.length) {
    diu('TOT LLEST.');
    diu('');
    diu('Nomes queda:');
    diu('  1. Implementa > Nova implementacio > Aplicacio web');
    diu('     (Executar com: JO · Acces: qualsevol)');
    diu('  2. Copia la URL que acaba en /exec');
    diu('  3. Posa-la a l app de la mestra: Configuracio > Connectar');
  } else {
    diu('QUEDA PER FER:');
    pendents.forEach(function (p) { diu('  - ' + p); });
  }
  return linies.join('\n');
}

function configuraCredencials() {
  _nomesJo_('Desar les credencials');
  var props = PropertiesService.getScriptProperties();
  props.setProperties({
    GRUPS_ID:   '',   // ← ID del full de grups
    DESDOB_ID:  '',   // ← ID del full de desdoblaments
    GEMINI_KEY: '',   // ← clau de Gemini
    APP_TOKEN:  '',   // ← token secret (mateix que js/app.js)
  });
  return 'Credencials desades a les propietats del script ✓';
}

// Accessors (llegeixen de propietats; si no n'hi ha, cadena buida)
var FULLS_COMPARTITS = {
  get grups()  { return _prop('GRUPS_ID'); },
  get desdob() { return _prop('DESDOB_ID'); },
  get contactes() { return _prop('CONTACTES_ID'); },
};
function _appToken()  { return _prop('APP_TOKEN'); }
function _geminiKey() { return _prop('GEMINI_KEY'); }

/* ============================================================
   ENTRAR AMB GOOGLE — qui truca, i no només amb quina clau
   ------------------------------------------------------------
   El token de l'app viatja al navegador de cada mestra: qui el tingui,
   hi entra. No es pot arreglar amagant-lo —hi va igualment—; s'arregla
   comprovant QUI truca. Aquí es mira que la credencial de Google que
   envia l'app sigui de debò i que el correu sigui del domini de
   l'escola.

   ⚠ NEIX APAGAT, I ÉS A POSTA. Això és la biblioteca: hi són totes les
   mestres alhora. Si s'encengués des d'aquí, el dia que fallés
   es quedarien fora totes de cop. S'encén PROJECTE PER PROJECTE,
   posant dues propietats a les Script Properties de la seva mestra:

     LOGIN_DOMINI     escorialvic.cat
     LOGIN_CLIENT_ID  <el client de Google de l'app>

   Sense `LOGIN_DOMINI`, tot això no s'executa mai i el servidor es
   comporta exactament com abans. I per tornar enrere n'hi ha prou amb
   esborrar aquella propietat: ni tocar codi, ni desplegar res.
   ============================================================ */
/* ⚠ AQUESTES DUES SÓN LES MATEIXES PER A TOTA L'ESCOLA, I PER TANT VAN A LA
   BIBLIOTECA, NO AL PROJECTE DE CADA MESTRA.

   El domini és el de l'escola i el client de Google és el de l'app: no hi ha
   res de personal a cap de les dues. Si s'haguessin de posar projecte per
   projecte, encendre el login voldria dir entrar als vint-i-set Apps Script
   d'un en un —i molestar vint-i-set mestres—, que és justament el que tot
   això vol estalviar. Posades a la biblioteca s'escriuen UN COP i hi són
   per a tothom; i el dia que s'encengui per a tots, és un sol canvi.

   ⚠ EL PERQUÈ DE `_PS_`: dins de la biblioteca,
   `PropertiesService.getScriptProperties()` es reescriu per llegir les
   propietats DE LA MESTRA (ho fa `eines/fes-biblioteca.js`, i ha de ser així
   per al token i per al seu full). Aquí volem just el contrari, i per això
   el servei es demana per un altre nom, que el reescriptor no toca.
   `eines/comprova-biblioteca.js` ho vigila: si algun dia algú canvia el
   reescriptor, la prova peta en comptes de deixar les set apps obertes.

   LA DE LA MESTRA MANA PER SOBRE, i serveix per a dues coses:
     · encendre-ho a UNA sola mestra mentre es prova (posant-hi el domini);
     · apagar-ho a UNA sola mestra si algun dia es queda fora (posant-hi
       `no`), sense haver-ho d'apagar per a tothom. */
/* ⚠ Dins d'una funció i no a dalt de tot: així `PropertiesService` només es
   demana quan es fa servir. Escrit com a variable de fitxer, els bancs de
   proves que carreguen el Code.gs sense aquell servei petaven en carregar-lo
   (15/10/2026), i petaven tres proves que no hi tenien res a veure. */
function _PS_() { return PropertiesService; }
function _propBiblioteca(clau) {
  try { return (_PS_().getScriptProperties().getProperty(clau) || '').toString().trim(); }
  catch (e) { return ''; }
}
function _loginDomini() {
  var seu = (_prop('LOGIN_DOMINI') || '').trim();
  if (seu.toLowerCase() === 'no') return '';          // apagat per a aquesta mestra
  return seu || _propBiblioteca('LOGIN_DOMINI');
}
function _loginClientId() {
  return (_prop('LOGIN_CLIENT_ID') || '').trim() || _propBiblioteca('LOGIN_CLIENT_ID');
}

/* ── DE QUI ÉS AQUESTA APP ─────────────────────────────────────────────
   Cada app és d'una mestra i només hi entra ella: les dades dels seus
   alumnes no són de ningú més.

   De qui és l'app no s'ha de configurar enlloc. El codi s'executa amb el
   compte de la mestra —és el que la va implementar—, o sigui que el
   servidor ja ho sap sol, i es compara amb el compte de qui truca, que ve
   comprovat de `_loginComprova`.

   Si algun dia hi ha d'entrar algú més, `LOGIN_ALTRES` a les propietats
   del seu projecte (una llista de correus separats per comes). Buit de
   sèrie.

   ⚠ Si no es pot saber de qui és l'app, es deixa passar: val més això que
   deixar una mestra tancada fora de casa seva per una errada de Google. */
function _loginAmo() {
  try { return String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase(); }
  catch (e) { return ''; }
}
function _loginAltres() {
  return (_prop('LOGIN_ALTRES') || '').toLowerCase()
    .split(/[,;\s]+/)
    .filter(function (x) { return x.indexOf('@') !== -1; });
}
function _loginPotEntrar(correu) {
  var c = String(correu || '').trim().toLowerCase();
  if (!c) return false;
  var amo = _loginAmo();
  if (!amo) return true;
  if (c === amo) return true;
  return _loginAltres().indexOf(c) !== -1;
}

/* Comprova la credencial amb Google i torna de qui és.
   { ok:true, email:'…' }  o  { ok:false, error:'…' } */
function _loginComprova(idToken, domini, clientId) {
  if (!idToken) return { ok:false, error:'Cal entrar amb el compte de l\'escola.' };

  /* La comprovació va a Google i triga. Es guarda una estona per no fer-la a
     cada clic: la mateixa credencial dura una hora i, mentre duri, el que ha
     dit Google no canvia. Es guarda la resposta sota una EMPREMTA del token,
     no el token: al cache hi ha coses que no cal que hi siguin senceres. */
  var empremta = '';
  var cache = null;
  try {
    empremta = 'login_' + Utilities.base64Encode(
      Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, idToken)).slice(0, 32);
    cache = CacheService.getScriptCache();
    var guardat = cache.get(empremta);
    if (guardat) return JSON.parse(guardat);
  } catch (e) { cache = null; }

  var dades = null;
  try {
    var r = UrlFetchApp.fetch(
      'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken),
      { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) {
      /* ⚠ Això NO es guarda al cache. Un «no» pot ser perquè la credencial ha
         caducat fa un segon, i l'app en demanarà una de nova tot seguit: si es
         guardés, la nova es trobaria el no d'abans. */
      return { ok:false, error:'La sessió ha caducat. Torna a entrar amb Google.', _caducat:true };
    }
    dades = JSON.parse(r.getContentText());
  } catch (e) {
    /* No s'ha pogut parlar amb Google. NO es deixa passar —seria la manera
       més fàcil de saltar-s'ho: només cal fer caure aquella crida— però es
       diu que és cosa del servidor i no d'ella. */
    return { ok:false, error:'Ara mateix no es pot comprovar qui ets. Torna-ho a provar d\'aquí a un moment.' };
  }

  var emissorOk = dades.iss === 'accounts.google.com' || dades.iss === 'https://accounts.google.com';
  if (!emissorOk) return { ok:false, error:'Credencial no vàlida.' };
  if (clientId && dades.aud !== clientId) {
    return { ok:false, error:'Aquesta credencial no és d\'aquesta app.' };
  }
  if (String(dades.email_verified) !== 'true') {
    return { ok:false, error:'Aquest correu de Google no està verificat.' };
  }
  if (Number(dades.exp || 0) * 1000 < Date.now()) {
    return { ok:false, error:'La sessió ha caducat. Torna a entrar amb Google.', _caducat:true };
  }
  /* El domini. Es miren les dues coses: el camp `hd`, que Google només posa
     als comptes de Workspace, I el final del correu. Amb una de sola no n'hi
     hauria prou: un Gmail pot tenir el correu que vulgui a la part de davant,
     però mai no tindrà el `hd` de l'escola. */
  var correu = String(dades.email || '').toLowerCase();
  if (domini) {
    var dom = domini.toLowerCase();
    if (String(dades.hd || '').toLowerCase() !== dom || correu.slice(-(dom.length + 1)) !== '@' + dom) {
      return { ok:false, error:'A aquesta app només s\'hi pot entrar amb el compte @' + domini + '.' };
    }
  }

  var bo = { ok:true, email: correu };
  try {
    if (cache) {
      /* Fins que caduqui la credencial, i mai més de cinquanta minuts. */
      var queda = Math.floor(Number(dades.exp || 0) - (Date.now() / 1000));
      cache.put(empremta, JSON.stringify(bo), Math.max(60, Math.min(queda, 3000)));
    }
  } catch (e) {}
  return bo;
}

const TABS = { alumnes: 'Alumnes', registre: "Registres d'aula" };

/* Quina pestanya de registres toca.
   · Tutor (sense grup): "Registres d'aula", la de sempre.
   · Especialista: una per grup, "Registres 3r A", perquè les files són els
     alumnes d'aquell grup i barrejar-los posaria les creus a qui no toca. */
function _nomFullRegistre(grup) {
  var g = (grup || '').toString().trim();
  if (!g) return TABS.registre;
  // El Sheets no accepta aquests caràcters al nom d'una pestanya
  g = g.replace(/[:\\\/\?\*\[\]]/g, '-');
  var nom = 'Registres ' + g;
  return nom.length > 99 ? nom.slice(0, 99) : nom;
}

// Tots els grups de primària (3 línies). Cada grup és una pestanya al full centralitzat.
const GRUPS_PRIMARIA = [
  '1r A','1r B','1r C','2n A','2n B','2n C','3r A','3r B','3r C',
  '4t A','4t B','4t C','5è A','5è B','5è C','6è A','6è B','6è C'
];
// Capçaleres del full de grup (les 9 primeres venen del teu full de Grups;
// les 3 últimes són camps propis de l'app).
const GRUP_HEADERS = [
  /* ⚠ Les quatre de la família van canviar el 5/9/2026. Abans eren «Nom mare ·
     Nom pare · Email mare · Email pare»; ara l'escola parla de TUTOR 1 i TUTOR
     2, que no sempre són la mare i el pare. Es reaprofiten les MATEIXES
     columnes perquè res més del full no es mogui de lloc. */
  'Nom','Cognom','Data naixement','Tutor 1','Correu 1','Tutor 2','Correu 2',
  'Observació important','Gènere','PI','AM','Aspectes específics','Informe EAP','Condicions seient',
  'Id',   // ⚠ NO TOCAR: veure "L'IDENTIFICADOR PERMANENT" més avall
  // Aquestes van DESPRÉS de l'Id a posta: així el COL_UID no es mou i el
  // codi de cada alumne segueix on era. La posició, de tota manera, ja no
  // decideix res: cada columna es busca pel NOM de la capçalera.
  'Trastorns','Aula d\'acollida','Drets d\'imatge','EMVic',
  /* Tots els telèfons de la família, l'un al costat de l'altre. En Pol,
     5/9/2026: «com que no tots els nens tenen la mateixa quantitat de números
     apuntats, jo els posaria un al costat de l'altre, sense apuntar de qui
     són i ja està, menys feina». Al full de la secretaria van repartits en
     set columnes que ni tan sols diuen sempre de qui són. */
  'Telèfons'
];
const COL_UID = 15;   // columna O

/* ============================================================
   LES COLUMNES, PEL NOM
   ------------------------------------------------------------
   Fins ara les columnes eren números fixos. Ha anat bé mentre no
   n'hi havia cap de nova, però la regla d'en Pol val també aquí:
   res no ha de dependre de la posició. Això llegeix la capçalera
   i diu on és cada cosa; si algú n'afegeix una al mig, tot
   continua funcionant.
   ============================================================ */
function _colsDe_(sh) {
  var lc = Math.max(sh.getLastColumn(), GRUP_HEADERS.length);
  var cap = sh.getRange(1, 1, 1, lc).getValues()[0];
  var m = {};
  cap.forEach(function (c, i) {
    var k = _fnorm_(c);
    if (k && !m[k]) m[k] = i + 1;
  });
  // Si el full és vell i encara no té una columna, es diu que no hi és.
  function on(nom) { return m[_fnorm_(nom)] || 0; }
  return {
    /* Les quatre de la família. Els números de reserva són els de sempre
       (D–G): en un full que encara digui «Nom mare» hi són igualment, i
       `grupsAfegeixColumnes` ja s'encarrega de reanomenar-les. */
    tutor1:  on('Tutor 1')  || 4,
    correu1: on('Correu 1') || 5,
    tutor2:  on('Tutor 2')  || 6,
    correu2: on('Correu 2') || 7,
    telefons: on('Telèfons'),
    obs: on('Observació important') || 8,
    pi: on('PI') || 10,
    am: on('AM') || 11,
    especific: on('Aspectes específics') || 12,
    eap: on('Informe EAP') || 13,
    seient: on('Condicions seient') || 14,
    uid: on('Id') || COL_UID,
    trastorns: on('Trastorns'),
    acollida: on('Aula d\'acollida'),
    drets: on('Drets d\'imatge'),
    emvic: on('EMVic'),
    _ample: lc,
  };
}

/* Repara la capçalera de totes les pestanyes de grup.
   ------------------------------------------------------------
   ⚠ Al full d en Pol, les capçaleres de "Condicions seient" i "Id"
   estaven BUIDES: mai no s hi van escriure. La primera versió d això les
   va prendre per columnes que faltaven i les va ENGANXAR AL FINAL. Va
   quedar una capçalera "Id" a la columna 16, buida, mentre els codis de
   debò seguien a la 15 — i com que les columnes ara es busquen pel nom,
   l app buscava els codis on no n hi havia cap i no tocava res.

   Per això aquí es fan tres coses, en aquest ordre:
     1. les 15 primeres capçaleres s escriuen AL SEU LLOC si són buides,
     2. les que hi són repetides més enllà de la 15 s esborren,
     3. i només llavors s afegeixen les que de debò no hi són.
   Es pot repetir sense por. */
function grupsAfegeixColumnes(ss) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: "No s ha pogut obrir el full de grups compartit" };
  var fets = [], avisos = [];
  GRUPS_PRIMARIA.forEach(function (g) {
    var sh = gss.getSheetByName(g);
    if (!sh) return;
    var lc = Math.max(sh.getLastColumn(), GRUP_HEADERS.length);
    var cap = sh.getRange(1, 1, 1, lc).getValues()[0];
    var canvis = [];

    /* 0) LES DE LA FAMÍLIA, REANOMENADES.
       Fins al 5/9/2026 les columnes D–G es deien «Nom mare · Nom pare ·
       Email mare · Email pare». L'escola ja no ho diu així: són TUTOR 1 i
       TUTOR 2. Es reaprofiten les mateixes columnes perquè res més del full
       no es mogui, però la capçalera s'ha de canviar; si no, `_colsDe_`
       buscaria «Tutor 1» i no el trobaria enlloc.

       ⚠ Aquí NOMÉS es canvia el RÈTOL. El que hi ha escrit a sota (els noms
       de la mare i el pare) el reescriurà la propera passada del full de
       contactes, que és un mirall. */
    var REBATEIG = { 'Nom mare': 'Tutor 1', 'Nom pare': 'Correu 1',
                     'Email mare': 'Tutor 2', 'Email pare': 'Correu 2' };
    Object.keys(REBATEIG).forEach(function (vell) {
      for (var v = 0; v < Math.min(cap.length, 7); v++) {
        if (_fnorm_(cap[v]) !== _fnorm_(vell)) continue;
        sh.getRange(1, v + 1).setValue(REBATEIG[vell])
          .setFontWeight('bold').setBackground('#FBEAED').setFontColor('#7A1E2E');
        cap[v] = REBATEIG[vell];
        canvis.push('«' + vell + '» ara es diu «' + REBATEIG[vell] + '»');
      }
    });

    // 1) Les capçaleres canòniques, al seu lloc de sempre.
    for (var i = 0; i < GRUP_HEADERS.length && i < 15; i++) {
      if (!String(cap[i] || "").trim()) {
        sh.getRange(1, i + 1).setValue(GRUP_HEADERS[i])
          .setFontWeight("bold").setBackground("#FBEAED").setFontColor("#7A1E2E");
        cap[i] = GRUP_HEADERS[i];
        canvis.push(GRUP_HEADERS[i] + " (a la columna " + (i + 1) + ")");
      }
    }

    // 2) Les repetides de més enllà de la 15: fora.
    var vist = {};
    for (var j = 0; j < cap.length; j++) {
      var k = _fnorm_(cap[j]);
      if (!k) continue;
      if (vist[k] && j >= 15) {
        sh.getRange(1, j + 1).setValue("");
        cap[j] = "";
        canvis.push("tret el duplicat de " + k + " (columna " + (j + 1) + ")");
        continue;
      }
      vist[k] = 1;
    }

    // 3) I ara sí: les que no hi són enlloc.
    var teQue = cap.map(function (c) { return _fnorm_(c); });
    var falten = GRUP_HEADERS.filter(function (h) { return teQue.indexOf(_fnorm_(h)) < 0; });
    if (falten.length) {
      var desDe = 1;
      while (desDe <= cap.length && String(cap[desDe - 1] || "").trim()) desDe++;
      /* ⚠ PODIA ESCRIURE CAPÇALERES A SOBRE D'ALTRES QUE JA HI EREN.

         Trobat al QA de l'11/9/2026. El pas 2 buida els duplicats de més
         enllà de la 15 i hi deixa un forat; aquí es buscava el primer forat
         i s'hi escrivia tot el que faltava de cop, sense mirar quantes
         columnes hi cabien. Amb un forat d'una columna i dues capçaleres a
         posar, la segona es menjava el rètol de la columna del costat i
         deixava les seves dades sota un nom que no és el seu. A partir
         d'aquí `_colsDe_` aparella el nom amb dades alienes i la passada
         següent de contactes hi escriu a sobre.

         Ara es van posant d'una en una i només allà on de debò no hi ha
         res. Si una columna ja té rètol, se salta i es prova la següent. */
      var posades = [], fila = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), desDe + falten.length)).getValues()[0];
      falten.forEach(function (h) {
        var c = desDe;
        while (c <= fila.length && String(fila[c - 1] || "").trim()) c++;
        sh.getRange(1, c).setValue(h)
          .setFontWeight("bold").setBackground("#FBEAED").setFontColor("#7A1E2E");
        fila[c - 1] = h;
        posades.push(h);
      });
      falten = posades;
      canvis.push("afegides: " + falten.join(", "));
    }
    if (canvis.length) fets.push(g + " → " + canvis.join(" · "));

    // Xarxa: després de tot això, els codis han de ser on diu la capçalera.
    var cols = _colsDe_(sh);
    var lr = sh.getLastRow();
    if (lr >= 2) {
      var mostra = sh.getRange(2, cols.uid, Math.min(5, lr - 1), 1).getValues();
      var ambCodi = mostra.filter(function (x) { return String(x[0] || "").trim(); }).length;
      if (!ambCodi) avisos.push(g + ": la columna Id (" + cols.uid + ") no té cap codi");
    }
  });
  return { ok: true, fets: fets, avisos: avisos };
}
// Resol l'ID del full de grups: primer el desat pel mestre, si no el compartit
function _resolGrupsId(ss) {
  var propi = sheetGetJSON(ss, '_AppData', 'grups_sheet_id');
  if (propi && propi.toString().trim()) return propi.toString().trim();
  return (FULLS_COMPARTITS.grups || '').toString().trim();
}
// Resol l'ID del full de desdoblaments igual
function _resolDesdobId(ss) {
  var propi = sheetGetJSON(ss, '_AppData', 'desdob_sheet_id');
  if (propi && propi.toString().trim()) return propi.toString().trim();
  return (FULLS_COMPARTITS.desdob || '').toString().trim();
}

// Full "grups" compartit (extern). El seu ID es desa a la config del full personal
// amb la clau 'grups_sheet_id'. Retorna l'objecte Spreadsheet o null.
function getGrupsSpreadsheet(ss) {
  var id = _resolGrupsId(ss);
  if (!id) return null;
  try { return SpreadsheetApp.openById(id); }
  catch(e) { return null; }
}

// Versió que informa de l'error (per diagnòstic). Retorna {ss, error}.
function getGrupsSpreadsheetDiag(ss) {
  var id = _resolGrupsId(ss);
  if (!id) return { ss:null, error:'No hi ha cap ID de full "Grups" desat' };
  try { return { ss: SpreadsheetApp.openById(id), error:null }; }
  catch(e) { return { ss:null, error:'No es pot obrir el full "Grups": ' + e.message, id:id }; }
}

// Executa una funció amb el full "Grups". Si no es pot obrir, retorna error clar.
function _withGrups(ss, fn) {
  var d = getGrupsSpreadsheetDiag(ss);
  if (!d.ss) return { ok:false, error:d.error, needsGrupsSheet:true };
  return fn(d.ss);
}

// Acció de diagnòstic: comprova l'accés al full "Grups" i llista pestanyes
function diagGrups(ss) {
  var d = getGrupsSpreadsheetDiag(ss);
  if (!d.ss) return { ok:false, error:d.error, id:d.id||null };
  var noms = d.ss.getSheets().map(function(s){ return s.getName(); });
  return { ok:true, nom: d.ss.getName(), pestanyes: noms };
}

// Desa/llegeix l'ID del full "grups" compartit
function saveGrupsSheetId(ss, id) {
  sheetSetJSON(ss, '_AppData', 'grups_sheet_id', (id||'').toString().trim());
  return { ok:true };
}
function getGrupsSheetId(ss) {
  return { ok:true, id: _resolGrupsId(ss) };
}
const MATERIA_NOM = {
  general:'General', matematiques:'Matemàtiques', catala:'Català',
  medi:'Medi Natural', musica:'Música', angles:'Anglès', carpeta:'Carpeta Viatgera',
  /* Al perfil s'hi tria «Carpeta Viatgera», i la clau que en fa l'app és
     aquesta. Va DARRERE de `carpeta`: així el resum de la fitxa l'anomena
     igual que el perfil i no la treu dues vegades. */
  carpetaviatgera:'Carpeta Viatgera'
};
/* On compta la nota de la Carpeta Viatgera (com una columna més, de pes 2).
   Medi en va sortir el 7/10/2026: la carpeta són deures de mates i català. */
const MATERIES_AMB_CARPETA = ['matematiques','catala'];
function _esCarpeta_(materia) { return materia === 'carpeta' || materia === 'carpetaviatgera'; }
const COL_OBS      = 'Observacions';
const NUM_TRIMS    = 3;
const CARPETA_NOTE = '10|2|carpeta_ref';
const DATA_ROW     = 4; // files 1-3 capçaleres; dades des d'aquí

// Nom de la pestanya de notes. Si hi ha grup, s'hi afegeix el sufix
// perquè cada assignatura+grup tingui la seva pestanya independent.
// Retrocompatible: sense grup, manté el nom antic (1T_Matemàtiques).
function _notesTabName(trimestre, nomBase, grup) {
  if (grup && grup.toString().trim()) return trimestre + 'T_' + nomBase + '_' + grup.toString().trim();
  return trimestre + 'T_' + nomBase;
}

function doGet(e) {
  // Pàgina pública per reservar hora (?r=<id>). No demana token: la
  // clau és l'enllaç mateix, i qui reserva no té ni app ni token.
  var r = e && e.parameter && (e.parameter.r || e.parameter.R);
  /* ⚠ UN ENLLAC TALLAT ENSENYAVA UN TROS DE JSON.

     Trobat a l auditoria del 6/9/2026: si l enllac arribava tallat pel
     correu i el «?r=» es quedava sense res, aixo no entrava aqui i acabava a
     `handleRequest`, que sense token respon {"ok":false,"error":"No
     autoritzat"}. La familia veia aquell text a la pantalla i es pensava que
     la mestra li havia enviat una cosa espatllada. Ara veu una pagina que li
     diu que l enllac ha arribat tallat i que en demani un altre. */
  /* ⚠ I EL CAS MÉS HABITUAL ES VA QUEDAR FORA.

     Segona auditoria (8/9/2026): l'arranjament de dalt només tapava el «?r=»
     present-però-buit. Però quan el correu parteix l'adreça en dues línies,
     el que queda clicable és el tros de davant del «?»: o sigui, l'adreça
     PELADA, sense cap paràmetre. Aquell cas queia a `handleRequest` i la
     família veia {"ok":false,"error":"No autoritzat"} a la pantalla.

     Un GET a la /exec sense res no és mai una petició de l'app —l'app sempre
     hi posa el token— i, per tant, o és una família amb l'enllaç tallat o és
     algú que hi ha anat a parar per equivocació. A tots dos els va millor la
     pàgina en català que un tros de JSON. */
  var _senseParams = !(e && e.parameter && Object.keys(e.parameter).length);
  var _rBuida = e && e.parameter &&
    (Object.prototype.hasOwnProperty.call(e.parameter, 'r') ||
     Object.prototype.hasOwnProperty.call(e.parameter, 'R')) && !r;
  if (_senseParams || _rBuida) {
    return HtmlService.createHtmlOutput(_reuPaginaTallada_())
      .setTitle('Enllaç incomplet')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  if (r) {
    return HtmlService.createHtmlOutput(_reuPaginaHtml_(r))
      .setTitle('Reservar hora')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  /* Obrint la /exec amb ?v=1 diu quin codi hi ha a sobre. No demana token
     perquè no ensenya cap dada: només un número de versió.

     Serveix per saber què està corrent en una app sense haver de demanar
     res a la mestra —amb la biblioteca, el seu projecte no canvia mai i no
     hi ha cap altra manera de saber-ho— i per comprovar que un arranjament
     li ha arribat. */
  if (e && e.parameter && e.parameter.v) {
    return ContentService.createTextOutput('VedrunApp — codi ' + BACKEND_VERSIO)
      .setMimeType(ContentService.MimeType.TEXT);
  }
  return handleRequest(e);
}
function doPost(e) { return handleRequest(e); }

/* ============================================================
   QUE LA SINCRONITZACIÓ ES TORNI A POSAR DRETA TOTA SOLA
   ------------------------------------------------------------
   En Pol, 6/9/2026: «i mai necessitaré obrir el seu pont per executar cap
   funció?».

   Quedava aquest cas, i era de debò: un disparador de Google es pot perdre
   —el compte es reautoritza, hi ha una errada seva, es toca el projecte— i
   llavors la sincronització deixa d'anar EN SILENCI. L'informe deia «executa
   configuraSincronitzacioLlistes()», que és fer-la obrir l'Apps Script.

   Ara es repara sol: cada vegada que ella obre l'app, el servidor mira (com a
   molt un cop cada sis hores, que no costi res) si el disparador hi és, i si
   no hi és el torna a posar. El permís no se'l dona ell mateix: només
   restaura el que algú ja havia engegat, o sigui que no s'escampa a cap app
   on no hi hagi de ser.

   ⚠ No pot fer caure mai una petició de l'app: tot va dins d'un try, i si
   falla, falla en silenci i ja ho tornarà a provar d'aquí a sis hores. */
function _disparadorSaVeure_() {
  try {
    var props = PropertiesService.getScriptProperties();
    if (String(props.getProperty('SYNC_LLISTES') || '').toLowerCase() !== 'si') return;

    /* L'hora es desa ABANS de mirar res: si això peta cada vegada, que peti
       un cop cada sis hores i no a cada petició de l'app. */
    var ara = Date.now();
    var abans = Number(props.getProperty('SYNC_REPAS') || 0);
    if (abans && (ara - abans) < 6 * 60 * 60 * 1000) return;
    props.setProperty('SYNC_REPAS', String(ara));

    var hi = false;
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'grupsSincronitzaAuto') hi = true;
    });
    if (hi) return;

    ScriptApp.newTrigger('grupsSincronitzaAuto').timeBased().everyMinutes(SYNC_CADA_MINUTS).create();
    Logger.log('El disparador de la sincronitzacio s havia perdut: l he tornat a posar sol.');
  } catch (e) { /* mai, mai no pot trencar una peticio de l app */ }
}

/* Escriptures que deixen el mateix resultat encara que arribin dues vegades
   (escriuen un valor a una casella, no afegeixen res): no agafen el pany. */
/* `addNotaItem` i `addRegistreItem` hi són des del 26/9/2026: ara no poden fer
   dues columnes encara que arribin dues vegades (miren si ja hi és), i el pany
   els feia esperar darrere de la sincronització fins que el navegador es
   cansava —que és el que li feia crear columnes duplicades a en Pol. */
/* ⚠ QUI HI ÉS I QUI NO (revisat a l'auditoria del 27/9/2026).

   Aquí només hi poden ser les escriptures que toquen el VALOR d'una casella:
   repetir-les deixa el mateix resultat i no es trepitgen entre elles.

   Crear i esborrar columnes van sortir d'aquesta llista el 26/9 per anar més
   ràpid, i era un error meu: canvien la GEOMETRIA del full (insereixen o
   treuen una columna). Dos aparells fent-ho alhora es poden menjar la
   capçalera l'un de l'altre. Ara hi tornen a tenir el pany: com que van en
   segon pla i a la cua, la mestra no espera igualment, i el pany ja no li pot
   fer perdre la petició (que era el problema de debò del 26/9). */
var _OP_SENSE_PANY_ = {
  desaCaselles: true, updateNota: true, setNoEntregat: true, updateRegistreCell: true,
  saveNotaComentari: true, updateActitudBatch: true, saveProfile: true
};

function handleRequest(e) {
  try {
    var body, action;
    if (e.postData && e.postData.contents) { body = JSON.parse(e.postData.contents); action = body.action; }
    else action = e.parameter.action;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var p  = e.parameter; // shortcut per paràmetres GET

    // --- Comprovació del token de seguretat ---
    // L'app envia el token a body.token (POST) o p.token (GET).
    // Si el token està definit i no coincideix, es rebutja la petició.
    /* La sincronització es mira ABANS del token: és manteniment del projecte
       de la mestra mateixa, no ensenya cap dada, i si depengués del token es
       quedaria sense reparar justament el dia que alguna cosa va malament. */
    _disparadorSaVeure_();

    /* ── Les dues accions de les FAMÍLIES, sense token ──────────────────
       Qui reserva hora no té ni app ni token: la clau és l'enllaç mateix.
       Fins ara aquestes dues només es podien cridar des de la pàgina que
       serveix aquest mateix projecte, i és justament això el que obliga a
       tenir-hi `google.script.run` a sobre.

       Deixant-les entrar per aquí, la pàgina de reserva pot ser una pàgina
       ESTÀTICA (al mateix GitHub Pages de l'app) que parli amb el `doPost`
       com fa l'app. Llavors aquest projecte ja no ha de servir cap HTML,
       `google.script.run` desapareix del mapa, i el desplegament pot deixar
       de ser «qualsevol» —que és l'única manera que el token deixi de ser
       l'única cosa que protegeix les dades.

       ⚠ AIXÒ NO OBRE RES DE NOU: totes dues ja eren cridables sense token
       des de la pàgina pública. El que fa és permetre treure-la d'aquí.

       ⚠ AL DIA (15/10/2026): el desplegament SEGUEIX sent «qualsevol», i ara
       ja no és un problema. El que protegeix les dades no és qui pot trucar
       a la porta sinó qui s'ha identificat: més avall es comprova que qui
       truca tingui un compte de Google del domini de l'escola. Aquestes dues
       accions en queden fora a posta —qui reserva hora no té ni app ni
       compte de l'escola— i per això ha de seguir essent «qualsevol».

       O sigui que fer la pàgina de reserves estàtica ja NO fa falta per
       seguretat. Si algun dia es fa, serà per treure l'HTML d'aquest
       projecte, que és una altra conversa. */
    if (action === 'reuPublicInfo') {
      return jsonResponse(reuPublicInfo((body && body.calId) || p.calId || p.r));
    }
    if (action === 'reuPublicReserva') {
      /* ⚠ ES PODIEN RESERVAR TOTES LES HORES ESCRIVINT UNA ADREÇA.

         Segona auditoria (8/9/2026). Reservar s'acceptava també per GET, i
         els codis de franja es generen com «<id del calendari>-0», «-1»,
         «-2»…: qui tingui l'enllaç —o sigui, tota la classe— els sap tots.
         Amb una adreça escrita a mà es podien omplir totes les hores de la
         mestra en un moment, i sense deixar-hi ni un correu de debò.

         Reservar és una acció que CANVIA coses: ha d'anar per POST, com les
         de l'app. Consultar (`reuPublicInfo`) sí que pot anar per GET: no
         canvia res i és el que fa la pàgina en obrir-se. Això no impedeix
         una crida a mà feta a posta, però treu el cas que passa de debò:
         algú que enganxa una adreça al navegador. */
      if (!body) {
        return jsonResponse({ ok: false, error: 'Per reservar cal fer-ho des de la pàgina de reserves.' });
      }
      return jsonResponse(reuPublicReserva(body.calId, body.slotId, body.nom, body.email));
    }

    /* ⚠ SENSE TOKEN CONFIGURAT, AIXÒ ERA UNA PORTA OBERTA.

       Trobat a l'auditoria del 6/9/2026. El desplegament és
       `ANYONE_ANONYMOUS` (ha de ser-ho: la pàgina de reserves l'obren les
       famílies), i aquí només es comprovava el token SI n'hi havia un de
       configurat. O sigui que amb les Script Properties buides —que és el
       que passa si `configuraTot()` es va executar sense posar-hi res, o si
       algú les esborra— qualsevol podia demanar `bootstrap` amb un `curl` i
       endur-se noms, dates de naixement, correus i telèfons de tota la
       classe, i escriure al full compartit de l'escola.

       Ara, sense token configurat, no es contesta res. És un tall sec, però
       el contrari és pitjor: dades de menors obertes a qui passi per
       l'adreça. El missatge diu què passa i que no ho ha d'arreglar ella. */
    var tokenConfig = _appToken();
    if (!tokenConfig || !tokenConfig.trim()) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok:false, _authError:true, _capToken:true,
          error: 'Aquest servidor no té clau de seguretat posada, i sense clau no pot ' +
                 'servir dades: quedarien obertes a qualsevol. No ho has d\'arreglar tu; ' +
                 'digues-ho en Pol.' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    var tokenRebut = (body && body.token) || p.token || '';
    if (tokenRebut !== tokenConfig) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok:false, error:'No autoritzat', _authError:true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    /* ── QUI TRUCA (veure `_loginComprova`) ────────────────────────────
       Només a les mestres que tinguin `LOGIN_DOMINI` a les seves Script
       Properties. A la resta, aquestes quatre línies no fan res i el
       servidor es comporta exactament com sempre.

       Va DESPRÉS del token i no abans: així, qui ni tan sols té el token
       no fa gastar una crida a Google. I va DESPRÉS de les dues accions
       de les famílies, que són més amunt, perquè qui reserva hora no té
       ni compte de l'escola ni app. */
    var _loginDom = _loginDomini();
    if (_loginDom) {
      var _qui = _loginComprova((body && body.idToken) || p.idToken || '',
                                _loginDom, _loginClientId());
      if (!_qui.ok) {
        return ContentService
          .createTextOutput(JSON.stringify({ ok:false, error:_qui.error, _loginError:true }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      /* I que sigui de qui és l'app (veure `_loginPotEntrar`). */
      if (!_loginPotEntrar(_qui.email)) {
        return ContentService
          .createTextOutput(JSON.stringify({ ok:false, _loginError:true, _loginAltri:true,
            error: 'Aquesta app no és teva. Obre la teva.' }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }


    /* ⚠ LA MATEIXA OPERACIÓ, UN SOL COP.

       Quan la petició arriba però la resposta es perd pel camí, el navegador
       la torna a enviar. Sense això, el servidor la tornava a fer: un sol
       clic a «Nou ítem» deixava dues columnes iguals al full, i l'avís de
       l'esmorzar enviava dos correus (auditoria 6/9/2026).

       El navegador hi posa una clau d'operació (`opId`) que NO canvia entre
       l'intent i el reintent. Aquí es mira si aquella clau ja s'ha servit i,
       si sí, es torna el mateix resultat sense refer res. És el mateix que ja
       feia `reunionsCrea`, ara per a totes les escriptures.

       Només per POST: les lectures no fan mal repetides i no val la pena
       gastar-hi ni pany ni memòria. */
    var _opId = (body && body.opId) ? String(body.opId).slice(0, 60) : '';
    var _opClau = _opId ? ('op_' + action + '_' + _opId) : '';
    var _opCache = null, _opPany = null, _opTinc = false;
    if (_opClau) {
      try {
        _opCache = CacheService.getScriptCache();
        var _fet = _opCache.get(_opClau);
        if (_fet) {
          return ContentService.createTextOutput(_fet).setMimeType(ContentService.MimeType.JSON);
        }
        /* El reintent sol arribar amb el primer encara treballant: s'espera
           el torn i llavors ja hi troba el resultat.

           ⚠ EXCEPTE PER A LES ESCRIPTURES QUE ES PODEN REPETIR SENSE PERILL.
           En Pol, 16/9/2026: «entrant notes de tant en tant em surt l'error de
           que està trigant massa o errors guardant». Cada nota agafava el pany
           de TOT el servidor mentre es desava: si una altra feina el tenia
           (aplicar fitxes, salut o contactes, publicar notes, una altra nota),
           la nota s'esperava, el navegador tallava als 45 s i sortia l'error.
           Posar un 7 dues vegades a la mateixa casella deixa un 7: el pany no
           hi protegeix res, i en canvi ho feia tot més lent. */
        if (!_OP_SENSE_PANY_[action]) {
          _opPany = LockService.getScriptLock();
          try { _opPany.waitLock(120000); _opTinc = true; } catch (e) {}
          var _fet2 = _opCache.get(_opClau);
          if (_fet2) {
            if (_opTinc) { try { _opPany.releaseLock(); } catch (e) {} }
            return ContentService.createTextOutput(_fet2).setMimeType(ContentService.MimeType.JSON);
          }
        }
      } catch (e) { _opCache = null; }
    }

    var result;
    switch (action) {
      case 'getAlumnes':           result = getAlumnes(ss); break;
      case 'getMainData':          result = getMainData(ss); break;
      case 'reunionsLlista':      result = reunionsLlista(ss); break;
      case 'reunionsMissatge':    result = reunionsMissatge(ss, (body&&body.calId)||p.calId, (body&&body.missatge)||''); break;
      case 'reunionsPreview':     result = reunionsPreview(ss, (body&&body.dades)||{}); break;
      case 'reunionsTreuHora':    result = reunionsTreuHora(ss, (body&&body.calId)||p.calId, (body&&body.slotId)||p.slotId); break;
      case 'reunionsAfegeixHores':result = reunionsAfegeixHores(ss, (body&&body.calId)||p.calId, (body&&body.hores)||[]); break;
      case 'reunionsCrea':        result = reunionsCrea(ss, (body&&body.dades)||{}); break;
      case 'reunionsAllibera':    result = reunionsAllibera(ss, (body&&body.calId)||p.calId, (body&&body.slotId)||p.slotId); break;
      case 'reunionsReintenta':   result = reunionsReintenta(ss, (body&&body.calId)||p.calId, (body&&body.slotId)||p.slotId); break;
      case 'reunionsActiva':      result = reunionsActiva(ss, (body&&body.calId)||p.calId, !!(body&&body.actiu)); break;
      case 'reunionsEsborra':     result = reunionsEsborra(ss, (body&&body.calId)||p.calId); break;
      case 'reunionsReprograma':  result = reunionsReprograma(ss, (body&&body.calId)||p.calId, (body&&body.dades)||{}); break;
      case 'bootstrap':            result = bootstrap(ss, parseWeekIds((body&&body.weekIds)||p.weekIds)); break;
      case 'setAlumnes':           result = setAlumnes(ss, body.alumnes); break;
      case 'getPersonal':          result = getPersonal(ss, (body&&body.studentId)||p.studentId); break;
      case 'getAllPersonal':       result = getAllPersonal(ss); break;
      case 'savePersonal':         result = savePersonal(ss, body.studentId, body.dades); break;
      case 'demanaMillora':        result = demanaMillora(body.millora, body.titol, body.qui, body.nota); break;
      case 'enviaIdea':           result = enviaIdea(body.qui, body.idea); break;
      case 'enviaErrorAssoliments': result = enviaErrorAssoliments(body.qui, body.text, body.ubicacio); break;
      case 'getAulesLliures':     result = getAulesLliures((body && body.refresca) || (p && p.refresca)); break;
      case 'syncAlumnesARegistre': result = syncAlumnesARegistre(ss, body.alumnes, body.grup); break;
      case 'getRegistre':          result = getRegistre(ss, (body&&body.grup)||p.grup); break;
      case 'addRegistreItem':      result = addRegistreItem(ss, body.item, body.alumnes, body.grup); break;
      case 'deleteRegistreItem':   result = deleteRegistreItem(ss, body.itemId, body.grup); break;
      case 'updateRegistreCell':   result = updateRegistreCell(ss, body.itemId, body.studentId, body.value, body.grup, body.nomAlumne); break;
      case 'getObservacions':      result = getObservacions(ss); break;
      case 'getComentarisActivitats': result = getComentarisActivitats(ss); break;
      case 'saveObservacio':       result = saveObservacio(ss, body.studentId, body.materia, body.trimestre, body.text, body.replace||false, body.nomAlumne, body.grup); break;
      case 'deleteObservacio':     result = deleteObservacio(ss, body.studentId, body.materia, body.trimestre, body.nomAlumne, body.grup); break;
      case 'getNotes':             result = getNotes(ss, body&&body.materia||p.materia, body&&body.trimestre||p.trimestre, body&&body.grup||p.grup); break;
      case 'loadEntrevistes':    result = loadEntrevistes(ss, (body&&body.grup)||p.grup); break;
      case 'saveEntrevista':     result = saveEntrevista(ss, body.grup, body.rowId, body.entrevista); break;
      case 'loadEntrevistaCont': result = loadEntrevistaCont(ss, (body&&body.grup)||p.grup, (body&&body.id)||p.id); break;
      case 'deleteEntrevista':   result = deleteEntrevista(ss, body.grup, body.rowId, body.id); break;
      case 'getEntrevistesPub':  result = getEntrevistesPub(ss, (body&&body.grup)||p.grup); break;
      case 'loadEsmorzars':      result = loadEsmorzars(ss); break;
      case 'saveEsmorzars':      result = saveEsmorzars(ss, body && body.registres, body && body.torns, body && body.equip, body && body.base); break;
      case 'enviaAvisEsmorzar':  result = enviaAvisEsmorzar(ss, body && body.tornId); break;
      case 'resumEntrevistes':   result = resumEntrevistes(ss); break;
      case 'loadRegistreDocents': result = loadRegistreDocents(ss); break;
      case 'saveRegistreDocents': result = saveRegistreDocents(ss, body && body.items, body && body.data, body && body.base); break;
      case 'loadHorariClaustre': result = loadHorariClaustre(ss); break;
      case 'saveHorariClaustre': result = saveHorariClaustre(ss, body && body.mestres, body && body.curs, body && body.per); break;
      case 'getNotesCompartides':  result = getNotesCompartides(ss, (body&&body.grup)||p.grup); break;
      case 'loadCompartirNotes':   result = loadCompartirNotes(ss, (body&&body.grup)||p.grup, (body&&body.matKey)||p.matKey); break;
      case 'saveCompartirNotes':   result = saveCompartirNotes(ss, body.grup, body.matKey, body.nomAssig, body.nomMestra, !!body.compartir); break;
      case 'publicaNotesResum':    result = publicaNotesResum(ss, body.grup, body.matKey, body.nomAssig, body.nomMestra); break;
      case 'getNotesResum':        result = getNotesResum(ss, (body&&body.grup)||p.grup); break;
      case 'addNotaItem':          result = addNotaItem(ss, body.materia, body.trimestre, body.item, body.alumnes, body.grup); break;
      case 'saveNotaCats':         result = saveNotaCats(ss, body.materia, body.trimestre, body.cats, body.assign, body.grup); break;
      case 'deleteNotaItem':       result = deleteNotaItem(ss, body.materia, body.trimestre, body.itemId, body.grup); break;
      case 'desaCaselles':         result = desaCaselles(ss, body); break;
      case 'qaTempsNotes':         result = qaTempsNotes(ss, (body&&body.materia)||p.materia, (body&&body.trimestre)||p.trimestre, (body&&body.grup)||p.grup); break;
      case 'updateNota':           result = updateNota(ss, body.materia, body.trimestre, body.itemId, body.studentId, body.punts, body.grup, body.nom); break;
      case 'setNoEntregat':        result = setNoEntregat(ss, body.materia, body.trimestre, body.itemId, body.studentId, body.valor, body.grup, body.nom); break;
      case 'updateActitud':         result = updateActitud(ss, body.materia, body.trimestre, body.studentId, body.mitja, body.nomAlumne, body.grup); break;
      case 'updateActitudBatch':    result = updateActitudBatch(ss, body.materia, body.trimestre, body.mitjanes, body.grup, body.noms); break;
      case 'syncAssoliments':        result = syncAssoliments(ss, body.trimestre, body.data); break;

      // Planning
      case 'savePlanning':           result = savePlanning(ss, body.weekId, body.data, body.base, body.parcial, body.esborra); break;
      case 'loadPlanning':           result = loadPlanning(ss, (body&&body.weekId)||p.weekId); break;
      case 'saveSeients':            result = saveSeients(ss, body.layout, body.history, body.markers, (body&&body.grup)||p.grup, body.desats); break;
      case 'loadSeients':            result = loadSeients(ss, (body&&body.grup) || p.grup); break;
      case 'savePostits':            result = savePostits(ss, body.postits, body.base); break;
      case 'loadPostits':            result = loadPostits(ss); break;
      case 'saveLlibreta':           result = saveLlibreta(ss, body.llibreta, body.base); break;
      case 'loadLlibreta':           result = loadLlibreta(ss); break;
      case 'saveHorari':             result = saveHorari(ss, body.horari); break;
      case 'loadHorari':             result = loadHorari(ss); break;
      case 'saveHorariAssigs':       result = saveHorariAssigs(ss, body.assigs); break;
      case 'loadHorariAssigs':       result = loadHorariAssigs(ss); break;
      case 'aplicarHorariPlanning':  result = aplicarHorariPlanning(ss, body.horari, body.weekIds, body.fora, body.mode); break;
      case 'gemini':                 result = geminiGenerate(body && body.prompt, body && body.contents); break;
      case 'claude':                 result = claudeGenerate(body && body.prompt, body && body.opcions); break;
      case 'getIaGast':              result = getIaGast(ss); break;
      case 'saveProfile':            result = saveProfile(ss, body.profile); break;
      case 'loadProfile':            result = loadProfile(ss); break;
      case 'setupGrups':             result = setupGrups(getGrupsSpreadsheet(ss) || ss); break;
      case 'grupsSincronitza':       result = grupsSincronitza(ss, !!(body && body.prova)); break;
      case 'fitxesAraSiCal':       result = fitxesAplicaSiCal(ss); break;
      case 'grupsSyncEstat':         result = grupsSyncEstat(ss); break;
      case 'fitxesDubtes':           result = fitxesDubtes(ss, body && body.grup); break;
      case 'contactesAplica':        result = contactesAplica(ss, !!(body && body.prova), body && body.grup); break;
      case 'fitxesPosaAlies':        result = fitxesPosaAlies(ss, body && body.grup, body && body.etiqueta, body && body.uid); break;
      case 'fitxesAplica':           result = fitxesAplica(ss, !!(body && body.prova)); break;
      case 'grupsAfegeixColumnes':   result = grupsAfegeixColumnes(ss); break;
      case 'getGrupAlumnes':         result = _withGrups(ss, function(gss){ return getGrupAlumnes(gss, (body&&body.grup) || p.grup); }); break;
      case 'saveGrupPersonal':       result = _withGrups(ss, function(gss){ return saveGrupPersonal(gss, body.grup, body.rowId, body.dades); }); break;
      case 'saveGrupGenere':         result = _withGrups(ss, function(gss){ return saveGrupGenere(gss, body.grup, body.rowId, body.genere); }); break;
      case 'saveGrupsSheetId':       result = saveGrupsSheetId(ss, body.id); break;
      case 'getGrupsSheetId':        result = getGrupsSheetId(ss); break;
      case 'diagGrups':              result = diagGrups(ss); break;
      case 'protegirFulls':          result = protegirTotsElsFullsDeCalcul(ss); break;
      case 'ajustarColumnes':        result = autoAjustaTotsElsFulls(ss); break;
      case 'getMainSheetId':         result = { ok:true, id: ss.getId() }; break;
      case 'saveDesdobSheetId':      result = saveDesdobSheetId(ss, body.id); break;
      case 'getDesdobSheetId':       result = getDesdobSheetId(ss); break;
      case 'getDesdoblament':        result = getDesdoblament(ss, (body&&body.curs) || p.curs, (body&&body.linia) || p.linia, (body&&body.assignatura) || p.assignatura); break;
      case 'getDesdobGrups':         result = getDesdobGrups(ss, (body&&body.curs) || p.curs, (body&&body.assignatura) || p.assignatura); break;
      case 'getDesdobGrup':          result = getDesdobGrup(ss, (body&&body.curs) || p.curs, (body&&body.assignatura) || p.assignatura, (body&&body.grup) || p.grup); break;
      case 'getGrupObs':             result = getGrupObs(ss, (body&&body.grup) || p.grup); break;
      case 'saveGrupObs':            result = saveGrupObs(ss, body.grup, body.rowId, body.materia, body.text, body.base, body.afegit, body.nomAlumne, body.vist); break;
      case 'obsAlFullLot':           result = obsAlFullLot(ss, body.grup, body.items); break;
      case 'obsArreglaGrups':        result = obsArreglaGrups(ss, !!(body && body.enSec)); break;

      // Tasques
      case 'saveTasques':            result = saveTasques(ss, body.data, body.base); break;
      case 'loadTasques':            result = loadTasques(ss); break;

      // Calendari
      case 'saveCalendari':          result = saveCalendari(ss, body.year, body.data, body.base); break;
      case 'loadCalendari':          result = loadCalendari(ss, (body&&body.year)||p.year); break;
      case 'saveCalendariCats':      result = saveCalendariCats(ss, body.data); break;
      case 'loadCalendariCats':      result = loadCalendariCats(ss); break;
      case 'saveAjustosPropis':      result = saveAjustosPropis(ss, body.data); break;
      case 'loadAjustosPropis':      result = loadAjustosPropis(ss); break;

      // Assoliments (objectius + avaluacions)
      case 'saveAssimObjectius':     result = saveAssimObjectius(ss, body.materia, body.trimestre, body.data); break;
      case 'loadAssimObjectius':     result = loadAssimObjectius(ss, (body&&body.materia)||p.materia, (body&&body.trimestre)||p.trimestre); break;
      case 'saveAssimValors':        result = saveAssimValors(ss, body.materia, body.trimestre, body.data); break;
      case 'loadAssimValors':        result = loadAssimValors(ss, (body&&body.materia)||p.materia, (body&&body.trimestre)||p.trimestre); break;

      // Actitud
      case 'saveActitud':            result = saveActitudData(ss, body.materia, body.trimestre, body.data); break;
      case 'loadActitud':            result = loadActitudData(ss, (body&&body.materia)||p.materia, (body&&body.trimestre)||p.trimestre); break;
      case 'loadAppData':            result = loadAppData(ss, parseWeekIds((body&&body.weekIds)||p.weekIds)); break;
      case 'getGCalEvents':          result = getGoogleCalendarEvents(parseInt((body&&body.year)||p.year), parseInt((body&&body.month)||p.month)); break;
      case 'completaGoogleTask': result = completaGoogleTask((body&&body.taskId)||p.taskId, (body&&body.llistaId)||p.llistaId, (body&&body.fet)); break;
      case 'getGoogleTasks':         result = getGoogleTasks(); break;
      case 'gwriteSync':             result = gwriteSync(body && body.canvis); break;
      case 'saveComentari':          result = saveComentari(ss, body); break;
      case 'loadComentaris':         result = loadComentaris(ss); break;
      case 'saveNotaComentari':      result = saveNotaComentari(ss, (body&&body.materia)||p.materia, (body&&body.trimestre)||p.trimestre, body&&body.itemId, body&&body.nom, body&&body.text, (body&&body.grup)||p.grup); break;
      case 'saveRubrica':           result = saveRubrica(ss, (body&&body.materia)||p.materia, body&&body.data); break;
      case 'loadRubrica':           result = loadRubrica(ss, (body&&body.materia)||p.materia); break;
      case 'saveActitudAspectes':   result = saveActitudAspectes(ss, body&&body.data); break;
      case 'loadActitudAspectes':   result = loadActitudAspectes(ss); break;
      case 'saveComentEstil':       result = saveComentEstil(ss, body&&body.data); break;
      case 'loadComentEstil':       result = loadComentEstil(ss); break;
      default: result = { ok:false, error:'Accio desconeguda: '+action };
    }
    /* Es recorda el resultat d'aquesta operació per si arriba el reintent.
       Només si ha anat bé: una que ha fallat s'ha de poder tornar a provar. */
    if (_opClau && _opCache && result && result.ok !== false) {
      try { _opCache.put(_opClau, JSON.stringify(result), 21600); } catch (e) {}
    }
    if (_opTinc) { try { _opPany.releaseLock(); } catch (e) {} }
    return jsonResponse(result);
  } catch(err) {
    if (typeof _opTinc !== 'undefined' && _opTinc) { try { _opPany.releaseLock(); } catch (e) {} }
    /* `_excepcio` = això no és un «no» pensat, és que alguna cosa ha petat
       (sovint Google: «Service Spreadsheets timed out»). El navegador ho ha
       de saber distingir: a un «no» de debò («Pestanya no trobada») no s'hi
       torna, però una fallada passatgera s'ha de tornar a provar. Sense
       aquesta marca les tractava igual i llençava de la cua les notes que
       encara no s'havien desat (auditoria del 14/11/2026). */
    return jsonResponse({ ok:false, error:err.message, _excepcio:true });
  }
}

/* ============================================================
   ALUMNES
   ============================================================ */
/* Retorna alumnes + registre + observacions + personal en UNA sola crida
   (evita 4 crides separades a l'arrencada → molt més ràpid) */
function getMainData(ss) {
  return {
    ok: true,
    alumnes:      getAlumnes(ss).alumnes,
    registre:     getRegistre(ss),
    observacions: getObservacions(ss).observacions,
    personal:     getAllPersonal(ss).personal,
  };
}

function getAlumnes(ss) {
  var sh = getOrCreateAlumnesSheet(ss), lr = sh.getLastRow();
  if (lr < 2) return { ok:true, alumnes:[] };
  var lc = Math.max(sh.getLastColumn(), 7);
  var rows = sh.getRange(2, 1, lr-1, lc).getValues();
  var alumnes = [], idx = 0;
  rows.forEach(function(r, i){
    var nom = (r[0]||'').toString().trim();
    if (!nom) return;
    var g = (r[6]||'').toString().trim().toLowerCase().charAt(0); // col G = gènere
    alumnes.push({
      id:    idx,
      rowId: i+2,
      nom:   nom,
      genere: g === 'f' ? 'f' : 'm'
    });
    idx++;
  });
  return { ok:true, alumnes:alumnes };
}

/* ============================================================
   FULL CENTRALITZAT PER GRUPS (nou model multi-mestre)
   ============================================================ */

// Crea (si no existeixen) les 18 pestanyes de grup amb les capçaleres correctes.
// Executa-ho un cop des de l'editor d'Apps Script o via l'app.
/* ============================================================
   PROTECCIÓ DE FULLS (avís en editar manualment)
   Aplica una protecció "d'avís": qualsevol persona que editi el full
   manualment veu un pop-up de confirmació, però l'Apps Script (l'app)
   hi escriu sense cap interrupció.
   ============================================================ */

// Protegeix un full concret amb avís (idempotent: no en crea de duplicades)
function _protegirFull(sheet) {
  if (!sheet) return;
  try {
    var proteccions = sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET);
    var ja = null;
    for (var i = 0; i < proteccions.length; i++) {
      if (proteccions[i].isWarningOnly()) { ja = proteccions[i]; break; }
    }
    if (ja) return; // ja té protecció d'avís
    var p = sheet.protect().setDescription('Protegit per l\'app de gestió de curs');
    p.setWarningOnly(true); // avís en editar, però l'app hi pot escriure
  } catch(e) { /* silenciós: si falla la protecció, no bloqueja l'app */ }
}

// Protegeix TOTS els fulls d'un full de càlcul
function protegirTotsElsFulls(ss) {
  if (!ss) return { ok:false, error:'Sense full de càlcul' };
  var n = 0;
  ss.getSheets().forEach(function(sh) { _protegirFull(sh); n++; });
  return { ok:true, protegits:n };
}

// Protegeix tots els fulls de TOTS els fulls de càlcul que usa l'app
// (personal, Grups i Desdoblaments). Es pot cridar des del menú de config.
function protegirTotsElsFullsDeCalcul(ss) {
  var res = { ok:true, personal:0, grups:0, desdob:0 };
  try { res.personal = protegirTotsElsFulls(ss).protegits || 0; } catch(e) {}
  try {
    var gss = getGrupsSpreadsheet(ss);
    if (gss) res.grups = protegirTotsElsFulls(gss).protegits || 0;
  } catch(e) {}
  try {
    var dss = getDesdobSpreadsheet(ss);
    if (dss) res.desdob = protegirTotsElsFulls(dss).protegits || 0;
  } catch(e) {}
  return res;
}

// Ajusta l'amplada de totes les columnes amb contingut al seu contingut
// (evita textos tallats). Silenciós si falla.
// Ajusta les columnes de tots els fulls de grups i del registre personal.
// Es pot cridar des de l'app per posar-ho tot al dia d'una vegada.
function autoAjustaTotsElsFulls(ss) {
  var n = 0;
  // Full personal: registre
  try {
    var reg = ss.getSheetByName(TABS.registre);
    if (reg) { _autoAjustaColumnes(reg); n++; }
  } catch(e) {}
  // Fulls de grups (full extern)
  try {
    var gss = getGrupsSpreadsheet(ss);
    if (gss) {
      GRUPS_PRIMARIA.forEach(function(nom) {
        var sh = gss.getSheetByName(nom);
        if (sh) { _autoAjustaColumnes(sh); n++; }
      });
    }
  } catch(e) {}
  return { ok:true, ajustats:n };
}

function _autoAjustaColumnes(sheet) {
  if (!sheet) return;
  try {
    var lc = sheet.getLastColumn();
    if (lc > 0) sheet.autoResizeColumns(1, lc);
  } catch(e) { /* silenciós */ }
}

function setupGrups(ss) {
  var creats = [];
  GRUPS_PRIMARIA.forEach(function(nom) {
    var sh = ss.getSheetByName(nom);
    if (!sh) {
      sh = ss.insertSheet(nom);
      _protegirFull(sh);
      sh.getRange(1, 1, 1, GRUP_HEADERS.length).setValues([GRUP_HEADERS])
        .setFontWeight('bold').setBackground('#FBEAED').setFontColor('#7A1E2E');
      sh.setFrozenRows(1);
      _autoAjustaColumnes(sh);
      creats.push(nom);
    }
  });
  return { ok:true, creats:creats, total:GRUPS_PRIMARIA.length };
}

// Llegeix els alumnes d'un grup concret (pestanya). Combina Nom+Cognom.
// Normalitza un nom de grup per comparar (treu accents, espais de més, minúscules)
function _normGrupNom(s) {
  if (!s) return '';
  return s.toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

function getGrupAlumnes(ss, grup) {
  var sh = ss.getSheetByName(grup);
  if (!sh) {
    // Cerca tolerant: normalitza noms (espais, majúscules, accents)
    var target = _normGrupNom(grup);
    var found = null;
    ss.getSheets().forEach(function(s){
      if (!found && _normGrupNom(s.getName()) === target) found = s;
    });
    if (found) sh = found;
  }
  if (!sh) {
    var totes = ss.getSheets().map(function(s){ return s.getName(); });
    return { ok:true, alumnes:[], grup:grup, existeix:false,
             debug:'Buscava "'+grup+'" al full "'+ss.getName()+'". Disponibles: '+totes.join(', ') };
  }
  var lr = sh.getLastRow();
  if (lr < 2) return { ok:true, alumnes:[], grup:grup, existeix:true };
  var lc = Math.max(sh.getLastColumn(), GRUP_HEADERS.length);
  var cols = _colsDe_(sh);
  var rows = sh.getRange(2, 1, lr-1, lc).getValues();

  // Mapa fila→codi, muntat amb les files que ja hem hagut de llegir. Es deixa
  // al record perquè les observacions i les entrevistes no el tornin a
  // demanar: si no, cada arrencada tornava a llegir tot el grup.
  var mapaUids = { perFila: {}, perUid: {} };
  rows.forEach(function (r, i) {
    var u = String(r[COL_UID - 1] || '').trim();
    if (u) { mapaUids.perFila[i + 2] = u; mapaUids.perUid[u] = i + 2; }
  });
  try { _mapaUidsCache[(ss.getId ? ss.getId() : 'x') + '|' + grup] = mapaUids; } catch (e) {}

  var alumnes = [], idx = 0;
  rows.forEach(function(r, i){
    var nom = (r[0]||'').toString().trim();
    var cognom = (r[1]||'').toString().trim();
    if (!nom && !cognom) return;
    var nomComplet = (nom + ' ' + cognom).trim();
    var g = (r[8]||'').toString().trim().toLowerCase().charAt(0); // col I = gènere
    // Data naixement (col C)
    var dn = r[2];
    var dataNaix = '';
    if (dn instanceof Date) {
      dataNaix = dn.getFullYear() + '-' + ('0'+(dn.getMonth()+1)).slice(-2) + '-' + ('0'+dn.getDate()).slice(-2);
    } else if (dn) {
      dataNaix = dn.toString();
    }
    alumnes.push({
      id: idx,
      // El que viatja com a "rowId" és EL CODI de l'alumne, que no canvia
      // mai. Si encara no en té (abans de la migració), s'hi posa la fila
      // i tot funciona com sempre: el pont accepta les dues coses.
      rowId: String(r[COL_UID - 1] || '').trim() || (i + 2),
      fila: i + 2,                                 // la fila de debò, per si cal
      uid: String(r[COL_UID - 1] || '').trim(),
      nom: nomComplet,
      nomPila: nom,
      cognom: cognom,
      dataNaix: dataNaix,
      genere: g === 'f' ? 'f' : 'm',
      /* Els contactes de la família. Es llegeixen PEL NOM de la columna:
         des del 5/9/2026 les de la família es diuen Tutor 1 / Correu 1 /
         Tutor 2 / Correu 2, i llegir-les per número voldria dir que un full
         encara sense reanomenar donés el pare al lloc del correu. */
      tutor1:  (cols.tutor1  ? r[cols.tutor1  - 1] : '') || '',
      correu1: (cols.correu1 ? r[cols.correu1 - 1] : '') || '',
      tutor2:  (cols.tutor2  ? r[cols.tutor2  - 1] : '') || '',
      correu2: (cols.correu2 ? r[cols.correu2 - 1] : '') || '',
      telefons: (cols.telefons ? r[cols.telefons - 1] : '') || '',
      obs: r[7]||'',
      pi: r[9]||'', am: r[10]||'', especific: r[11]||'', eap: r[12]||'',
      // Les columnes noves. Es busquen PEL NOM de la capçalera, o sigui
      // que si el full d'una mestra encara no les té, surten buides i no
      // passa res.
      trastorns: (cols.trastorns ? r[cols.trastorns - 1] : '') || '',
      acollida:  (cols.acollida  ? r[cols.acollida  - 1] : '') || '',
      drets:     (cols.drets     ? r[cols.drets     - 1] : '') || '',
      emvic:     (cols.emvic     ? r[cols.emvic     - 1] : '') || '',
      seient: (function(){
        try {
          var o = r[13] ? JSON.parse(r[13]) : null;
          // noAmb apunta a ALTRES alumnes. Si hi ha files antigues, es
          // tradueixen al codi, que és el que el navegador comparara.
          if (o && o.noAmb && o.noAmb.length) {
            o.noAmb = o.noAmb.map(function (x) {
              return (/^\d+$/.test(String(x)) && mapaUids.perFila[String(x)]) ? mapaUids.perFila[String(x)] : x;
            });
          }
          return o;
        } catch(e){ return null; }
      })()
    });
    idx++;
  });
  return { ok:true, alumnes:alumnes, grup:grup, existeix:true };
}

// Desa les dades personals (PI/AM/específic/família/obs) d'un alumne d'un grup
function saveGrupPersonal(ss, grup, rowId, d) {
  var sh = ss.getSheetByName(grup);
  if (!sh) return { ok:false, error:'Grup no trobat: ' + grup };
  var row = _filaDeClau_(ss, grup, rowId);
  if (row < 2) return { ok:false, error:'No trobo aquest alumne al grup ' + grup };
  /* ⚠ Els contactes de la família (Tutor 1 / Correu 1 / Tutor 2 / Correu 2 /
     Telèfons) NO s'escriuen des d'aquí. Surten del full de la secretaria i
     s'hi actualitzen sols; si l'app hi escrivís, la propera passada els
     tornaria a posar com són al full i la mestra veuria desaparèixer el que
     hagués escrit. A la fitxa només es miren. */
  /* ⚠ NOMÉS EL QUE LA MESTRA HA TOCAT DE DEBÒ.

     Trobat a l'auditoria del 6/9/2026, i era dels pitjors: la fitxa
     s'omplia en obrir-la i, en desar, tornava a escriure TOTS els camps
     amb el que hi havia llavors. Si mentrestant l'escola havia canviat
     l'observació important al full compartit —posem una al·lèrgia greu
     nova—, n'hi havia prou que la mestra marqués una casella de seient
     perquè li tornés l'observació vella i li deixés PI, aspectes
     específics i informe EAP en blanc. I el rètol deia «Desat ✓».

     Ara el navegador envia només les caselles que ha canviat, i aquí
     només s'escriu el que arriba. El que no arriba, no es toca. */
  var teCamp = function (nom) { return d && Object.prototype.hasOwnProperty.call(d, nom); };

  if (teCamp('obs'))       sh.getRange(row, (_colsDe_(sh).obs) || 8).setValue(d.obs || '');
  // Cols J-L: PI, AM, específic (índexs 10-12) — no toquem I (gènere)
  if (teCamp('pi') || teCamp('am') || teCamp('especific')) {
    var ara = sh.getRange(row, 10, 1, 3).getValues()[0];
    sh.getRange(row, 10, 1, 3).setValues([[
      teCamp('pi')        ? (d.pi || '')        : ara[0],
      teCamp('am')        ? (d.am || '')        : ara[1],
      teCamp('especific') ? (d.especific || '') : ara[2],
    ]]);
  }
  // Col M: Informe EAP (índex 13)
  if (teCamp('eap')) sh.getRange(row, 13).setValue(d.eap || '');
  // Col N: Condicions de seient (JSON, índex 14)
  if (teCamp('seient')) sh.getRange(row, 14).setValue(d.seient ? JSON.stringify(d.seient) : '');
  _autoAjustaColumnes(sh);
  return { ok:true };
}

// Desa el gènere d'un alumne al full "Grups" (columna I = índex 9)
function saveGrupGenere(ss, grup, rowId, genere) {
  var sh = ss.getSheetByName(grup);
  if (!sh) {
    // cerca tolerant
    var target = _normGrupNom(grup), found = null;
    ss.getSheets().forEach(function(s){ if (!found && _normGrupNom(s.getName()) === target) found = s; });
    sh = found;
  }
  if (!sh) return { ok:false, error:'Grup no trobat: ' + grup };
  var row = _filaDeClau_(ss, grup, rowId);
  if (row < 2) return { ok:false, error:'No trobo aquest alumne al grup ' + grup };
  sh.getRange(row, 9).setValue(genere === 'f' ? 'F' : 'M');
  return { ok:true };
}

/* ============================================================
   DESDOBLAMENTS (full extern, només lectura)
   Llegeix quins alumnes es queden a cada classe en una
   assignatura desdoblada, i els fa coincidir amb el full "grups".
   ============================================================ */

// Full de desdoblaments extern. ID desat amb clau 'desdob_sheet_id'.
function getDesdobSpreadsheet(ss) {
  var id = _resolDesdobId(ss);
  if (!id) return null;
  try { return SpreadsheetApp.openById(id); } catch(e) { return null; }
}
function saveDesdobSheetId(ss, id) {
  sheetSetJSON(ss, '_AppData', 'desdob_sheet_id', (id||'').toString().trim());
  return { ok:true };
}
function getDesdobSheetId(ss) {
  return { ok:true, id: _resolDesdobId(ss) };
}

// --- Normalització de noms (treu accents, aclariments, parteix nom+inicial) ---
function _normNom(s) {
  if (!s) return '';
  s = s.toString();
  s = s.replace(/\([^)]*\)/g, '');           // treu (possible baixa)
  s = s.replace(/[*⭐⚠]/g, '');
  // insereix espai entre minúscula i majúscula enganxades (PaulaM → Paula M)
  s = s.replace(/([a-zàèéíòóúçñ])([A-ZÀÈÉÍÒÓÚÇÑ])/g, '$1 $2');
  // treu accents
  s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  s = s.toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  return s;
}
function _tokens(s) {
  var n = _normNom(s);
  if (!n) return [];
  return n.split(' ').filter(function(t){ return t.length > 0; });
}

// Fa coincidir un nom (qualsevol format) amb un alumne de la llista.
// Usa la inicial del cognom per desambiguar noms de pila repetits (Paula M / Paula N).
function _matchAlumne(nomDesdob, alumnesTokens) {
  var td = _tokens(nomDesdob);
  if (!td.length) return null;
  var best = null, bestScore = 0;
  for (var i = 0; i < alumnesTokens.length; i++) {
    var at = alumnesTokens[i].tokens;
    var score = 0, comuns = 0, totsHi = true;
    for (var j = 0; j < td.length; j++) {
      var t = td[j];
      if (at.indexOf(t) !== -1) { comuns++; score += 5; }
      else if (t.length === 1) {
        // token d'inicial: mira si algun token del grup comença per aquesta lletra
        var trobatInicial = false;
        for (var m = 0; m < at.length; m++) {
          if (at[m].charAt(0) === t) { score += 3; trobatInicial = true; break; }
        }
        if (!trobatInicial) totsHi = false;
      } else { totsHi = false; }
    }
    if (comuns === 0) continue;
    if (totsHi) score += 10;
    if (score > bestScore) { bestScore = score; best = alumnesTokens[i].ref; }
  }
  return best;
}

/* ⚠ DOS NOMS DEL DESDOBLAMENT NO PODEN SER EL MATEIX NEN (7/10/2026).

   «Em falten nens que haurien d'estar al grup.» `_matchAlumne` casa cada
   nom del full de desdoblaments pel seu compte, i quan dos noms s'assemblen
   al mateix alumne (dues «Júlia», «Pol» i «Pol M.») tots dos el triaven a
   ell: el nen sortia un cop i l'altre no sortia enlloc.

   Aquí es puntuen TOTES les parelles nom ↔ alumne amb la mateixa regla, i
   es reparteixen de la més segura a la menys: cada alumne només es pot
   donar un cop i cada nom només un alumne. El que no troba parella va a
   `noTrobats`, i el navegador ho diu a la mestra en lloc de callar-ho. */
function _puntsMatch(td, at) {
  var score = 0, comuns = 0, totsHi = true;
  for (var j = 0; j < td.length; j++) {
    var t = td[j];
    if (at.indexOf(t) !== -1) { comuns++; score += 5; }
    else if (t.length === 1) {
      var trob = false;
      for (var m = 0; m < at.length; m++) { if (at[m].charAt(0) === t) { score += 3; trob = true; break; } }
      if (!trob) totsHi = false;
    } else { totsHi = false; }
  }
  if (comuns === 0) return { score: 0, comuns: 0, totsHi: false };
  if (totsHi) score += 10;
  // Desempat: com més s'assembla la llargada del nom, més segur
  return { score: score - Math.abs(at.length - td.length) * 0.1, comuns: comuns, totsHi: totsHi };
}
function _puntuaMatch(td, at) { return _puntsMatch(td, at).score; }

function _tokensSensePunts(s) {
  // «Pol M.» → ['pol','m']: amb el punt, la inicial no es reconeixia com a inicial
  return _tokens(s).map(function (t) { return t.replace(/\./g, ''); }).filter(function (t) { return t; });
}

function _casaNomsUnics(noms, alumnesTokens) {
  var parelles = [];
  for (var n = 0; n < noms.length; n++) {
    var td = _tokensSensePunts(noms[n]);
    if (!td.length) continue;
    for (var i = 0; i < alumnesTokens.length; i++) {
      var sc = _puntuaMatch(td, alumnesTokens[i].tokens);
      if (sc > 0) parelles.push({ n: n, i: i, sc: sc });
    }
  }
  parelles.sort(function (a, b) { return (b.sc - a.sc) || (a.n - b.n) || (a.i - b.i); });
  var nomFet = {}, alumneFet = {}, perNom = {};
  parelles.forEach(function (p) {
    if (nomFet[p.n] || alumneFet[p.i]) return;
    nomFet[p.n] = true; alumneFet[p.i] = true;
    perNom[p.n] = alumnesTokens[p.i].ref;
  });
  var alumnes = [], noTrobats = [];
  for (var k = 0; k < noms.length; k++) {
    if (perNom[k]) alumnes.push(perNom[k]);
    else if (_tokensSensePunts(noms[k]).length) noTrobats.push(noms[k]);
  }
  return { alumnes: alumnes, noTrobats: noTrobats };
}

// Mapa curs → pestanya de desdoblaments
function _desdobTabName(curs) {
  // curs: '2n' → 'Desdoblaments 2n (26-27)'
  return 'Desdoblaments ' + curs + ' (26-27)';
}

// Llegeix la llista d'alumnes que ES QUEDEN a un grup en una assignatura desdoblada.
// Params: curs ('2n'), linia ('C'), assignatura ('Matemàtiques').
// Retorna { ok, alumnes:[...], bloc, trobat }.
function getDesdoblament(ss, curs, linia, assignatura) {
  // Cache de 6h (el desdoblament no canvia sovint). Clau per curs+linia+assignatura.
  /* «desdob2_»: la clau canvia perquè les respostes guardades d'abans
     (amb nens repetits i nens que faltaven) no se serveixin més.
     Una hora i no sis: si secretaria mou un nen de grup, que arribi avui.
     I NO es guarda una resposta de «no trobo el full»: si era un mal moment
     de Google, durant hores la mestra hauria vist la classe sencera. */
  var cacheKey = 'desdob2_' + curs + '_' + linia + '_' + assignatura;
  try {
    var cached = CacheService.getScriptCache().get(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch(e) {}

  var res = _getDesdoblamentRaw(ss, curs, linia, assignatura);
  if (res && res.existeix !== false) {
    try { CacheService.getScriptCache().put(cacheKey, JSON.stringify(res), 3600); } catch(e) {}
  }
  return res;
}

function _getDesdoblamentRaw(ss, curs, linia, assignatura) {
  var dss = getDesdobSpreadsheet(ss);
  if (!dss) return { ok:true, existeix:false, alumnes:[], motiu:'Sense full de desdoblaments' };
  var sh = dss.getSheetByName(_desdobTabName(curs));
  if (!sh) return { ok:true, existeix:false, alumnes:[], motiu:'Sense pestanya per a ' + curs };

  var rng = sh.getDataRange().getValues();
  if (!rng.length) return { ok:true, existeix:true, alumnes:[], motiu:'Pestanya buida' };

  // 1) Troba la fila de títols de bloc i la de capçaleres de columna
  var titolRow = -1, headerRow = -1;
  var KEYWORDS = ['MATES','CATALÀ','ANGLÈS','TALLERS','PACBAL','AMBIENTS','PRÀCTICUM','CASTELLÀ','MEDI'];
  for (var i = 0; i < rng.length; i++) {
    var joined = rng[i].map(function(c){ return (c||'').toString().toUpperCase(); }).join(' ');
    if (titolRow === -1) {
      for (var k = 0; k < KEYWORDS.length; k++) {
        if (joined.indexOf(KEYWORDS[k]) !== -1) { titolRow = i; break; }
      }
    }
    if (joined.toLowerCase().indexOf('desdoblament') !== -1) { headerRow = i; break; }
  }
  if (titolRow === -1 || headerRow === -1) return { ok:true, existeix:true, alumnes:[], motiu:'No trobo els blocs' };

  // 2) Troba la columna del bloc que conté l'assignatura demanada
  var assigNorm = _normNom(assignatura);
  var titols = rng[titolRow];
  var blocStartCol = -1, blocTitol = '';
  for (var c = 0; c < titols.length; c++) {
    var t = (titols[c]||'').toString();
    if (!t) continue;
    var tn = _normNom(t);
    // el bloc conté l'assignatura si algun mot de l'assignatura hi apareix
    if (tn.indexOf(assigNorm) !== -1 || _blocConteAssig(tn, assigNorm)) {
      blocStartCol = c; blocTitol = t; break;
    }
  }
  if (blocStartCol === -1) return { ok:true, existeix:true, alumnes:[], motiu:'Cap bloc per a ' + assignatura, sensDesdob:true };

  // 3) Dins del bloc, troba la columna de la línia demanada (p. ex. "4t B")
  var grupBuscat = _normNom(curs + ' ' + linia);
  var headers = rng[headerRow];
  var colLinia = -1, colEnd = headers.length;
  // El bloc va de blocStartCol fins al següent títol de bloc
  var nextBloc = headers.length;
  for (var c2 = blocStartCol+1; c2 < titols.length; c2++) {
    if ((titols[c2]||'').toString().trim()) { nextBloc = c2; break; }
  }
  for (var c3 = blocStartCol; c3 < nextBloc; c3++) {
    if (_normNom((headers[c3]||'').toString()) === grupBuscat) { colLinia = c3; break; }
  }
  if (colLinia === -1) return { ok:true, existeix:true, alumnes:[], motiu:'El bloc no té columna ' + curs + ' ' + linia, bloc:blocTitol, sensDesdob:true };

  // 4) Llegeix els noms de la columna (des de headerRow+1 fins al final)
  var nomsQueden = [];
  for (var r = headerRow+1; r < rng.length; r++) {
    var v = (rng[r][colLinia]||'').toString().trim();
    if (v) nomsQueden.push(v);
  }

  // 5) Match amb els alumnes reals del grup (full "grups")
  var gss = getGrupsSpreadsheet(ss) || ss;
  var grupData = getGrupAlumnes(gss, curs + ' ' + linia);
  var alumnesTokens = (grupData.alumnes||[]).map(function(a){
    return { ref:a, tokens:_tokens(a.nom) };
  });

  var casats = _casaNomsUnics(nomsQueden, alumnesTokens);
  var resultat = casats.alumnes, noTrobats = casats.noTrobats;

  return {
    ok:true, existeix:true, bloc:blocTitol,
    alumnes:resultat, noTrobats:noTrobats,
    total:nomsQueden.length, trobats:resultat.length
  };
}

/* ---- Grups de desdoblament ROTATORIS (p. ex. Tallers 3r) ----
   A diferència de getDesdoblament (que filtra UNA classe), aquí un grup pot
   barrejar alumnes de diverses classes del curs (A/B/C). S'agafa la columna
   del grup demanat i es busquen els noms a TOTES les classes del curs. */

// Localitza el bloc d'una assignatura dins d'una pestanya de desdoblaments.
// Retorna { titolRow, headerRow, blocStartCol, nextBloc } o null.
function _desdobLocalitzaBloc(rng, assig) {
  var titolRow = -1, headerRow = -1;
  var KEYWORDS = ['MATES','CATALÀ','ANGLÈS','TALLERS','PACBAL','AMBIENTS','PRÀCTICUM','PRACTICUM','CASTELLÀ','MEDI','LECTURA'];
  for (var i = 0; i < rng.length; i++) {
    var joined = rng[i].map(function(c){ return (c||'').toString().toUpperCase(); }).join(' ');
    if (titolRow === -1) {
      for (var k = 0; k < KEYWORDS.length; k++) {
        if (joined.indexOf(KEYWORDS[k]) !== -1) { titolRow = i; break; }
      }
    }
    if (joined.toLowerCase().indexOf('desdoblament') !== -1) { headerRow = i; break; }
  }
  if (titolRow === -1 || headerRow === -1) return null;
  var assigNorm = _normNom(assig);
  var titols = rng[titolRow];
  var headers = rng[headerRow];
  // 1) Columna on hi ha el TÍTOL del bloc que conté l'assignatura
  var titleCol = -1;
  for (var c = 0; c < titols.length; c++) {
    var t = (titols[c]||'').toString();
    if (!t) continue;
    var tn = _normNom(t);
    if (tn.indexOf(assigNorm) !== -1 || _blocConteAssig(tn, assigNorm)) { titleCol = c; break; }
  }
  if (titleCol === -1) return null;
  // 2) El títol pot estar desalineat respecte les columnes de grup (p. ex.
  //    "MATES i PRÀCTICUM" una columna a la dreta del seu "3r A"). Ens situem
  //    a la capçalera de grup no buida més propera al títol...
  var pivot = titleCol;
  if (!(headers[pivot]||'').toString().trim()) {
    for (var d = 1; d <= 4; d++) {
      if ((headers[pivot+d]||'').toString().trim()) { pivot = pivot+d; break; }
      if (pivot-d >= 0 && (headers[pivot-d]||'').toString().trim()) { pivot = pivot-d; break; }
    }
  }
  // 3) ...i expandim a la RUN contigua de capçaleres no buides = columnes del bloc.
  //    (Els blocs estan separats per columnes de capçalera buides.)
  var colStart = pivot, colEnd = pivot;
  while (colStart-1 >= 0 && (headers[colStart-1]||'').toString().trim()) colStart--;
  while (colEnd+1 < headers.length && (headers[colEnd+1]||'').toString().trim()) colEnd++;
  return { titolRow: titolRow, headerRow: headerRow, blocStartCol: colStart, nextBloc: colEnd+1 };
}

// Treu decoracions del nom d'un grup per mostrar-lo net (⭐, *, ⚠…).
function _netejaGrupNom(s) {
  return (s||'').toString().replace(/[*⭐⚠]/g, '').replace(/\s+/g, ' ').trim();
}

// Llista els grups (columnes de capçalera) del bloc d'una assignatura.
// Params: curs ('3r'), assig ('Tallers'). Retorna { ok, grups:[...], bloc }.
function getDesdobGrups(ss, curs, assig) {
  var dss = getDesdobSpreadsheet(ss);
  if (!dss) return { ok:true, grups:[], motiu:'Sense full de desdoblaments' };
  var sh = dss.getSheetByName(_desdobTabName(curs));
  if (!sh) return { ok:true, grups:[], motiu:'Sense pestanya per a ' + curs };
  var rng = sh.getDataRange().getValues();
  if (!rng.length) return { ok:true, grups:[] };
  var loc = _desdobLocalitzaBloc(rng, assig);
  if (!loc) return { ok:true, grups:[], motiu:'No trobo el bloc de ' + assig };
  var headers = rng[loc.headerRow];
  var grups = [];
  for (var c = loc.blocStartCol; c < loc.nextBloc; c++) {
    var h = _netejaGrupNom(headers[c]);
    if (h) grups.push(h);
  }
  return { ok:true, grups:grups, bloc: _netejaGrupNom(rng[loc.titolRow][loc.blocStartCol]) };
}

// Alumnes d'un grup de desdoblament concret, buscats a TOTES les classes del curs.
// Params: curs ('3r'), assig ('Tallers'), grup (nom de columna: '3r A', 'Desdoblament'…).
// Retorna { ok, alumnes:[...registres complets...], noTrobats, total, trobats }.
function getDesdobGrup(ss, curs, assig, grup) {
  // Cache de 6 h (el desdoblament gairebé no canvia); estalvia openById + lectura
  // del full + 3 lectures de rosters a cada càrrega d'un grup rotatori.
  // «desdobgrup2_»: que no se serveixin les respostes d'abans de casar el bloc sencer.
  var cacheKey = 'desdobgrup2_' + curs + '_' + assig + '_' + grup;
  try { var c = CacheService.getScriptCache().get(cacheKey); if (c) return JSON.parse(c); } catch(e) {}
  var res = _getDesdobGrupRaw(ss, curs, assig, grup);
  if (res && res.existeix !== false) {
    try { CacheService.getScriptCache().put(cacheKey, JSON.stringify(res), 3600); } catch(e) {}
  }
  return res;
}
function _getDesdobGrupRaw(ss, curs, assig, grup) {
  var dss = getDesdobSpreadsheet(ss);
  if (!dss) return { ok:true, existeix:false, alumnes:[], motiu:'Sense full de desdoblaments' };
  var sh = dss.getSheetByName(_desdobTabName(curs));
  if (!sh) return { ok:true, existeix:false, alumnes:[], motiu:'Sense pestanya per a ' + curs };
  var rng = sh.getDataRange().getValues();
  if (!rng.length) return { ok:true, existeix:true, alumnes:[] };
  var loc = _desdobLocalitzaBloc(rng, assig);
  if (!loc) return { ok:true, existeix:true, alumnes:[], motiu:'No trobo el bloc de ' + assig };

  // Columna del grup demanat dins del bloc
  var grupNorm = _normNom(grup);
  var headers = rng[loc.headerRow];
  var colGrup = -1;
  for (var c = loc.blocStartCol; c < loc.nextBloc; c++) {
    if (_normNom((headers[c]||'').toString()) === grupNorm) { colGrup = c; break; }
  }
  if (colGrup === -1) return { ok:true, existeix:true, alumnes:[], motiu:'El bloc no té el grup ' + grup };

  // Noms escrits a la columna del grup
  var noms = [];
  for (var r = loc.headerRow+1; r < rng.length; r++) {
    var v = (rng[r][colGrup]||'').toString().trim();
    if (v) noms.push(v);
  }

  // Combina els rosters de totes les línies del curs, amb id global estable i únic
  var gss = getGrupsSpreadsheet(ss) || ss;
  var LINIES = ['A','B','C'];
  var tots = [];
  for (var li = 0; li < LINIES.length; li++) {
    var gd = getGrupAlumnes(gss, curs + ' ' + LINIES[li]);
    var arr = gd.alumnes || [];
    for (var a = 0; a < arr.length; a++) {
      var al = arr[a];
      al.grupOrigen = curs + ' ' + LINIES[li];
      al.id = (li + 1) * 1000 + (al.rowId || (a + 1)); // únic i estable entre sessions
      tots.push(al);
    }
  }
  var alumnesTokens = tots.map(function(a){ return { ref:a, tokens:_tokens(a.nom) }; });

  // Per cada nom del desdoblament: match FORT al full "Grups" (fitxa completa).
  // Si no es troba (o la classe encara no està plena), es crea un registre mínim
  // amb el nom, així la llista surt sencera igualment i s'hi poden posar notes.
  /* ⚠ L'ORIOL DE 2n A A LA LLISTA DE 2n C (en Pol, 7/10/2026).

     A «Català i Anglès» de 2n, la columna «2n C» diu només «Oriol». Aquí
     cada nom es casava pel seu compte, amb tots els alumnes del curs, i el
     primer Oriol que sortia era el de 2n A: a la llista hi havia un nen que
     no hi és, i el seu Oriol no hi sortia enlloc.

     Ara es casa TOT EL BLOC alhora (`_casaBlocDesdob`): la columna del costat
     ja diu «Oriol S», que és el de 2n A, o sigui que el «Oriol» que queda és
     el de 2n C. I, a igualtat, guanya l'alumne de la classe que dona nom a
     la columna. */
  var casat = _casaBlocDesdob(rng, loc, alumnesTokens, colGrup);
  var resultat = [], sensePerfil = 0;
  for (var n = 0; n < noms.length; n++) {
    var nom = noms[n];
    var m = casat[n];
    if (m) {
      resultat.push(m);
    } else {
      resultat.push({
        id: 'd_' + _normNom(nom).replace(/[^a-z0-9]/g, '') + '_' + n,
        nom: _netejaGrupNom(nom),
        nomPila: _netejaGrupNom(nom).split(' ')[0],
        genere: 'm',
        grupOrigen: null,
        senseFitxa: true
      });
      sensePerfil++;
    }
  }
  return { ok:true, existeix:true, grup:grup, alumnes:resultat, total:noms.length, trobats: resultat.length - sensePerfil, sensePerfil: sensePerfil };
}

/* Casa tots els noms d'un bloc del full de desdoblaments amb els alumnes del
   curs, alhora i sense repetir ningú. Només val una coincidència FORTA (tots
   els mots hi són, o dos en comú), com `_matchAlumneFort`. Si la columna es
   diu com una classe («2n C»), els alumnes d'aquella classe hi tenen un
   petit avantatge. Torna, per a la columna `colGrup`, un alumne (o null) per
   a cada nom no buit, en el mateix ordre que surten al full. */
function _casaBlocDesdob(rng, loc, alumnesTokens, colGrup) {
  var headers = rng[loc.headerRow];
  var entrades = [];   // { col, nom, td }
  for (var c = loc.blocStartCol; c < loc.nextBloc; c++) {
    for (var r = loc.headerRow + 1; r < rng.length; r++) {
      var v = (rng[r][c] || '').toString().trim();
      if (v) entrades.push({ col: c, nom: v, td: _tokensSensePunts(v) });
    }
  }
  var parelles = [];
  for (var e = 0; e < entrades.length; e++) {
    var td = entrades[e].td;
    if (!td.length) continue;
    var classeCol = _normNom(_netejaGrupNom(headers[entrades[e].col]));
    for (var i = 0; i < alumnesTokens.length; i++) {
      var p = _puntsMatch(td, alumnesTokens[i].tokens);
      if (!p.score || !(p.totsHi || p.comuns >= 2)) continue;
      var sc = p.score;
      if (_normNom(alumnesTokens[i].ref.grupOrigen || '') === classeCol) sc += 2;
      parelles.push({ e: e, i: i, sc: sc });
    }
  }
  parelles.sort(function (a, b) { return (b.sc - a.sc) || (a.e - b.e) || (a.i - b.i); });
  var entradaFeta = {}, alumneFet = {}, perEntrada = {};
  parelles.forEach(function (p) {
    if (entradaFeta[p.e] || alumneFet[p.i]) return;
    entradaFeta[p.e] = true; alumneFet[p.i] = true;
    perEntrada[p.e] = alumnesTokens[p.i].ref;
  });
  var out = [];
  for (var k = 0; k < entrades.length; k++) {
    if (entrades[k].col === colGrup) out.push(perEntrada[k] || null);
  }
  return out;
}

// Com _matchAlumne però NOMÉS accepta coincidències FORTES (tots els mots hi són,
// o com a mínim 2 en comú). Evita fusionar noms diferents quan la classe està
// incompleta (p. ex. "Bruna Solà" no es confon amb "Bruna Olmos").
function _matchAlumneFort(nomDesdob, alumnesTokens) {
  var td = _tokens(nomDesdob);
  if (!td.length) return null;
  var best = null, bestScore = 0, bestTots = false, bestComuns = 0;
  for (var i = 0; i < alumnesTokens.length; i++) {
    var at = alumnesTokens[i].tokens;
    var score = 0, comuns = 0, totsHi = true;
    for (var j = 0; j < td.length; j++) {
      var t = td[j];
      if (at.indexOf(t) !== -1) { comuns++; score += 5; }
      else if (t.length === 1) {
        var trob = false;
        for (var m = 0; m < at.length; m++) { if (at[m].charAt(0) === t) { score += 3; trob = true; break; } }
        if (!trob) totsHi = false;
      } else { totsHi = false; }
    }
    if (comuns === 0) continue;
    if (totsHi) score += 10;
    if (score > bestScore) { bestScore = score; best = alumnesTokens[i].ref; bestTots = totsHi; bestComuns = comuns; }
  }
  if (best && (bestTots || bestComuns >= 2)) return best;
  return null;
}

// Comprova si un títol de bloc (normalitzat) conté l'assignatura.
// Gestiona títols compostos: "mates i tallers" conté "matematiques"?
function _blocConteAssig(titolNorm, assigNorm) {
  // equivalències bàsiques
  var equiv = {
    'matematiques': ['mates','matematiques','matematica'],
    'catala': ['catala'],
    'castella': ['castella'],
    'angles': ['angles'],
    'medi': ['medi'],
    'tallers': ['tallers'],
    'ambients': ['ambients'],
    'practicum': ['practicum']
  };
  var claus = equiv[assigNorm] || [assigNorm];
  for (var i = 0; i < claus.length; i++) {
    if (titolNorm.indexOf(claus[i]) !== -1) return true;
  }
  return false;
}

/* ============================================================
   OBSERVACIONS COMPARTIDES (al full "grups")
   Es desen al full ocult _AppData del full grups, amb clau
   'obs_{grup}'. Estructura: { rowId: { 'materia': text, ... } }
   Així qualsevol mestre que fa classe al grup les pot veure.
   ============================================================ */

function getGrupObs(ss, grup) {
  return _getGrupObsWith(getGrupsSpreadsheet(ss) || ss, grup);
}
// Variant que reutilitza un full "Grups" ja obert (evita reobrir-lo al bootstrap).
function _getGrupObsWith(gss, grup) {
  var v = sheetGetJSON(gss, '_AppData', 'obs_' + grup);
  var o = {};
  try { o = v ? JSON.parse(v) : {}; } catch (e) { o = {}; }

  /* I per damunt, les cel·les d'un nen cadascuna, que són les que manen. */
  var pre = 'obs_' + grup + '#';
  var perNen = _appDataPrefix_(gss, '_AppData', pre);
  Object.keys(perNen).forEach(function (k) {
    var qui = k.slice(pre.length);
    var d = {};
    try { d = JSON.parse(perNen[k] || '{}') || {}; } catch (e) { d = {}; }
    if (Object.keys(d).length) o[qui] = d; else delete o[qui];
  });
  return { ok:true, obs: _reclau_(gss, grup, o) };
}

/* ============================================================
   LES OBSERVACIONS: UNA CEL·LA PER NEN, NO UNA PER GRUP
   ------------------------------------------------------------
   En Pol, 6/9/2026: «hi haurà un moment en què els mestres farem servir molt
   l'app... en l'època de crear els informes. Això no serà cap problema?».

   Sí que ho era, i de dues maneres, totes dues invisibles fins que arribés
   aquell dia:

   1. TOTES les observacions d'un grup vivien en UNA cel·la del full
      compartit. Desar-ne una volia dir llegir el farcell sencer, tocar-hi un
      tros i tornar-lo a escriure. Si dues mestres ho feien alhora —i als
      informes hi seran totes alhora, al mateix grup— la segona escrivia a
      sobre del que havia llegit ABANS que la primera desés: l'observació de
      la primera desapareixia. Sense error, sense avís. Ella l'havia vist
      desada.

      I el pany no ho salvava: LockService és per projecte, i cada mestra té
      el seu. Un pany que no és el mateix no atura ningú.

   2. Una cel·la de full no admet més de 45.000 caràcters. Un grup de 25 nens
      amb vuit assignatures i comentaris d'informe s'hi acosta de valent, i
      el dia que hi arribi ningú no pot desar res més en tot el grup.

   Les dues es curen igual: una cel·la per nen. Dues mestres que escriuen a
   nens diferents ja no es toquen, i cap cel·la no s'atansa al sostre.

   El farcell vell es continua llegint (les dades que ja hi ha), però manen
   les cel·les per nen: si un nen en té, la seva mana. */
function _obsClau_(grup, rowId) { return 'obs_' + grup + '#' + String(rowId); }

/* Totes les claus del _AppData que comencen per un prefix, amb una sola
   lectura. Cridar sheetGetJSON un cop per nen serien 25 lectures del full. */
function _appDataPrefix_(ss, nom, prefix) {
  var fora = {};
  var sh = ss.getSheetByName(nom);
  if (!sh) return fora;
  var lr = sh.getLastRow();
  if (lr === 0) return fora;
  var d = sh.getRange(1, 1, lr, 2).getValues();
  for (var i = 0; i < d.length; i++) {
    var k = String(d[i][0] == null ? '' : d[i][0]);
    if (k.length > prefix.length && k.indexOf(prefix) === 0) fora[k] = d[i][1];
  }
  return fora;
}

/* Desa una observació al full compartit.
   ⚠ DUES MESTRES AL MATEIX NEN: LA SEGONA ESBORRAVA LA PRIMERA.

   Trobat a la segona auditoria (8/9/2026). El navegador munta el text
   acumulat amb la SEVA còpia en memòria («el que jo tenia» + « · » + «el que
   acabo d'escriure») i enviava el resultat sencer; aquí es feia
   `d[materia] = text` i punt. Si mentrestant una altra mestra —o la
   direcció, que pot escriure observacions generals de qualsevol grup— hi
   havia apuntat la seva, desapareixia sense que ningú se n'assabentés: a la
   segona li sortia «Observació guardada».

   Ara el navegador també diu de quin text partia (`base`) i quin tros és nou
   (`afegit`). Si el que hi ha al full ja no és aquell `base`, vol dir que
   algú hi ha escrit pel mig: llavors s'afegeix el tros nou al que hi ha ARA
   en comptes de substituir-ho tot, i es respon `fusionat:true` perquè el
   navegador ho pugui dir. Sense `base` (apps velles) es fa com abans. */
function saveGrupObs(ss, grup, rowId, materia, text, base, afegit, nomAlumne, vist) {
  var gss = getGrupsSpreadsheet(ss) || ss;

  /* ⚠ UNA OBSERVACIÓ DESADA EN UN GRUP QUE NO ÉS EL DEL NEN ES PERDIA EN
     SILENCI, I AIXÒ ÉS EL QUE VA PASSAR TRES VEGADES.

     Les observacions viuen dins del farcell del grup. Si el navegador
     s'equivoca de grup, aquí es desava igualment i es contestava «ok»: ningú
     no ho veia. La mestra la veia desada —perquè ho estava— i en recarregar
     el grup bo no hi havia res. La directora ho va reportar tres vegades
     abans que es trobés (22/10/2026), i cada arranjament anterior va tapar
     una altra peça del camí, no aquesta.

     Això és la xarxa: si el nen no surt a la llista d'aquell grup, NO es
     desa i es diu per què. Només es mira quan se'n pot estar segur —la
     pestanya del grup hi és, té codis d'alumne, i el que ens arriba és un
     codi i no un número de fila dels d'abans—, perquè no es pugui bloquejar
     una desada bona. Veure `_obsGrupDeLAlumne` (js/app.js), que és qui
     decideix el grup i ara l'encerta. */
  var _mapa = _grupMapaUids_(gss, grup);
  var _codi = String(rowId == null ? '' : rowId).trim();
  if (_codi && !/^\d+$/.test(_codi) &&
      Object.keys(_mapa.perUid).length && !_mapa.perUid[_codi]) {
    return { ok:false, error:'Aquest alumne no surt a la llista de "' + grup +
      '" del full de l\'escola, i una observació desada en un grup que no és el seu ' +
      'no la tornaria a trobar ningú. NO s\'ha desat. Torna a carregar el grup i, ' +
      'si continua, digues-ho en Pol.' };
  }

  var clau = _obsClau_(grup, rowId);
  var d = {};
  var v = sheetGetJSON(gss, '_AppData', clau);
  if (v) {
    try { d = JSON.parse(v) || {}; } catch (e) { d = {}; }
  } else {
    /* Primera vegada per a aquest nen: agafa el que tingués al farcell vell,
       perquè no li desapareguin les observacions d'abans del canvi. */
    var vell = sheetGetJSON(gss, '_AppData', 'obs_' + grup);
    if (vell) {
      try {
        var t = JSON.parse(vell) || {};
        d = t[String(rowId)] || {};
      } catch (e) { d = {}; }
    }
  }
  var fusionat = false;
  var ara = String(d[materia] || '').trim();
  /* ⚠ EDITAR O ESBORRAR S'ENDUIA EL QUE UNA COMPANYA ACABAVA D'AFEGIR
     (auditoria del 14/11/2026).

     AFEGIR ja ho feia bé (`base` + `afegit`, aquí sota): si algú altre hi ha
     escrit mentrestant, se sumen. Però SUBSTITUIR i ESBORRAR enviaven el text
     nou i prou: la mestra A tenia el calaix obert, la B hi afegia una
     observació, i quan l'A retocava una paraula o l'esborrava, la de la B
     desapareixia, i a l'A li deia «actualitzada».

     `vist` és el text que el navegador tenia al davant en començar. Si el
     que hi ha ara no és allò, NO es desa: es torna el que hi ha i el
     navegador ho ensenya, perquè decideixi ella amb tot al davant. Un
     navegador d'abans no l'envia i tot va com sempre. */
  if (vist !== undefined && vist !== null && !(afegit && String(afegit).trim()) &&
      ara !== String(vist).trim()) {
    return { ok:false, _conflicte:true, text: ara,
             error: 'Mentre ho editaves, algú altre hi ha escrit. No s\'ha desat.' };
  }
  if (base !== undefined && base !== null && afegit && String(afegit).trim()) {
    if (ara !== String(base).trim()) {
      // Algú hi ha escrit mentrestant: el seu text es queda i el nou s'hi suma.
      text = ara ? (ara + ' · ' + String(afegit).trim()) : String(afegit).trim();
      fusionat = true;
    }
  }
  if (text && text.toString().trim()) d[materia] = text.toString().trim();
  else delete d[materia];
  /* Buida vol dir buida, no "mira el farcell vell": si s'esborra l'última
     observació d'un nen, la cel·la hi queda com a constància que no en té. */
  sheetSetJSON(gss, '_AppData', clau, Object.keys(d).length ? JSON.stringify(d) : '{}');
  _obsAlFullDeNotes_(ss, grup, materia, nomAlumne, d[materia] || '');
  return { ok:true, fusionat: fusionat, text: (d[materia] || '') };
}

/* ⚠ L'OBSERVACIÓ NO ARRIBAVA MAI A LA COLUMNA «OBSERVACIONS» DEL FULL.

   La Imma, 18/10/2026: «si he posat alguna observació a les notes entrades,
   no apareixen al full de càlcul». I tenia raó. Les observacions d'una
   assignatura amb grup es desen com a dades, a part, perquè les pugui veure
   tot el claustre i perquè dues mestres alhora no es trepitgin. La columna
   «Observacions» de la pestanya de notes, en canvi, la crea l'app i no
   l'omplia ningú: quedava sempre buida.

   Dues mestres poden escriure alhora, o sigui que les dades manen i això és
   NOMÉS UNA CÒPIA per a qui obre el full. Si alguna cosa no quadra —no hi ha
   pestanya, el nom no hi és— no es fa res i no es diu res: l'observació ja
   està desada i no es pot espatllar una desada bona per una còpia.

   ⚠ No es fabrica cap pestanya: si la mestra encara no té notes d'aquella
   assignatura, crear-li-la només per una observació seria deixar-li una
   pestanya buida que no ha demanat. */
function _obsAlFullDeNotes_(ss, grup, clauMateria, nomAlumne, text) {
  try {
    if (!ss || !nomAlumne) return;
    var m = /^(\d+)_(.+)$/.exec(String(clauMateria || ''));
    if (!m) return;
    var trim = parseInt(m[1], 10);
    /* ⚠ COM ES DIU LA PESTANYA DE NOTES: NO T'HO INVENTIS.

       El nom el mana `_notesTabName` amb el que li dona `_materiaNomBase`, i
       la clau de l'assignatura porta el grup darrere des que una mestra pot
       fer la mateixa a tres línies. O sigui que la pestanya de debò es diu
       «1T_Musica__5ea_5è A» —la clau SENCERA, capitalitzada, i el grup al
       final—, no «1T_Música_5è A». Ho diu també el comentari de
       `updateActitudBatch`, que ve d'aquest mateix error (6/9/2026).

       Les dues últimes són per a qui encara tingui pestanyes d'abans que la
       clau portés el grup. */
    var nomClau = _materiaNomBase(String(m[2]));
    var nomNet  = _materiaNomBase(String(m[2]).split('__')[0]);
    if (!trim || !nomClau) return;

    var sh = ss.getSheetByName(_notesTabName(trim, nomClau, grup))
          || ss.getSheetByName(trim + 'T_' + nomClau)
          || ss.getSheetByName(_notesTabName(trim, nomNet, grup))
          || ss.getSheetByName(trim + 'T_' + nomNet);
    if (!sh) return;

    var fila = _trobaFilaAlumne(sh, nomAlumne);
    if (fila === -1) return;

    var oc = findOrCreateObsColumn(sh);
    if (!(oc >= 1)) return;

    var cel = sh.getRange(fila, oc);
    if (text && text.toString().trim()) cel.setValue(text.toString().trim()).setWrap(true);
    else cel.clearContent();
  } catch (e) { /* una còpia que falla no pot tombar una desada que ha anat bé */ }
}
/* ⚠ LES OBSERVACIONS D'ABANS NO ES REESCRIUEN A MÀ.

   La columna «Observacions» de la pestanya de notes no l'omplia ningú fins
   a la v303, i la còpia només es fa en DESAR. O sigui que tot el que una
   mestra ja tenia escrit abans no hi sortiria mai, i ningú no pot demanar
   a una mestra que torni a escriure un trimestre d'apunts.

   Això ho repassa de cop: l'app diu què té i on va, i aquí només s'escriu
   al full. NO ES TOCA el que hi ha desat —les observacions viuen a part i
   les comparteix tot el claustre—, o sigui que repassar-ho no pot fer mal
   ni que dues mestres ho facin alhora. Es pot repetir tantes vegades com
   calgui i no canvia res més.

   Va per pestanyes i no d'una en una: llegir la llista de noms un cop per
   pestanya en comptes d'un cop per observació és la diferència entre mig
   minut i un minut i mig d'espera. */
/* ============================================================
   LES OBSERVACIONS QUE HAVIEN ANAT A PARAR A UN ALTRE GRUP
   ------------------------------------------------------------
   Fins a la v313, qui no és tutora de cap grup —la direcció— podia desar
   una observació al farcell del grup de L'ASSIGNATURA que triava en comptes
   del grup del nen (veure `_obsGrupDeLAlumne`, js/app.js, i la xarxa de
   `saveGrupObs`). Allà hi són, senceres, però ningú no les hi va a buscar:
   qui obre un grup demana el seu farcell.

   Això les torna al seu lloc. No se li pot demanar a una mestra que torni a
   escriure un trimestre d'apunts.

   Com ho sap: una observació desada com a «obs_<GRUP>#<codi>» amb un codi
   que al full de l'escola és d'un ALTRE grup no pot ser bona. El codi de
   l'alumne és permanent i únic, o sigui que no hi ha dubte de qui és.

   Regles d'or, perquè una reparació no pugui fer mal:
     · no s'esborra mai cap text: si al destí ja hi ha alguna cosa d'aquella
       assignatura, el que es troba s'hi SUMA (i si ja hi és, no s'hi torna
       a posar: s'ha de poder passar dues vegades sense duplicar res);
     · la clau de l'assignatura es reescriu amb el grup bo, perquè surti amb
       el nom de sempre i no amb un rètol d'un altre grup;
     · l'origen es deixa buit («{}»), perquè la propera passada no el torni
       a trobar;
     · amb `enSec` només diu què faria.
   ============================================================ */
function _grupSufix_(grup) {
  var s = String(grup || '').toLowerCase();
  var de = 'àáäâèéëêìíïîòóöôùúüûç', a = 'aaaaeeeeiiiioooouuuuc';
  var fora = '';
  for (var i = 0; i < s.length; i++) {
    var p = de.indexOf(s.charAt(i));
    var c = p === -1 ? s.charAt(i) : a.charAt(p);
    if (/[a-z0-9]/.test(c)) fora += c;
  }
  return fora;
}

function obsArreglaGrups(ss, enSec) {
  var gss = getGrupsSpreadsheet(ss) || ss;
  var sh = gss.getSheetByName('_AppData');
  if (!sh) return { ok:true, moguts:0, detall:[] };
  var lr = sh.getLastRow();
  if (lr === 0) return { ok:true, moguts:0, detall:[] };

  // Una sola lectura del calaix sencer.
  var files = sh.getRange(1, 1, lr, 2).getValues();

  /* Quins grups hi ha, i de quin grup és cada codi d'alumne. */
  var deQuinGrup = {};
  gss.getSheets().forEach(function (s) {
    var n = s.getName();
    if (!/^(1r|2n|3r|4t|5è|6è) [A-C]$/.test(n)) return;
    var m = _grupMapaUids_(gss, n);
    Object.keys(m.perUid).forEach(function (u) { deQuinGrup[u] = n; });
  });
  if (!Object.keys(deQuinGrup).length) return { ok:true, moguts:0, detall:[] };

  /* El que hi ha desat ara, per poder-hi sumar sense tornar a llegir. */
  var ara = {};
  files.forEach(function (f) {
    var k = String(f[0] == null ? '' : f[0]);
    if (k.indexOf('obs_') === 0) ara[k] = String(f[1] == null ? '' : f[1]);
  });

  var moguts = 0, detall = [], dest = {}, buidar = [];
  Object.keys(ara).forEach(function (k) {
    var tall = k.indexOf('#');
    if (tall === -1) return;                       // farcell vell de tot el grup
    var grupEra = k.slice(4, tall);
    var codi = k.slice(tall + 1).trim();
    if (!codi || /^\d+$/.test(codi)) return;       // número de fila dels d'abans
    var grupBo = deQuinGrup[codi];
    if (!grupBo || grupBo === grupEra) return;     // o no el coneixem, o ja hi és bé

    var d = {};
    try { d = JSON.parse(ara[k] || '{}') || {}; } catch (e) { d = {}; }
    if (!Object.keys(d).length) return;

    var clauDesti = _obsClau_(grupBo, codi);
    var t = dest[clauDesti];
    if (t === undefined) {
      try { t = JSON.parse(ara[clauDesti] || '{}') || {}; } catch (e) { t = {}; }
    }
    var sufixBo = '__' + _grupSufix_(grupBo);
    Object.keys(d).forEach(function (mat) {
      var txt = String(d[mat] == null ? '' : d[mat]).trim();
      if (!txt) return;
      // «1_musica__3ra» → «1_musica__5ea»: el nom de l'assignatura, al grup bo.
      var mm = /^(\d+)_(.+)$/.exec(String(mat));
      var matBo = mm ? (mm[1] + '_' + String(mm[2]).split('__')[0] + sufixBo) : mat;
      var hiHa = String(t[matBo] == null ? '' : t[matBo]).trim();
      if (!hiHa) t[matBo] = txt;
      else if (hiHa.indexOf(txt) === -1) t[matBo] = hiHa + ' · ' + txt;
      moguts++;
      detall.push({ codi: codi, de: grupEra, a: grupBo, materia: mat, materiaBona: matBo });
    });
    dest[clauDesti] = t;
    buidar.push(k);
  });

  if (!enSec && moguts) {
    /* Primer el destí i després buidar l'origen: si s'aturés pel mig, el
       pitjor que pot passar és que una observació surti a dos llocs, no que
       es perdi. */
    Object.keys(dest).forEach(function (c) {
      sheetSetJSON(gss, '_AppData', c, Object.keys(dest[c]).length ? JSON.stringify(dest[c]) : '{}');
    });
    buidar.forEach(function (c) { sheetSetJSON(gss, '_AppData', c, '{}'); });
  }
  return { ok:true, moguts: moguts, enSec: !!enSec, detall: detall.slice(0, 50) };
}

function obsAlFullLot(ss, grup, items) {
  if (!ss || !items || !items.length) return { ok:true, escrites:0 };

  // Per pestanyes: { nomPestanya: [ {nom, text}, … ] }
  var perFull = {};
  items.forEach(function (it) {
    if (!it || !it.nom || !it.clau) return;
    var m = /^(\d+)_(.+)$/.exec(String(it.clau));
    if (!m) return;
    var trim = parseInt(m[1], 10);
    var nomBase = _materiaNomBase(m[2]);
    if (!trim || !nomBase) return;
    var tab = _notesTabName(trim, nomBase, grup);
    if (!ss.getSheetByName(tab)) tab = trim + 'T_' + nomBase;
    if (!perFull[tab]) perFull[tab] = [];
    perFull[tab].push({ nom: it.nom, text: String(it.text == null ? '' : it.text).trim() });
  });

  var escrites = 0;
  Object.keys(perFull).forEach(function (tab) {
    var sh = ss.getSheetByName(tab);
    if (!sh) return;                     // no es fabrica cap pestanya: veure _obsAlFullDeNotes_
    var lr = sh.getLastRow();
    if (lr < DATA_ROW) return;
    var oc = findOrCreateObsColumn(sh);
    if (!(oc >= 1)) return;

    // La llista de noms i la columna d'observacions, un sol cop cadascuna.
    var noms = sh.getRange(DATA_ROW, 1, lr - DATA_ROW + 1, 1).getValues();
    var ara  = sh.getRange(DATA_ROW, oc, lr - DATA_ROW + 1, 1).getValues();
    var fila = {};
    noms.forEach(function (f, i) {
      var n = _normNomComp_(f[0]);
      if (n && fila[n] === undefined) fila[n] = i;      // índex dins del bloc
    });

    perFull[tab].forEach(function (it) {
      var i = fila[_normNomComp_(it.nom)];
      if (i === undefined) return;                      // el nom no hi és: no s'escriu
      if (String(ara[i][0] || '').trim() === it.text) return;   // ja hi diu això
      if (!it.text) return;        // ⚠ repassar no esborra mai res del full
      sh.getRange(DATA_ROW + i, oc).setValue(it.text).setWrap(true);
      ara[i][0] = it.text;
      escrites++;
    });
  });
  return { ok:true, escrites: escrites };
}

function setAlumnes(ss, alumnes) {
  /* ⚠ MOVIA ELS NOMS I DEIXAVA LES DADES QUIETES.

     Trobat al QA de l'11/9/2026. Aquí només s'escrivia la columna A (noms) i
     la G (gènere). Però l'observació important, el PI, l'AM i els aspectes
     específics viuen a les columnes F, H, I i J d'aquesta mateixa fila, i
     `savePersonal` i `getAllPersonal` hi van pel NÚMERO DE FILA. Treure un
     alumne del mig feia pujar tots els noms de sota una fila i deixava
     l'observació, el PI i l'AM de cadascú a la fila del nen de sobre: la
     Cèlia es quedava amb l'al·lèrgia d'en Marçal. I el `clearContent` de la
     cua arribava fins a la columna 7, o sigui que el PI/AM/específic de la
     fila sobrant quedaven orfes i el pròxim alumne nou els heretava.

     Ara la fila viatja SENCERA amb el seu nom: es llegeix el que hi ha,
     s'aparella pel nom i es torna a escriure tot el bloc de cop. Qui és nou
     entra amb la fila en blanc, i el que sobra s'esborra fins al final de
     debò, no fins a la columna 7. */
  var sh = getOrCreateAlumnesSheet(ss), lr = sh.getLastRow();
  var lc = Math.max(sh.getLastColumn(), 10);

  var abans = (lr >= 2) ? sh.getRange(2, 1, lr - 1, lc).getValues() : [];
  var perNom = {};
  abans.forEach(function (f) {
    var n = String(f[0] || '').trim();
    if (n && !perNom[n]) perNom[n] = f;
  });

  if (alumnes.length > 0) {
    var bloc = alumnes.map(function (a) {
      var nom = String(a.nom || '').trim();
      // La seva fila d'abans, si hi era; si no, una de nova en blanc.
      var f = perNom[nom] ? perNom[nom].slice() : new Array(lc).fill('');
      f[0] = a.nom;
      if (a.genere) f[6] = (a.genere === 'f' ? 'f' : 'm');
      while (f.length < lc) f.push('');
      return f.slice(0, lc);
    });
    sh.getRange(2, 1, bloc.length, lc).setValues(bloc);
  }

  var old = lr >= 2 ? lr - 1 : 0;
  if (old > alumnes.length) sh.getRange(alumnes.length + 2, 1, old - alumnes.length, lc).clearContent();
  return { ok:true };
}
/* Retorna totes les dades personals de cop (una crida per tota la classe) */
function getAllPersonal(ss) {
  var sh  = getOrCreateAlumnesSheet(ss);
  var lr  = sh.getLastRow();
  if (lr < 2) return { ok:true, personal:[] };
  var lc  = Math.max(sh.getLastColumn(), 10);
  var all = sh.getRange(2, 1, lr-1, lc).getValues();
  var result = [];
  var idx = 0;
  all.forEach(function(row, i) {
    var nom = (row[0]||'').toString().trim();
    if (!nom) return;
    result.push({
      id:    idx,
      rowId: i+2,
      /* Aquest full vell tenia mare/pare a B i C i els correus a D i E.
         Es tradueix als noms nous perquè la pantalla no en sàpiga res del
         d'abans: la mare passa a ser el tutor 1 i el pare el tutor 2. */
      tutor1:    row[1]||'',
      correu1:   row[3]||'',
      tutor2:    row[2]||'',
      correu2:   row[4]||'',
      telefons:  '',
      obs:       row[5]||'',
      pi:        row[7]||'',
      am:        row[8]||'',
      especific: row[9]||'',
    });
    idx++;
  });
  return { ok:true, personal:result };
}

function getPersonal(ss, rowId) {
  var sh  = getOrCreateAlumnesSheet(ss);
  // rowId és el número de fila real al full Alumnes (2, 3, 4...)
  var row = parseInt(rowId);
  if (isNaN(row) || row < 2 || row > sh.getLastRow()) return { ok:true, dades:{} };
  var lc   = Math.max(sh.getLastColumn(), 10);
  var vals = sh.getRange(row, 1, 1, lc).getValues()[0];
  return { ok:true, dades:{
    tutor1:    vals[1]||'',
    correu1:   vals[3]||'',
    tutor2:    vals[2]||'',
    correu2:   vals[4]||'',
    telefons:  '',
    obs:       vals[5]||'',
    pi:        vals[7]||'',   // col H: assignatures amb PI (o buit)
    am:        vals[8]||'',   // col I: assignatures amb AM (o buit)
    especific: vals[9]||'',   // col J: aspectes conductuals / necessitats
  }};
}
function savePersonal(ss, rowId, d) {
  var sh  = getOrCreateAlumnesSheet(ss);
  // rowId és el número de fila real al full Alumnes (2, 3, 4...)
  var row = parseInt(rowId);
  if (isNaN(row) || row < 2) return { ok:false, error:'Fila invalida: '+rowId };
  /* ⚠ NOMÉS l'observació. Els contactes de la família ja no s'escriuen des
     de l'app: si s'hi escrivissin, el calaix (que ara els ensenya buits
     perquè no els edita) els esborraria a la primera desada. */
  sh.getRange(row, 6).setValue(d.obs || '');
  // Col H-J: PI, AM, aspectes específics (no toquem la G = gènere)
  sh.getRange(row, 8, 1, 3).setValues([[d.pi||'', d.am||'', d.especific||'']]);
  return { ok:true };
}

/* ============================================================
   REGISTRES
   ============================================================ */
/* ⚠ AIXÒ ERA EL FORAT MÉS GROS DEL REGISTRE D'AULA (auditoria 6/9/2026).

   El full de registres és una graella: la columna A és el nom de l'alumne i
   la resta són les activitats. La FILA és qui mana.

   Abans, aquesta funció escrivia la columna A amb l'ordre nou i **no tocava
   les creus**. O sigui que el dia que la sincronització reordenava el full
   «Grups» de l'escola —cada quinze minuts—, tots els noms es movien i les
   creus es quedaven quietes: les de l'Estel passaven a ser de la Lena. Sense
   cap error, sense cap avís, i amb la mestra marcant a sobre.

   Ara les creus es mouen AMB el nen: es llegeix la graella sencera, es fa un
   mapa nom→fila de dades, i es torna a escriure en l'ordre nou portant cada
   fila al seu lloc. Els noms repetits es reparteixen un per un, com fa
   `_remapValorsPerNom` a les notes. Un alumne nou entra amb la fila buida;
   un que ja no hi és, se'n va amb les seves dades. */
function syncAlumnesARegistre(ss, alumnes, grup) {
  var sh = ss.getSheetByName(_nomFullRegistre(grup)); if (!sh) return { ok:true };
  alumnes = alumnes || [];
  var lr = sh.getLastRow(), lc = sh.getLastColumn();
  var nAmples = Math.max(lc - 1, 0);          // quantes columnes d'activitats hi ha

  // La graella d'ara: nom de cada fila i les seves dades
  var velles = [];
  if (lr >= 2) {
    var noms = sh.getRange(2, 1, lr - 1, 1).getValues();
    var dades = nAmples > 0 ? sh.getRange(2, 2, lr - 1, nAmples).getValues() : [];
    for (var i = 0; i < noms.length; i++) {
      velles.push({ nom: _normNomComp_(noms[i][0]), fila: dades[i] || [], pres: false });
    }
  }

  // Cada alumne s'emporta la SEVA fila. Noms repetits: el primer lliure.
  function buscaFila(nom) {
    var n = _normNomComp_(nom);
    if (!n) return null;
    for (var i = 0; i < velles.length; i++) {
      if (!velles[i].pres && velles[i].nom === n) { velles[i].pres = true; return velles[i].fila; }
    }
    return null;
  }
  var buida = function () { var f = []; for (var j = 0; j < nAmples; j++) f.push(''); return f; };

  if (alumnes.length > 0) {
    sh.getRange(2, 1, alumnes.length, 1).setValues(alumnes.map(function (a) { return [a.nom]; }));
    if (nAmples > 0) {
      var noves = alumnes.map(function (a) {
        var f = buscaFila(a.nom);
        if (!f) return buida();
        // que totes les files tinguin la mateixa amplada
        var out = [];
        for (var j = 0; j < nAmples; j++) out.push(f[j] === undefined ? '' : f[j]);
        return out;
      });
      sh.getRange(2, 2, alumnes.length, nAmples).setValues(noves);
    }
  }

  var old = lr >= 2 ? lr - 1 : 0;
  if (old > alumnes.length) {
    sh.getRange(alumnes.length + 2, 1, old - alumnes.length, Math.max(lc, 1)).clearContent();
  }
  _autoAjustaColumnes(sh);
  return { ok:true };
}
function getRegistre(ss, grup) {
  var sh = ss.getSheetByName(_nomFullRegistre(grup));
  if (!sh) return { ok:true, items:[], data:{} };
  var lc = sh.getLastColumn(), lr = sh.getLastRow();
  if (lc < 2) return { ok:true, items:[], data:{} };
  var headers = sh.getRange(1,2,1,lc-1).getValues()[0];
  var notes   = sh.getRange(1,2,1,lc-1).getNotes()[0];
  // Lectura ÚNICA de tot el bloc de dades (evita N+1: abans es llegia columna a columna)
  var block = (lr >= 2) ? sh.getRange(2,2,lr-1,lc-1).getValues() : [];
  var items = [], data = {};
  headers.forEach(function(nom,idx) {
    if (!nom) return;
    var parts = (notes[idx]||'').split('|');
    var tipus = parts[0]||'checkbox', id = parseInt(parts[1])||(idx+1000);
    items.push({ id:id, nom:nom.toString(), tipus:tipus }); data[id] = {};
    for (var ri = 0; ri < block.length; ri++) {
      var v = block[ri][idx];
      data[id][ri] = tipus==='checkbox' ? (v===true) : (v ? v.toString() : '');
    }
  });
  /* Els noms de la columna A, en l'ordre del full. Serveixen perquè el
     navegador pugui lligar cada fila amb l'alumne que toca PEL NOM i no per
     la posició: si el full «Grups» s'ha reordenat i el de registres encara
     no, les creus segueixen sent de qui són. És el mateix que ja feien les
     notes amb `rowNoms`. */
  var rowNoms = (lr >= 2) ? sh.getRange(2,1,lr-1,1).getValues().map(function(f){ return (f[0]||'').toString(); }) : [];
  return { ok:true, items:items, data:data, rowNoms:rowNoms };
}
/* Com a les notes: crear la mateixa columna dues vegades no en fa dues. */
function addRegistreItem(ss, item, alumnes, grup) {
  var sh = getOrCreateRegistreSheet(ss, alumnes, grup);
  var lcAra = sh.getLastColumn();
  if (lcAra >= 2) {
    var hdrs  = sh.getRange(1,1,1,lcAra).getValues()[0];
    var metas = sh.getRange(1,1,1,lcAra).getNotes()[0];
    var nomNet = (item && item.nom || '').toString().trim().toLowerCase();
    var perNom = null;
    for (var i = 1; i < metas.length; i++) {
      var id = parseInt((metas[i] || '').toString().split('|')[1]);
      if (isNaN(id)) continue;
      if (String(id) === String(parseInt(item.id))) return { ok:true, itemId:id, jaHiEra:'codi' };
      if (perNom === null && nomNet && (hdrs[i] || '').toString().trim().toLowerCase() === nomNet) perNom = id;
    }
    if (perNom !== null) return { ok:true, itemId:perNom, jaHiEra:'nom' };
  }
  var nc = sh.getLastColumn()+1;
  var cell = sh.getRange(1,nc); cell.setValue(item.nom).setFontWeight('bold'); cell.setNote(item.tipus+'|'+item.id);
  if (alumnes && alumnes.length > 0) {
    var r = sh.getRange(2,nc,alumnes.length,1);
    item.tipus==='checkbox' ? r.insertCheckboxes() : r.setValues(alumnes.map(function(){return [''];}));
  }
  _autoAjustaColumnes(sh);
  return { ok:true, itemId:item.id };
}
function deleteRegistreItem(ss, itemId, grup) {
  var sh = ss.getSheetByName(_nomFullRegistre(grup)); if (!sh) return { ok:true };
  var lc = sh.getLastColumn(); if (lc < 2) return { ok:true };
  var notes = sh.getRange(1,2,1,lc-1).getNotes()[0];
  for (var i = notes.length-1; i >= 0; i--) if (parseInt((notes[i]||'').split('|')[1])===itemId) sh.deleteColumn(i+2);
  return { ok:true };
}
/* La creu va a la fila de l'ALUMNE, no a la fila que li tocava fa una estona.

   Si el navegador diu de qui és (`nomAlumne`), es busca pel nom a la columna
   A. Si no el troba —o si és una app antiga que encara no l'envia— es fa
   servir la posició, com sempre, perquè res del que ja funciona no es trenqui.
   Es torna `fila` perquè el navegador pugui comprovar on ha anat a parar. */
function updateRegistreCell(ss, itemId, studentId, value, grup, nomAlumne) {
  var sh = ss.getSheetByName(_nomFullRegistre(grup)); if (!sh) return { ok:false, error:'no sheet' };
  /* ⚠ SENSE CAP COLUMNA, DEIA «SINCRONITZAT» I NO DESAVA RES.

     Trobat a la segona auditoria (8/9/2026). Aquí hi havia
     `if (lc < 2) return { ok:true }`: una drecera que sortia amb un «tot bé»
     ABANS de mirar si la columna hi era. Amb dues pestanyes obertes (o dos
     aparells), esborrar l'últim ítem en una i seguir marcant creus a l'altra
     donava el puntet verd, cap avís, la creu pintada… i el full buit. En
     refrescar, la creu havia desaparegut.

     El cas és exactament el mateix que el de sota —la columna ja no hi és—,
     o sigui que ha de dir el mateix. */
  var lc = sh.getLastColumn();
  if (lc < 2) return { ok:false, _foraDeLloc:true,
    error:'Aquesta columna ja no hi és: algú l\'ha esborrada (potser tu, en una altra pestanya). ' +
          'Refresca la pàgina per veure el registre tal com és ara.' };
  var notes = sh.getRange(1,2,1,lc-1).getNotes()[0];
  var col = -1;
  notes.forEach(function(n,i){ if (parseInt((n||'').split('|')[1])===itemId) col=i+2; });
  /* ⚠ «col not found» no diu res a ningú.

     Trobat a l'auditoria del 6/9/2026: amb dues pestanyes obertes, marcar una
     creu d'una columna que l'altra pestanya acaba d'esborrar donava aquest
     text en anglès —i, abans, ni tan sols sortia. Ara es diu què ha passat i
     què s'ha de fer. */
  if (col===-1) return { ok:false, _foraDeLloc:true,
    error:'Aquesta columna ja no hi és: algú l\'ha esborrada (potser tu, en una altra pestanya). ' +
          'Refresca la pàgina per veure el registre tal com és ara.' };

  var fila = -1;
  var lr = sh.getLastRow();
  if (nomAlumne && lr >= 2) {
    var busca = _normNomComp_(nomAlumne);
    if (busca) {
      var noms = sh.getRange(2,1,lr-1,1).getValues();
      for (var i = 0; i < noms.length; i++) {
        if (_normNomComp_(noms[i][0]) === busca) { fila = i + 2; break; }
      }
    }
  }
  if (fila === -1) {
    /* Sense nom (o no trobat) no es pot assegurar de qui és la creu. Si el
       navegador ha dit un nom i el full no el té, val més dir-ho que escriure
       a la fila d'un altre nen: la mestra ho ha de poder saber. */
    if (nomAlumne) return { ok:false, error:'No he trobat "' + nomAlumne + '" al full de registres d\'aquest grup. No s\'ha desat res.', _noTrobat:true };
    /* Només si l'identificador és de debò una fila de les d'abans dels codis
       (veure `_filaVellaDeSid_`). Amb un codi, `parseInt` donava `NaN`. */
    if (!/^\d+$/.test(String(studentId == null ? '' : studentId).trim())) {
      return { ok:false, _noTrobat:true,
               error:'No he pogut saber a quina fila va això. No s\'ha desat res.' };
    }
    fila = parseInt(studentId, 10) + 2;
  }
  /* ⚠ UN «=» AL DAVANT CONVERTIA EL TEXT EN FÓRMULA.

     Segona auditoria (8/9/2026). El full de registres es crea sense format,
     i el Google Sheets interpreta el que hi entra: «=deures» es tornava una
     fórmula trencada (#NAME?), «17:00» una hora, «1-2» una data. El que la
     mestra escriu s'ha de quedar tal com l'ha escrit.

     Els fulls de reunions ja tenien aquesta protecció (`_reuFull_`) i aquest
     no hi passa. Es posa el format de text a la casella abans d'escriure-hi:
     així no cal tocar com es crea el full ni els que ja existeixen. */
  var cel = sh.getRange(fila, col);
  if (typeof value === 'string' && value !== '') { try { cel.setNumberFormat('@'); } catch (e) {} }
  cel.setValue(value);
  return { ok:true, fila:fila };
}

/* ============================================================
   OBSERVACIONS
   ============================================================ */
function getObservacions(ss) {
  var obs = {};
  // Les pestanyes possibles són 21 (3 trimestres × 7 assignatures) i la
  // majoria no existeixen. Demanar-les d'una en una amb getSheetByName eren
  // 21 preguntes a Google; amb getSheets() n'hi ha prou amb una i la resta
  // es mira en memòria.
  var perNom = {};
  ss.getSheets().forEach(function(s){ perNom[s.getName()] = s; });
  for (var t=1; t<=NUM_TRIMS; t++) {
    Object.keys(MATERIA_NOM).forEach(function(key) {
      var sh = perNom[t+'T_'+MATERIA_NOM[key]]; if (!sh) return;
      var oc = findObsColumn(sh); if (oc===-1) return;
      var lr = sh.getLastRow(); if (lr < DATA_ROW) return;
      sh.getRange(DATA_ROW,oc,lr-DATA_ROW+1,1).getValues().forEach(function(row,idx){
        var txt = (row[0]||'').toString().trim(); if (!txt) return;
        // Cada alumne ocupa 2 files; l'observació és a la superior (idx parell).
        // saveObservacio escriu a sid*2+DATA_ROW, així que sid = idx/2 (no idx).
        var sid = Math.floor(idx/2);
        if (!obs[sid]) obs[sid] = {};
        obs[sid][t+'_'+key] = txt;
      });
    });
  }
  return { ok:true, observacions:obs };
}

/* ============================================================
   EL QUE S'HA APUNTAT CORREGINT, TAMBÉ ÉS UNA OBSERVACIÓ
   ------------------------------------------------------------
   En Pol, 7/11/2026: «si en una activitat de mates he notat que
   gira al 6, vull que en les observacions d'aquell alumne surti».

   Els comentaris que s'escriuen a una casella de Notes es desen
   com a NOTA d'aquella cel·la (veure `getNotes`). Fins ara només
   es podien veure tornant a aquella assignatura, aquell trimestre
   i aquella activitat: a la pràctica, no es tornaven a veure mai.

   Això els recull de totes les pestanyes de notes del full d'una
   sola passada i els torna per alumne.

   ⚠ PER NOM, NO PER POSICIÓ. L'`getObservacions` d'aquí sobre va
   per posició de fila i ja ho va pagar (auditoria del 6/9/2026:
   el full «Grups» es reordena sol i l'observació queia al nen del
   costat). Aquí hi va el nom, que és el que fa servir tota la
   resta de l'app des d'aquell dia.

   ⚠ I EL NOM VA TAL QUAL, SENSE NORMALITZAR. La temptació és
   tornar-ho ja ordenat per nom normalitzat, i llavors el navegador
   ha de normalitzar EXACTAMENT igual per trobar-ho. No ho fa: el
   `_normNom` d'aquí treu parèntesis, asteriscs i comes, i el
   `_normNomSimple` del navegador només accents i majúscules. Amb
   un nom com «Júlia (possible baixa)» no es trobarien i no ho
   diria ningú. Tornant el nom sencer, qui compara el normalitza
   ell mateix pels dos costats i sempre quadra.

   ⚠ I NO VA AL BOOTSTRAP. Llegir les notes de cel·la de vint-i-una
   pestanyes són dues crides per pestanya, i l'arrencada de l'app
   ja és el que més es nota (44 viatges). Això es demana a part, el
   primer cop que s'obre una fitxa, i es queda a la memòria del
   navegador la resta de l'estona. */
function getComentarisActivitats(ss) {
  var llista = [];        // [ {nom, trim, mat, assig, activitat, text} ]

  /* De «1T_Matemàtiques» o «1T_Musica__5ea_5è A» en surt el trimestre i el
     nom de l'assignatura. Si coincideix amb una de les de sempre, se'n torna
     també la clau, que és la que dona el color del distintiu a la pantalla. */
  function _deLaPestanya(nom) {
    var m = (nom || '').toString().match(/^(\d)T_(.+)$/);
    if (!m) return null;
    var resta = m[2], mat = '';
    Object.keys(MATERIA_NOM).forEach(function (k) {
      if (mat) return;
      var lbl = MATERIA_NOM[k];
      if (resta === lbl || resta.indexOf(lbl + '_') === 0) mat = k;
    });
    return { trim: m[1], assig: resta, mat: mat };
  }

  ss.getSheets().forEach(function (sh) {
    var d = _deLaPestanya(sh.getName());
    if (!d) return;
    var lc = sh.getLastColumn(); if (lc < 2) return;
    var lr = Math.min(sh.getLastRow(), _ultimaFilaAmbNom_(sh) + 1);
    if (lr < DATA_ROW) return;

    /* Dues crides per pestanya i prou: tot el rang de cop, valors i notes. */
    var vals  = sh.getRange(1, 1, lr, lc).getValues();
    var notes = sh.getRange(1, 1, lr, lc).getNotes();

    // Quines columnes són activitats, i com es diuen.
    var cols = [];
    (notes[0] || []).forEach(function (meta, i) {
      if (_colIdNota_(meta) === null) return;      // Carpeta, Mitjana, Nota, Obs: fora
      var titol = (vals[0][i] || '').toString().trim();
      if (titol) cols.push({ i: i, titol: titol });
    });
    if (!cols.length) return;

    for (var r = DATA_ROW - 1; r < lr; r += 2) {   // dues files per alumne
      var nom = (vals[r] && vals[r][0] || '').toString().trim();
      if (!nom) continue;
      cols.forEach(function (c) {
        var txt = (notes[r] && notes[r][c.i] ? String(notes[r][c.i]) : '').trim();
        if (!txt) return;
        llista.push({ nom: nom, trim: d.trim, mat: d.mat, assig: d.assig,
                      activitat: c.titol, text: txt });
      });
    }
  });

  return { ok: true, comentaris: llista };
}
/* ⚠ DUES COSES QUE FALLAVEN AQUÍ (auditoria del 6/9/2026).

   1. LA FILA MANAVA. L'observació anava a `sid*2 + DATA_ROW`, o sigui a la
      posició que ocupava l'alumne a la llista. El full «Grups» de l'escola es
      reordena sol cada quart d'hora; quan es reordenava, l'observació que
      s'escrivia després queia a la fila d'un altre nen. És el mateix camí que
      ja es va arreglar a les creus del registre i a les notes, i que aquí
      encara hi era.

   2. DUES PERSONES ALHORA. Quan no es reemplaça, l'observació s'enganxa a la
      que ja hi ha: es llegeix, s'hi afegeix i es torna a escriure. Sense pany,
      dues desades a la mateixa estona —dos dispositius de la mateixa mestra,
      o el desat automàtic amb un clic a sobre— llegien totes dues el mateix i
      la segona esborrava la primera, sense dir res.

   Ara: es busca la fila PEL NOM (si el navegador el diu) i tot el
   llegir-afegir-escriure va dins d'un pany. */
/* ⚠ UN IDENTIFICADOR NO ÉS UN NÚMERO DE FILA, I DES DE FA TEMPS NO S'HI
   ASSEMBLA NI DE LLUNY.

   La Imma, 18/10/2026: «NO s'ha desat l'observació: La fila inicial de
   l'interval és massa petita». El missatge és de Google, i vol dir que se
   li havia demanat la fila `NaN`. D'on sortia: d'aquí es calculava la fila
   com `sid*2 + DATA_ROW`, que servia quan l'identificador ERA la posició a
   la llista. Ara cada alumne té un codi (`a7fq3mn2xk`), i `parseInt` d'un
   codi és `NaN`.

   Aquesta funció torna la fila NOMÉS quan l'identificador és de debò una
   fila de les d'abans. Si no, torna -1 i qui la crida ha de plegar: val
   més no desar res i dir-ho que escriure a la fila que toqui per atzar.
   Que és el que passava abans de l'auditoria del 8/9/2026 i el que aquí
   quedava per arreglar. */
function _filaVellaDeSid_(sid) {
  var k = String(sid == null ? '' : sid).trim();
  if (!/^\d+$/.test(k)) return -1;          // és un codi, no una fila
  var f = parseInt(k, 10) * 2 + DATA_ROW;
  return f >= DATA_ROW ? f : -1;
}

function saveObservacio(ss, sid, materia, trimestre, text, replace, nomAlumne, grup) {
  var nomBase = _materiaNomBase(materia); if (!nomBase) return { ok:false, error:'Materia desconeguda' };
  /* La pestanya és la de les SEVES notes: qui fa l'assignatura a diversos
     grups en té una per grup (`1T_Matemàtiques_5è A`). Sense el grup es
     fabricava una pestanya nova i buida i l'observació quedava en un full
     que la mestra no obre mai (la Imma, 18/10/2026). */
  var tab = _notesTabName(trimestre, nomBase, grup);
  var sh = ss.getSheetByName(tab)
        || ss.getSheetByName(trimestre+'T_'+nomBase)      // pestanyes d'abans del grup
        || getOrCreateMateriaSheet(ss, tab);
  var oc = findOrCreateObsColumn(sh);

  var rowObs = -1;
  var hiHaNoms = false;
  if (nomAlumne) {
    var busca = _normNomComp_(nomAlumne);
    var lr = sh.getLastRow();
    if (busca && lr >= DATA_ROW) {
      var noms = sh.getRange(DATA_ROW, 1, lr - DATA_ROW + 1, 1).getValues();
      for (var i = 0; i < noms.length; i++) {
        if ((noms[i][0] || '').toString().trim()) hiHaNoms = true;
        if (_normNomComp_(noms[i][0]) === busca) { rowObs = i + DATA_ROW; break; }
      }
    }
    /* Si el full ja té la llista i el nom no hi és, val més no escriure res que
       escriure-ho a la fitxa d'un altre nen. Si la pestanya és NOVA i encara no
       té cap nom (acabada de crear), no hi ha res a confondre: es fa com abans. */
    if (rowObs === -1 && hiHaNoms) {
      return { ok:false, _noTrobat:true,
               error:'No he trobat "' + nomAlumne + '" a la pestanya ' + sh.getName() +
                     '. No s\'ha desat res: mira que la llista d\'alumnes estigui al dia.' };
    }
  }
  if (rowObs === -1) rowObs = _filaVellaDeSid_(sid);        // pestanya nova, o app vella
  if (rowObs === -1) {
    return { ok:false, _noTrobat:true,
             error:'No he pogut saber a quina fila de ' + sh.getName() + ' va aquesta ' +
                   'observació. No s\'ha desat res.' };
  }

  var lock = LockService.getScriptLock();
  var teLock = false;
  try { lock.waitLock(15000); teLock = true; } catch (e) {}
  try {
    var cell = sh.getRange(rowObs, oc);
    var cur = (cell.getValue()||'').toString().trim();
    cell.setValue(replace ? text : (cur ? cur+' · '+text : text)).setWrap(true);
  } finally {
    if (teLock) { try { lock.releaseLock(); } catch (e) {} }
  }
  return { ok:true, fila:rowObs };
}
/* ⚠ ESBORRAVA L'OBSERVACIÓ D'UN ALTRE NEN.

   Trobat a la segona auditoria (8/9/2026). Això calculava la fila amb
   `sid*2 + DATA_ROW`, o sigui amb la POSICIÓ de l'alumne a la llista. El full
   «Grups» de l'escola es reordena sol cada quart d'hora; amb el full
   reordenat, demanar d'esborrar l'observació de l'Estel esborrava la d'en
   Dídac i deixava la de l'Estel intacta. Dues fitxes malmeses d'un sol clic,
   al full que llegeix tot el claustre, i sense poder-ho desfer.

   És el mateix patró que ja s'havia arreglat a `updateRegistreCell`, a
   `updateNota` i a `saveObservacio`: aquí, que és la versió DESTRUCTIVA de la
   mateixa funcionalitat, no s'hi havia portat. */
function deleteObservacio(ss, sid, materia, trimestre, nomAlumne, grup) {
  var nomBase = _materiaNomBase(materia); if (!nomBase) return { ok:true };
  var sh = ss.getSheetByName(_notesTabName(trimestre, nomBase, grup))
        || ss.getSheetByName(trimestre+'T_'+nomBase);
  if (!sh) return { ok:true };
  var oc = findObsColumn(sh); if (oc===-1) return { ok:true };

  var fila = -1, hiHaNoms = false;
  if (nomAlumne) {
    fila = _trobaFilaAlumne(sh, nomAlumne);
    var lr = sh.getLastRow();
    if (lr >= DATA_ROW) {
      var noms = sh.getRange(DATA_ROW, 1, lr - DATA_ROW + 1, 1).getValues();
      for (var i = 0; i < noms.length; i++) {
        if ((noms[i][0] || '').toString().trim()) { hiHaNoms = true; break; }
      }
    }
    /* Si el full ja té la llista i el nom no hi és, no s'esborra res: val més
       deixar-ho estar que buidar la casella d'un altre nen. */
    if (fila === -1 && hiHaNoms) {
      return { ok:false, _noTrobat:true,
               error:'No he trobat "' + nomAlumne + '" a la pestanya ' + sh.getName() +
                     '. No s\'ha esborrat res.' };
    }
  }
  if (fila === -1) fila = _filaVellaDeSid_(sid);       // pestanya nova, o app vella
  /* Sense saber la fila no s'esborra res: buidar la casella que toqués per
     atzar seria esborrar l'observació d'un altre nen. */
  if (fila === -1) return { ok:false, _noTrobat:true,
    error:'No he pogut saber quina observació s\'havia d\'esborrar. No s\'ha tocat res.' };
  sh.getRange(fila, oc).clearContent();
  return { ok:true, fila:fila };
}

/* ============================================================
   NOTES — Lectura OPTIMITZADA (1 sola lectura de tot el rang)
   ============================================================ */
// Retorna el nom base d'una assignatura per al nom de pestanya.
// Si la clau és coneguda (MATERIA_NOM), usa'l; si no, deriva'l de la clau
// (perquè funcionin les assignatures noves del perfil: Tallers, Ambients...).
function _materiaNomBase(materia) {
  if (MATERIA_NOM[materia]) return MATERIA_NOM[materia];
  // Deriva: capitalitza la clau. El frontend passa el label real via body.matLabel
  // si el té; aquí fem el millor possible.
  if (!materia) return '';
  return materia.charAt(0).toUpperCase() + materia.slice(1);
}

function getNotes(ss, materia, trimestre, grup) {
  if (!materia||!trimestre) return { ok:false, error:'Falten parametres' };
  var nomBase = _materiaNomBase(materia);
  if (!nomBase) return { ok:false, error:'Materia desconeguda: '+materia };
  var sh = ss.getSheetByName(_notesTabName(trimestre, nomBase, grup));
  if (!sh) return { ok:true, items:[], valors:{}, noEntregats:{} };

  /* ⚠ LA CARPETA NO ARRIBAVA A LES PESTANYES FETES DESPRÉS.

     En Pol, 7/11/2026: «a català veig la mitjana de carpeta viatgera i a
     mates no».

     La columna de la Carpeta no la fa aquesta pantalla: la fa la propagació
     (`propagaCarpetaTots_`), que corre quan es desa una nota a la Carpeta
     Viatgera i que se SALTA les pestanyes que en aquell moment encara no
     existeixen (`if (!sh) return`). Qui comencés el Català abans i les Mates
     després es quedava amb la columna a l'una i no a l'altra, sense cap
     avís: les dues assignatures compten la Carpeta igual (veure
     `MATERIES_AMB_CARPETA`), i una de les dues no la comptava.

     Aquí es tapa: en obrir unes notes d'una assignatura que compta la
     Carpeta, si la columna no hi és es crea i s'hi porten les notes que ja
     hi ha. ⚠ Només quan NO hi és: amb la columna feta, això no torna a
     córrer i obrir les notes costa el mateix que abans. */
  if (MATERIES_AMB_CARPETA.indexOf(materia)!==-1) {
    if (_colCarpetaDe_(sh) === -1) {
      var _carpSh = ss.getSheetByName(_notesTabName(trimestre, MATERIA_NOM['carpeta'], grup));
      if (_carpSh) {
        try { propagaCarpetaTots_(ss, trimestre, _carpSh, grup); } catch (e) {}
      }
      /* Si la Carpeta encara no té cap nota (o no hi ha pestanya), la
         propagació no crea res: la columna s'hi posa igualment, buida, per
         no tornar a mirar-ho cada vegada i perquè la mestra la vegi. Buida
         no compta per a la mitjana. */
      if (_colCarpetaDe_(sh) === -1) { try { _asseguraColCarpeta_(sh); } catch (e) {} }
    }
    moveCarpetaBeforeMitjana(sh);
  }

  var lc = sh.getLastColumn();
  /* Només fins a l'últim alumne amb nom: als fulls que arrosseguen milers de
     files buides, llegir-les totes (i tornar-les al navegador) era la meitat
     del temps d'obrir unes notes (26/9/2026). */
  var lr = Math.min(sh.getLastRow(), _ultimaFilaAmbNom_(sh) + 1);
  if (lc < 2) return { ok:true, items:[], valors:{}, noEntregats:{} };

  // UNA SOLA LECTURA de tot el rang (capçaleres + totes les dades)
  var allData  = sh.getRange(1, 1, Math.max(lr, DATA_ROW), lc).getValues();
  var allNotes = sh.getRange(1, 1, 1, lc).getNotes()[0]; // notes de fila 1

  var headers = allData[0]; // fila 1
  var items = [], valors = {}, neMap = {};
  var numAlumnes = Math.floor((lr - DATA_ROW + 1) / 2); // 2 files per alumne

  headers.forEach(function(h, col) {
    var meta  = allNotes[col] || '';
    var parts = meta.split('|');

    if (meta === CARPETA_NOTE) {
      items.push({ id:'carpeta_ref', nom:'Carpeta Viatgera', maxPunts:10, pes:2, readonly:true });
      valors['carpeta_ref'] = {};
      for (var si=0; si<numAlumnes; si++) {
        var rowP = DATA_ROW-1 + si*2; // índex 0-based
        // Carpeta: cel·la fusionada, el valor pot ser a rowP o rowP+1
        var v = allData[rowP] ? allData[rowP][col] : '';
        if (v===''||v===null) v = allData[rowP+1] ? allData[rowP+1][col] : '';
        valors['carpeta_ref'][si] = (v!==''&&v!==null) ? v : '';
      }
    } else if ((parts.length===3||parts.length===4) && !isNaN(parseFloat(parts[0])) && !isNaN(parseInt(parts[2]))) {
      var id = parseInt(parts[2]);
      var nom = (h||'').toString().trim();
      if (!nom) return;
      items.push({ id:id, nom:nom, maxPunts:parseFloat(parts[0]), pes:parseFloat(parts[1]),
                   cat: parts.length===4 ? String(parts[3]) : '' });
      valors[id] = {};
      for (var si2=0; si2<numAlumnes; si2++) {
        var rowP2 = DATA_ROW-1 + si2*2; // índex 0-based (fila de punts)
        var row = allData[rowP2];
        if (!row) continue;
        var v2 = row[col];
        if (v2==='NE') {
          if (!neMap[id]) neMap[id] = {};
          neMap[id][si2] = true;
          valors[id][si2] = 0;
        } else {
          valors[id][si2] = (v2!==''&&v2!==null) ? v2 : '';
        }
      }
    }
  });

  // Llista de noms de cada fila d'alumne (per posició), perquè el frontend
  // pugui mapejar les notes al nom correcte i no per posició cega.
  var rowNoms = [];
  for (var sn=0; sn<numAlumnes; sn++) {
    var rP = DATA_ROW-1 + sn*2;
    rowNoms.push(allData[rP] ? (allData[rP][0]||'').toString().trim() : '');
  }

  // Comentaris per alumne i activitat. Es desen com a NOTA de la mateixa
  // cel·la de la puntuacio, aixi el mestre tambe els veu obrint el full.
  var comentaris = {};
  try {
    var totesNotes = sh.getRange(1, 1, Math.max(lr, DATA_ROW), lc).getNotes();
    items.forEach(function (it) {
      var c = -1;
      allNotes.forEach(function (m, i) {
        var p = (m || '').split('|');
        if (_colIdNota_(m) === it.id) c = i;
      });
      if (c === -1) return;
      for (var sc = 0; sc < numAlumnes; sc++) {
        var rc = DATA_ROW - 1 + sc * 2;
        var txt = (totesNotes[rc] && totesNotes[rc][c]) ? String(totesNotes[rc][c]).trim() : '';
        if (txt) {
          if (!comentaris[it.id]) comentaris[it.id] = {};
          comentaris[it.id][sc] = txt;
        }
      }
    });
  } catch (e) { /* si falla, simplement no n hi ha */ }

  /* De quina categoria és l'actitud. La seva columna no és un ítem com els
     altres (la puntuació viu al navegador), però al quadern de l'escola
     l'actitud és una categoria més amb el seu %: si no es tornés, en tornar a
     obrir l'app hauria perdut on era. */
  var actitudCat = '';
  for (var ac = 0; ac < allNotes.length; ac++) {
    if (!_esColActitud_(allNotes[ac])) continue;
    var pa = allNotes[ac].toString().split('|');
    actitudCat = pa.length === 4 ? String(pa[3]) : '';
    break;
  }

  return { ok:true, items:items, valors:valors, noEntregats:neMap, rowNoms:rowNoms,
           comentaris:comentaris, cats:_notesCatsDe_(allNotes[0]), actitudCat:actitudCat };
}

/* ============================================================
   NOTES — Desar les categories d'una pestanya
   ------------------------------------------------------------
   Arriba la llista sencera de categories i, si cal, de quina categoria és
   cada activitat. S'escriu tot d'una tirada: la llista a la nota de A1 i
   la categoria de cada columna al quart tros de la seva nota. Després es
   recalculen les mitjanes, perquè canviar un % canvia totes les notes.
   ============================================================ */
function saveNotaCats(ss, materia, trimestre, cats, assign, grup) {
  var nomBase = _materiaNomBase(materia); if (!nomBase) return { ok:false, error:'Materia desconeguda' };
  var sh = ss.getSheetByName(_notesTabName(trimestre, nomBase, grup));
  if (!sh) return { ok:true, senseFull:true };

  var neta = (cats || []).filter(function (c) { return c && c.id; }).map(function (c) {
    return { id:String(c.id), nom:(c.nom||'').toString().slice(0,60), pes:parseFloat(c.pes)||0 };
  });
  sh.getRange(1,1).setNote(neta.length ? CATS_NOTE_PREFIX + JSON.stringify(neta) : '');

  var nomDe = {}; neta.forEach(function (c) { nomDe[c.id] = c.nom + ' · ' + c.pes + '%'; });

  var lc = sh.getLastColumn();
  if (lc >= 1 && assign) {
    var metas = sh.getRange(1,1,1,lc).getNotes()[0];
    for (var i = 0; i < lc; i++) {
      var m = (metas[i]||'').toString();
      if (m === CARPETA_NOTE) continue;
      var p = m.split('|');
      if (!((p.length===3||p.length===4) && !isNaN(parseFloat(p[0])) && p[2])) continue;
      /* El codi es compara TAL QUAL i no amb `parseInt`: la columna d'actitud
         es diu `actitud_ref`, i si es passés per un `parseInt` quedaria fora i
         l'actitud no podria ser una categoria —que és justament el que és al
         quadern de l'escola (un 10% com els altres). */
      var id = String(p[2]);
      if (!Object.prototype.hasOwnProperty.call(assign, id)) continue;
      var cat = String(assign[id] || '');
      sh.getRange(1,i+1).setNote(p[0]+'|'+p[1]+'|'+p[2]+(cat?'|'+cat:''));
      // La fila 2 és el que llegeix qui obre el full: que hi digui la categoria.
      sh.getRange(2,i+1).setValue(cat && nomDe[cat] ? nomDe[cat] : 'Pes: ' + p[1]);
    }
  }
  refreshMitjanaColumn(sh);
  // Canviar un % de la Carpeta canvia la nota que en reben Mates i Català.
  if (_esCarpeta_(materia)) propagaCarpetaTots_(ss, trimestre, sh, grup);
  return { ok:true, cats:neta };
}

/* Retorna la nota final arrodonida i el comptador de NE de CADA alumne
   per TOTES les assignatures i trimestres, en una sola crida.
   Usat per la fitxa de l'alumne (evita 18 crides per alumne). */
// Resum de notes per a la fitxa de l'alumne. ENUMERA les pestanyes de notes
// REALS del grup (p. ex. "1T_Matemàtiques_4t B") en comptes d'assumir una
// llista fixa de matèries amb noms sense grup. Així funciona per a qualsevol
// assignatura del perfil (Castellà, L'art del traç, Tallers…) i per a les
// pestanyes per-grup. Si no es passa grup, inclou també les pestanyes llegades
// sense sufix de grup.
function getNotesResum(ss, grup) {
  var TRIMS = [1, 2, 3];
  var suf = (grup && grup.toString().trim()) ? ('_' + grup.toString().trim()) : '';

  // Normalitza per agrupar la mateixa assignatura entre trimestres.
  function _norm(s){ return (s||'').toString().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,''); }
  // Mapa nom-base conegut → clau curta (matematiques, medi…), per mantenir la
  // compatibilitat amb qui consumeix el resum amb claus fixes (context del xat).
  var NOM2KEY = {};
  Object.keys(MATERIA_NOM).forEach(function(k){ NOM2KEY[_norm(MATERIA_NOM[k])] = k; });

  // Recull les pestanyes de notes d'aquest grup: { key: { nom, trims:{1:sh,…} } }
  var mats = {};
  ss.getSheets().forEach(function(sh){
    var m = sh.getName().match(/^([123])T_(.+)$/);
    if (!m) return;
    var trim = parseInt(m[1], 10), base = m[2];
    if (suf) {
      if (base.length <= suf.length || base.slice(-suf.length) !== suf) return;
      base = base.slice(0, -suf.length);
    }
    if (!base) return;
    var key = NOM2KEY[_norm(base)] || _norm(base);
    if (!mats[key]) mats[key] = { nom: base, trims: {} };
    mats[key].trims[trim] = sh;
  });

  var resum = {}, ordre = [];
  Object.keys(mats).forEach(function(key){
    ordre.push({ key: key, nom: mats[key].nom });
    resum[key] = {};
    TRIMS.forEach(function(trim){
      resum[key][trim] = mats[key].trims[trim] ? _resumOneSheet(mats[key].trims[trim]) : null;
    });
  });

  return { ok: true, resum: resum, mats: ordre };
}

// Extreu { notes, ne, rowNoms } d'una pestanya de notes (1 sola lectura del rang).
function _resumOneSheet(sh) {
  var lc = sh.getLastColumn(), lr = sh.getLastRow();
  if (lc < 2 || lr < DATA_ROW) return null;

  var allData  = sh.getRange(1, 1, lr, lc).getValues();
  var allNotes = sh.getRange(1, 1, 1, lc).getNotes()[0];
  var headers  = allData[0];
  var numAlumnes = Math.floor((lr - DATA_ROW + 1) / 2);

  // Localitza columnes d'ítems (amb pes) i la columna Nota
  var itemCols = [], notaCol = -1;
  var catsResum = _notesCatsDe_(allNotes[0]);
  headers.forEach(function(h, col) {
    var meta = allNotes[col] || '';
    var parts = meta.split('|');
    var cat = parts.length === 4 ? String(parts[3]) : '';
    if (meta === CARPETA_NOTE) {
      itemCols.push({ col: col, max: 10, pes: 2, readonly: true, cat: '' });
    } else if (_esColActitud_(meta)) {
      itemCols.push({ col: col, max: 10, pes: 2, readonly: true, cat: cat });
    } else {
      if ((parts.length === 3 || parts.length === 4) && !isNaN(parseFloat(parts[0]))) {
        itemCols.push({ col: col, max: parseFloat(parts[0]), pes: parseFloat(parts[1]), readonly: false, cat: cat });
      }
    }
    if ((h||'').toString().trim() === 'Nota') notaCol = col;
  });

  var notes = {}, neCount = {}, rowNoms = [];
  for (var si = 0; si < numAlumnes; si++) {
    var rowP = DATA_ROW - 1 + si*2;
    rowNoms[si] = (allData[rowP] && allData[rowP][0]) ? allData[rowP][0].toString().trim() : '';
    if (!allData[rowP]) continue;
    /* Es fa servir EL MATEIX càlcul que la pantalla de notes i que la columna
       Mitjana del full: si la pestanya va per categories, per categories; si
       no, la ponderada de sempre. Si això anés per lliure, la fitxa de
       l'alumne diria una nota i la pantalla una altra. */
    var itemsResum = [], ne = 0;
    itemCols.forEach(function(ic) {
      var v = allData[rowP][ic.col];
      if (v === 'NE') { ne++; itemsResum.push({ nota: 0, pes: ic.pes, cat: ic.cat }); return; }
      if (v === '' || v === null) {
        // readonly pot tenir el valor a la fila següent (fusionada)
        if (ic.readonly && allData[rowP+1]) v = allData[rowP+1][ic.col];
        if (v === '' || v === null) return;
      }
      var n = ic.readonly ? parseFloat(v) : Math.round(parseFloat(v)/ic.max*10*100)/100;
      if (!isNaN(n)) itemsResum.push({ nota: n, pes: ic.pes, cat: ic.cat });
    });
    var m = catsResum.length ? _mitjanaPerCats_(itemsResum, catsResum) : _mitjanaPlana_(itemsResum);
    var mitj = m === '' ? null : m;
    notes[si]   = mitj !== null ? Math.floor(mitj + 0.5) : null;
    neCount[si] = ne;
  }
  return { notes: notes, ne: neCount, rowNoms: rowNoms };
}

/* ============================================================
   NOTES — Afegir ítem
   ============================================================ */
/* ⚠ DUES COLUMNES IGUALS AL FULL (en Pol, 26/9/2026).

   «Generava un ítem nou i tardava molt; quan ho feia, em tornava a sortir
   l'error, no se'm creava bé, refrescava la pàgina i no em sortia, o em
   sortia duplicat perquè hi havia clicat masses vegades… al full de càlcul en
   tenia dues columnes… unes notes les posava en una columna i les altres en
   una altra.»

   Passava així: la petició SÍ que arribava i creava la columna, però la
   resposta trigava més que l'espera del navegador. L'app donava la creació
   per fallada, treia la columna de la pantalla, ell tornava a clicar… i es
   creava una segona columna amb el mateix nom i un codi diferent. Les notes
   després es repartien entre les dues.

   Ara crear una columna es pot repetir tantes vegades com calgui sense fer-ne
   cap de més: si ja hi ha la columna d'aquest CODI, no es toca; i si n'hi ha
   una del mateix NOM (la que va quedar orfe d'un intent perdut), es reaprofita
   i es torna el seu codi perquè el navegador hi apunti les notes. */
/* `hdrs` i `metas` es passen ja llegits: la fila de capçalera es llegia dues
   vegades per crear una columna (aquí i a `addNotaItem`), i cada lectura al
   Google són uns 150 ms (27/9/2026). */
function _notaColumnaQueJaHiEs_(item, hdrs, metas) {
  if (!metas || !metas.length) return null;
  var nomNet = (item && item.nom || '').toString().trim().toLowerCase();
  var perNom = null;
  for (var i = 0; i < metas.length; i++) {
    var p = (metas[i] || '').toString().split('|');
    if (_colIdNota_(metas[i]) === null) continue;
    if (String(parseInt(p[2])) === String(parseInt(item.id))) return { itemId: parseInt(p[2]), motiu: 'codi' };
    if (!perNom && nomNet && (hdrs[i] || '').toString().trim().toLowerCase() === nomNet) {
      perNom = { itemId: parseInt(p[2]), motiu: 'nom' };
    }
  }
  return perNom;
}

function addNotaItem(ss, materia, trimestre, item, alumnes, grup) {
  var nomBase = _materiaNomBase(materia); if (!nomBase) return { ok:false, error:'Materia desconeguda' };
  // Si la pestanya encara no existia, al final caldrà pintar-la sencera.
  var pestanyaNova = !ss.getSheetByName(_notesTabName(trimestre, nomBase, grup));
  var sh = getOrCreateMateriaSheet(ss, _notesTabName(trimestre, nomBase, grup));
  /* `initAlumnesRows` ja llegeix la columna de noms: torna fins on arriben els
     alumnes perquè no s'hagi de tornar a llegir (27/9/2026). */
  var ultimaFila = initAlumnesRows(sh, alumnes, _notesTabName(trimestre, nomBase, grup));

  // La capçalera, llegida UN cop i reaprofitada per tot el que ve després.
  var lc = sh.getLastColumn();
  var hdrs  = lc>0 ? sh.getRange(1,1,1,lc).getValues()[0]  : [];
  var metas = lc>0 ? sh.getRange(1,1,1,lc).getNotes()[0]   : [];

  var jaHiEs = _notaColumnaQueJaHiEs_(item, hdrs, metas);
  if (jaHiEs) return { ok:true, itemId: jaHiEs.itemId, jaHiEra: jaHiEs.motiu };

  /* ⚠ L'ACTIVITAT NOVA VA LA PRIMERA, AL COSTAT DELS NOMS.

     En Pol, 7/11/2026: «et vaig demanar que sempre el nou ítem que crees es
     posés com a primera columna, al costat dels noms, i no s'està fent... la
     primera creada, al costat de carpeta viatgera».

     Abans anava al final de les activitats (just abans de Carpeta, Mitjana,
     Nota i Observacions), i la que acabaves de crear —la que vas a omplir
     ara mateix— quedava a l'altra punta del full: amb vuit activitats, a
     buscar-la cada vegada. Ara l'ordre és el revés del temps: l'última feta
     toca els noms i la primera queda al costat de la Carpeta.

     La columna 1 és la dels noms dels alumnes, o sigui que la posició és
     sempre la 2. Si la pestanya encara no té cap activitat (lc===1), la 2 és
     la següent i no cal obrir-hi lloc. */
  var ins = (lc >= 2) ? 2 : lc + 1;
  if (ins <= lc) sh.insertColumnsBefore(ins, 1);

  // Escriu capçalera amb el granat de l'app
  /* ⚠ ON SE N'ANAVEN ELS SEGONS (mesurat al full d'en Pol, 27/9/2026, amb
     `qaTempsNotes`): repintar TOT el full 2,0 s · escriure la capçalera 0,88 s ·
     ajustar l'amplada 0,74 s · preparar les files d'una en una 0,5 s. Set
     segons i mig per afegir una columna buida.

     Ara: la capçalera s'escriu d'un sol cop (tres cel·les en un rang),
     l'amplada es posa sense demanar-la a Google, les files de la columna es
     preparen amb UNA crida en lloc d'una per alumne, i el full sencer NOMÉS
     es repinta si la pestanya s'acaba de crear —si ja existia, ja està
     pintada i tornar-hi era regalar dos segons. */
  /* Si la pestanya va per categories, la fila 2 diu de quina és l'activitat
     («C. Lectora · 40%») en comptes del pes, i la categoria queda apuntada al
     quart tros de la nota de la capçalera. Sense categories, tot igual. */
  var _cats = _notesCatsDe_(metas[0]);
  var _cat  = (item.cat || '').toString();
  var _catO = null;
  for (var _k = 0; _k < _cats.length; _k++) if (_cats[_k].id === _cat) _catO = _cats[_k];
  var _sub  = _catO ? (_catO.nom + ' · ' + _catO.pes + '%') : ('Pes: ' + item.pes);

  var c1 = sh.getRange(1, ins);
  sh.getRange(1, ins, 3, 1)
    .setValues([[item.nom], [_sub], ['/' + item.maxPunts + ' pts']])
    .setHorizontalAlignment('center').setVerticalAlignment('middle').setFontFamily('Nunito');
  c1.setFontWeight('bold').setBackground(GARNET_HEADER).setFontColor(GARNET_TEXT);
  c1.setNote(item.maxPunts+'|'+item.pes+'|'+item.id+(_catO?'|'+_catO.id:''));
  sh.getRange(2, ins, 2, 1).setFontSize(9).setBackground(GARNET_SUBHEAD).setFontColor(GARNET_TEXT_MID);
  /* Amplada a ull segons el nom: `autoResizeColumn` ha de llegir la columna
     sencera i, en un full de dues mil files, costava 0,74 s. */
  sh.setColumnWidth(ins, Math.max(80, Math.min(220, 24 + (item.nom || '').toString().length * 9)));

  // Les files de dades de la columna nova, d'una tirada.
  if (ultimaFila === null || ultimaFila === undefined) ultimaFila = _ultimaFilaAmbNom_(sh);
  if (ultimaFila >= DATA_ROW) {
    sh.getRange(DATA_ROW, ins, ultimaFila - DATA_ROW + 2, 1)
      .setFontColor('#CCCCCC').setHorizontalAlignment('center').setVerticalAlignment('middle').setFontFamily('Nunito');
  }

  if (MATERIES_AMB_CARPETA.indexOf(materia)!==-1) moveCarpetaBeforeMitjana(sh);
  /* La columna nova és buida: no canvia cap mitjana, només cal que hi siguin
     Mitjana i Nota. I la capçalera ja la sabem: és la que hem llegit amb el
     nom nou pel mig, o sigui que no cal tornar-la a demanar. */
  var hdrsDespres = hdrs.slice();
  hdrsDespres.splice(ins - 1, 0, item.nom);
  refreshMitjanaColumn(sh, true, hdrsDespres);
  if (pestanyaNova) applyFormatToNotesSheet(sh);
  return { ok:true, itemId: item.id };
}

/* ============================================================
   NOTES — Eliminar ítem
   ============================================================ */
function deleteNotaItem(ss, materia, trimestre, itemId, grup) {
  var nomBase=_materiaNomBase(materia); if(!nomBase)return{ok:true};
  var sh=ss.getSheetByName(_notesTabName(trimestre, nomBase, grup)); if(!sh)return{ok:true};
  var lc=sh.getLastColumn();
  var metas=sh.getRange(1,1,1,lc).getNotes()[0];
  for(var i=metas.length-1;i>=0;i--){
    var p=(metas[i]||'').split('|');
    if(_colIdNota_(metas[i])===itemId){sh.deleteColumn(i+1);break;}
  }
  refreshMitjanaColumn(sh);
  if (_esCarpeta_(materia)) propagaCarpetaTots_(ss, trimestre, sh, grup);
  return{ok:true};
}

/* ============================================================
   NOTES — Actualitzar nota (OPTIMITZAT: escriu punts + nota d'un cop)
   ============================================================ */
// Troba la fila (rowP) d'un alumne a la pestanya de notes pel seu NOM.
// Cerca a la columna A. Retorna la fila superior del parell, o -1 si no el troba.
function _trobaFilaAlumne(sh, nom) {
  if (!nom) return -1;
  var lr = sh.getLastRow();
  if (lr < DATA_ROW) return -1;
  var noms = sh.getRange(DATA_ROW, 1, lr - DATA_ROW + 1, 1).getValues();
  var target = _normNom ? _normNom(nom) : nom.toString().toLowerCase().trim();
  for (var i = 0; i < noms.length; i++) {
    var v = (noms[i][0] || '').toString().trim();
    if (!v) continue;
    var vn = _normNom ? _normNom(v) : v.toLowerCase().trim();
    if (vn === target) return DATA_ROW + i; // fila superior del parell
  }
  return -1;
}

function updateNota(ss, materia, trimestre, itemId, studentId, punts, grup, nom) {
  var nomBase=_materiaNomBase(materia); if(!nomBase)return{ok:false,error:'Materia desconeguda'};
  var sh=ss.getSheetByName(_notesTabName(trimestre, nomBase, grup)); if(!sh)return{ok:false,error:'Pestanya no trobada'};

  var lc=sh.getLastColumn();
  var metas=sh.getRange(1,1,1,lc).getNotes()[0];
  var col=-1;
  metas.forEach(function(m,i){ if(_colIdNota_(m)===itemId) col=i+1; });
  if(col===-1)return{ok:false,error:'Columna no trobada: '+itemId};

  // Localitza la fila PEL NOM (robust); si no el troba, la crea al final
  var rowP = _trobaFilaAlumne(sh, nom);
  if (rowP === -1 && nom) {
    // Crea la fila per a aquest alumne (parell de files fusionades a la col A)
    var lastR = sh.getLastRow();
    // Troba la primera fila lliure a partir de DATA_ROW (en múltiples de 2)
    var novaFila = Math.max(DATA_ROW, lastR + 1);
    // Alinea a parell segons DATA_ROW
    if ((novaFila - DATA_ROW) % 2 !== 0) novaFila++;
    sh.getRange(novaFila,1).setValue(nom).setVerticalAlignment('middle');
    sh.getRange(novaFila+1,1).setValue('').setBackground('#FFFFFF');
    try { sh.getRange(novaFila,1,2,1).merge(); } catch(e){}
    rowP = novaFila;
  }
  if (rowP === -1) rowP = _filaVellaDeSid_(studentId);
  if (rowP === -1) return { ok:false, _noTrobat:true,
    error:'No he pogut saber a quina fila va aquesta nota. No s\'ha desat res.' };
  var rowN = rowP+1;
  var maxP=parseFloat((metas[col-1]||'10|1|0').split('|')[0]); // ja llegit a dalt (evita un getNote extra)

  // Si la cel·la conté 'NE' i estem enviant 0 o buit → crida espúria, ignora
  var curVal=sh.getRange(rowP,col).getValue();
  if(curVal==='NE'&&(punts===0||punts===''||punts===null))return{ok:true};

  var val=(punts===''||punts===null||punts===undefined)?'':parseFloat(punts);
  var nota=(val!==''&&!isNaN(val)&&maxP>0)?Math.round(val/maxP*10*100)/100:'';

  // Escriu les dues cel·les d'un sol cop via setValues en un rang de 2 files
  // (una crida en lloc de dues)
  sh.getRange(rowP,col).setValue(val===''?'':val)
    .setFontColor('#AAAAAA').setFontSize(9).setHorizontalAlignment('center').setVerticalAlignment('bottom').setBackground(null);
  var cellN=sh.getRange(rowN,col);
  cellN.setValue(nota===''?'':nota).setNumberFormat('0.00')
    .setFontWeight('bold').setFontSize(10).setHorizontalAlignment('center').setVerticalAlignment('top');
  colorNota(cellN,nota);

  recalcMitjana(sh,rowP);
  if(_esCarpeta_(materia)) propagaCarpeta(ss,trimestre,nom,sh,rowP,grup);
  // Centra i aplica Nunito a la fila afectada
  var lc2=sh.getLastColumn();
  sh.getRange(rowP,1,2,lc2)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setFontFamily('Nunito');
  return{ok:true};
}

/* ============================================================
   ON SE'N VA EL TEMPS EN CREAR UNA COLUMNA — eina de diagnòstic
   ------------------------------------------------------------
   En Pol, 27/9/2026: «mira d'on surten aquests 7 segons». Crear una activitat
   al seu full trigava 7,6 s i les suposicions ja m'havien fallat un cop, o
   sigui que això ho cronometra DINS del servidor, tros a tros.

   ⚠ No deixa res escrit: insereix una columna i la torna a treure, i la resta
   són lectures o reescriptures del mateix valor (format i mitjanes). Es pot
   executar sempre que calgui.

   ⚠ Cada tros acaba amb `SpreadsheetApp.flush()`. Sense això el Google
   s'espera a escriure de debò fins al final i els temps serien mentida: tot
   sortiria a zero menys l'últim pas.
   ============================================================ */
function qaTempsNotes(ss, materia, trimestre, grup) {
  var nomBase = _materiaNomBase(materia); if (!nomBase) return { ok:false, error:'Materia desconeguda' };
  var tab = _notesTabName(trimestre, nomBase, grup);
  var passos = [];
  var t0 = new Date().getTime();
  function fita(nom) { var ara = new Date().getTime(); passos.push([nom, ara - t0]); t0 = ara; }
  function acaba(nom) { SpreadsheetApp.flush(); fita(nom); }

  var sh = ss.getSheetByName(tab);
  if (!sh) return { ok:false, error:'Pestanya no trobada: ' + tab };
  fita('obrir la pestanya');

  var lr = sh.getLastRow(), lc = sh.getLastColumn();
  fita('mides del full (' + lr + ' files × ' + lc + ' columnes)');

  var ultima = _ultimaFilaAmbNom_(sh);
  fita('buscar l\'últim alumne (fila ' + ultima + ')');

  var hdrs = sh.getRange(1,1,1,lc).getValues()[0];
  var metas = sh.getRange(1,1,1,lc).getNotes()[0];
  fita('llegir la capçalera');

  sh.getRange(1, 1, Math.max(lr, DATA_ROW), lc).getValues();
  fita('llegir tot el bloc de dades');

  // On aniria la columna nova (com a addNotaItem)
  var ins = lc + 1;
  for (var i = 0; i < hdrs.length; i++) {
    var hn = (hdrs[i]||'').toString().trim(), mn = (metas[i]||'').toString();
    if (mn===CARPETA_NOTE||hn==='Mitjana'||hn==='Nota'||hn===COL_OBS) { ins = i+1; break; }
  }
  sh.insertColumnsBefore(ins, 1);
  acaba('inserir la columna');

  var c1 = sh.getRange(1, ins);
  c1.setValue('QA temps').setFontWeight('bold').setHorizontalAlignment('center').setVerticalAlignment('middle')
    .setBackground(GARNET_HEADER).setFontColor(GARNET_TEXT).setFontFamily('Nunito');
  c1.setNote('10|1|0');
  sh.getRange(2,ins).setValue('Pes: 1').setFontSize(9).setBackground(GARNET_SUBHEAD).setFontColor(GARNET_TEXT_MID);
  sh.getRange(3,ins).setValue('/10 pts').setFontSize(9).setBackground(GARNET_SUBHEAD).setFontColor(GARNET_TEXT_MID);
  acaba('escriure la capçalera de la columna');

  sh.autoResizeColumn(ins); if (sh.getColumnWidth(ins) < 80) sh.setColumnWidth(ins, 80);
  acaba('ajustar l\'amplada (autoResizeColumn)');

  var numA = Math.max(0, Math.floor((ultima - DATA_ROW) / 2) + 1);
  for (var si = 0; si < numA; si++) sh.getRange(si*2+DATA_ROW+1, ins).setFontColor('#CCCCCC').setHorizontalAlignment('center').setVerticalAlignment('middle');
  acaba('preparar les ' + numA + ' files de la columna (una crida per alumne)');

  refreshMitjanaColumn(sh, true);
  acaba('assegurar les columnes Mitjana i Nota');

  applyFormatToNotesSheet(sh);
  acaba('pintar el full (applyFormatToNotesSheet)');

  sh.deleteColumn(ins);
  acaba('treure la columna de prova');

  refreshMitjanaColumn(sh);
  acaba('recalcular TOTES les mitjanes (no es fa en crear)');

  var total = 0; passos.forEach(function (p) { total += p[1]; });
  return { ok:true, pestanya: tab, files: lr, columnes: lc, alumnes: numA,
           passos: passos, totalMs: total };
}

/* ============================================================
   DESAR MOLTES CASELLES D'UN SOL COP
   ------------------------------------------------------------
   En Pol, 16/9/2026: «tot el procés d'introduir notes, obrir coses... és
   molt lent... ha de ser una app molt fluida». Cada nota era una crida al
   servidor, i cada crida costa ~1,6 s abans de fer res: una columna de 25
   notes eren més d'un minut de desar. Ara el navegador les agrupa i les envia
   juntes: el full s'obre un cop, la capçalera i els noms es llegeixen un cop,
   i les mitjanes es calculen amb el que ja hi ha a la memòria.

   Fa EXACTAMENT el que feien `updateNota`, `setNoEntregat` i
   `updateRegistreCell` una a una (la mateixa fila per nom, els mateixos
   formats): el que canvia és quantes vegades s'obre el full.
   ============================================================ */
function desaCaselles(ss, b) {
  b = b || {};
  var canvis = Array.isArray(b.canvis) ? b.canvis : [];
  if (b.tipus === 'notes')    return updateNotesLot(ss, b.materia, b.trimestre, b.grup, canvis);
  if (b.tipus === 'registre') return updateRegistreLot(ss, b.grup, canvis);
  return { ok:false, error:'No sé desar aquest tipus de caselles: ' + b.tipus };
}

function updateNotesLot(ss, materia, trimestre, grup, canvis) {
  var nomBase = _materiaNomBase(materia); if (!nomBase) return { ok:false, error:'Materia desconeguda' };
  var sh = ss.getSheetByName(_notesTabName(trimestre, nomBase, grup));
  if (!sh) return { ok:false, error:'Pestanya no trobada' };
  if (!canvis.length) return { ok:true, resultats: [] };

  var lc = sh.getLastColumn();
  var lr = sh.getLastRow();
  var hdr  = sh.getRange(1, 1, 1, lc).getValues()[0];
  var meta = sh.getRange(1, 1, 1, lc).getNotes()[0];
  var dades = sh.getRange(1, 1, Math.max(lr, DATA_ROW), lc).getValues();

  var colDe = {};
  meta.forEach(function (m, i) {
    var p = (m || '').split('|');
    if (_colIdNota_(m) !== null) colDe[String(_colIdNota_(m))] = i + 1;
  });
  /* ⚠ DOS NENS QUE ES DIUEN IGUAL (auditoria del 14/11/2026).
     Aquí es guardava «la primera fila de cada nom», o sigui que en una classe
     amb dos «Marc Puig Puig» les notes del segon s'escrivien a la fila del
     primer i li trepitjaven les seves. L'app ja els ensenya com a «(1)» i
     «(2)»: ara envia també quin dels dos és (`oc`: 0 el primer, 1 el segon…)
     i aquí es guarden TOTES les files de cada nom, per ordre. Sense `oc`
     (un navegador d'abans) es fa com sempre: la primera. */
  var filesDe = {};
  for (var r = DATA_ROW; r <= lr; r++) {
    var v = (dades[r - 1][0] || '').toString().trim();
    if (!v) continue;
    var k = _normNom(v);
    if (!filesDe[k]) filesDe[k] = [];
    filesDe[k].push(r);
  }
  var ultimaFila = lr;
  function filaBuida() { var f = []; for (var i = 0; i < lc; i++) f.push(''); return f; }
  function asseguraFila(n) { while (dades.length < n) dades.push(filaBuida()); }

  var resultats = [], tocades = {}, carpeta = [];
  canvis.forEach(function (c, i) {
    var col = colDe[String(parseInt(c.itemId))];
    if (!col) { resultats.push({ i: i, ok: false, error: 'Columna no trobada: ' + c.itemId }); return; }

    var rowP = -1;
    var clauNom = c.nom ? _normNom(c.nom) : '';
    var _oc = parseInt(c.oc, 10); if (isNaN(_oc) || _oc < 0) _oc = 0;
    if (clauNom && filesDe[clauNom] && filesDe[clauNom][_oc]) rowP = filesDe[clauNom][_oc];
    if (rowP === -1 && c.nom) {
      // Com a `updateNota`: si l'alumne no hi és, se li fa la fila al final.
      var novaFila = Math.max(DATA_ROW, ultimaFila + 1);
      if ((novaFila - DATA_ROW) % 2 !== 0) novaFila++;
      sh.getRange(novaFila, 1).setValue(c.nom).setVerticalAlignment('middle');
      sh.getRange(novaFila + 1, 1).setValue('').setBackground('#FFFFFF');
      try { sh.getRange(novaFila, 1, 2, 1).merge(); } catch (e) {}
      asseguraFila(novaFila + 1);
      dades[novaFila - 1][0] = c.nom;
      if (!filesDe[clauNom]) filesDe[clauNom] = [];
      filesDe[clauNom].push(novaFila);
      ultimaFila = novaFila + 1;
      rowP = novaFila;
    }
    if (rowP === -1) {
      /* ⚠ SENSE NOM NO S'ESCRIU A CEGUES (auditoria del 27/9/2026).
         Caure a la posició quan el full JA té una llista de noms vol dir posar
         la nota al nen que ara ocupi aquell número, i el full es reordena sol.
         Si el full encara no té noms (pestanya acabada de fer), la posició és
         l'únic que hi ha i sí que val. */
      if (_teLlistaDeNoms_(sh)) {
        resultats.push({ i: i, ok: false, _noTrobat: true,
          error: 'No sé de quin alumne és aquesta nota i el full ja té la llista feta: no l\'escric enlloc.' });
        return;
      }
      rowP = parseInt(c.studentId) * 2 + DATA_ROW;
    }
    asseguraFila(rowP + 1);
    var rowN = rowP + 1;
    var maxP = parseFloat((meta[col - 1] || '10|1|0').split('|')[0]);
    var cur = dades[rowP - 1][col - 1];

    if (c.ne === true) {
      sh.getRange(rowP, col).setValue('NE').setFontColor('#991B1B').setFontWeight('bold')
        .setFontSize(9).setHorizontalAlignment('center').setVerticalAlignment('bottom').setBackground(null);
      colorNota(sh.getRange(rowN, col).setValue(0).setNumberFormat('0.00')
        .setFontWeight('bold').setFontSize(10).setHorizontalAlignment('center').setVerticalAlignment('top'), 0);
      dades[rowP - 1][col - 1] = 'NE'; dades[rowN - 1][col - 1] = 0;
    } else {
      var punts = c.punts;
      /* Com a `updateNota`: una casella amb NE que rep un 0 o un buit és una
         crida de rebot, no la mestra. Només si NO ve de treure el NE. */
      if (c.ne !== false && cur === 'NE' && (punts === 0 || punts === '' || punts === null || punts === undefined)) {
        resultats.push({ i: i, ok: true }); return;
      }
      var val = (punts === '' || punts === null || punts === undefined) ? '' : parseFloat(punts);
      if (val !== '' && isNaN(val)) val = '';
      var nota = (val !== '' && maxP > 0) ? Math.round(val / maxP * 10 * 100) / 100 : '';
      var celP = sh.getRange(rowP, col).setValue(val === '' ? '' : val)
        .setFontColor('#AAAAAA').setFontSize(9).setHorizontalAlignment('center')
        .setVerticalAlignment('bottom').setBackground(null);
      // Treure el NE: com a setNoEntregat(false), la lletra deixa de ser negreta.
      if (c.ne === false) celP.setFontWeight('normal');
      var cellN = sh.getRange(rowN, col);
      cellN.setValue(nota === '' ? '' : nota).setNumberFormat('0.00')
        .setFontWeight('bold').setFontSize(10).setHorizontalAlignment('center').setVerticalAlignment('top');
      colorNota(cellN, nota);
      dades[rowP - 1][col - 1] = val; dades[rowN - 1][col - 1] = nota;
    }
    tocades[rowP] = true;
    if (_esCarpeta_(materia) && c.nom) carpeta.push(c.nom);
    resultats.push({ i: i, ok: true });
  });

  Object.keys(tocades).forEach(function (k) {
    var rowP = parseInt(k);
    _escriuMitjana_(sh, rowP, _mitjanaFila_(hdr, meta, dades[rowP - 1], dades[rowP]));
    sh.getRange(rowP, 1, 2, lc).setHorizontalAlignment('center').setVerticalAlignment('middle').setFontFamily('Nunito');
  });
  /* ⚠ I ARA, QUE LES COLUMNES SIGUIN LES MATEIXES QUE EREN (27/9/2026).
     Aquest desat no agafa el pany (ha de ser ràpid). Si mentre escrivia algú
     ha esborrat o afegit una columna des d'un altre aparell, les notes haurien
     anat a la columna del costat sense que ningú se n'assabentés. Es torna a
     llegir la fila de capçaleres —una sola lectura— i, si ha canviat, es diu
     que no s'han desat: el navegador les té apuntades i les torna a enviar. */
  var metaAra = sh.getRange(1, 1, 1, sh.getLastColumn()).getNotes()[0];
  var haCanviat = false;
  Object.keys(colDe).forEach(function (id) {
    var c2 = colDe[id];
    var p2 = (metaAra[c2 - 1] || '').toString().split('|');
    if (_colIdNota_(metaAra[c2 - 1]) === null || String(parseInt(p2[2])) !== String(id)) haCanviat = true;
  });
  if (haCanviat) {
    return { ok: false, _columnesMogudes: true,
      error: 'Mentre desava, algú ha afegit o esborrat una columna d\'aquesta assignatura ' +
             '(potser tu, en un altre aparell). No dono les notes per desades: es tornaran a enviar.' };
  }
  /* Si la Carpeta Viatgera no s'ha pogut propagar a les altres matèries, la
     mestra ho ha de saber: abans es quedava en un `catch` buit i la resposta
     deia que tot havia anat bé (auditoria del 27/9/2026). Ara es copien tots
     els nens del lot d'una tirada, no un per un. */
  if (carpeta.length) {
    try { propagaCarpetaTots_(ss, trimestre, sh, grup, carpeta); }
    catch (e) { resultats.push({ i: -1, ok: false, error: 'La nota de Carpeta Viatgera de ' + carpeta.join(', ') +
      ' s\'ha desat aquí, però no s\'ha pogut copiar a les altres matèries: ' + e.message }); }
  }
  return { ok: true, resultats: resultats };
}

function updateRegistreLot(ss, grup, canvis) {
  var sh = ss.getSheetByName(_nomFullRegistre(grup)); if (!sh) return { ok:false, error:'no sheet' };
  var lc = sh.getLastColumn(), lr = sh.getLastRow();
  var foraDeLloc = 'Aquesta columna ja no hi és: algú l\'ha esborrada (potser tu, en una altra pestanya). ' +
                   'Refresca la pàgina per veure el registre tal com és ara.';
  var colDe = {};
  if (lc >= 2) {
    sh.getRange(1, 2, 1, lc - 1).getNotes()[0].forEach(function (n, i) {
      var id = parseInt((n || '').split('|')[1]);
      if (!isNaN(id)) colDe[String(id)] = i + 2;   // l'última, com updateRegistreCell
    });
  }
  // Totes les files de cada nom, per ordre (dos nens que es diuen igual:
  // veure el mateix comentari a les notes, una mica més amunt).
  var filesDe = {};
  if (lr >= 2) {
    sh.getRange(2, 1, lr - 1, 1).getValues().forEach(function (x, i) {
      var k = _normNomComp_(x[0]);
      if (!k) return;
      if (!filesDe[k]) filesDe[k] = [];
      filesDe[k].push(i + 2);
    });
  }
  var resultats = [], escrites = 0;
  canvis.forEach(function (c, i) {
    var col = colDe[String(parseInt(c.itemId))];
    if (!col) { resultats.push({ i: i, ok: false, _foraDeLloc: true, error: foraDeLloc }); return; }
    var fila = -1;
    if (c.nomAlumne) {
      var k = _normNomComp_(c.nomAlumne);
      var _oc = parseInt(c.oc, 10); if (isNaN(_oc) || _oc < 0) _oc = 0;
      if (k && filesDe[k] && filesDe[k][_oc]) fila = filesDe[k][_oc];
      if (fila === -1) {
        resultats.push({ i: i, ok: false, _noTrobat: true,
          error: 'No he trobat "' + c.nomAlumne + '" al full de registres d\'aquest grup. No s\'ha desat res.' });
        return;
      }
    } else {
      fila = parseInt(c.studentId) + 2;
    }
    var cel = sh.getRange(fila, col);
    if (typeof c.value === 'string' && c.value !== '') { try { cel.setNumberFormat('@'); } catch (e) {} }
    cel.setValue(c.value);
    escrites++;
    resultats.push({ i: i, ok: true, fila: fila });
  });
  /* ⚠ I ARA, QUE LES COLUMNES SIGUIN LES MATEIXES QUE EREN (30/9/2026).
     El mateix que es va fer a les notes el 27/9: aquest desat no agafa el
     pany (ha de ser ràpid), o sigui que si mentre marcava les creus algú ha
     afegit o esborrat una columna des d'un altre aparell, les creus haurien
     anat a la columna del costat sense que ningú se n'assabentés. Es torna a
     llegir la fila de capçaleres —una sola lectura— i, si ha canviat, es diu
     que no s'han desat: el navegador les té apuntades i les torna a enviar. */
  if (escrites) {
    var lcAra = sh.getLastColumn();
    var metaAra = lcAra >= 2 ? sh.getRange(1, 2, 1, lcAra - 1).getNotes()[0] : [];
    var haCanviat = false;
    Object.keys(colDe).forEach(function (id) {
      var c2 = colDe[id];
      var idAra = parseInt((metaAra[c2 - 2] || '').toString().split('|')[1]);
      if (isNaN(idAra) || String(idAra) !== String(id)) haCanviat = true;
    });
    if (haCanviat) {
      return { ok: false, _columnesMogudes: true,
        error: 'Mentre desava, algú ha afegit o esborrat una columna del registre ' +
               '(potser tu, en un altre aparell). No dono les creus per desades: es tornaran a enviar.' };
    }
  }
  return { ok: true, resultats: resultats };
}

/* ============================================================
   NO ENTREGAT
   ============================================================ */
function setNoEntregat(ss, materia, trimestre, itemId, studentId, valor, grup, nom) {
  var nomBase=_materiaNomBase(materia); if(!nomBase)return{ok:false,error:'Materia desconeguda'};
  var sh=ss.getSheetByName(_notesTabName(trimestre, nomBase, grup)); if(!sh)return{ok:false,error:'Pestanya no trobada'};
  var lc=sh.getLastColumn();
  var metas=sh.getRange(1,1,1,lc).getNotes()[0];
  var col=-1;
  metas.forEach(function(m,i){ if(_colIdNota_(m)===itemId) col=i+1; });
  if(col===-1)return{ok:false,error:'Columna no trobada'};
  var rowP = _trobaFilaAlumne(sh, nom);
  /* ⚠ Sense trobar el nom, NO s'escriu per posició si el full té la llista
     feta: la posició d'ara i la del full poden no ser la mateixa, i un «no
     entregat» aniria a l'expedient d'un altre nen. És el mateix guard que
     ja tenen `updateNotesLot` i `updateActitudBatch`; aquest camí se'l va
     deixar (auditoria del 29/9/2026). */
  if (rowP === -1 && _teLlistaDeNoms_(sh)) {
    return { ok:false, error:'No trobo ' + (nom || 'l\'alumne') + ' a la llista d\'aquest full' };
  }
  if (rowP === -1) rowP = _filaVellaDeSid_(studentId);
  if (rowP === -1) return { ok:false, _noTrobat:true,
    error:'No he pogut saber a quina fila va això. No s\'ha desat res.' };
  var rowN = rowP+1;
  if(valor){
    sh.getRange(rowP,col).setValue('NE').setFontColor('#991B1B').setFontWeight('bold')
      .setFontSize(9).setHorizontalAlignment('center').setVerticalAlignment('bottom').setBackground(null);
    colorNota(sh.getRange(rowN,col).setValue(0).setNumberFormat('0.00')
      .setFontWeight('bold').setFontSize(10).setHorizontalAlignment('center').setVerticalAlignment('top'),0);
  } else {
    sh.getRange(rowP,col).setValue('').setFontColor('#AAAAAA').setFontSize(9)
      .setFontWeight('normal').setBackground(null).setHorizontalAlignment('center').setVerticalAlignment('bottom');
    sh.getRange(rowN,col).setValue('').setBackground(null).setFontColor('#CCCCCC').setFontWeight('normal');
  }
  recalcMitjana(sh,rowP);
  var lc3=sh.getLastColumn();
  sh.getRange(rowP,1,2,lc3).setHorizontalAlignment('center').setVerticalAlignment('middle');
  return{ok:true};
}

/* ============================================================
   CARPETA VIATGERA
   ============================================================ */
function moveCarpetaBeforeMitjana(sh) {
  var lc=sh.getLastColumn(); if(lc<2)return;
  var hdrs=sh.getRange(1,1,1,lc).getValues()[0];
  var mts=sh.getRange(1,1,1,lc).getNotes()[0];
  var cCol=-1, mCol=-1;
  hdrs.forEach(function(h,i){ if((mts[i]||'')===CARPETA_NOTE)cCol=i+1; if((h||'').toString().trim()==='Mitjana')mCol=i+1; });
  if(cCol===-1||mCol===-1||cCol===mCol-1) return;
  if(Math.abs(cCol-mCol)<=1) return;
  // Copia i mou
  var lr=Math.max(sh.getLastRow(),3);
  var vals=sh.getRange(1,cCol,lr,1).getValues();
  var bgs=sh.getRange(1,cCol,lr,1).getBackgrounds();
  var fcs=sh.getRange(1,cCol,lr,1).getFontColors();
  var fws=sh.getRange(1,cCol,lr,1).getFontWeights();
  var fss=sh.getRange(1,cCol,lr,1).getFontSizes();
  var alH=sh.getRange(1,cCol,lr,1).getHorizontalAlignments();
  var alV=sh.getRange(1,cCol,lr,1).getVerticalAlignments();
  var noteVal=sh.getRange(1,cCol).getNote();
  sh.deleteColumn(cCol);
  if(cCol<mCol) mCol--;
  sh.insertColumnsBefore(mCol,1);
  var r=sh.getRange(1,mCol,lr,1);
  r.setValues(vals).setBackgrounds(bgs).setFontColors(fcs).setFontWeights(fws)
   .setFontSizes(fss).setHorizontalAlignments(alH).setVerticalAlignments(alV);
  sh.getRange(1,mCol).setNote(noteVal);
  sh.autoResizeColumn(mCol); if(sh.getColumnWidth(mCol)<80)sh.setColumnWidth(mCol,80);
}

/* ⚠ AIXO REBIA UNA VARIABLE SENSE VALOR I ANAVA PER POSICIO.

   Trobat al QA de l'11/9/2026. El qui crida li passava `si`, que pel cami
   normal —el nom es troba, que es el cas des de l'arranjament del 6/9— val
   `undefined`: `si*2+DATA_ROW` donava NaN i `getRange(NaN, …)` petava. I
   quan `si` si que hi era, escrivia a les altres pestanyes PER POSICIO, que
   es justament el que es va treure de tota la resta de l'app el 6/9.

   Ara hi va el NOM i el GRUP: la fila de cada pestanya de desti es busca pel
   nom, i si no hi es, no s'hi escriu (abans s'hi hauria escrit a sobre d'un
   altre nen). La pestanya de desti tambe es busca amb el grup, com la
   d'origen; abans s'ignorava i anava a parar a la pestanya d'un altre grup. */
function propagaCarpeta(ss, trimestre, nom, carpetaSh, rowP, grup) {
  if (!nom) return;
  propagaCarpetaTots_(ss, trimestre, carpetaSh, grup, [nom]);
}

/* ⚠ LA CARPETA ES COPIAVA AMB UNA MITJANA QUE NO ERA LA SEVA (7/10/2026).

   La nota que anava a Mates i Català es calculava aquí a part, amb una
   mitjana plana de les activitats: no sabia res de categories. Amb la
   Carpeta partida en «Dossier de lletres» i «Activitats», la pestanya de la
   Carpeta deia una nota i Mates en rebia una altra. Ara és la MATEIXA funció
   que escriu la Mitjana de la Carpeta (`_mitjanaFila_`).

   I s'escrivia a la fila de BAIX de l'alumne i després es fusionava amb la
   de dalt: en fusionar, el Google es queda el que hi ha a dalt (que era buit)
   i la nota es perdia. Ara va a dalt, com totes les altres.

   `noms`: només aquests nens (el que s'acaba de desar). Sense `noms`, tots
   els de la Carpeta (quan canvien les categories o s'esborra una activitat,
   que mouen la nota de tothom). Un nen que no és a la pestanya de Mates o
   de Català (no el fa aquella mestra) no s'hi afegeix: s'hi salta. */
function propagaCarpetaTots_(ss, trimestre, carpetaSh, grup, noms) {
  // 1. La nota de Carpeta de cada nen, d'una sola lectura.
  var lc = carpetaSh.getLastColumn(); if (lc < 2) return;
  var lr = Math.max(carpetaSh.getLastRow(), DATA_ROW);
  var dades = carpetaSh.getRange(1, 1, lr, lc).getValues();
  var metas = carpetaSh.getRange(1, 1, 1, lc).getNotes()[0];
  var nomesAquests = null;
  if (noms && noms.length) { nomesAquests = {}; noms.forEach(function (n) { nomesAquests[_normNom(n)] = true; }); }
  var notaDe = {};
  for (var r = DATA_ROW; r <= lr; r += 2) {
    var nom = (dades[r - 1][0] || '').toString().trim(); if (!nom) continue;
    var k = _normNom(nom);
    if (nomesAquests && !nomesAquests[k]) continue;
    if (k in notaDe) continue;
    notaDe[k] = _mitjanaFila_(dades[0], metas, dades[r - 1], dades[r] || []).mitj;
  }
  if (!Object.keys(notaDe).length) return;

  // 2. A cada assignatura on compta, a la columna de la Carpeta.
  MATERIES_AMB_CARPETA.forEach(function (mat) {
    var sh = ss.getSheetByName(_notesTabName(trimestre, MATERIA_NOM[mat], grup)); if (!sh) return;
    var cCol = _asseguraColCarpeta_(sh);
    var lc2 = sh.getLastColumn(), lr2 = Math.max(sh.getLastRow(), DATA_ROW);
    var hdr2 = sh.getRange(1, 1, 1, lc2).getValues()[0];
    var mts2 = sh.getRange(1, 1, 1, lc2).getNotes()[0];
    var d2 = sh.getRange(1, 1, lr2 + 1, lc2).getValues();
    var vistos = {};
    for (var rp = DATA_ROW; rp <= lr2; rp += 2) {
      var n2 = (d2[rp - 1][0] || '').toString().trim(); if (!n2) continue;
      var k2 = _normNom(n2);
      if (!(k2 in notaDe) || vistos[k2]) continue;
      vistos[k2] = true;
      var nota = notaDe[k2];
      var rang = sh.getRange(rp, cCol, 2, 1);
      try { rang.breakApart(); } catch (ex) {}
      rang.setValues([[nota === '' ? '' : nota], ['']]);
      try { rang.merge(); } catch (ex) {}
      var cel = sh.getRange(rp, cCol);
      cel.setNumberFormat('0.00').setFontWeight('bold').setFontSize(11)
        .setHorizontalAlignment('center').setVerticalAlignment('middle').setFontFamily('Nunito');
      colorNota(cel, nota);
      d2[rp - 1][cCol - 1] = nota === '' ? '' : nota; d2[rp][cCol - 1] = '';
      _escriuMitjana_(sh, rp, _mitjanaFila_(hdr2, mts2, d2[rp - 1], d2[rp]));
    }
  });
}

/* On és la columna de la Carpeta en aquesta pestanya, o -1. Mirar-ho sense
   crear-la serveix per saber si cal fer-hi res (veure `getNotes`). */
function _colCarpetaDe_(sh) {
  var lc = sh.getLastColumn(); if (lc < 1) return -1;
  var mts = sh.getRange(1, 1, 1, lc).getNotes()[0];
  for (var i = 0; i < mts.length; i++) if ((mts[i] || '') === CARPETA_NOTE) return i + 1;
  return -1;
}

/* La columna «Carpeta Viatgera» d'una pestanya de Mates o Català: la busca
   i, si no hi és, la fa just abans de la Mitjana. Torna el número de columna. */
function _asseguraColCarpeta_(sh) {
  var lc = sh.getLastColumn();
  var hdrs = lc > 0 ? sh.getRange(1, 1, 1, lc).getValues()[0] : [];
  var mts  = lc > 0 ? sh.getRange(1, 1, 1, lc).getNotes()[0] : [];
  for (var i = 0; i < mts.length; i++) {
    if ((mts[i] || '') === CARPETA_NOTE) {
      moveCarpetaBeforeMitjana(sh);
      var mts2 = sh.getRange(1, 1, 1, sh.getLastColumn()).getNotes()[0];
      for (var j = 0; j < mts2.length; j++) if ((mts2[j] || '') === CARPETA_NOTE) return j + 1;
      return i + 1;
    }
  }
  var ins = lc + 1;
  for (var h = 0; h < hdrs.length; h++) {
    var hn = (hdrs[h] || '').toString().trim();
    if (hn === 'Mitjana' || hn === 'Nota' || hn === COL_OBS) { ins = h + 1; break; }
  }
  if (ins <= lc) sh.insertColumnsBefore(ins, 1);
  sh.getRange(1, ins, 3, 1).setValues([['Carpeta Viatgera'], ['Pes: 2'], ['/10']])
    .setHorizontalAlignment('center').setFontFamily('Nunito');
  sh.getRange(1, ins).setFontWeight('bold').setBackground('#FBEAED').setFontColor('#7A1E2E').setNote(CARPETA_NOTE);
  sh.getRange(2, ins, 2, 1).setFontColor('#A63050').setFontSize(9).setBackground('#F5D0D6');
  sh.setColumnWidth(ins, 110);
  return ins;
}

/* ============================================================
   RECALC MITJANA — lectura batch de les dues files
   ============================================================ */
/* `cap` (opcional) és la capçalera ja llegida: {lc, hdr, meta}. Serveix per
   a qui recalcula molts alumnes seguits del MATEIX full: la capçalera és la
   mateixa per a tots i rellegir-la a cada alumne eren 3 viatges a Google per
   cap. Si no se li passa, es comporta exactament com abans. */
function recalcMitjana(sh, rowP, cap) {
  var lc, hdrData, metaData;
  if (cap && cap.lc) {
    lc = cap.lc; hdrData = cap.hdr; metaData = cap.meta;
  } else {
    lc = sh.getLastColumn();
    hdrData  = lc>=2 ? sh.getRange(1,1,1,lc).getValues()[0] : [];
    metaData = lc>=2 ? sh.getRange(1,1,1,lc).getNotes()[0]  : [];
  }
  if(lc<2)return;
  var rowPData = sh.getRange(rowP,1,1,lc).getValues()[0];
  var rowNData = sh.getRange(rowP+1,1,1,lc).getValues()[0];
  _escriuMitjana_(sh, rowP, _mitjanaFila_(hdrData, metaData, rowPData, rowNData));
}

/* ============================================================
   NOTES PER CATEGORIES
   ------------------------------------------------------------
   Hi ha mestres que no puntuen amb una llista d'activitats soltes, sinó
   com el quadern de l'escola: unes CATEGORIES amb un % que suma 100
   («C. Lectora 40%», «E. Escrita 30%»…) i, dins de cada una, les
   activitats que calguin.

   On viu: la llista de categories és la NOTA de la cel·la A1 de la
   pestanya, amb el prefix `CATS:` i un JSON [{id,nom,pes}]. Cada columna
   d'activitat diu de quina categoria és amb un quart tros a la seva nota
   (`10|1|172…|c2`). Les pestanyes que no tenen res d'això es calculen
   exactament com sempre: aquí no hi ha cap canvi per a qui no ho fa
   servir.

   Com es calcula: dins d'una categoria, les activitats fan mitjana entre
   elles (amb el seu pes, que normalment és 1). Després la nota és la
   mitjana d'aquestes, ponderada pel % de cada categoria. Les categories
   que encara no tenen cap nota NO compten ni resten: el % es reparteix
   entre les que sí que en tenen, com ja passava amb les activitats. Si no
   fos així, un trimestre a mig fer sortiria sempre suspès.
   ============================================================ */
const CATS_NOTE_PREFIX = 'CATS:';
const ACTITUD_NOTE_BASE = '10|2|actitud_ref';

/* La columna d'actitud es reconeixia comparant la seva nota LLETRA PER LLETRA.
   Des que una columna pot dir també de quina categoria és («10|2|actitud_ref|c5»),
   aquella comparació ja no la trobava i l'app n'hauria creat una de segona al
   costat. Es mira el començament i prou. */
function _esColActitud_(meta) {
  var m = (meta || '').toString();
  return m === ACTITUD_NOTE_BASE || m.indexOf(ACTITUD_NOTE_BASE + '|') === 0;
}

/* ⚠ LES COLUMNES AMB CATEGORIA NO ES TROBAVEN PER DESAR-HI NOTES (7/10/2026).

   Des del 29/9 una columna pot dir de quina categoria és amb un quart tros
   a la seva nota («10|1|172…|c2»). La lectura ja ho sabia, però el desat de
   notes, el NE, els comentaris i l'esborrat de columna encara buscaven
   EXACTAMENT tres trossos: a les pestanyes per categories responien
   «Columna no trobada» i la nota no arribava al full. Ara tots busquen la
   columna amb aquesta funció. Torna el codi de la columna, o null si aquella
   cel·la no és d'una activitat (Carpeta, actitud, Mitjana…). */
function _colIdNota_(meta) {
  var p = (meta || '').toString().split('|');
  if (p.length !== 3 && p.length !== 4) return null;
  var id = parseInt(p[2]);
  return isNaN(id) ? null : id;
}

// Les categories d'una pestanya, a partir de la nota de la cel·la A1.
function _notesCatsDe_(notaA1) {
  var m = (notaA1 || '').toString();
  var i = m.indexOf(CATS_NOTE_PREFIX);
  if (i === -1) return [];
  try {
    var arr = JSON.parse(m.slice(i + CATS_NOTE_PREFIX.length));
    if (!arr || !arr.length) return [];
    return arr.filter(function (c) { return c && c.id; }).map(function (c) {
      return { id: String(c.id), nom: (c.nom || '').toString(), pes: parseFloat(c.pes) || 0 };
    });
  } catch (e) { return []; }
}

/* La mitjana d'un alumne a partir de les seves dues files, SENSE llegir el
   full: així el desat d'un lot de notes la pot calcular amb el que ja té a la
   memòria, en lloc de tornar a llegir cada fila (cada lectura obliga el Google
   a escriure tot el que hi havia pendent, i és el que ho feia lent). */
function _mitjanaFila_(hdrData, metaData, rowPData, rowNData) {
  var items=[],mCol=-1,notaCol=-1;
  var cats = _notesCatsDe_(metaData[0]);
  hdrData.forEach(function(h,i){
    var m=(metaData[i]||'').toString(), hn=(h||'').toString().trim();
    var p=m.split('|');
    if(m===CARPETA_NOTE){
      var v=rowPData[i]; if(v===''||v===null)v=rowNData[i];
      items.push({nota:(v!==''&&v!==null&&!isNaN(parseFloat(v)))?parseFloat(v):null,pes:2,cat:''});
    } else if((p.length===3||p.length===4)&&!isNaN(parseFloat(p[0]))){
      /* ⚠ L'ACTITUD QUEDAVA FORA DE LA MITJANA DEL FULL.

         Trobat a la segona auditoria (8/9/2026): la pantalla deia 2,67 (NA)
         i el full deia 6 (AS) per al mateix nen. La mitjana es treu de la
         fila de DALT de l'alumne, però `updateActitudBatch` escriu la mitjana
         d'actitud a la de BAIX i deixa la de dalt en blanc. Per a la Carpeta
         Viatgera ja hi havia l'excepció de mirar les dues files; per a
         l'actitud no n'hi havia cap, i com que la seva capçalera sí que porta
         el pes («10|2|actitud_ref»), aquí es comptava com un ítem de pes 2
         amb el valor buit: fora de la ponderació.

         Ara, com amb la Carpeta: si la fila de dalt és buida, es mira la de
         baix. Un valor és un valor, sigui a quina fila sigui. */
      var vp=rowPData[i];
      if(vp===''||vp===null) vp=rowNData[i];
      var np;
      if(vp==='NE') np=0;
      else np=(vp!==''&&vp!==null&&!isNaN(parseFloat(vp)))?Math.round(parseFloat(vp)/parseFloat(p[0])*10*100)/100:null;
      items.push({nota:np,pes:parseFloat(p[1]),cat:p.length===4?String(p[3]):''});
    }
    if(hn==='Mitjana')mCol=i+1;
    if(hn==='Nota')notaCol=i+1;
  });

  var mitj = cats.length ? _mitjanaPerCats_(items, cats) : _mitjanaPlana_(items);
  return { mitj: mitj, mCol: mCol, notaCol: notaCol };
}

// La de tota la vida: mitjana ponderada pel pes de cada activitat.
function _mitjanaPlana_(items) {
  var sumV=0,sumP=0;
  items.forEach(function(it){if(it.nota!==null){sumV+=it.nota*it.pes;sumP+=it.pes;}});
  return sumP>0?Math.round(sumV/sumP*100)/100:'';
}

/* La de les categories. Les activitats sense categoria (n'hi pot haver de
   velles, o una columna afegida a mà des del full) no es perden: van totes
   juntes a un calaix que s'emporta el % que quedava lliure. Si no en queda
   gens, la pantalla ja avisa la mestra que aquella activitat no compta. */
function _mitjanaPerCats_(items, cats) {
  var pesDe = {}, sumaCats = 0;
  cats.forEach(function (c) { pesDe[c.id] = c.pes; sumaCats += c.pes; });
  pesDe[''] = Math.max(0, 100 - sumaCats);

  var acum = {};   // catId → { v, p }
  items.forEach(function (it) {
    if (it.nota === null) return;
    var k = pesDe[it.cat] === undefined ? '' : it.cat;
    if (!acum[k]) acum[k] = { v: 0, p: 0 };
    var pes = it.pes > 0 ? it.pes : 1;
    acum[k].v += it.nota * pes; acum[k].p += pes;
  });

  var sumV = 0, sumP = 0;
  Object.keys(acum).forEach(function (k) {
    if (acum[k].p <= 0) return;
    var pesCat = pesDe[k] || 0;
    if (pesCat <= 0) return;
    sumV += (acum[k].v / acum[k].p) * pesCat;
    sumP += pesCat;
  });
  return sumP > 0 ? Math.round(sumV / sumP * 100) / 100 : '';
}

function _escriuMitjana_(sh, rowP, calc) {
  var mitj = calc.mitj, mCol = calc.mCol, notaCol = calc.notaCol;
  if(mCol!==-1){
    try{sh.getRange(rowP,mCol,2,1).merge();}catch(e){}
    var cm=sh.getRange(rowP,mCol);
    cm.setValue(mitj===''?'':mitj).setNumberFormat('0.00').setFontWeight('bold').setFontSize(11)
      .setHorizontalAlignment('center').setVerticalAlignment('middle').setFontFamily('Nunito');
    if(mitj===''){cm.setBackground('#F5F5F5').setFontColor('#BBBBBB');}
    else{colorMitjana(cm,mitj);}
  }
  if(notaCol!==-1){
    var ar=mitj!==''?Math.floor(parseFloat(mitj)+0.5):'';
    try{sh.getRange(rowP,notaCol,2,1).merge();}catch(e){}
    var cn=sh.getRange(rowP,notaCol);
    cn.setValue(ar===''?'':ar).setFontWeight('bold').setFontSize(13)
      .setHorizontalAlignment('center').setVerticalAlignment('middle').setFontFamily('Nunito');
    if(ar===''){cn.setBackground('#F5F5F5').setFontColor('#BBBBBB');}
    else{colorNotaArrod(cn,ar);}
  }
}

/* ⚠ EL FULL TÉ MILERS DE FILES BUIDES I ES TRACTAVEN COM A ALUMNES.

   En Pol, 26/9/2026: «generava un ítem nou i tardava molt a fer-ho». Al seu
   full de Tallers hi ha 2.005 files (mil parells buits que va deixar-hi una
   inicialització d'abans). Crear una columna recalculava la mitjana de MIL
   alumnes que no existeixen, i cada recàlcul són dues lectures del full: més
   de dos mil viatges a Google per a 22 alumnes de debò. Per això passava dels
   45 segons i el navegador es cansava.

   Aquí es mira quina és l'última fila amb NOM i s'acaba. Una sola lectura de
   la columna A, i prou. */
function _ultimaFilaAmbNom_(sh) {
  var lr = sh.getLastRow();
  if (lr < DATA_ROW) return DATA_ROW - 1;
  var noms = sh.getRange(DATA_ROW, 1, lr - DATA_ROW + 1, 1).getValues();
  for (var i = noms.length - 1; i >= 0; i--) {
    if ((noms[i][0] || '').toString().trim()) return DATA_ROW + i;
  }
  return DATA_ROW - 1;
}

function refreshMitjanaColumn(sh, nomesAssegura, hdrsJaLlegides) {
  /* `nomesAssegura`: només mira que hi siguin les columnes Mitjana i Nota, sense
     recalcular res. És el que cal en AFEGIR una columna nova: està buida i no
     canvia cap mitjana, i recalcular-les totes era la meitat del temps de
     crear-la: 8 s al full d'en Pol, 26/9/2026). */
  if (!nomesAssegura) {
    /* Les mitjanes, amb UNA lectura de tot el bloc i els càlculs a la memòria:
       abans eren dues lectures per alumne (i per cada fila buida del full). */
    var ultima = _ultimaFilaAmbNom_(sh);
    var lcAra = sh.getLastColumn();
    if (ultima >= DATA_ROW && lcAra >= 2) {
      var hdr = sh.getRange(1, 1, 1, lcAra).getValues()[0];
      var meta = sh.getRange(1, 1, 1, lcAra).getNotes()[0];
      var dades = sh.getRange(1, 1, ultima + 1, lcAra).getValues();
      for (var r = DATA_ROW; r <= ultima; r += 2) {
        if (!(dades[r - 1][0] || '').toString().trim()) continue;
        _escriuMitjana_(sh, r, _mitjanaFila_(hdr, meta, dades[r - 1], dades[r] || []));
      }
    }
  }
  // Assegura que existeixen les columnes Mitjana i Nota
  var lc = hdrsJaLlegides ? hdrsJaLlegides.length : sh.getLastColumn();
  var hdrs = hdrsJaLlegides || sh.getRange(1,1,1,lc).getValues()[0];
  var hasMitj=false,hasNota=false;
  hdrs.forEach(function(h){var hn=(h||'').toString().trim();if(hn==='Mitjana')hasMitj=true;if(hn==='Nota')hasNota=true;});
  if(!hasMitj){
    var ins=lc+1;
    for(var i=0;i<hdrs.length;i++)if((hdrs[i]||'').toString().trim()===COL_OBS){ins=i+1;break;}
    if(ins<=sh.getLastColumn())sh.insertColumnsBefore(ins,1);
    sh.getRange(1,ins).setValue('Mitjana').setFontWeight('bold').setHorizontalAlignment('center').setBackground('#FBEAED').setFontColor('#7A1E2E').setFontFamily('Nunito');
    sh.getRange(2,ins).setValue('ponderada').setFontColor('#A63050').setFontSize(9).setHorizontalAlignment('center').setBackground('#F5D0D6').setFontFamily('Nunito');
    sh.getRange(3,ins).setValue('/10').setFontColor('#A63050').setFontSize(9).setHorizontalAlignment('center').setBackground('#F5D0D6').setFontFamily('Nunito');
    sh.autoResizeColumn(ins); if(sh.getColumnWidth(ins)<75)sh.setColumnWidth(ins,75);
  }
  if(!hasNota){
    lc=sh.getLastColumn(); hdrs=sh.getRange(1,1,1,lc).getValues()[0];
    var ins2=lc+1;
    for(var j=0;j<hdrs.length;j++)if((hdrs[j]||'').toString().trim()===COL_OBS){ins2=j+1;break;}
    if(ins2<=sh.getLastColumn())sh.insertColumnsBefore(ins2,1);
    sh.getRange(1,ins2).setValue('Nota').setFontWeight('bold').setHorizontalAlignment('center').setBackground('#FBEAED').setFontColor('#7A1E2E').setFontFamily('Nunito');
    sh.getRange(2,ins2).setValue('arrod.').setFontColor('#A63050').setFontSize(9).setHorizontalAlignment('center').setBackground('#F5D0D6').setFontFamily('Nunito');
    sh.getRange(3,ins2).setValue('').setBackground('#F5D0D6').setFontFamily('Nunito');
    sh.autoResizeColumn(ins2); if(sh.getColumnWidth(ins2)<60)sh.setColumnWidth(ins2,60);
  }
}

/* ============================================================
   COLORS
   ============================================================ */
function colorNota(cell,nota){
  if(nota===''||nota===null||nota===undefined){cell.setBackground(null).setFontColor('#CCCCCC');return;}
  var n=parseFloat(nota);
  if(n>=9)cell.setBackground('#C8E6C9').setFontColor('#1B5E20');
  else if(n>=7)cell.setBackground('#BBDEFB').setFontColor('#0D47A1');
  else if(n>=5)cell.setBackground('#FFF9C4').setFontColor('#F57F17');
  else cell.setBackground('#FFCDD2').setFontColor('#B71C1C');
}
function colorMitjana(cell,mitj){
  if(mitj===''||mitj===null||mitj===undefined){cell.setBackground(null).setFontColor('#CCCCCC');return;}
  var n=parseFloat(mitj);
  if(n>=9)cell.setBackground('#D1FAE5').setFontColor('#065F46');
  else if(n>=7)cell.setBackground('#DBEAFE').setFontColor('#1E40AF');
  else if(n>=5)cell.setBackground('#FEF3C7').setFontColor('#92400E');
  else cell.setBackground('#FEE2E2').setFontColor('#991B1B');
}
function colorNotaArrod(cell,nota){
  if(nota===''||nota===null||nota===undefined){cell.setBackground(null).setFontColor('#CCCCCC');return;}
  parseInt(nota)<5?cell.setBackground('#FFCDD2').setFontColor('#B71C1C'):cell.setBackground('#C8E6C9').setFontColor('#1B5E20');
}

/* ============================================================
   HELPERS
   ============================================================ */
/* Torna l'última fila amb nom d'alumne (la sap perquè ja ha llegit la columna),
   o `null` si no ha pogut mirar-ho: així qui la crida no ho ha de rellegir. */
function initAlumnesRows(sh, alumnes, tabName) {
  if(!alumnes||!alumnes.length)return null;
  /* La columna A, d'UNA lectura. Abans es preguntava fila per fila: amb 25
     alumnes, 25 viatges a Google cada cop que es creava una columna. */
  var lrAra = sh.getLastRow();
  var colA = lrAra >= 1 ? sh.getRange(1, 1, lrAra, 1).getValues() : [];
  var teNom = function (fila) {
    var v = colA[fila - 1] ? colA[fila - 1][0] : '';
    return !!(v !== null && v !== undefined && v.toString().trim());
  };
  alumnes.forEach(function(a,i){
    var rp=i*2+DATA_ROW,rn=rp+1;
    if(!teNom(rp)){
      sh.getRange(rp,1).setValue(a.nom).setVerticalAlignment('middle');
      sh.getRange(rn,1).setValue('').setBackground('#FFFFFF');
      try{sh.getRange(rp,1,2,1).merge();}catch(e){}
    }
  });
  if(!teNom(1)){
    var nom=tabName.replace(/^\d+T_/,'');
    try{sh.getRange(1,1,3,1).merge();}catch(e){}
    sh.getRange(1,1).setValue(nom).setFontWeight('bold').setFontSize(12)
      .setHorizontalAlignment('center').setVerticalAlignment('middle')
      .setBackground(GARNET_HEADER).setFontColor(GARNET_TEXT).setFontFamily('Nunito');
    sh.autoResizeColumn(1); if(sh.getColumnWidth(1)<140) sh.setColumnWidth(1,140);
  }
  /* Fins on arriben els alumnes: els que ja hi havia o els que s'acaben
     d'escriure, el que vagi més avall. */
  var ultimaExistent = DATA_ROW - 1;
  for (var f = colA.length; f >= DATA_ROW; f--) {
    if (teNom(f)) { ultimaExistent = f; break; }
  }
  return Math.max(ultimaExistent, DATA_ROW + (alumnes.length - 1) * 2);
}
function findObsColumn(sh){
  var lc=sh.getLastColumn();if(lc<1)return -1;
  var h=sh.getRange(1,1,1,lc).getValues()[0];
  for(var i=h.length-1;i>=0;i--)if((h[i]||'').toString().trim()===COL_OBS)return i+1;
  return -1;
}
function findOrCreateObsColumn(sh){
  var col=findObsColumn(sh);if(col!==-1)return col;
  var nc=sh.getLastColumn()+1;sh.getRange(1,nc).setValue(COL_OBS).setFontWeight('bold');return nc;
}
function ensureObsIsLastColumn(sh){
  var lc=sh.getLastColumn();if(lc<1)return;
  var h=sh.getRange(1,1,1,lc).getValues()[0];
  var oi=-1;for(var i=0;i<h.length;i++)if((h[i]||'').toString().trim()===COL_OBS){oi=i;break;}
  if(oi===-1||oi===lc-1)return;
  var oc=oi+1,lr=Math.max(sh.getLastRow(),1);
  var vals=sh.getRange(1,oc,lr,1).getValues();
  sh.deleteColumn(oc);
  var nl=sh.getLastColumn()+1;
  sh.getRange(1,nl,lr,1).setValues(vals);sh.getRange(1,nl).setFontWeight('bold');
}
function ensureAlumnesRows(ss, sh){
  var ash=ss.getSheetByName(TABS.alumnes);if(!ash)return;
  var la=ash.getLastRow();if(la<2)return;
  var alumnes=ash.getRange(2,1,la-1,1).getValues(),lr=sh.getLastRow();
  alumnes.forEach(function(row,idx){var rp=idx*2+DATA_ROW;if(rp>lr||!sh.getRange(rp,1).getValue())sh.getRange(rp,1).setValue(row[0]);});
}

/* ============================================================
   CREATORS
   ============================================================ */
function getOrCreateAlumnesSheet(ss){
  var s=ss.getSheetByName(TABS.alumnes);
  if(!s){s=ss.insertSheet(TABS.alumnes);_protegirFull(s);s.getRange(1,1,1,6).setValues([['Nom','Nom mare','Nom pare','Email mare','Email pare','Observació']]).setFontWeight('bold');}
  return s;
}
function getOrCreateMateriaSheet(ss, tabName){
  var s=ss.getSheetByName(tabName);
  if(!s){
    s=ss.insertSheet(tabName);
    _protegirFull(s);
    var nom=tabName.replace(/^\d+T_/,'');
    try{s.getRange(1,1,3,1).merge();}catch(e){}
    s.getRange(1,1).setValue(nom).setFontWeight('bold').setFontSize(12)
      .setHorizontalAlignment('center').setVerticalAlignment('middle')
      .setBackground(GARNET_HEADER).setFontColor(GARNET_TEXT).setFontFamily('Nunito');
    s.autoResizeColumn(1); if(s.getColumnWidth(1)<140) s.setColumnWidth(1,140);
    s.getRange(1,2).setValue(COL_OBS).setFontWeight('bold')
      .setBackground(GARNET_HEADER).setFontColor(GARNET_TEXT).setFontFamily('Nunito');
    applyFormatToNotesSheet(s); // el format complet només cal en CREAR el full (és estable)
  } else { ensureObsIsLastColumn(s); }
  return s;
}
function getOrCreateRegistreSheet(ss, alumnes, grup){
  var nom=_nomFullRegistre(grup);
  var s=ss.getSheetByName(nom);
  if(!s){
    s=ss.insertSheet(nom);_protegirFull(s);s.getRange(1,1).setValue('Alumne').setFontWeight('bold');
    if(alumnes&&alumnes.length)s.getRange(2,1,alumnes.length,1).setValues(alumnes.map(function(a){return [a.nom];}));
  } else if (alumnes && alumnes.length) {
    /* ⚠ AIXÒ REESCRIVIA ELS NOMS I DEIXAVA LES CREUS ON ERES (QA del 27/9/2026).
       El comentari d'abans deia que les creus es desen «per número de fila»:
       ja no és cert des del 8/9/2026, es desen pel NOM. Però aquí es
       reescrivia la columna A amb l'ordre que enviava el navegador sense moure
       les creus, i el full «Grups» de l'escola es reordena sol cada quart
       d'hora. Resultat: crear un ítem de registre podia deixar totes les creus
       a l'alumne del costat. És el mateix bug que ja es va arreglar a
       `syncAlumnesARegistre`, que sí que fa viatjar cada fila amb el seu nom.

       Ara, si el full ja té noms, NO se'n toca cap: només s'hi afegeixen al
       final els alumnes que encara no hi siguin. Posar la llista al dia (i
       moure les dades amb cada nen) és feina de `syncAlumnesARegistre`. */
    var lrAra = s.getLastRow();
    var nomsAra = lrAra >= 2 ? s.getRange(2, 1, lrAra - 1, 1).getValues().map(function (x) { return _normNomComp_(x[0]); }) : [];
    var teNoms = nomsAra.some(function (n) { return !!n; });
    if (!teNoms) {
      s.getRange(2, 1, alumnes.length, 1).setValues(alumnes.map(function (a) { return [a.nom]; }));
    } else {
      var falten = alumnes.filter(function (a) { return nomsAra.indexOf(_normNomComp_(a.nom)) === -1; });
      if (falten.length) {
        s.getRange(lrAra + 1, 1, falten.length, 1).setValues(falten.map(function (a) { return [a.nom]; }));
      }
    }
  }
  return s;
}

/* === FORMAT UNIFICAT DE LES GRAELLES DE NOTES ===
   Aplica color granat clar a capçaleres, Nunito a tot,
   centrat horitzontal + vertical a totes les cel·les,
   columnes especials (Alumne, Mitjana, Nota, Observacions) en granat */

// Paleta granat (idèntica a l'app)
var GARNET_HEADER   = '#FBEAED'; // Capçalera fila 1 (color principal)
var GARNET_SUBHEAD  = '#F5D0D6'; // Capçaleres files 2-3 (pes/punts) o secundàries
var GARNET_TEXT     = '#7A1E2E'; // Text granat fosc
var GARNET_TEXT_MID = '#A63050'; // Text granat mig (pes, /punts)
var READONLY_BG     = '#F7F7F7'; // Fons cel·les de només lectura (mitjana, nota)

/* Aplica format complet al full: Nunito + centrat H/V a totes les cel·les +
   colors granat a capçaleres i a columnes especials. */
function applyFormatToNotesSheet(sh) {
  var lc = sh.getLastColumn();
  /* Fins on hi ha alumnes de debò: pintar dues mil files buides costa el
     mateix que pintar-ne vint-i-dues de plenes, i no es veu (26/9/2026). */
  var lr = Math.min(sh.getLastRow(), _ultimaFilaAmbNom_(sh) + 1);
  if (lc < 1 || lr < 1) return;

  // 1) Tot el full: Nunito + centrat horitzontal i vertical
  sh.getRange(1, 1, lr, lc)
    .setFontFamily('Nunito')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');

  // 2) Capçaleres (fila 1) en granat clar + text granat fosc + negreta
  sh.getRange(1, 1, 1, lc)
    .setBackground(GARNET_HEADER)
    .setFontColor(GARNET_TEXT)
    .setFontWeight('bold');

  // 3) Files 2 i 3 (pes / /punts) si existeixen: granat secundari + text granat mig
  if (lr >= 2) sh.getRange(2, 1, 1, lc).setBackground(GARNET_SUBHEAD).setFontColor(GARNET_TEXT_MID).setFontSize(9);
  if (lr >= 3) sh.getRange(3, 1, 1, lc).setBackground(GARNET_SUBHEAD).setFontColor(GARNET_TEXT_MID).setFontSize(9);

  // 4) Identifica i pinta columnes especials (Mitjana, Nota, Observacions)
  var hdrs = sh.getRange(1, 1, 1, lc).getValues()[0];
  for (var i = 0; i < hdrs.length; i++) {
    var h = (hdrs[i] || '').toString().trim();
    if (h === 'Mitjana' || h === 'Nota') {
      // Cel·les readonly: fons gris molt clar
      if (lr >= DATA_ROW) sh.getRange(DATA_ROW, i+1, lr-DATA_ROW+1, 1).setBackground(READONLY_BG);
    }
    if (h === 'Observacions') {
      // Observacions: alineació a l'esquerra i wrap (text llarg)
      if (lr >= DATA_ROW) sh.getRange(DATA_ROW, i+1, lr-DATA_ROW+1, 1)
        .setHorizontalAlignment('left')
        .setWrap(true);
    }
  }

  // 5) Columna A (Noms d'alumnes): negreta, alineació esquerra, fons blanc
  if (lr >= DATA_ROW) sh.getRange(DATA_ROW, 1, lr-DATA_ROW+1, 1)
    .setFontWeight('bold')
    .setHorizontalAlignment('left')
    .setBackground('#FFFFFF');

  // 6) Congela les 3 primeres files i la primera columna per facilitar l'scroll
  if (sh.getFrozenRows() < 3) sh.setFrozenRows(3);
  if (sh.getFrozenColumns() < 1) sh.setFrozenColumns(1);
}

/* Mantenim els antics noms per retrocompatibilitat (ara apliquen el format complet) */
function centerAllCells(sh) { applyFormatToNotesSheet(sh); }
function applyNunito(sh)    { applyFormatToNotesSheet(sh); }

/* ============================================================
   ACTITUD — escriu la mitjana a la columna "Actitud" (pes 2)
   entre Carpeta Viatgera i Mitjana
   ============================================================ */
/* Aquesta pestanya ja té la llista d'alumnes escrita? Serveix per decidir si
   un nom que no es troba és un error (i llavors no s'escriu res) o si
   simplement la pestanya és nova i encara no hi ha ningú. */
function _teLlistaDeNoms_(sh) {
  var lr = sh.getLastRow();
  if (lr < DATA_ROW) return false;
  var noms = sh.getRange(DATA_ROW, 1, lr - DATA_ROW + 1, 1).getValues();
  for (var i = 0; i < noms.length; i++) {
    if ((noms[i][0] || '').toString().trim()) return true;
  }
  return false;
}

function updateActitud(ss, materia, trimestre, studentId, mitja, nomAlumne, grup) {
  var nomBase = _materiaNomBase(materia);
  if (!nomBase) return { ok:false, error:'Materia desconeguda' };
  var sh = ss.getSheetByName(_notesTabName(trimestre, nomBase, grup))
        || ss.getSheetByName(trimestre+'T_'+nomBase);
  if (!sh) return { ok:true }; // pestanya no creada encara, OK

  var lc   = sh.getLastColumn();
  if (lc < 2) return { ok:true };
  var hdrs  = sh.getRange(1,1,1,lc).getValues()[0];
  var metas = sh.getRange(1,1,1,lc).getNotes()[0];

  // Busca o crea la columna Actitud (nota meta: '10|2|actitud_ref')
  var ACTITUD_NOTE = ACTITUD_NOTE_BASE;
  var col = -1;
  metas.forEach(function(m,i){ if(_esColActitud_(m)) col=i+1; });

  if (col===-1) {
    // Crea la columna just abans de Mitjana
    var mCol = -1;
    hdrs.forEach(function(h,i){ if((h||'').toString().trim()==='Mitjana') mCol=i+1; });
    if (mCol===-1) mCol = lc+1; // al final si no hi ha Mitjana
    sh.insertColumnsBefore(mCol, 1);
    col = mCol;
    var c1 = sh.getRange(1, col);
    c1.setValue('Actitud').setFontWeight('bold').setHorizontalAlignment('center').setBackground('#FBEAED').setFontColor('#7A1E2E').setFontFamily('Nunito');
    c1.setNote(ACTITUD_NOTE);
    sh.getRange(2,col).setValue('Pes: 2').setFontColor('#A63050').setFontSize(9).setHorizontalAlignment('center').setBackground('#F5D0D6').setFontFamily('Nunito');
    sh.getRange(3,col).setValue('/10').setFontColor('#A63050').setFontSize(9).setHorizontalAlignment('center').setBackground('#F5D0D6').setFontFamily('Nunito');
    sh.autoResizeColumn(col);
    if (sh.getColumnWidth(col) < 80) sh.setColumnWidth(col, 80);
  }

  /* ⚠ L'ACTITUD ANAVA A LA FILA QUE TOQUÉS.

     Trobat a la segona auditoria (8/9/2026). Això calculava la fila amb la
     POSICIÓ de l'alumne, i el full «Grups» de l'escola es reordena sol cada
     quart d'hora: el 9 d'una alumna passava a ser el d'una altra, a la
     pantalla i al full. Era l'últim membre de la família que es va arreglar a
     les creus del registre, a les notes i a les observacions. */
  var rowP = _trobaFilaAlumne(sh, nomAlumne);
  if (rowP === -1) {
    if (nomAlumne && _teLlistaDeNoms_(sh)) {
      return { ok:false, _noTrobat:true,
               error:'No he trobat "' + nomAlumne + '" a la pestanya de notes. No s\'ha desat l\'actitud.' };
    }
    rowP = _filaVellaDeSid_(studentId);        // pestanya nova, o app vella
  }
  /* Sense fila no s'escriu: una actitud a la fila d'un altre nen li canvia
     la nota, i ningú no se n'assabenta. */
  if (rowP === -1) {
    return { ok:false, _noTrobat:true,
             error:'No he pogut saber a quina fila va aquesta actitud. No s\'ha desat res.' };
  }
  var rowN = rowP+1;
  var mitjaVal = (mitja===null||mitja===undefined||mitja==='') ? '' : parseFloat(mitja);

  // Fila de punts: buit (la mitjana és /10 directament)
  sh.getRange(rowP, col).setValue('').setFontColor('#AAAAAA').setBackground(null).setHorizontalAlignment('center').setFontFamily('Nunito');
  // Fila nota: la mitjana en color
  var cellN = sh.getRange(rowN, col);
  cellN.setValue(mitjaVal==='' ? '' : mitjaVal).setNumberFormat('0.00')
    .setFontWeight('bold').setFontSize(10).setHorizontalAlignment('center').setFontFamily('Nunito');
  if (mitjaVal !== '') colorNota(cellN, mitjaVal);

  recalcMitjana(sh, rowP);
  return { ok:true };
}

/* Versió batch: actualitza l'actitud de TOTS els alumnes en una sola passada.
   Molt més ràpid que cridar updateActitud N vegades. */
/* ⚠ L'ACTITUD NO ARRIBAVA MAI AL FULL (auditoria 6/9/2026).

   Aquí es buscava la pestanya com `1T_Matematiques__2nc`, i la pestanya de
   debò es diu `1T_Matematiques__2nc_2n C` —el nom el fa `_notesTabName`, que
   hi posa el grup al final. Com que no la trobava, feia `return {ok:true}` i
   callava. Resultat: l'app deia que l'alumne tenia un 6 (prova 10, actitud 4,
   pes 2) i el full de càlcul deia 10, perquè la columna «Actitud» no s'hi
   creava mai. Qui informés des del full posava una nota que no era la seva.

   Ara es busca amb el nom bo i, si no hi és, amb el vell: hi ha mestres que
   encara tenen pestanyes d'abans que el nom portés el grup. */
function updateActitudBatch(ss, materia, trimestre, mitjanes, grup, noms) {
  var nomBase = _materiaNomBase(materia);
  if (!nomBase) return { ok:false, error:'Materia desconeguda' };
  var sh = ss.getSheetByName(_notesTabName(trimestre, nomBase, grup));
  if (!sh) sh = ss.getSheetByName(trimestre+'T_'+nomBase);   // pestanyes d'abans
  if (!sh) return { ok:true, _sensePestanya:true };

  var lc = sh.getLastColumn();
  if (lc < 2) return { ok:true };
  var hdrs  = sh.getRange(1,1,1,lc).getValues()[0];
  var metas = sh.getRange(1,1,1,lc).getNotes()[0];

  var ACTITUD_NOTE = ACTITUD_NOTE_BASE;
  var col = -1;
  metas.forEach(function(m,i){ if(_esColActitud_(m)) col=i+1; });

  /* Un valor buit vol dir «a aquest nen se li ha tret l'actitud» (veure més
     avall). Si tots venen buits i la columna encara no existeix, no cal
     fer-la només per deixar-la en blanc. */
  var _algunValor = Object.keys(mitjanes || {}).some(function (k) {
    return mitjanes[k] !== '' && mitjanes[k] !== null && mitjanes[k] !== undefined && !isNaN(parseFloat(mitjanes[k]));
  });
  if (col===-1 && !_algunValor) return { ok:true };
  if (col===-1) {
    var mCol = -1;
    hdrs.forEach(function(h,i){ if((h||'').toString().trim()==='Mitjana') mCol=i+1; });
    if (mCol===-1) mCol = lc+1;
    sh.insertColumnsBefore(mCol, 1);
    col = mCol;
    var c1 = sh.getRange(1, col);
    c1.setValue('Actitud').setFontWeight('bold').setHorizontalAlignment('center').setBackground('#FBEAED').setFontColor('#7A1E2E').setFontFamily('Nunito');
    c1.setNote(ACTITUD_NOTE);
    sh.getRange(2,col).setValue('Pes: 2').setFontColor('#A63050').setFontSize(9).setHorizontalAlignment('center').setBackground('#F5D0D6').setFontFamily('Nunito');
    sh.getRange(3,col).setValue('/10').setFontColor('#A63050').setFontSize(9).setHorizontalAlignment('center').setBackground('#F5D0D6').setFontFamily('Nunito');
    sh.autoResizeColumn(col);
    if (sh.getColumnWidth(col) < 80) sh.setColumnWidth(col, 80);
  }

  // La capçalera d'aquest full és la mateixa per a tots els alumnes: es
  // llegeix UN cop i es passa a recalcMitjana. Abans la rellegia sencera a
  // cada alumne: amb 25 alumnes eren 75 lectures per a res.
  var lcAra = sh.getLastColumn();
  var cap = { lc: lcAra,
              hdr:  lcAra>=2 ? sh.getRange(1,1,1,lcAra).getValues()[0] : [],
              meta: lcAra>=2 ? sh.getRange(1,1,1,lcAra).getNotes()[0]  : [] };

  /* ⚠ Igual que a `updateActitud`: la fila la mana el NOM, no la posició.
     `noms` és { "<sid>": "Estel Puig Serra", … } i l'envia el navegador.
     Amb una app antiga que encara no l'enviï, es fa com abans. */
  noms = noms || {};
  var teLlista = _teLlistaDeNoms_(sh);
  var saltats = [];

  // Escriu totes les mitjanes
  Object.keys(mitjanes).forEach(function(sid) {
    /* ⚠ TREURE L'ACTITUD D'UN NEN (auditoria del 14/11/2026). Fins ara només
       arribaven els nens que en tenen, i a qui se li buidava es quedava al
       full amb la d'abans: la nota final del full no era la de la pantalla.
       Ara un valor buit vol dir «treu-la»: es buida la casella i es torna a
       calcular la mitjana. Si aquell nen no té fila, no cal dir res. */
    var _buit = mitjanes[sid] === '' || mitjanes[sid] === null || mitjanes[sid] === undefined ||
                isNaN(parseFloat(mitjanes[sid]));
    var rowP = _trobaFilaAlumne(sh, noms[sid]);
    if (rowP === -1) {
      if (_buit) return;
      if (noms[sid] && teLlista) { saltats.push(noms[sid]); return; }
      rowP = _filaVellaDeSid_(sid);
      /* Sense fila, aquest alumne se salta: val més que falti la seva
         actitud que no pas posar-la a l'expedient d'un altre. */
      if (rowP === -1) { saltats.push(noms[sid] || sid); return; }
    }
    var rowN = rowP+1;
    if (_buit) {
      var _hiHavia = sh.getRange(rowN, col).getValue();
      if (_hiHavia === '' || _hiHavia === null) return;      // ja era buida: res a fer
      sh.getRange(rowN, col).setValue('').setBackground(null);
      recalcMitjana(sh, rowP, cap);
      return;
    }
    var mitjaVal = parseFloat(mitjanes[sid]);
    sh.getRange(rowP, col).setValue('').setHorizontalAlignment('center').setFontFamily('Nunito');
    var cellN = sh.getRange(rowN, col);
    cellN.setValue(mitjaVal).setNumberFormat('0.00')
      .setFontWeight('bold').setFontSize(10).setHorizontalAlignment('center').setFontFamily('Nunito');
    colorNota(cellN, mitjaVal);
    recalcMitjana(sh, rowP, cap);
  });

  /* Si algun nom no era al full, no s ha escrit res d aquell alumne i es diu:
     val mes que la mestra ho sapiga que no pas posar-li l actitud a un altre. */
  if (saltats.length) {
    return { ok:true, _saltats:saltats,
             avis:'No he trobat aquests alumnes a la pestanya de notes i no els he posat l actitud: ' +
                  saltats.join(', ') + '. Mira que la llista estigui al dia.' };
  }
  return { ok:true };
}

/* ============================================================
   ASSOLIMENTS — full per trimestre amb seccions per assignatura
   data: { materia: { objectius:[{id,nom,text}], alumnes:[{id,nom,vals:{objId:val}}] } }
   val: 'mba' / 'ass' / 'aaj' / 'nass' / null (sense avaluar)

   ⚠ Des del 12/11/2026 els assoliments van amb els QUATRE NIVELLS del
   butlletí, els mateixos del generador de comentaris. Abans eren tres
   (true='✓', 'partial'='~', false='✗') i als navegadors i als fulls de les
   mestres encara n'hi ha: `_assimNivellFull` els tradueix en llegir. Un ✓
   d'abans és un AS, un ~ és un AAJ i un ✗ és un NA.
   ============================================================ */
/* El nivell d'un valor desat, siguin dels nous o dels vells (veure el
   comentari de dalt). Torna null si no està avaluat. */
function _assimNivellFull(v) {
  if (v === true)      return 'ass';
  if (v === false)     return 'nass';
  if (v === 'partial') return 'aaj';
  if (v === 'mba' || v === 'ass' || v === 'aaj' || v === 'nass') return v;
  return null;
}

/* El percentatge d'assoliment, amb els quatre nivells pesats. En Pol,
   12/11/2026: «MBA és 100%, AS és 75%, AAJ és 50% i NA és 0%». Ha de donar
   EXACTAMENT el mateix que `_assimPes` de js/app.js: si no, el full i
   l'app dirien dos números diferents del mateix nen. */
function _assimPctFull(compte, total) {
  if (!total) return 0;
  var punts = compte.mba * 1 + compte.ass * 0.75 + compte.aaj * 0.5;
  return Math.round(punts / total * 100);
}

function syncAssoliments(ss, trimestre, data) {
  var tabName = trimestre + 'T_Assoliments';
  /* ⚠ S'ESBORRAVA LA PESTANYA ABANS DE MIRAR SI HI HAVIA RES A POSAR-HI.
     Amb `data` buida —o amb totes les assignatures sense objectius— la
     mestra es trobava la pestanya destruïda i refeta en blanc. El que hi
     ha de debò viu a `_AppData_Assim`, o sigui que no es perdia res, però
     veure-ho en blanc fa pensar que sí. Trobat al QA de l'11/9/2026. */
  var teFeina = false;
  Object.keys(data || {}).forEach(function (k) {
    var v = data[k];
    if (v && (Array.isArray(v) ? v.length : Object.keys(v).length)) teFeina = true;
  });
  if (!teFeina) {
    return { ok: true, buit: true,
             error: 'No hi ha cap objectiu d assoliment en aquest trimestre: no he tocat la pestanya.' };
  }
  var sh = ss.getSheetByName(tabName);
  if (sh) ss.deleteSheet(sh);
  sh = ss.insertSheet(tabName);
  _protegirFull(sh);

  // Colors
  var GARNET_H  = '#FBEAED', GARNET_M = '#F5D0D6';
  var GREEN_BG  = '#D1FAE5', GREEN_FC  = '#065F46';
  var BLUE_BG   = '#DBEAFE', BLUE_FC   = '#1E40AF';
  var YELLOW_BG = '#FEF3C7', YELLOW_FC = '#92400E';
  var RED_BG    = '#FEE2E2', RED_FC    = '#991B1B';
  var GREY_BG   = '#F3F4F6', GREY_FC   = '#9CA3AF';

  var row = 1;
  /* ⚠ EL FULL «1T_Assoliments» ES QUEDAVA SEMPRE BUIT.

     Trobat a la segona auditoria (8/9/2026). Aquí hi havia una llista escrita
     a mà de cinc assignatures i es feia `data[mat]`. Però el navegador ja no
     envia claus com «catala»: envia «catala__2nc», amb el grup a dins. O
     sigui que cap secció no coincidia mai i el full quedava sense cap fila
     —i, com que abans s'esborra i es torna a crear, cada sincronització
     destruïa el que hi hagués. El toast, mentrestant, deia «Assoliments
     sincronitzats al Sheets ✓».

     És el mateix error que el 6/9 es va arreglar a la banda del navegador
     («això mirava cinc assignatures que ja no existeixen») i que aquí es va
     quedar sense tocar. Ara es recorre el que ARRIBA, ordenat perquè el full
     surti sempre igual, i el nom es treu de la clau, amb el grup al costat. */
  var MATS_NOM   = {matematiques:'Matemàtiques',catala:'Català',medi:'Medi Natural',musica:'Música',angles:'Anglès'};
  var MATS_ORDER = Object.keys(data || {}).sort();

  MATS_ORDER.forEach(function(mat) {
    var matData = data[mat];
    if (!matData || !matData.objectius || !matData.objectius.length) return;
    // «catala__2nc» → nom «Català» i grup «2nc»
    var _p = String(mat).split('__');
    var _base = _p[0], _grupClau = _p[1] || '';
    var _titol = MATS_NOM[_base] || _materiaNomBase(_base);
    if (_grupClau) _titol += ' · ' + _grupClau.toUpperCase();
    var objs    = matData.objectius;
    var alumnes = matData.alumnes || [];
    var nCols   = objs.length + 2; // Col A=Alumne + objectius + %

    // Capçalera assignatura (fila fusionada)
    sh.getRange(row, 1, 1, nCols).merge()
      .setValue(_titol)
      .setFontWeight('bold').setFontSize(12).setFontFamily('Nunito')
      .setHorizontalAlignment('center').setBackground(GARNET_H).setFontColor('#7A1E2E');
    row++;

    // Capçalera objectius. Es munta la fila sencera i s'escriu d'un cop:
    // abans es pintava casella per casella i cada una era un viatge a Google.
    var capVals = ['Alumne'];
    /* El text de l'objectiu és a `text` (els de direcció no tenen `nom`):
       abans a la pestanya hi sortia «Obj.1, Obj.2…» i no es podia saber
       quin era quin. */
    objs.forEach(function(obj, i) { capVals.push(obj.nom || obj.text || ('Obj.'+(i+1))); });
    capVals.push('%');
    sh.getRange(row, 1, 1, nCols).setValues([capVals])
      .setFontWeight('bold').setBackground(GARNET_M).setFontColor('#7A1E2E').setFontFamily('Nunito');
    // Centrat i ajust de text només dels objectius i el %; la casella
    // "Alumne" es queda com estava (no se li tocava l'alineació).
    sh.getRange(row, 2, 1, nCols - 1).setHorizontalAlignment('center');
    sh.getRange(row, 2, 1, objs.length).setWrap(true);
    row++;

    // Files d'alumnes: es munta tota la graella en memòria (valors, fons,
    // color de lletra, negreta i alineació) i s'escriu amb una crida per
    // cosa, en lloc d'una per casella. Amb 25 alumnes i 8 objectius això
    // passava de ~250 viatges a Google a 6 per assignatura.
    if (alumnes.length) {
      // Valors i fons van a tot el bloc (la columna del nom també en tenia).
      // El color, la negreta i l'alineació NOMÉS a partir de la columna 2:
      // a la del nom no s'hi tocaven, i deixar-la igual evita canviar-ne
      // l'aspecte encara que hi poséssim el valor per defecte.
      var vals = [], fons = [], colors = [], pesos = [], alin = [];
      alumnes.forEach(function(al) {
        var fV = [al.nom], fF = ['#FFFFFF'], fC = [], fP = [], fA = [];
        var compte = { mba:0, ass:0, aaj:0, nass:0 };
        objs.forEach(function(obj) {
          var niv = _assimNivellFull(al.vals ? al.vals[obj.id] : null);
          if (niv === 'mba')       { fV.push('MBA'); fF.push(GREEN_BG);  fC.push(GREEN_FC);  fP.push('bold');   compte.mba++;  }
          else if (niv === 'ass')  { fV.push('AS');  fF.push(BLUE_BG);   fC.push(BLUE_FC);   fP.push('bold');   compte.ass++;  }
          else if (niv === 'aaj')  { fV.push('AAJ'); fF.push(YELLOW_BG); fC.push(YELLOW_FC); fP.push('bold');   compte.aaj++;  }
          else if (niv === 'nass') { fV.push('NA');  fF.push(RED_BG);    fC.push(RED_FC);    fP.push('bold');   compte.nass++; }
          else                     { fV.push('—');   fF.push(GREY_BG);   fC.push(GREY_FC);   fP.push('normal'); }
          fA.push('center');
        });
        // El % d'assoliment, amb els quatre nivells pesats, igual que a la pantalla.
        var pct = _assimPctFull(compte, objs.length);
        fV.push(pct + '%');
        fF.push(pct >= 80 ? GREEN_BG : pct >= 50 ? YELLOW_BG : RED_BG);
        fC.push(pct >= 80 ? GREEN_FC : pct >= 50 ? YELLOW_FC : RED_FC);
        fP.push('bold'); fA.push('center');
        vals.push(fV); fons.push(fF); colors.push(fC); pesos.push(fP); alin.push(fA);
      });
      sh.getRange(row, 1, alumnes.length, nCols)
        .setValues(vals).setBackgrounds(fons).setFontFamily('Nunito');
      sh.getRange(row, 2, alumnes.length, nCols - 1)
        .setFontColors(colors).setFontWeights(pesos).setHorizontalAlignments(alin);
      row += alumnes.length;
    }

    // Fila buida separadora
    row++;
  });

  // Auto-redimensiona
  if (sh.getLastColumn() > 0) sh.autoResizeColumns(1, sh.getLastColumn());
  return { ok: true };
}

/* ============================================================
   HELPERS GENERALS
   ============================================================ */

function getOrCreateDataSheet(ss, nom) {
  var sh = ss.getSheetByName(nom);
  if (!sh) {
    sh = ss.insertSheet(nom);
    _protegirFull(sh);
    sh.hideSheet(); // Invisible per l'usuari, és una pestanya de dades
  }
  return sh;
}

/* Una cel·la del Google Sheets admet 50.000 caràcters. Les eines que desen
   tota la seva informació en JOSN dins d'UNA cel·la (entrevistes, esmorzars,
   registres del claustre) hi poden arribar amb un curs sencer de dades. Fins
   ara no ho mirava ningú: s'hi escrivia i el full ho tallava o petava, i la
   propera lectura ja no es podia llegir. Ara s'atura ABANS d'escriure, amb
   marge, i no es toca el que ja hi ha. */
/* Quina versió del codi corre ARA MATEIX en aquesta biblioteca.

   És el número que surt a Configuració → «Servidor: vNNN» i el que contesta
   `?v=1`. Ve del servidor, no del navegador: és l'única manera de saber
   quina biblioteca hi ha enganxada de debò.

   ⚠ PUJA-LA CADA VEGADA QUE CANVIÏ LA BIBLIOTECA, encara que el canvi sigui
   petit. Es va quedar a la v320 des del 25/10/2026 mentre la biblioteca
   canviava uns quants cops, i el 7/11/2026 en Pol va enganxar-ne una de nova
   i va demanar de comprovar-ho: el número deia v320 abans i després, o sigui
   que no servia per a res, que és justament per al que és. Amb el número al
   dia, el «Servidor: vNNN» torna a ser un rebut.

   NO és el `BACKEND_MINIM` de `js/versio.js`: aquell és la biblioteca més
   vella amb què l'app encara funciona, i només es puja quan deixa de
   funcionar-hi. Aquest es puja sempre. */
var BACKEND_VERSIO = 'v404';

var MAX_CELA = 45000;

/* ── LLEGIR UN JSON DESAT SENSE PERDRE'L ─────────────────────────────────
   Aquestes eines fan: llegir el JSON → canviar-hi una cosa → tornar-lo a
   escriure SENCER. Si la lectura fallava, el codi feia
   `catch (e) { return {}; }` i seguia: la desada següent escrivia el buit
   a sobre i s'emportava tot un curs d'entrevistes sense dir ni piu.

   Aquest ajudant distingeix tres casos, i el tercer és el perillós:
     { hi:false }                  → no hi havia res (primer cop, normal)
     { hi:true, dades:… }          → llegit bé
     { hi:true, malament:true }    → hi ha alguna cosa i NO es pot llegir
   Amb _capMalament_ el tercer cas atura la desada en comptes d'esborrar. */
function _jsonDeCela_(ss, nom, clau) {
  var v = sheetGetJSON(ss, nom, clau);
  if (v === null || v === undefined || String(v).trim() === '') return { hi: false };
  try {
    var o = JSON.parse(v);
    if (o === null || typeof o !== 'object') return { hi: true, malament: true, mida: String(v).length };
    return { hi: true, dades: o };
  } catch (e) { return { hi: true, malament: true, mida: String(v).length }; }
}

/* Llegir un JSON que NO és la font de veritat de res (la llista de tasques,
   les categories del calendari, els events d'un any). Si està malmès, val
   més tornar el buit que ensorrar l'arrencada de l'app sencera: el que hi
   havia no s'esborra, perquè aquí només es llegeix.
   ⚠ No s'ha de fer servir per a res que després es desi a sobre: per a això
   hi ha `_jsonDeCela_` + `_capMalament_`, que aturen la desada. */
function _jsonSegur_(text, siFalla) {
  if (text === null || text === undefined || String(text).trim() === '') return siFalla;
  try { return JSON.parse(text); } catch (e) { return siFalla; }
}

function _capMalament_(r, que) {
  if (r && r.malament) {
    throw new Error('Les dades de ' + que + ' que hi ha desades no es poden llegir (' +
      r.mida + ' caràcters). NO s\'ha desat res, per no esborrar-les. ' +
      'Avisa en Pol abans de tornar-ho a provar.');
  }
  return r;
}

function sheetSetJSON(ss, nom, clau, valor) {
  var txt = String(valor == null ? '' : valor);
  if (txt.length > MAX_CELA) {
    /* El número del límit surt de MAX_CELA: abans hi deia «50 mil» a pèl i el
       límit era 45.000, o sigui que el missatge es contradeia ell mateix
       (auditoria 6/9/2026). */
    throw new Error('Ja no hi cap més informació a "' + clau + '": són ' +
      Math.round(txt.length / 1000) + ' mil caràcters i el màxim són ' +
      Math.round(MAX_CELA / 1000) + ' mil. ' +
      'NO s\'ha desat res, per no fer malbé el que ja hi havia. Avisa en Pol.');
  }
  var sh = getOrCreateDataSheet(ss, nom);
  // Cerca la clau a la columna A
  var lr = sh.getLastRow();
  if (lr > 0) {
    var keys = sh.getRange(1, 1, lr, 1).getValues();
    for (var i = 0; i < keys.length; i++) {
      if (keys[i][0] === clau) {
        sh.getRange(i+1, 2).setValue(valor);
        return;
      }
    }
  }
  sh.appendRow([clau, valor]);
}

function sheetGetJSON(ss, nom, clau) {
  var sh = ss.getSheetByName(nom);
  if (!sh) return null;
  var lr = sh.getLastRow();
  if (lr === 0) return null;
  var data = sh.getRange(1, 1, lr, 2).getValues();
  for (var i = 0; i < data.length; i++) {
    if (data[i][0] === clau) return data[i][1];
  }
  return null;
}

function sheetGetAll(ss, nom) {
  var sh = ss.getSheetByName(nom);
  if (!sh || sh.getLastRow() === 0) return {};
  var data = sh.getRange(1, 1, sh.getLastRow(), 2).getValues();
  var result = {};
  data.forEach(function(r) { if (r[0]) result[r[0]] = r[1]; });
  return result;
}

/* ============================================================
   PLANNING
   ============================================================ */

/* ============================================================
   EL PLANNING AMB DUES PANTALLES OBERTES
   ------------------------------------------------------------
   Trobat a l'auditoria del 6/9/2026, i eren dos problemes de la mateixa
   arrel: aquí s'escrivia la setmana SENCERA amb el que tingués el navegador
   que desava.

     · L'ordinador de casa desa i s'emporta per davant les cel·les que la
       mestra havia escrit a l'escola (33 de 35 perdudes en una prova).
     · I al revés: una cel·la esborrada en un dispositiu tornava a
       aparèixer quan l'altre, que encara la tenia, desava qualsevol cosa.

   Ara es fusiona cel·la per cel·la, i per saber QUI mana no cal cap
   rellotge compartit: n'hi ha prou de saber què havia vist cada navegador.
   Cadascun envia el `base` —el moment en què va llegir aquesta setmana per
   última vegada— i aquí:

     · el que arriba, s'escriu (és el més nou que té qui desa);
     · el que hi havia i NO arriba: si va canviar DESPRÉS del seu `base`,
       vol dir que qui desa ni tan sols ho ha vist, i es queda; si va
       canviar abans, vol dir que ho tenia i l'ha tret: s'esborra de debò.

   Les marques de temps viuen dins del mateix valor, a `__ts`, perquè no
   calgui cap pestanya nova al full de ningú. */
function savePlanning(ss, weekId, data, base, parcial, esborra) {
  if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { data = {}; } }
  data = data || {};

  /* ⚠ SI EL QUE HI HA DESAT NO ES POT LLEGIR, NO S'HI ESCRIU A SOBRE.
     Abans aquí hi havia un `catch` que deixava `vell = {}`: amb la setmana
     il·legible (una cel·la tallada pel límit, un caràcter estrany, una
     escriptura a mitges), tot el que no vingués en aquest paquet es donava per
     esborrat i la setmana quedava reduïda al que el navegador acabava
     d'enviar. El projecte ja tenia `_capMalament_` fet per a això: peta, no
     desa res, i el navegador s'ho apunta a la cua i ho torna a provar
     (QA del 27/9/2026). */
  var _r = _capMalament_(_jsonDeCela_(ss, '_AppData_Planning', weekId), 'el planning d\'aquesta setmana');
  var vell = (_r && _r.dades) ? _r.dades : {};

  var ts = vell.__ts || {};
  delete vell.__ts;

  var ara = Date.now();
  var nBase = Number(base || 0);
  var nou = {};

  /* ⚠ NOMÉS EL QUE HA CANVIAT (auditoria del 14/11/2026).
     Fins ara el navegador enviava la setmana sencera i aquí es donava per
     bona cada casella que arribava: una casella VELLA d'un aparell que feia
     dies que no es posava al dia trepitjava la que s'havia canviat des de
     l'altre, i una d'esborrada tornava. Amb `parcial`, el navegador envia
     només el que ell ha tocat (`data`) i el que ha esborrat (`esborra`), i
     la resta de la setmana no es toca. Un navegador d'abans no ho envia i es
     fa com sempre. */
  if (parcial) {
    Object.keys(vell).forEach(function (k) { nou[k] = vell[k]; });
    Object.keys(data).forEach(function (k) {
      if (k === '__ts') return;
      nou[k] = data[k];
      ts[k] = ara;
    });
    (Array.isArray(esborra) ? esborra : []).forEach(function (k) {
      delete nou[k];
      delete ts[k];
    });
    nou.__ts = ts;
    sheetSetJSON(ss, '_AppData_Planning', weekId, JSON.stringify(nou));
    return { ok: true, ts: ara };
  }

  Object.keys(data).forEach(function (k) {
    if (k === '__ts') return;
    nou[k] = data[k];
    ts[k] = ara;
  });

  Object.keys(vell).forEach(function (k) {
    if (Object.prototype.hasOwnProperty.call(nou, k)) return;
    var quan = Number(ts[k] || 0);
    if (nBase && quan > nBase) { nou[k] = vell[k]; }   // no ho ha arribat a veure: no és seu per esborrar
    else { delete ts[k]; }                             // ho tenia i l'ha tret: esborrat de debò
  });

  nou.__ts = ts;
  sheetSetJSON(ss, '_AppData_Planning', weekId, JSON.stringify(nou));
  return { ok: true, ts: ara };
}

function loadPlanning(ss, weekId) {
  /* Llegir una setmana il·legible i tornar-la BUIDA feia que la pantalla es
     veiés buida i que el primer desat consolidés la pèrdua. Val més dir que no
     es pot llegir (QA del 27/9/2026). */
  var _rp = _capMalament_(_jsonDeCela_(ss, '_AppData_Planning', weekId), 'el planning d\'aquesta setmana');
  var d = (_rp && _rp.dades) ? _rp.dades : {};
  delete d.__ts;                     // les marques de temps no són dades de la mestra
  /* `base` = el moment en què aquest navegador ha vist la setmana. El torna
     a enviar en desar, i així se sap què havia vist i què no. */
  return { ok: true, data: d, base: Date.now() };
}

/* ============================================================
   TASQUES
   ============================================================ */

function saveTasques(ss, data, base) {
  if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { data = []; } }
  /* Es fusiona per `id` (veure `_fusionaPerId_`): amb dues pestanyes obertes,
     la que desava l'última esborrava les tasques que havia escrit l'altra. */
  var r = _fusionaPerId_(ss, 'tasques', data || [], base);
  return { ok: true, ts: r.ts };
}

function loadTasques(ss) {
  var v = sheetGetJSON(ss, '_AppData', 'tasques');
  return { ok: true, data: v ? JSON.parse(v) : [], base: Date.now() };
}

/* ============================================================
   DISTRIBUCIÓ DE L'AULA (seients) — layout + historial parelles
   ============================================================ */

/* La clau del plànol al full _AppData.
   · Tutor (sense grup): 'seients_layout', la de sempre. Cap migració.
   · Direcció: una per grup, 'seients_layout__4t B'. No en tenen una classe
     sola: si la compartissin, en canviar de grup hi trobarien les taules
     amb els alumnes de l'altra classe assegudes. */
function _clauSeients(base, grup) {
  var g = (grup || '').toString().trim();
  return g ? (base + '__' + g) : base;
}

/* `desats` és la llista de plànols que la mestra ha desat, amb la data de
   cadascun i les parelles que va registrar. Serveix per a dues coses que
   abans no es podien fer: veure què ha desat i quan, i ESBORRAR-NE un sense
   que el compte de parelles —el que evita repetir company— es quedi tort.

   La llista la munta i la retalla el navegador (veure `_seientsDesats` a
   js/seients.js); aquí només es guarda tal com arriba, com el layout i els
   marcadors. Va a part i no dins del layout perquè un plànol desat abans
   d'avui es pugui seguir llegint igual. */
function saveSeients(ss, layout, history, markers, grup, desats) {
  if (desats !== undefined && desats !== null)
    sheetSetJSON(ss, '_AppData', _clauSeients('seients_desats', grup), typeof desats === 'string' ? desats : JSON.stringify(desats));
  if (layout !== undefined && layout !== null)
    sheetSetJSON(ss, '_AppData', _clauSeients('seients_layout', grup), typeof layout === 'string' ? layout : JSON.stringify(layout));
  if (history !== undefined && history !== null)
    sheetSetJSON(ss, '_AppData', _clauSeients('seients_history', grup), typeof history === 'string' ? history : JSON.stringify(history));
  if (markers !== undefined && markers !== null)
    sheetSetJSON(ss, '_AppData', _clauSeients('seients_markers', grup), typeof markers === 'string' ? markers : JSON.stringify(markers));
  return { ok: true };
}

/* ---- Proxy de Gemini: fa la crida amb la clau del backend ----
   El frontend envia { action:'gemini', prompt:'...' } i el backend
   fa la petició a Gemini. Així la clau no surt mai del backend. ---- */
function geminiGenerate(prompt, contents) {
  var key = (_geminiKey() || '').trim();
  if (!key) return { ok:false, error:'No hi ha clau de Gemini configurada al backend' };
  var payloadContents = contents || (prompt ? [{ parts: [{ text: prompt }] }] : null);
  if (!payloadContents) return { ok:false, error:'Prompt buit' };

  // Prova diversos models per si algun està deprecat
  // Els models estan ordenats de manera que si la familia "flash" va saturada,
  // el seguent intent caigui en una GENERACIO DIFERENT (altra capacitat), no en
  // un germa que estara igual de ple.
  var models = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-flash-lite'];
  var lastErr = '', saturat = false;
  for (var i = 0; i < models.length; i++) {
    try {
      var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + models[i] + ':generateContent?key=' + encodeURIComponent(key);
      var resp = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ contents: payloadContents }),
        muteHttpExceptions: true,
      });
      var code = resp.getResponseCode();
      var data = JSON.parse(resp.getContentText() || '{}');
      if (code === 200) {
        var text = data && data.candidates && data.candidates[0] &&
                   data.candidates[0].content && data.candidates[0].content.parts &&
                   data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text;
        if (text) return { ok:true, text: text.trim() };
        lastErr = 'Resposta buida';
      } else {
        lastErr = (data && data.error && data.error.message) || ('HTTP ' + code);
        if (code === 429) return { ok:false, error: lastErr, is429:true };
        // Model ple: esperar una mica abans del seguent. Sense pausa, els
        // intents cauen tots dins del mateix pic de saturacio i no serveixen.
        if (code === 503 || /high demand|overload|unavailable/i.test(lastErr)) {
          saturat = true;
          if (i < models.length - 1) Utilities.sleep(800);
        }
      }
    } catch(e) { lastErr = e.message; }
  }
  return { ok:false, error: lastErr || 'Error desconegut', isBusy: saturat };
}

/* ============================================================
   L'AJUDA A ESCRIURE, AMB CLAUDE
   ------------------------------------------------------------
   El mateix que ja es feia amb Gemini: el navegador envia el text i
   AQUÍ es fa la crida, perquè la clau no surti mai del servidor.

   ⚠ TRES COSES QUE NO SÓN CAPRITX.

   1. UN SOSTRE PER MESTRA I MES. La clau és una i la paga en Pol. Sense
      sostre, una mestra que es quedi clicant «generar» —o un error que
      reintenti sol— se la pot fondre per a totes les altres, i això
      passaria justament la setmana dels informes, que és quan fa més mal.
      Quan s'arriba al sostre no es talla res: es torna `_sostre` i el
      navegador fa servir el Gemini de sempre. Ningú no es queda aturat.

   2. ES PORTA EL COMPTE. Cada crida apunta els tokens i el que han
      costat. Sense això no se sap què s'està gastant fins que arriba el
      rebut, i llavors ja és tard.

   3. EL MODEL I EL SOSTRE ES PODEN CANVIAR SENSE TOCAR CODI, amb les
      propietats `CLAUDE_MODEL` i `CLAUDE_MAX_MES`. Provar si un model
      més barat ja fa el pes no ha de demanar tornar a enganxar res.

   La clau va a `CLAUDE_KEY`. Si és al projecte de la mestra, és seva; si
   és a la biblioteca, val per a totes alhora (com el `LOGIN_DOMINI`).
   Primer de tot, només a l'app d'en Pol.
   ============================================================ */
var CLAUDE_MODEL_DEF = 'claude-sonnet-5-5';
/* Dòlars per MILIÓ de tokens. Si Anthropic els canvia, es canvien aquí (o
   a la propietat `CLAUDE_PREUS`, «entrada,sortida», per no haver d'enganxar
   la biblioteca només per això). */
var CLAUDE_PREU_DEF  = { entrada: 2.0, sortida: 10.0 };
var CLAUDE_MAX_MES   = 15;        // dòlars per mestra i mes
var CLAUDE_URL       = 'https://api.anthropic.com/v1/messages';
var CLAUDE_VERSIO    = '2023-06-01';

function _claudeKey() {
  return (_prop('CLAUDE_KEY') || '').trim() || _propBiblioteca('CLAUDE_KEY');
}
function _claudeModel_() {
  return (_prop('CLAUDE_MODEL') || '').trim() || _propBiblioteca('CLAUDE_MODEL') || CLAUDE_MODEL_DEF;
}
function _claudePreus_() {
  var cru = (_prop('CLAUDE_PREUS') || '').trim() || _propBiblioteca('CLAUDE_PREUS');
  var p = String(cru).split(',');
  var e = parseFloat(p[0]), s = parseFloat(p[1]);
  if (!isNaN(e) && !isNaN(s) && e >= 0 && s >= 0) return { entrada: e, sortida: s };
  return CLAUDE_PREU_DEF;
}
function _claudeSostre_() {
  var v = parseFloat((_prop('CLAUDE_MAX_MES') || '').trim());
  return (!isNaN(v) && v >= 0) ? v : CLAUDE_MAX_MES;
}
function _claudeMes_() {
  try {
    return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Europe/Madrid', 'yyyy-MM');
  } catch (e) { return '0000-00'; }
}
/* El compte del mes. Canviar de mes el torna a zero sol: així no cal
   recordar-se'n ni tocar res l'1 de cada mes. */
function _claudeGast_() {
  var mes = _claudeMes_(), d = null;
  try { d = JSON.parse(_prop('CLAUDE_GAST') || 'null'); } catch (e) { d = null; }
  if (!d || d.mes !== mes) d = { mes: mes, dolars: 0, crides: 0, entrada: 0, sortida: 0 };
  return d;
}
function _claudeApunta_(entrada, sortida) {
  try {
    var preus = _claudePreus_();
    var d = _claudeGast_();
    d.crides  += 1;
    d.entrada += entrada;
    d.sortida += sortida;
    d.dolars  += (entrada / 1e6) * preus.entrada + (sortida / 1e6) * preus.sortida;
    d.dolars   = Math.round(d.dolars * 1e6) / 1e6;
    PropertiesService.getScriptProperties().setProperty('CLAUDE_GAST', JSON.stringify(d));
    return d;
  } catch (e) { return null; }
}

/* Quant s'ha gastat aquest mes. El navegador ho ensenya a qui ho tingui encès.
   ⚠ Porta `ss` encara que no el faci servir, i NO és per descuit: una funció
   sense cap argument acaba al pont de cada mestra, i llavors totes l'haurien
   de tornar a enganxar. Veure `eines/fes-biblioteca.js`. */
function getIaGast(ss) {
  var d = _claudeGast_();
  return { ok:true, mes: d.mes, dolars: d.dolars, crides: d.crides,
           entrada: d.entrada, sortida: d.sortida,
           sostre: _claudeSostre_(), model: _claudeModel_(), teClau: !!_claudeKey() };
}

/* El text d'una resposta: el primer bloc de text que hi hagi.
   ⚠ `content` és una LLISTA de blocs i el primer no sempre és el text
   (hi pot haver blocs de raonament al davant). Agafar `content[0].text`
   a cegues tornaria buit sense dir per què. */
function _claudeText_(dades) {
  var c = (dades && dades.content) || [];
  for (var i = 0; i < c.length; i++) {
    if (c[i] && c[i].type === 'text' && c[i].text && String(c[i].text).trim()) {
      return String(c[i].text).trim();
    }
  }
  return '';
}

function claudeGenerate(prompt, opcions) {
  var key = _claudeKey();
  if (!key) return { ok:false, error:'No hi ha clau de Claude configurada al servidor' };
  if (!prompt || !String(prompt).trim()) return { ok:false, error:'Prompt buit' };

  var sostre = _claudeSostre_();
  var gast   = _claudeGast_();
  if (sostre > 0 && gast.dolars >= sostre) {
    return { ok:false, _sostre:true, gast: gast.dolars, sostre: sostre,
             error: 'Aquest mes ja s\'ha fet servir tot el que hi ha reservat per a l\'ajuda a escriure.' };
  }

  var o = opcions || {};
  var cos = {
    model: o.model || _claudeModel_(),
    max_tokens: o.maxTokens || 2000,
    messages: [{ role: 'user', content: String(prompt) }],
    output_config: { effort: o.esforc || 'low' },
  };

  /* Tres intents com a molt. Es reintenta NOMÉS el que té sentit tornar a
     provar (massa peticions alhora, o el servidor que fa figa); un error
     del que enviem tornaria igual i només faria esperar la mestra. */
  var ultim = '';
  for (var i = 0; i < 3; i++) {
    try {
      var resp = UrlFetchApp.fetch(CLAUDE_URL, {
        method: 'post',
        contentType: 'application/json',
        headers: { 'x-api-key': key, 'anthropic-version': CLAUDE_VERSIO },
        payload: JSON.stringify(cos),
        muteHttpExceptions: true,
      });
      var codi  = resp.getResponseCode();
      var dades = {};
      try { dades = JSON.parse(resp.getContentText() || '{}'); } catch (e) { dades = {}; }

      if (codi === 200) {
        var us  = dades.usage || {};
        var ent = Number(us.input_tokens || 0);
        var sor = Number(us.output_tokens || 0);
        var ara = _claudeApunta_(ent, sor);

        /* El model pot declinar una petició. Arriba amb codi 200, o sigui
           que si no es mirés es veuria com una resposta buida. */
        if (dades.stop_reason === 'refusal') {
          return { ok:false, _refus:true,
                   error:'L\'ajuda a escriure no ha volgut redactar això. Fes servir l\'esborrany.' };
        }
        var text = _claudeText_(dades);
        if (!text) { ultim = 'Resposta buida'; break; }
        return { ok:true, text: text, model: cos.model,
                 us: { entrada: ent, sortida: sor,
                       dolars: ara ? ara.dolars : null, crides: ara ? ara.crides : null } };
      }

      ultim = (dades && dades.error && dades.error.message) || ('HTTP ' + codi);
      if (codi === 429 || codi === 529 || codi >= 500) {
        if (i < 2) { Utilities.sleep(1200 * (i + 1)); continue; }
        return { ok:false, error: ultim, isBusy:true };
      }
      break;                                  // 400, 401, 403: tornar-hi no arreglaria res
    } catch (e) { ultim = e.message; break; }
  }
  return { ok:false, error: ultim || 'Error desconegut' };
}

function loadSeients(ss, grup) {
  var l = sheetGetJSON(ss, '_AppData', _clauSeients('seients_layout', grup));
  var h = sheetGetJSON(ss, '_AppData', _clauSeients('seients_history', grup));
  var m = sheetGetJSON(ss, '_AppData', _clauSeients('seients_markers', grup));
  var d = sheetGetJSON(ss, '_AppData', _clauSeients('seients_desats', grup));
  return {
    ok: true,
    layout:  l ? JSON.parse(l) : [],
    history: h ? JSON.parse(h) : {},
    markers: m ? JSON.parse(m) : [],
    /* Els plànols desats. Una app que encara no els conegui rep un camp de
       més i no se n'adona: per això es pot enganxar la biblioteca abans que
       les mestres tinguin la versió nova. */
    desats:  d ? JSON.parse(d) : [],
  };
}

/* ---- Post-its ---- */
/* ============================================================
   FUSIONAR UNA LLISTA D'ELEMENTS AMB ID
   ------------------------------------------------------------
   Mateix problema i mateixa cura que al planning: amb dues pestanyes
   obertes, la que desava l'última s'emportava per davant el que havia
   escrit l'altra. Aquí, en comptes de cel·les, són elements amb `id`.

   La regla és la mateixa: el que arriba mana; el que hi havia i no arriba
   es queda NOMÉS si va canviar després que qui desa hagués llegit la
   llista (i per tant no el pot haver tret ell). Les marques de temps van
   a una clau al costat, perquè el format de la llista no canviï.
   ============================================================ */
function _fusionaPerId_(ss, clau, nous, base) {
  /* Mateix criteri que al planning: amb la llista desada il·legible no s'hi
     escriu a sobre (s'hi perdrien les tasques, els post-its o els actes del
     calendari que no vinguessin en aquest paquet). QA del 27/9/2026. */
  var _rv = _capMalament_(_jsonDeCela_(ss, '_AppData', clau), 'la llista de «' + clau + '»');
  var vell = (_rv && _rv.dades) ? _rv.dades : [];
  if (!Array.isArray(vell)) vell = [];
  var _rt = _capMalament_(_jsonDeCela_(ss, '_AppData', clau + '__ts'), 'les marques de temps de «' + clau + '»');
  var ts = (_rt && _rt.dades) ? _rt.dades : {};

  nous = nous || [];
  var ara = Date.now(), nBase = Number(base || 0);
  var vistos = {};
  var fora = [];

  nous.forEach(function (it) {
    var id = String((it && it.id) !== undefined ? it.id : '');
    if (!id) { fora.push(it); return; }        // sense id no es pot fusionar: es queda tal qual
    vistos[id] = true;
    ts[id] = ara;
    fora.push(it);
  });

  vell.forEach(function (it) {
    var id = String((it && it.id) !== undefined ? it.id : '');
    if (!id || vistos[id]) return;
    var quan = Number(ts[id] || 0);
    if (nBase && quan > nBase) { fora.push(it); }   // no l'ha vist: no és seu per treure
    else { delete ts[id]; }                          // el tenia i l'ha tret
  });

  sheetSetJSON(ss, '_AppData', clau, JSON.stringify(fora));
  sheetSetJSON(ss, '_AppData', clau + '__ts', JSON.stringify(ts));
  return { ok: true, ts: ara, items: fora };
}

function savePostits(ss, postits, base) {
  if (typeof postits === 'string') { try { postits = JSON.parse(postits); } catch (e) { postits = []; } }
  var r = _fusionaPerId_(ss, 'postits', postits || [], base);
  return { ok: true, ts: r.ts };
}
function loadPostits(ss) {
  var p = sheetGetJSON(ss, '_AppData', 'postits');
  return { ok: true, postits: p ? JSON.parse(p) : [], base: Date.now() };
}

/* ---- LA MEVA LLIBRETA (eina opcional) ----
   Les anotacions de la mestra: el que s'apunta a les reunions i el que ha de
   tenir en compte. Es fusionen ANOTACIÓ PER ANOTACIÓ, com els post-its i les
   tasques: escriure al mòbil durant la reunió i a l'ordinador a la tarda no
   s'ha de trepitjar. Veure `js/llibreta.js`. */
function saveLlibreta(ss, llibreta, base) {
  if (typeof llibreta === 'string') { try { llibreta = JSON.parse(llibreta); } catch (e) { llibreta = []; } }
  var r = _fusionaPerId_(ss, 'llibreta', llibreta || [], base);
  return { ok: true, ts: r.ts };
}
function loadLlibreta(ss) {
  var l = sheetGetJSON(ss, '_AppData', 'llibreta');
  return { ok: true, llibreta: l ? JSON.parse(l) : [], base: Date.now() };
}

/* ---- HORARI (plantilla setmanal) ---- */
function saveHorari(ss, horari) {
  sheetSetJSON(ss, '_AppData', 'horari', typeof horari === 'string' ? horari : JSON.stringify(horari || {}));
  return { ok: true };
}
function loadHorari(ss) {
  var h = sheetGetJSON(ss, '_AppData', 'horari');
  return { ok: true, horari: h ? JSON.parse(h) : {} };
}

// Desa la llista de matèries que apareixen a l'horari (perquè l'app les reconegui)
function saveHorariAssigs(ss, assigs) {
  sheetSetJSON(ss, '_AppData', 'horari_assigs', JSON.stringify(assigs || []));
  return { ok: true };
}
function loadHorariAssigs(ss) {
  var a = sheetGetJSON(ss, '_AppData', 'horari_assigs');
  return { ok: true, assigs: a ? JSON.parse(a) : [] };
}

// Aplica l'horari a TOTES les setmanes del curs d'un sol cop (eficient).
// Rep l'horari {dia_franja: assig} i la llista de weekIds; per a cada setmana
// carrega el planning existent, hi posa l'assignatura NOMÉS on la cel·la sigui
// normal i no en tingui ja cap, i torna a desar. No trepitja res escrit.
/* ⚠ ELS CANVIS DE L'HORARI NO ARRIBAVEN MAI AL PLANNING (28/9/2026).

   L'Aida, el primer dia: «a l'horari puc fer canvis però no se m'apliquen al
   planning». I tenia raó: això només omplia les caselles BUIDES. Un cop
   aplicat l'horari, canviar-hi una assignatura i tornar-lo a aplicar no
   tocava res —i el missatge que sortia encara despistava més, perquè parlava
   de la franja del pati.

   Es va fer així a posta, per no esborrar-li el que hagués escrit. Però una
   cosa és no esborrar-li els comentaris i les alertes, i una altra deixar el
   planning amb una assignatura que ella ja ha corregit.

   Ara es compten a part les caselles que DIUEN UNA ALTRA COSA, i el
   navegador li pregunta si les vol actualitzar. Amb `mode = 'actualitza'`
   s'hi posa la de l'horari i NOMÉS es toca l'assignatura: el que hi hagi
   escrit a la casella (comentari, alerta, tipus) es queda. */
function aplicarHorariPlanning(ss, horari, weekIds, fora, mode) {
  if (!horari || !weekIds || !weekIds.length) return { ok:false, error:'Falten dades' };
  var actualitza = (mode === 'actualitza');
  var claus = Object.keys(horari);
  var tocades = 0, actualitzades = 0, diferents = 0;
  /* Els dies de vacances i festius, que el navegador ja sap del calendari de
     l'escola. Sense això s'omplia també Nadal i Setmana Santa (auditoria
     6/9/2026). Clau: «2026_S52|dl». */
  var saltar = {};
  if (typeof fora === 'string') { try { fora = JSON.parse(fora); } catch (e) { fora = []; } }
  (fora || []).forEach(function (k) { saltar[String(k)] = true; });
  var saltades = 0;
  for (var w = 0; w < weekIds.length; w++) {
    var weekId = weekIds[w];
    var existent = sheetGetJSON(ss, '_AppData_Planning', weekId);
    var setmana = existent ? JSON.parse(existent) : {};
    var canvis = false;
    for (var c = 0; c < claus.length; c++) {
      var cellKey = claus[c];               // "dl_f1"
      // La zona de vigilància del pati es queda a l'horari; no s'aplica al
      // planning (que renderitza el pati de manera especial).
      if (cellKey.split('_')[1] === 'f3') continue;
      if (saltar[weekId + '|' + cellKey.split('_')[0]]) { saltades++; continue; }
      var assig = horari[cellKey];
      if (!assig) continue;
      var cell = setmana[cellKey];
      if (!cell) cell = { tipus: 'normal' };
      if (cell.tipus !== 'normal') continue;
      if (!cell.assig) {
        cell.assig = assig;
        setmana[cellKey] = cell;
        canvis = true;
        tocades++;
      } else if (String(cell.assig).trim() !== String(assig).trim()) {
        /* Diu una altra cosa que l'horari. Es compta sempre; només es canvia
           si la mestra ho ha demanat. */
        diferents++;
        if (actualitza) {
          cell.assig = assig;          // NOMÉS l'assignatura
          setmana[cellKey] = cell;
          canvis = true;
          actualitzades++;
        }
      }
    }
    if (canvis) {
      /* ⚠ LES CASELLES QUE POSA L'HORARI HAN DE PORTAR MARCA DE TEMPS.

         `savePlanning` decideix què conserva comparant la marca de temps de
         cada casella amb la que porta el navegador que desa. Una casella
         escrita aquí sense marca valia zero, o sigui «l'altre aparell ja la
         coneixia i l'ha tret»: el primer desat d'un altre ordinador
         s'enduia totes les assignatures que l'horari acabava de posar,
         d'un curs sencer, en silenci.

         Trobat a l'auditoria del 29/9/2026. Ara es marquen com el que són:
         escrites ara mateix. */
      var _ara = Date.now();
      setmana.__ts = setmana.__ts || {};
      for (var t = 0; t < claus.length; t++) {
        var _k = claus[t];
        if (setmana[_k] !== undefined && _k !== '__ts') setmana.__ts[_k] = _ara;
      }
      sheetSetJSON(ss, '_AppData_Planning', weekId, JSON.stringify(setmana));
    }
  }
  return { ok:true, tocades: tocades, actualitzades: actualitzades,
           diferents: diferents, saltades: saltades };
}

/* ============================================================
   PERFIL DEL MESTRE
   ============================================================ */

/* ⚠ EL PERFIL BUIT QUE ESBORRAVA EL BO (en Pol, 22/11/2026).

   La Mireia va obrir l'app per primer cop al MacBook i, abans que li
   arribés el perfil, l'app ja n'havia desat un de BUIT (marcar l'avís de
   l'inici desa el perfil sencer). El buit va trepitjar el bo, i a partir
   d'aquí tots els aparells el rebien buit. L'app ja no ho fa (v380), però
   els aparells que encara corren una versió vella sí: per això, aquí, un
   perfil sense nom, sense tutoria i sense assignatures NO substitueix un
   que en té. Del buit només se'n queda el que no és la identitat de la
   mestra (els avisos llegits, les millores vistes, el grup triat…). */
function _perfilBuit_(p) {
  if (!p || typeof p !== 'object') return true;
  if (String(p.nom || '').trim() || String(p.cognom || '').trim()) return false;
  if (p.tutorCurs || p.tutorLinia) return false;
  function teAlgo(o) {
    if (!o || typeof o !== 'object') return false;
    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k) && o[k] && o[k].length) return true;
    return false;
  }
  if (teAlgo(p.classes) || teAlgo(p.altres)) return false;
  return !(p.cursos && p.cursos.length);
}
var _PERFIL_IDENTITAT_ = ['nom', 'cognom', 'tutorCurs', 'tutorLinia', 'classes', 'altres', 'cursos'];

function saveProfile(ss, profile) {
  var json = typeof profile === 'string' ? profile : JSON.stringify(profile);
  var nou = _jsonSegur_(json, null);
  if (nou && _perfilBuit_(nou)) {
    var ara = _jsonSegur_(sheetGetJSON(ss, '_AppData', 'profile'), null);
    if (ara && !_perfilBuit_(ara)) {
      for (var k in nou) {
        if (!Object.prototype.hasOwnProperty.call(nou, k) || _PERFIL_IDENTITAT_.indexOf(k) !== -1) continue;
        var a = ara[k], b = nou[k];
        var esObj = function (v) { return v && typeof v === 'object' && !(v instanceof Array); };
        if (esObj(a) && esObj(b)) { for (var sub in b) if (Object.prototype.hasOwnProperty.call(b, sub)) a[sub] = b[sub]; }
        else ara[k] = b;
      }
      sheetSetJSON(ss, '_AppData', 'profile', JSON.stringify(ara));
      return { ok: true, conservat: true };
    }
  }
  sheetSetJSON(ss, '_AppData', 'profile', json);
  return { ok: true };
}

/* ============================================================
   ELS COMENTARIS DE L'INFORME, DESATS (en Pol, 23/11/2026)
   ------------------------------------------------------------
   «els comentaris generats es guarden a algun lloc?» No: vivien a la
   finestra del generador i en tancar-la desapareixien. «Sí, que es desin,
   a tothom.»

   Van a una pestanya VISIBLE, «Comentaris», una fila per alumne,
   assignatura i trimestre: així la mestra (o direcció) els pot llegir i
   copiar tots d'una tirada. La darrera columna, «Clau», és la que fa servir
   l'app per trobar cada fila (trimestre|assignatura|codi de l'alumne); no
   s'ha de tocar.

   Si la mestra retoca un comentari aquí al full, el que mana és el del full:
   és el que l'app li ensenyarà la propera vegada.
   ============================================================ */
var COMENT_FULL = 'Comentaris';
var COMENT_CAPS = ['Trimestre', 'Assignatura', 'Alumne', 'Comentari', 'Darrer canvi', 'Clau'];

function _comentFull_(ss, crea) {
  var sh = ss.getSheetByName(COMENT_FULL);
  if (sh || !crea) return sh;
  sh = ss.insertSheet(COMENT_FULL);
  sh.getRange(1, 1, 1, COMENT_CAPS.length).setValues([COMENT_CAPS]);
  try { sh.getRange(1, 1, 1, COMENT_CAPS.length).setFontWeight('bold'); } catch (e) {}
  try { sh.setFrozenRows(1); } catch (e) {}
  try { sh.setColumnWidth(4, 640); } catch (e) {}
  try { sh.getRange(1, 4, 1000, 1).setWrap(true); } catch (e) {}
  return sh;
}

function saveComentari(ss, c) {
  c = c || {};
  var clau = String(c.clau || '').trim();
  if (!clau) return { ok:false, error:'Falta de quin alumne és el comentari.' };
  var text = String(c.text || '').trim();
  if (text.length > MAX_CELA) return { ok:false, error:'El comentari és massa llarg per desar-lo al full.' };
  var lock = LockService.getScriptLock();
  var teLock = false;
  try { lock.waitLock(15000); teLock = true; } catch (e) {}
  try {
    var sh = _comentFull_(ss, !!text);
    if (!sh) return { ok:true, esborrat:true };          // res a esborrar
    var lr = sh.getLastRow(), fila = -1;
    if (lr >= 2) {
      var claus = sh.getRange(2, COMENT_CAPS.length, lr - 1, 1).getValues();
      for (var i = 0; i < claus.length; i++) {
        if (String(claus[i][0]).trim() === clau) { fila = i + 2; break; }
      }
    }
    if (!text) {                                          // l'ha buidat: fora la fila
      if (fila !== -1) sh.deleteRow(fila);
      return { ok:true, esborrat:true };
    }
    var quan = new Date();
    var trim = parseInt(c.trimestre, 10);
    var nomTrim = trim === 1 ? '1r' : trim === 2 ? '2n' : trim === 3 ? '3r' : String(c.trimestre || '');
    var valors = [nomTrim, String(c.assignatura || ''), String(c.alumne || ''), text, quan, clau];
    if (fila === -1) sh.appendRow(valors);
    else sh.getRange(fila, 1, 1, valors.length).setValues([valors]);
    return { ok:true, quan: quan.toISOString() };
  } finally {
    if (teLock) { try { lock.releaseLock(); } catch (e) {} }
  }
}

function loadComentaris(ss) {
  var sh = _comentFull_(ss, false);
  if (!sh) return { ok:true, comentaris: [] };
  var lr = sh.getLastRow();
  if (lr < 2) return { ok:true, comentaris: [] };
  var v = sh.getRange(2, 1, lr - 1, COMENT_CAPS.length).getValues();
  var out = [];
  for (var i = 0; i < v.length; i++) {
    var clau = String(v[i][5] || '').trim();
    if (!clau) continue;
    var q = v[i][4];
    out.push({ clau: clau, text: String(v[i][3] || ''),
               quan: (q && q.toISOString) ? q.toISOString() : String(q || '') });
  }
  return { ok:true, comentaris: out };
}

function loadProfile(ss) {
  var v = sheetGetJSON(ss, '_AppData', 'profile');
  return { ok: true, profile: v ? JSON.parse(v) : null };
}

/* ============================================================
   CALENDARI
   ============================================================ */

/* Fusionat per uid=197609(polca) gid=197609 groups=197609, com el planning i les tasques: amb dues pantalles
   obertes, la darrera que desava substituïa el calendari de l altra
   (auditoria 6/9/2026). */
function saveCalendari(ss, year, data, base) {
  if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { data = []; } }
  var r = _fusionaPerId_(ss, 'cal_events_' + year, data || [], base);
  return { ok: true, ts: r.ts };
}

function loadCalendari(ss, year) {
  /* ⚠ SENSE `base`, LA FUSIÓ DEL CALENDARI NO PROTEGIA RES.

     Trobat a l'auditoria del 11/9/2026, provant-ho amb dos aparells. Aquí
     hi ha `_fusionaPerId_` com al planning, les tasques i els post-its,
     però tota la seva protecció penja de `base`: amb `base` buit,
     `if (nBase && quan > nBase)` no és mai cert i tot el que el full tingui
     i no arribi al paquet nou es dona per esborrat.

     `loadTasques` i `loadPostits` ja tornaven `base`; aquesta es va quedar
     fora. Resultat comprovat: apuntes un acte des de casa i el primer desat
     des de l'escola —que encara no l'havia carregat— el feia desaparèixer
     del full, sense cap error i sense que ho veiés ningú.

     Com a les altres dues: «buit» també és una versió del full, o sigui
     que la marca es torna SEMPRE, encara que no hi hagi cap acte. */
  var v = sheetGetJSON(ss, '_AppData', 'cal_events_' + year);
  return { ok: true, data: v ? JSON.parse(v) : [], base: Date.now() };
}

function saveCalendariCats(ss, data) {
  var json = typeof data === 'string' ? data : JSON.stringify(data);
  sheetSetJSON(ss, '_AppData', 'cal_cats', json);
  return { ok: true };
}

function loadCalendariCats(ss) {
  var v = sheetGetJSON(ss, '_AppData', 'cal_cats');
  return { ok: true, data: v ? JSON.parse(v) : null };
}

/* ============================================================
   ELS AJUSTOS PROPIS DE CADA MESTRA
   ------------------------------------------------------------
   Trobat a l'auditoria del 6/9/2026: hi havia coses que la mestra escriu i
   que NOMÉS vivien al seu navegador —els seus enllaços de la portada (el
   ClassDojo, la seva Coordinació) i la llista de coses «per agendar» del
   calendari. Canviar d'ordinador, esborrar les dades del navegador o
   reinstal·lar l'app i tot allò desapareixia sense avisar.

   Ara van al full, com la resta. Van tots junts en una sola casella perquè
   són quatre coses petites i no val la pena una pestanya per a cadascuna.
   ============================================================ */
function saveAjustosPropis(ss, data) {
  var json = typeof data === 'string' ? data : JSON.stringify(data || {});
  sheetSetJSON(ss, '_AppData', 'ajustos_propis', json);
  return { ok: true };
}

function loadAjustosPropis(ss) {
  var v = sheetGetJSON(ss, '_AppData', 'ajustos_propis');
  return { ok: true, data: v ? JSON.parse(v) : null };
}

/* ============================================================
   ASSOLIMENTS — objectius i valors
   ============================================================ */

function _assimKey(materia, trimestre) { return materia + '_' + trimestre; }

function saveAssimObjectius(ss, materia, trimestre, data) {
  var json = typeof data === 'string' ? data : JSON.stringify(data);
  sheetSetJSON(ss, '_AppData_Assim', 'obj_' + _assimKey(materia, trimestre), json);
  return { ok: true };
}

function loadAssimObjectius(ss, materia, trimestre) {
  var v = sheetGetJSON(ss, '_AppData_Assim', 'obj_' + _assimKey(materia, trimestre));
  return { ok: true, data: v ? JSON.parse(v) : [] };
}

function saveAssimValors(ss, materia, trimestre, data) {
  // data = { studentId: { objId: val } }
  /* ⚠ ES SUMA, NO ES SUBSTITUEIX (auditoria del 14/11/2026).

     Abans s'escrivia el paquet que arribava i prou. Però el navegador només
     pot enviar els alumnes que té a la pantalla: en una assignatura amb
     grups (Tallers, un desdoblament), desar des d'un grup esborrava els
     nivells de l'altre. Ara cada alumne que arriba es posa al dia —objectiu
     per objectiu— i els que no arriben es queden com estaven. Un nivell
     tret arriba com a `null` i es guarda així, perquè un altre aparell sàpiga
     que s'ha tret. */
  var nou = {};
  try { nou = (typeof data === 'string' ? JSON.parse(data) : data) || {}; } catch (e) { nou = {}; }
  var clau = 'vals_' + _assimKey(materia, trimestre);
  var tot = {};
  try { tot = JSON.parse(sheetGetJSON(ss, '_AppData_Assim', clau) || '{}') || {}; } catch (e) { tot = {}; }
  Object.keys(nou).forEach(function (sid) {
    var de = (tot[sid] && typeof tot[sid] === 'object') ? tot[sid] : {};
    var n = nou[sid] || {};
    Object.keys(n).forEach(function (objId) { de[objId] = n[objId]; });
    tot[sid] = de;
  });
  sheetSetJSON(ss, '_AppData_Assim', clau, JSON.stringify(tot));
  return { ok: true };
}

function loadAssimValors(ss, materia, trimestre) {
  var v = sheetGetJSON(ss, '_AppData_Assim', 'vals_' + _assimKey(materia, trimestre));
  return { ok: true, data: v ? JSON.parse(v) : {} };
}

/* ============================================================
   ACTITUD
   ============================================================ */

function saveActitudData(ss, materia, trimestre, data) {
  // data = { studentId: { participacio, atencio, ... } }
  /* ⚠ ES SUMA, NO ES SUBSTITUEIX (en Pol, 29/11/2026: «recordo haver-ne
     posat i ara no les veig»). Les de Tallers de 3r havien desaparegut i al
     full hi quedava «{}».

     Abans s'escrivia el paquet que arribava i prou, i el navegador només
     pot enviar els alumnes que té a la pantalla. A una assignatura que roda
     per grups (Tallers) desar l'actitud del segon grup esborrava la del
     primer. I un paquet buit —el navegador desava quan la llista d'alumnes
     ja era la d'un altre grup— ho esborrava tot. És el mateix que ja es va
     arreglar als assoliments el 14/11/2026 (`saveAssimValors`).

     Ara cada alumne que arriba es posa al dia i els que no arriben es queden
     com estaven. Un alumne a qui se li treu l'actitud arriba com a `{}` i es
     guarda així, perquè un altre aparell sàpiga que se li ha tret. */
  var nou = {};
  try { nou = (typeof data === 'string' ? JSON.parse(data) : data) || {}; } catch (e) { nou = {}; }
  if (typeof nou !== 'object' || Array.isArray(nou)) nou = {};
  var clau = materia + '_' + trimestre;
  var tot = {};
  try { tot = JSON.parse(sheetGetJSON(ss, '_AppData_Actitud', clau) || '{}') || {}; } catch (e) { tot = {}; }
  if (typeof tot !== 'object' || Array.isArray(tot)) tot = {};
  Object.keys(nou).forEach(function (sid) {
    tot[sid] = (nou[sid] && typeof nou[sid] === 'object') ? nou[sid] : {};
  });
  sheetSetJSON(ss, '_AppData_Actitud', clau, JSON.stringify(tot));
  return { ok: true };
}

function loadActitudData(ss, materia, trimestre) {
  var v = sheetGetJSON(ss, '_AppData_Actitud', materia + '_' + trimestre);
  return { ok: true, data: v ? JSON.parse(v) : {} };
}

/* ============================================================
   CÀRREGA CONSOLIDADA — tot en una sola crida (ràpid a l'arrencada)
   ============================================================ */
function parseWeekIds(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try { return JSON.parse(raw); } catch(e) { return []; }
}

/* Funció de test per executar des de l'editor Apps Script.
   Selecciona aquesta funció al desplegable i clica "Executar" per provar. */
function _testLoadAppData() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var r  = loadAppData(ss, []);
  Logger.log(JSON.stringify(r, null, 2));
  return r;
}

function loadAppData(ss, weekIds, appDataPre) {
  var result = { ok: true };

  // Planning de les setmanes demanades. El navegador en demana SEMPRE tres
  // (la d'abans, l'actual i la següent). Abans es cridava `sheetGetJSON` per
  // cada una, i cada crida rellegia el full _AppData_Planning SENCER: tres
  // lectures completes per a tres claus. Ara es llegeix un cop i les claus
  // es busquen en memòria, com ja es feia amb _AppData.
  result.planning = {};
  var ids = weekIds || [];
  if (ids.length) {
    var planTot = sheetGetAll(ss, '_AppData_Planning');
    ids.forEach(function(wid) {
      var v = planTot[wid];
      if (v) { try { result.planning[wid] = JSON.parse(v); } catch(e) {} }
    });
  }

  // Tasques + calendari (de _AppData). Si ja s'ha llegit abans (bootstrap),
  // el reutilitzem per no tornar a llegir tot el full.
  var appData = appDataPre || sheetGetAll(ss, '_AppData');
  /* ⚠ UNA CEL·LA MALMESA NO POT DEIXAR L'APP MORTA (auditoria 27/9/2026).

     Aquests tres JSON.parse no tenien try. Tots els veïns sí (planning,
     perfil, seients, post-its, horari, ajustos). Com que `loadAppData` la
     crida el `bootstrap`, n'hi havia prou que la cel·la «tasques» o un
     «cal_events_2026» del full _AppData quedés malmesa —i aquelles pestanyes
     es poden editar: es protegeixen amb avís, no amb pany— perquè l'app no
     arrenqués: ni alumnes, ni perfil, ni planning, ni notes.

     I el missatge era pitjor que no dir res: l'error cru («SyntaxError:
     Unexpected token…») el navegador el llegia com un problema de sessió i
     li deia a la mestra que es tornés a identificar al Gmail. Podia
     identificar-se tot el dia i no se'n sortiria mai.

     Ara, el que no es pugui llegir es deixa buit i es diu al resultat, en
     comptes d'ensorrar-ho tot. */
  result.tasques  = _jsonSegur_(appData['tasques'], []);
  result.calCats  = _jsonSegur_(appData['cal_cats'], null);
  // Els seus enllaços de la portada i el «per agendar»: abans només vivien al
  // navegador i es perdien en canviar d'ordinador (auditoria 6/9/2026).
  try { result.ajustos = appData['ajustos_propis'] ? JSON.parse(appData['ajustos_propis']) : null; }
  catch (e) { result.ajustos = null; }
  result.calEvents = {};
  Object.keys(appData).forEach(function(k) {
    if (k.indexOf('cal_events_') === 0) {
      var year = k.replace('cal_events_', '');
      var _ev = _jsonSegur_(appData[k], null);
      if (_ev !== null) result.calEvents[year] = _ev;
    }
  });

  // Assoliments (objectius + valors) de _AppData_Assim
  result.assim = sheetGetAll(ss, '_AppData_Assim');

  // Actitud de _AppData_Actitud
  result.actitud = sheetGetAll(ss, '_AppData_Actitud');

  return result;
}

/* ============================================================
   BOOTSTRAP — UNA SOLA CRIDA que ho retorna TOT per a l'arrencada.
   Consolida: dades principals, planning/tasques/calendari/assoliments,
   perfil, IDs dels fulls, i alumnes del grup de tutoria (amb desdoblament).
   Això substitueix 5-7 crides encadenades per una de sola.
   ============================================================ */
function bootstrap(ss, weekIds) {
  var result = { ok: true, backendVersio: BACKEND_VERSIO };

  // Llegim TOT el full _AppData una sola vegada (en comptes de rellegir-lo a
  // cada sheetGetJSON). Estalvia diverses lectures completes del full → més ràpid.
  var appData = {};
  try { appData = sheetGetAll(ss, '_AppData') || {}; } catch(e) { appData = {}; }

  // 1) Perfil
  var perfil = null;
  try {
    var pv = appData['profile'];
    perfil = pv ? JSON.parse(pv) : null;
  } catch(e) {}
  result.profile = perfil;

  // 2) IDs dels fulls compartits (propi o compartit per defecte)
  var grupsIdPropi  = appData['grups_sheet_id'];
  var desdobIdPropi = appData['desdob_sheet_id'];
  result.grupsSheetId  = (grupsIdPropi  && String(grupsIdPropi).trim())  ? String(grupsIdPropi).trim()  : (FULLS_COMPARTITS.grups  || '');
  result.desdobSheetId = (desdobIdPropi && String(desdobIdPropi).trim()) ? String(desdobIdPropi).trim() : (FULLS_COMPARTITS.desdob || '');
  /* Els DOS documents que el servidor llegeix i que fins ara el navegador no
     sabia. La segona auditoria (8/9/2026) va trobar que el boto «Aspectes
     generals grup» portava al full «Grups» —el roster que l app ESCRIU—, i
     no al document d aspectes que aquest servidor llegeix de debo. La mestra
     hi escrivia i el dubte li tornava a sortir l endema.
     Ara els diu el servidor, que es qui ho sap. */
  result.docsIds = { aspectes: FITXES_ID || '', llistes: LLISTES_ID || '' };

  // 3) Grup de tutoria (del perfil)
  var tutorGrup = null;
  if (perfil && perfil.tutorCurs && perfil.tutorLinia) {
    tutorGrup = perfil.tutorCurs + ' ' + perfil.tutorLinia;
  }
  result.tutorGrup = tutorGrup;

  // 4) Alumnes: si hi ha grup de tutoria i full "Grups", agafa'ls d'allà;
  //    si no, del full personal (compatibilitat)
  if (tutorGrup) {
    // L'ID ja el tenim del _AppData llegit a dalt: obrir-lo directament
    // estalvia que getGrupsSpreadsheet() torni a llegir el full sencer.
    var gss = null;
    if (result.grupsSheetId) {
      try { gss = SpreadsheetApp.openById(result.grupsSheetId); } catch(e) { gss = null; }
    }
    if (gss) {
      var ga = getGrupAlumnes(gss, tutorGrup);
      result.grupAlumnes = ga.alumnes || [];
      result.grupAlumnesOk = true;
      // Observacions compartides del grup de tutoria (reusant el gss ja obert)
      try {
        var go = _getGrupObsWith(gss, tutorGrup);
        result.grupObs = go.obs || {};
      } catch(e) { result.grupObs = {}; }
    } else {
      result.grupAlumnes = [];
      result.grupAlumnesOk = false;
    }
  }
  // Sempre inclou els del full personal com a reserva (registre, observacions...)
  result.alumnes      = getAlumnes(ss).alumnes;
  result.registre     = getRegistre(ss);
  result.personal     = getAllPersonal(ss).personal;

  // Observacions llegades (les 21 pestanyes del full personal: 3 trimestres ×
  // 7 assignatures). NOMÉS es calculen si no hi ha les compartides del full
  // "Grups", perquè el navegador, quan les té, aquestes les llença: veure
  // `_processBootstrap` a js/app.js ("else if (boot.observacions)"). Per a un
  // tutor, això eren ~80 anades i tornades a Google a cada arrencada per a
  // res.
  var teCompartides = !!(result.grupObs && result.grupAlumnes && result.grupAlumnes.length);
  result.observacions = teCompartides ? {} : getObservacions(ss).observacions;

  // 5) Planning / tasques / calendari / assoliments / actitud (com loadAppData)
  var appDataBundle = loadAppData(ss, weekIds, appData);
  result.planning  = appDataBundle.planning;
  result.tasques   = appDataBundle.tasques;
  result.calCats   = appDataBundle.calCats;
  result.calEvents = appDataBundle.calEvents;
  result.assim     = appDataBundle.assim;
  result.actitud   = appDataBundle.actitud;
  /* Els ajustos propis (per agendar, categories de tasques, enllaços de la
     portada). Es desaven però aquí no es tornaven: en un altre aparell no hi
     eren, i el primer canvi d'allà els esborrava (auditoria del 14/11/2026). */
  result.ajustos   = appDataBundle.ajustos || null;
  // Les reunions que les famílies han reservat i encara han de venir (avís de l'Inici)
  try { result.reunionsProperes = _reuProperes_(ss); } catch (e) {}
  /* L'hora d'AQUÍ, del servidor. El navegador s'apunta «fins aquí ho he
     vist» per saber, en desar, què havia vist i què no; si ho apuntava amb el
     seu propi rellotge i aquell rellotge anava avançat o endarrerit, la
     comparació amb les hores d'aquí no valia res. */
  result.ara = Date.now();

  // 6) Seients (de la lectura única de _AppData; evita 3 lectures redundants)
  try {
    result.seients = {
      ok: true,
      layout:  appData['seients_layout']  ? JSON.parse(appData['seients_layout'])  : [],
      history: appData['seients_history'] ? JSON.parse(appData['seients_history']) : {},
      markers: appData['seients_markers'] ? JSON.parse(appData['seients_markers']) : [],
      /* Els plànols desats arriben amb l'arrencada, com la resta: ve de la
         mateixa lectura d'_AppData i no costa cap viatge de més. */
      desats:  appData['seients_desats']  ? JSON.parse(appData['seients_desats'])  : []
    };
  } catch(e) { result.seients = null; }

  // 7) Post-its (de la lectura única de _AppData)
  try {
    var pvp = appData['postits'];
    result.postits = pvp ? JSON.parse(pvp) : [];
  } catch(e) { result.postits = []; }

  // 8) Horari (de la lectura única de _AppData)
  try {
    var hv = appData['horari'];
    result.horari = hv ? JSON.parse(hv) : {};
  } catch(e) { result.horari = {}; }

  return result;
}

/* ============================================================
   GOOGLE CALENDAR — llegeix events del mes del calendari del compte
   ============================================================ */
function getGoogleCalendarEvents(year, month) {
  try {
    var start = new Date(year, month - 1, 1);
    var end   = new Date(year, month, 0, 23, 59, 59);
    var cals  = CalendarApp.getAllCalendars();
    var result = [];

    cals.forEach(function(cal) {
      // Inclou tots els calendaris visibles excepte els de dies festius i aniversaris
      var name = cal.getName();
      if (!cal.isHidden() && name !== 'Festius a Espanya' && name !== 'Contactes') {
        cal.getEvents(start, end).forEach(function(ev) {
          var startDt = ev.getStartTime();
          var pad     = function(n){ return String(n).padStart(2,'0'); };
          var dateStr = startDt.getFullYear()+'-'+pad(startDt.getMonth()+1)+'-'+pad(startDt.getDate());
          var hora    = '';
          if (!ev.isAllDayEvent()) {
            hora = pad(startDt.getHours())+':'+pad(startDt.getMinutes())+'h';
          }
          /* ⚠ ELS EVENTS DE DIVERSOS DIES DEL GOOGLE NOMÉS SORTIEN EL PRIMER.

             Segona auditoria (8/9/2026). Aquí es tornava «data» i prou. El
             navegador ja sap entendre un tram (`dataFi`) des que hi ha les
             colònies, però aquesta funció no es va tocar: unes colònies
             apuntades al Google Calendar es veien només el dia que comencen,
             tant al calendari com al planning.

             Compte amb el «tot el dia»: al Google, un event de tot el dia
             acaba a les 00:00 del dia SEGÜENT, o sigui que se n'ha de restar
             un o sortiria un dia de més. */
          var endDt   = ev.getEndTime();
          var fiStr   = '';
          if (endDt) {
            var f = new Date(endDt.getTime());
            if (ev.isAllDayEvent()) f.setDate(f.getDate() - 1);
            fiStr = f.getFullYear()+'-'+pad(f.getMonth()+1)+'-'+pad(f.getDate());
            if (fiStr <= dateStr) fiStr = '';       // un sol dia: no cal dir-ho
          }
          result.push({
            id:       'gcal_' + ev.getId().replace(/[^a-zA-Z0-9]/g,'_'),
            titol:    ev.getTitle(),
            data:     dateStr,
            dataFi:   fiStr,
            hora:     hora,
            desc:     ev.getDescription() || '',
            link:     ev.getOriginalCalendarId ? '' : '',
            calNom:   cal.getName(),
            calColor: cal.getColor() || '#4285F4',
            fromGCal: true,
          });
        });
      }
    });

    // Ordena per data i hora
    result.sort(function(a,b){ return (a.data+a.hora).localeCompare(b.data+b.hora); });
    return { ok: true, events: result };
  } catch(err) {
    return { ok: false, error: err.message };
  }
}

/* ============================================================
   GOOGLE TASKS — llegeix les tasques pendents de totes les llistes
   ============================================================ */
function getGoogleTasks() {
  try {
    var taskLists = Tasks.Tasklists.list({ maxResults: 10 });
    var result = [];
    if (!taskLists.items || !taskLists.items.length) return { ok: true, tasks: [] };
    taskLists.items.forEach(function(list) {
      var tasks = Tasks.Tasks.list(list.id, { showCompleted: false, showHidden: false, maxResults: 50 });
      if (!tasks.items) return;
      tasks.items.forEach(function(t) {
        if (t.status === 'completed') return;
        result.push({
          id:    t.id,
          titol: t.title || '',
          notes: t.notes || '',
          data:  t.due ? t.due.split('T')[0] : '',
          llista: list.title || '',
          // Fa falta per poder-la marcar com a feta: sense l'id de la
          // llista, l'API de Tasks no sap on buscar-la.
          llistaId: list.id,
        });
      });
    });
    result.sort(function(a,b){ if(a.data&&b.data)return a.data.localeCompare(b.data); if(a.data)return -1; if(b.data)return 1; return 0; });
    return { ok: true, tasks: result };
  } catch(err) {
    return { ok: false, error: err.message };
  }
}


/* Marca (o desmarca) una tasca del Google Tasks.
   Abans no es podia: el botó de la caseta, a les tasques que venien de
   Google, no feia RES, i el rètol deia "Marcar com a feta". La mestra
   clicava i no passava res.

   Si no ens arriba l'id de la llista (una app que encara no ha
   redesplegat el Code.gs), es busca la tasca per totes les llistes. */
function completaGoogleTask(taskId, llistaId, fet) {
  try {
    if (!taskId) return { ok: false, error: 'Falta la tasca' };
    var estat = (fet === false) ? 'needsAction' : 'completed';
    var llistes = llistaId
      ? [{ id: llistaId }]
      : ((Tasks.Tasklists.list({ maxResults: 20 }).items) || []);
    if (!llistes.length) return { ok: false, error: 'No tens cap llista al Google Tasks' };

    for (var i = 0; i < llistes.length; i++) {
      var idLlista = llistes[i].id;
      try {
        var r = _gRetry_(function () {
          return Tasks.Tasks.patch({ status: estat }, idLlista, taskId);
        });
        return { ok: true, id: r.id, llistaId: idLlista, estat: estat };
      } catch (e) {
        // Si no és a AQUESTA llista, prova la següent. Qualsevol altre
        // error (permisos, quota) sí que s'ha de dir.
        if (!_gEsNoHiEs_((e && e.message) || e)) throw e;
      }
    }
    return { ok: false, error: 'No s\'ha trobat aquesta tasca al Google Tasks. Potser ja l\'has esborrada des del Google.' };
  } catch (err) {
    return { ok: false, error: (err && err.message) || String(err) };
  }
}

/* ============================================================
   ESCRIPTURA A GOOGLE CALENDAR I GOOGLE TASKS
   ------------------------------------------------------------
   Regles que se segueixen (i per que):
   1. L'id de Google es desa SEMPRE al costat de l'element. El genera el
      frontend ABANS d'enviar-lo: per aixo crear es repetible sense duplicar.
   2. Calendar: servei avancat (no CalendarApp), perque nomes ell deixa
      enviar l'id propi. Si ja existeix, Google diu "already exists", i aixo
      vol dir que la creacio anterior va funcionar (no es cap avaria).
   3. L'hora de fi surt de la dada. "+1 hora" nomes quan no se'n sap cap.
      Si l'hora de fi es anterior a la d'inici, vol dir l'endema.
   4. Sempre s'envia timeZone.
   5. Tasks: de "due" Google nomes es queda el DIA. L'app no demana hora a
      les tasques, aixi que no promet res que Google llenci.
   ============================================================ */

function _gTz_() {
  try { return Session.getScriptTimeZone() || 'Europe/Madrid'; }
  catch (e) { return 'Europe/Madrid'; }
}

// "17:00h" -> "17:00" | "9h" -> "09:00" | buit -> null
function _gHora_(h) {
  if (!h) return null;
  var m = String(h).match(/(\d{1,2})\s*[:.h]?\s*(\d{2})?/);
  if (!m) return null;
  var hh = parseInt(m[1], 10), mm = m[2] ? parseInt(m[2], 10) : 0;
  if (isNaN(hh) || hh > 23 || mm > 59) return null;
  return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
}
function _gDiaSeguent_(d) {
  var p = String(d).split('-');
  var dt = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
  dt.setDate(dt.getDate() + 1);
  var pad = function (x) { return (x < 10 ? '0' : '') + x; };
  return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate());
}
function _gMesUnaHora_(hhmm) {
  var p = hhmm.split(':');
  var h = (parseInt(p[0], 10) + 1) % 24;
  return (h < 10 ? '0' : '') + h + ':' + p[1];
}

// Recurs d'esdeveniment (regles 3 i 4)
function _gcalRecurs_(ev, id) {
  var tz = _gTz_();
  var r = { summary: String(ev.titol || 'Sense titol').substring(0, 1024) };
  var desc = [];
  if (ev.desc) desc.push(ev.desc);
  if (ev.link) desc.push(ev.link);
  if (desc.length) r.description = desc.join('\n\n');
  if (id) r.id = id;

  /* Un event de mes d'un dia (colonies, setmana cultural) va al Google com un
     event de tot el dia que dura del primer al darrer. Encara que porti hora
     escrita: "de 9 del mati del dia 13 a les 5 de la tarda del 15" no es el
     que vol dir la mestra quan hi posa unes colonies. */
  var multi = ev.dataFi && String(ev.dataFi) > String(ev.data);
  var ini = _gHora_(ev.hora);
  if (!ini || multi) {
    // Tot el dia: "end" es EXCLUSIU, per aixo va a l'endema
    r.start = { date: ev.data };
    r.end   = { date: _gDiaSeguent_(multi ? ev.dataFi : ev.data) };
    return r;
  }
  var fi = _gHora_(ev.horaFi);
  if (!fi) fi = _gMesUnaHora_(ini);                 // nomes quan no se sap la durada
  var dataFi = ev.data;
  if (fi <= ini) dataFi = _gDiaSeguent_(ev.data);   // "de 23:00 a 00:30" = l'endema
  r.start = { dateTime: ev.data + 'T' + ini + ':00', timeZone: tz };
  r.end   = { dateTime: dataFi + 'T' + fi  + ':00', timeZone: tz };
  return r;
}

function _gEsPassatger_(msg) {
  return /rate limit|quota exceeded|backend error|internal error|try again|unavailable|503|429|timed? ?out|deadline/i.test(String(msg || ''));
}
function _gEsNoHiEs_(msg) {
  return /not found|404|has been deleted|deleted/i.test(String(msg || ''));
}
// Reintent amb espera creixent (1s, 4s, 16s). Mai per errors d'autoritzacio.
function _gRetry_(fn) {
  var esperes = [1000, 4000, 16000];
  for (var i = 0; ; i++) {
    try { return fn(); }
    catch (err) {
      var m = String((err && err.message) || err);
      if (!_gEsPassatger_(m) || i >= esperes.length) throw err;
      Utilities.sleep(esperes[i]);
    }
  }
}

/* ---- Calendar ---- */
function _gcalDesa_(ev) {
  var calId = ev.gCal || 'primary';
  if (!ev.data) return { ok: false, error: 'Sense data' };
  if (!ev.gId)  return { ok: false, error: 'Sense id de Google' };

  // 1r intent: CREAR amb el NOSTRE id (reintentar no duplica)
  try {
    var creat = _gRetry_(function () { return Calendar.Events.insert(_gcalRecurs_(ev, ev.gId), calId); });
    return { ok: true, gId: creat.id, gCal: calId };
  } catch (e) {
    if (!/already exists/i.test(String(e.message))) return { ok: false, error: String(e.message) };
  }
  // Ja existia -> la creacio anterior va funcionar. Si el van esborrar des de
  // Google, alla guanya Google i no el ressuscitem.
  try {
    var actual = Calendar.Events.get(calId, ev.gId);
    if (actual && actual.status === 'cancelled') return { ok: false, gone: true, error: 'esborrat-a-google' };
  } catch (eGet) {
    if (_gEsNoHiEs_(eGet.message)) return { ok: false, gone: true, error: 'esborrat-a-google' };
  }
  try {
    var upd = _gRetry_(function () { return Calendar.Events.patch(_gcalRecurs_(ev, null), calId, ev.gId); });
    return { ok: true, gId: upd.id, gCal: calId };
  } catch (e2) {
    if (_gEsNoHiEs_(e2.message)) return { ok: false, gone: true, error: 'esborrat-a-google' };
    return { ok: false, error: String(e2.message) };
  }
}

function _gcalEsborra_(gId, gCal) {
  try {
    _gRetry_(function () { Calendar.Events.remove(gCal || 'primary', gId); });
    return { ok: true };
  } catch (err) {
    if (_gEsNoHiEs_(err.message)) return { ok: true, jaNoHiEra: true };
    return { ok: false, error: String(err.message) };
  }
}

/* ---- Tasks ---- */
function _gtaskRecurs_(t) {
  var r = {
    title:  String(t.titol || 'Sense titol').substring(0, 1024),
    notes:  String(t.desc || '').substring(0, 8192),
    status: t.feta ? 'completed' : 'needsAction'
  };
  // ATENCIO: de "due" Google nomes es queda el DIA (llenca l'hora).
  if (t.data) r.due = t.data + 'T00:00:00.000Z';
  return r;
}

function _gtaskDesa_(t) {
  var llista = t.gList || '@default';
  // Tasks no deixa enviar l'id: l'unica proteccio contra duplicats es no
  // tornar a crear allo que ja te gId desat.
  if (t.gId) {
    try {
      var upd = _gRetry_(function () { return Tasks.Tasks.patch(_gtaskRecurs_(t), llista, t.gId); });
      return { ok: true, gId: upd.id, gList: llista };
    } catch (e) {
      if (_gEsNoHiEs_(e.message)) return { ok: false, gone: true, error: 'esborrada-a-google' };
      return { ok: false, error: String(e.message) };
    }
  }
  try {
    var creat = _gRetry_(function () { return Tasks.Tasks.insert(_gtaskRecurs_(t), llista); });
    return { ok: true, gId: creat.id, gList: llista };
  } catch (err) {
    return { ok: false, error: String(err.message) };
  }
}

function _gtaskEsborra_(gId, gList) {
  try {
    _gRetry_(function () { Tasks.Tasks.remove(gList || '@default', gId); });
    return { ok: true };
  } catch (err) {
    if (_gEsNoHiEs_(err.message)) return { ok: true, jaNoHiEra: true };
    return { ok: false, error: String(err.message) };
  }
}

/* ---- Punt d'entrada: tot en un sol lot (estalvia quota) ----
   canvis = { events:[], tasks:[], esborrarEvents:[{gId,gCal}], esborrarTasks:[{gId,gList}] }
   Torna un resultat per element, indexat per l'id LOCAL de l'app. */
function gwriteSync(canvis) {
  if (!canvis) return { ok: false, error: 'Sense canvis' };
  if (typeof canvis === 'string') {
    try { canvis = JSON.parse(canvis); } catch (e) { return { ok: false, error: 'Canvis illegibles' }; }
  }
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); }
  catch (e) { return { ok: false, error: 'Hi ha una altra sincronitzacio en marxa' }; }
  try {
    var res = { ok: true, events: {}, tasks: {}, esborrats: { events: {}, tasks: {} } };
    (canvis.events || []).forEach(function (ev) { res.events[ev.id] = _gcalDesa_(ev); });
    (canvis.tasks  || []).forEach(function (t)  { res.tasks[t.id]  = _gtaskDesa_(t); });
    (canvis.esborrarEvents || []).forEach(function (d) { if (d && d.gId) res.esborrats.events[d.gId] = _gcalEsborra_(d.gId, d.gCal); });
    (canvis.esborrarTasks  || []).forEach(function (d) { if (d && d.gId) res.esborrats.tasks[d.gId]  = _gtaskEsborra_(d.gId, d.gList); });
    return res;
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}



/* ============================================================
   DIAGNOSTIC — comprova que es pot ESCRIURE al Calendar i a Tasks
   ------------------------------------------------------------
   Executa aquesta funcio UN COP des de l'editor d'Apps Script
   (tria "provaEscripturaGoogle" i prem Executar).

   Que fa: crea un event de prova i una tasca de prova, comprova que
   s'han creat, i tot seguit ELS ESBORRA. No queda res al teu Google.
   Si falta cap permis, aqui es quan sortira la finestra d'autoritzacio.

   El resultat surt al registre d'execucio (Ctrl+Enter per veure'l).
   ============================================================ */
function provaEscripturaGoogle() {
  var linies = [];
  var diu = function (t) { linies.push(t); Logger.log(t); };

  diu('--- Permisos REALMENT concedits ---');
  var concedits = [];
  try {
    var tok = ScriptApp.getOAuthToken();
    var resp = UrlFetchApp.fetch(
      'https://www.googleapis.com/oauth2/v1/tokeninfo?access_token=' + encodeURIComponent(tok),
      { muteHttpExceptions: true });
    var info = JSON.parse(resp.getContentText() || '{}');
    concedits = String(info.scope || '').split(' ').filter(function (x) { return x; });
    concedits.sort().forEach(function (sc) { diu('  ' + sc); });
    if (!concedits.length) diu('  (no s han pogut llegir)');
  } catch (e) { diu('  no s han pogut llegir: ' + e.message); }

  diu('');
  diu('--- Els que calen ---');
  var calen = [
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/script.external_request',
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/tasks'
  ];
  calen.forEach(function (sc) {
    var te = concedits.indexOf(sc) !== -1;
    diu('  ' + (te ? '[SI] ' : '[FALTA] ') + sc);
  });

  // ---- CALENDAR ----
  diu('');
  diu('--- Google Calendar ---');
  diu('  Zona horària d\'aquest script: ' + _gTz_());

  /* Provem l'event PAS A PAS per saber QUINA PART rebutja Google. Amb un
     "Bad Request" pelat no es pot fer res; sabent quin tros falla, sí.
     El 4 de setembre del 2026 una reserva d'una família va fallar amb
     "calendar.events.insert ha fallat: Bad Request" i no hi havia manera
     de saber per què. */
  (function () {
    var dm = new Date(); dm.setDate(dm.getDate() + 2);
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    var dia = dm.getFullYear() + '-' + p2(dm.getMonth() + 1) + '-' + p2(dm.getDate());
    var base = function () {
      return { summary: 'PROVA pas a pas (s esborra sola)',
               start: { dateTime: dia + 'T18:00:00', timeZone: _gTz_() },
               end:   { dateTime: dia + 'T18:15:00', timeZone: _gTz_() } };
    };
    var jo = '';
    try { jo = Session.getActiveUser().getEmail() || ''; } catch (e) {}

    var passos = [
      ['el mínim (sense res més)', function () { return Calendar.Events.insert(base(), 'primary'); }],
      ['amb la teva zona horària', function () {
        var e = base(); e.start.timeZone = _gTz_(); e.end.timeZone = _gTz_();
        return Calendar.Events.insert(e, 'primary'); }],
      ['amb un convidat (com una reserva de família)', function () {
        var e = base(); e.attendees = [{ email: jo || 'ningu@example.com' }];
        return Calendar.Events.insert(e, 'primary', { sendUpdates: 'none' }); }],
      ['amb un id nostre (com el calendari de l\'app)', function () {
        var e = base(); e.id = 'provavedruna' + String(Date.now()).slice(-9);
        return Calendar.Events.insert(e, 'primary'); }],
    ];
    passos.forEach(function (p) {
      try {
        var c = p[1]();
        diu('  [BE]    ' + p[0]);
        try { Calendar.Events.remove('primary', c.id); } catch (e) {}
      } catch (e) {
        diu('  [FALLA] ' + p[0] + '  →  ' + (e && e.message ? e.message : e));
      }
    });
  })();

  diu('');
  var idProva = 'provavedruna' + String(Date.now()).slice(-8);
  try {
    var dema = new Date(); dema.setDate(dema.getDate() + 1);
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var d = dema.getFullYear() + '-' + pad(dema.getMonth() + 1) + '-' + pad(dema.getDate());

    var creat = Calendar.Events.insert({
      id: idProva,
      summary: 'PROVA app (s esborra sola)',
      start: { dateTime: d + 'T09:00:00', timeZone: 'Europe/Madrid' },
      end:   { dateTime: d + 'T11:00:00', timeZone: 'Europe/Madrid' }
    }, 'primary');
    diu('  CREAT correctament. id = ' + creat.id);

    // Comprova que l hora de fi es la bona (regla 3)
    var llegit = Calendar.Events.get('primary', idProva);
    diu('  Inici: ' + llegit.start.dateTime);
    diu('  Fi:    ' + llegit.end.dateTime + '   <-- ha de ser a les 11:00, no a les 10:00');

    // Comprova la idempotencia (regla 2): crear-lo un altre cop amb el mateix id
    try {
      Calendar.Events.insert({
        id: idProva, summary: 'x',
        start: { dateTime: d + 'T09:00:00', timeZone: 'Europe/Madrid' },
        end:   { dateTime: d + 'T11:00:00', timeZone: 'Europe/Madrid' }
      }, 'primary');
      diu('  ATENCIO: repetir la creacio NO ha donat error (revisar)');
    } catch (eDup) {
      if (/already exists/i.test(eDup.message)) diu('  Repetir la creacio dona "ja existeix" -> correcte, no duplicara');
      else diu('  Repetir dona un altre error: ' + eDup.message);
    }

    Calendar.Events.remove('primary', idProva);
    diu('  ESBORRAT. No queda res al calendari.');
  } catch (err) {
    diu('  HA FALLAT: ' + err.message);
    if (/permission|authoriz|scope/i.test(err.message)) diu('  >> Sembla un problema de PERMISOS.');
    try { Calendar.Events.remove('primary', idProva); } catch (e2) {}
  }

  // ---- TASKS ----
  diu('');
  diu('--- Google Tasks ---');
  try {
    var t = Tasks.Tasks.insert({ title: 'PROVA app (s esborra sola)', notes: 'diagnostic' }, '@default');
    diu('  CREADA correctament. id = ' + t.id);
    Tasks.Tasks.remove('@default', t.id);
    diu('  ESBORRADA. No queda res a Tasks.');
  } catch (err2) {
    diu('  HA FALLAT: ' + err2.message);
    if (/permission|authoriz|scope/i.test(err2.message)) diu('  >> Sembla un problema de PERMISOS.');
  }

  diu('');
  diu('--- Fi del diagnostic ---');
  return linies.join('\n');
}


/* ============================================================
   RUBRIQUES DEL GENERADOR DE COMENTARIS  +  ASPECTES D'ACTITUD
   ------------------------------------------------------------
   Abans estaven escrits al codi, o sigui que eren els d'un sol mestre.
   Ara cada mestre es defineix els seus des de l'app i es desen al SEU
   full, com la resta de dades.

   rubrica_{materia} = { objectius: [ { id, nom, nivells: [4 textos] } ] }
   actitud_aspectes  = [ { id, nom } ]
   ============================================================ */

/* Comentari d'un alumne sobre UNA activitat concreta.
   Es desa com a nota de la cel·la de la puntuacio: queda al costat de la nota
   i tambe es veu obrint el full de calcul. */
function saveNotaComentari(ss, materia, trimestre, itemId, nom, text, grup) {
  var nomBase = _materiaNomBase(materia);
  if (!nomBase) return { ok:false, error:'Materia desconeguda' };
  var sh = ss.getSheetByName(_notesTabName(trimestre, nomBase, grup));
  if (!sh) return { ok:false, error:'Pestanya no trobada' };

  var lc = sh.getLastColumn();
  var metas = sh.getRange(1, 1, 1, lc).getNotes()[0];
  var col = -1;
  metas.forEach(function (m, i) {
    var p = (m || '').split('|');
    if (_colIdNota_(m) !== null && _colIdNota_(m) === parseInt(itemId)) col = i + 1;
  });
  if (col === -1) return { ok:false, error:'Activitat no trobada' };

  var rowP = _trobaFilaAlumne(sh, nom);
  if (rowP === -1) return { ok:false, error:'Alumne no trobat: ' + nom };

  var net = (text || '').toString().trim();
  sh.getRange(rowP, col).setNote(net || null);
  return { ok:true };
}

function saveRubrica(ss, materia, data) {
  if (!materia) return { ok: false, error: 'Falta la materia' };
  var json = typeof data === 'string' ? data : JSON.stringify(data || {});
  sheetSetJSON(ss, '_AppData', 'rubrica_' + materia, json);
  return { ok: true };
}

function loadRubrica(ss, materia) {
  if (!materia) return { ok: false, error: 'Falta la materia' };
  var v = sheetGetJSON(ss, '_AppData', 'rubrica_' + materia);
  return { ok: true, data: v ? JSON.parse(v) : null };
}

/* Estil de redaccio del mestre per als comentaris: to, llargada i, sobretot,
   exemples de comentaris seus perque la IA els imiti. */
function saveComentEstil(ss, data) {
  var json = typeof data === 'string' ? data : JSON.stringify(data || {});
  sheetSetJSON(ss, '_AppData', 'coment_estil', json);
  return { ok: true };
}
function loadComentEstil(ss) {
  var v = sheetGetJSON(ss, '_AppData', 'coment_estil');
  return { ok: true, data: v ? JSON.parse(v) : null };
}

function saveActitudAspectes(ss, data) {
  var json = typeof data === 'string' ? data : JSON.stringify(data || []);
  sheetSetJSON(ss, '_AppData', 'actitud_aspectes', json);
  return { ok: true };
}

function loadActitudAspectes(ss) {
  var v = sheetGetJSON(ss, '_AppData', 'actitud_aspectes');
  return { ok: true, data: v ? JSON.parse(v) : null };
}

function jsonResponse(data){
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

/* Executa des de l'editor per veure l'estructura del full d'alumnes */
function diagnosticAlumnes() {
  var ss  = SpreadsheetApp.getActiveSpreadsheet();
  var sh  = ss.getSheetByName('Alumnes');
  if (!sh) { Logger.log('NO EXISTEIX pestanya Alumnes'); return; }
  var lr  = sh.getLastRow(), lc = sh.getLastColumn();
  Logger.log('Files: ' + lr + ', Columnes: ' + lc);
  Logger.log('Fila 1 (capçaleres): ' + JSON.stringify(sh.getRange(1,1,1,lc).getValues()[0]));
  if (lr >= 2) Logger.log('Fila 2 (primer alumne): ' + JSON.stringify(sh.getRange(2,1,1,lc).getValues()[0]));
  if (lr >= 3) Logger.log('Fila 3 (segon alumne): ' + JSON.stringify(sh.getRange(3,1,1,lc).getValues()[0]));
}

/* Aplica Nunito a totes les pestanyes del full de càlcul */
function applyNunitoToAll() {
  _nomesJo_('Canviar la lletra de tots els fulls');
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.getSheets().forEach(function(sh) {
    var lc = sh.getLastColumn(), lr = sh.getLastRow();
    if (lc > 0 && lr > 0) sh.getRange(1,1,lr,lc).setFontFamily('Nunito');
  });
  SpreadsheetApp.getUi().alert('Nunito aplicat a totes les pestanyes!');
}

function migrateOldFormat(){
  _nomesJo_('Migrar el format antic');
  var ss=SpreadsheetApp.getActiveSpreadsheet(),sh=ss.getSheetByName(TABS.registre);if(!sh)return;
  var lc=sh.getLastColumn();if(lc<2)return;
  var hdrs=sh.getRange(1,2,1,lc-1).getValues()[0];
  hdrs.forEach(function(h,idx){
    if(!h)return;var p=h.toString().split('|');
    if(p.length===3&&!isNaN(parseInt(p[2]))){var c=sh.getRange(1,idx+2);c.setValue(p[0]);c.setNote(p[1]+'|'+p[2]);}
  });
}

/* ============================================================
   OMPLIR EL FULL "GRUPS" DES DE LA LLISTA DE L'ESCOLA
   ------------------------------------------------------------
   En Pol té els documents oficials de l'escola (que no es toquen
   mai) i unes CÒPIES seves que s'hi sincronitzen soles amb un
   `onEdit` + `copyTo` de la pestanya sencera. El full de llistes
   d'alumnes n'és una.

   ⚠ AMB "GRUPS" NO ES POT FER AIXÒ. Les còpies són miralls i es
   poden refer senceres perquè ningú més hi escriu. "Grups" no:
   hi escriu l'app (correus, PI, AM, EAP, observacions i les
   condicions de seient), i un `copyTo` s'ho enduria tot.

   I encara hi ha una cosa pitjor. L'app identifica cada alumne
   PER NÚMERO DE FILA (`rowId: i+2`). D'aquest número hi pengen
   les observacions (`obs_<grup>` = { fila: {...} }), les
   entrevistes i fins i tot les incompatibilitats de seient
   (`noAmb: [2,11,15]`, que són files d'altres alumnes). Si la
   llista canviés d'ordre o hi entrés algú pel mig, TOT es
   desplaçaria i l'observació d'un nen sortiria a la fitxa d'un
   altre, sense cap error.

   Per això això és una FUSIÓ i no una còpia:
     · qui ja hi és, NO ES MOU (conserva fila, i doncs, tot)
     · qui és nou, s'AFEGEIX AL FINAL
     · qui ja no hi és a la llista NO S'ESBORRA: s'informa i prou
   ============================================================ */

var LLISTES_ID = '17iWVwC7tHJqAjd-khBRZ1B7WwLKCeuxhKsOh_I0_rtQ';

/* Nom comparable: sense accents, sense majúscules, sense espais de més.
   "Pere dels Sants  Genover" i "pere dels sants genover" són el mateix. */
function _nomClau_(nom, cognoms) {
  var s = String(nom || '') + ' ' + String(cognoms || '');
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/* Aparella les pestanyes dels dos fulls pel nom, tolerant accents i
   espais. Torna { '1r A': <full origen>, … } i què no ha sabut aparellar. */
function _llistesAparella_(llistes) {
  var perClau = {};
  llistes.getSheets().forEach(function (sh) {
    if (_pestanyaCopia_(sh.getName())) return;   // veure _pestanyaCopia_
    perClau[_nomClau_(sh.getName(), '')] = sh;
  });
  var parelles = {}, sense = [];
  GRUPS_PRIMARIA.forEach(function (g) {
    var sh = perClau[_nomClau_(g, '')];
    if (sh) parelles[g] = sh; else sense.push(g);
  });
  return { parelles: parelles, sense: sense, nomsOrigen: llistes.getSheets().map(function (s) { return s.getName(); }) };
}

/* La feina, per a un grup. `prova` = només mirar, no escriure. */
function _grupsFusiona_(gss, grup, shOrigen, prova) {
  var shDesti = gss.getSheetByName(grup);
  if (!shDesti) return { grup: grup, error: 'La pestanya "' + grup + '" no existeix al full Grups' };

  // Origen: Nom | Cognoms | Data naixement
  var lrO = shOrigen.getLastRow();
  var origen = lrO >= 2 ? shOrigen.getRange(2, 1, lrO - 1, 3).getValues() : [];
  var alumnesOrigen = [];
  origen.forEach(function (r) {
    var nom = String(r[0] == null ? '' : r[0]).trim();
    var cog = String(r[1] == null ? '' : r[1]).trim();
    if (!nom && !cog) return;
    alumnesOrigen.push({ nom: nom, cognoms: cog, naix: _reuTxtData_(r[2]) || String(r[2] || '').trim(),
                         clau: _nomClau_(nom, cog) });
  });

  // Destí: qui hi ha ara
  var lrD = shDesti.getLastRow();
  var desti = lrD >= 2 ? shDesti.getRange(2, 1, lrD - 1, 3).getValues() : [];
  var jaHi = {}, ordreDesti = [];
  desti.forEach(function (r, i) {
    var nom = String(r[0] == null ? '' : r[0]).trim();
    var cog = String(r[1] == null ? '' : r[1]).trim();
    if (!nom && !cog) return;
    var k = _nomClau_(nom, cog);
    jaHi[k] = { fila: i + 2, naix: r[2] };
    ordreDesti.push(k);
  });

  var nous = [], marxats = [], naixOmplerts = [];
  alumnesOrigen.forEach(function (a) {
    if (jaHi[a.clau]) {
      // Hi és: NO es toca la fila. Només s'omple la data de naixement si
      // era buida, que és afegir informació, no moure'n cap.
      var actual = jaHi[a.clau].naix;
      if (a.naix && (actual === '' || actual === null || actual === undefined)) {
        naixOmplerts.push({ fila: jaHi[a.clau].fila, naix: a.naix, nom: a.nom + ' ' + a.cognoms });
      }
    } else {
      nous.push(a);
    }
  });
  var clausOrigen = {};
  alumnesOrigen.forEach(function (a) { clausOrigen[a.clau] = true; });
  ordreDesti.forEach(function (k) {
    if (!clausOrigen[k]) marxats.push({ fila: jaHi[k].fila });
  });

  if (!prova) {
    naixOmplerts.forEach(function (x) { shDesti.getRange(x.fila, 3).setValue(x.naix); });
    if (nous.length) {
      var desDe = Math.max(2, lrD + 1);
      shDesti.getRange(desDe, 1, nous.length, 3).setValues(
        nous.map(function (a) { return [a.nom, a.cognoms, a.naix]; }));
      // Neixen amb codi: si no, quedarien identificats per fila i tornaríem
      // a tenir el problema que això venia a resoldre.
      var usats = {};
      var mapa = _grupMapaUids_(gss, grup);
      Object.keys(mapa.perUid).forEach(function (u) { usats[u] = true; });
      shDesti.getRange(desDe, COL_UID, nous.length, 1).setValues(nous.map(function () {
        var u; do { u = _uidNou_(); } while (usats[u]); usats[u] = true; return [u];
      }));
      _oblidaMapaUids_();
    }
  }

  return { grup: grup, aOrigen: alumnesOrigen.length, jaHiEren: Object.keys(jaHi).length,
           afegits: nous.length, naixOmplerts: naixOmplerts.length, jaNoHiSon: marxats.length,
           nomsAfegits: nous.slice(0, 5).map(function (a) { return a.nom + ' ' + a.cognoms; }) };
}

/* Punt d'entrada. `prova` = passada en sec: mira i explica, no escriu.
   Amb el pany posat, perquè dues mestres poden prémer el botó alhora. */
function grupsSincronitza(ss, prova) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var llistes;
  try { llistes = SpreadsheetApp.openById(LLISTES_ID); }
  catch (e) { return { ok: false, error: 'No s\'ha pogut obrir el full de llistes de l\'escola: ' + e.message }; }

  var lock = LockService.getScriptLock(), tinc = false;
  try { lock.waitLock(60000); tinc = true; } catch (e) {
    return { ok: false, error: 'Hi ha una altra actualització en marxa. Torna-ho a provar d\'aquí un moment.' };
  }
  try {
    var ap = _llistesAparella_(llistes);
    var resultats = [];
    Object.keys(ap.parelles).forEach(function (g) {
      resultats.push(_grupsFusiona_(gss, g, ap.parelles[g], prova));
    });
    var tot = { afegits: 0, naixOmplerts: 0, jaNoHiSon: 0 };
    resultats.forEach(function (r) {
      tot.afegits += r.afegits || 0;
      tot.naixOmplerts += r.naixOmplerts || 0;
      tot.jaNoHiSon += r.jaNoHiSon || 0;
    });
    // Sempre per ordre alfabètic de cognom: ara que cada alumne porta el
    // seu codi, moure files ja no barreja res.
    var ordenats = 0;
    if (!prova) Object.keys(ap.parelles).forEach(function (g) {
      ordenats += (grupsOrdena(ss, gss, g, false).mogudes || 0);
    });
    tot.ordenats = ordenats;
    if (!prova) sheetSetJSON(gss, '_AppData', 'grups_sync', JSON.stringify({
      quan: Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm'), tot: tot }));
    // Deixa constància de com era el full de l'escola: així el disparador
    // que passa cada quart d'hora no repeteix una feina acabada de fer.
    if (!prova) { try { sheetSetJSON(gss, '_AppData', 'grups_empremta', _llistesEmpremta_(ap.parelles)); } catch (e) {} }
    return { ok: true, prova: !!prova, grups: resultats, total: tot,
             senseParella: ap.sense, pestanyesOrigen: ap.nomsOrigen };
  } finally { if (tinc) { try { lock.releaseLock(); } catch (e) {} } }
}

/* ============================================================
   LA SINCRONITZACIÓ CONSTANT
   ------------------------------------------------------------
   Perquè cap mestra no hagi d'entrar dades d'alumnes mai més,
   "Grups" s'ha de mantenir sol al dia amb el full de l'escola.

   Tres coses expliquen per què està fet així i no d'una altra
   manera:

   1. "Grups" és UN SOL full, compartit per totes les mestres.
      Si totes les instal·lacions el sincronitzessin, hi
      escriurien alhora: el LockService és per script, o sigui
      que NO les protegeix les unes de les altres. Per això la
      sincronització automàtica només s'engega en UNA
      instal·lació (la de direcció), i la resta en veuen el
      resultat. El permís és la propietat SYNC_LLISTES.

   2. Un disparador onEdit NO salta quan qui escriu és un
      script, i el full de l'escola l'omple un script. Per això
      va per temps i no per edició: si anés per edició, no
      saltaria mai.

   3. Cada passada gasta quota (Google en dóna ~90 minuts al
      dia). Per això primer mira si el full de l'escola ha
      canviat gens, i només fa la feina de debò si cal.
   ============================================================ */

var SYNC_CADA_MINUTS = 15;   // 1, 5, 10, 15 o 30: només aquests valors accepta Google

/* L'empremta del full de l'escola: un resum curt de tot el que
   ens importa (qui hi ha a cada grup i quan va néixer). Si no ha
   canviat, no cal tocar res. Un canvi de color o una nota al
   full de l'escola no fa treballar ningú. */
function _llistesEmpremta_(parelles) {
  var trossos = [];
  Object.keys(parelles).sort().forEach(function (g) {
    var sh = parelles[g];
    var lr = sh.getLastRow();
    trossos.push('#' + g);
    if (lr < 2) return;
    sh.getRange(2, 1, lr - 1, 3).getValues().forEach(function (f) {
      var nom = String(f[0] == null ? '' : f[0]).trim();
      var cog = String(f[1] == null ? '' : f[1]).trim();
      if (!nom && !cog) return;
      trossos.push(_nomClau_(nom, cog) + '|' + (_reuTxtData_(f[2]) || String(f[2] || '').trim()));
    });
  });
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, trossos.join('\n'));
  return bytes.map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
}

/* Sincronitza NOMÉS si el full de l'escola ha canviat.
   És el que crida el disparador cada quart d'hora. */
function grupsSincronitzaSiCal(ss) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var llistes;
  try { llistes = SpreadsheetApp.openById(LLISTES_ID); }
  catch (e) { return { ok: false, error: 'No s\'ha pogut obrir el full de llistes de l\'escola: ' + e.message }; }

  var ap = _llistesAparella_(llistes);
  if (!Object.keys(ap.parelles).length) {
    // Cap pestanya aparellada: o el full és un altre, o encara no hi ha res.
    // Val més no fer res que no pas fer-hi mal.
    return { ok: false, error: 'No he sabut aparellar cap pestanya del full de l\'escola' };
  }
  var ara = _llistesEmpremta_(ap.parelles);
  var abans = sheetGetJSON(gss, '_AppData', 'grups_empremta');

  // Deixa dit que s'ha MIRAT, encara que no hi hagués res a fer. Sense
  // això, la mestra veu la data de l'últim CANVI i no pot distingir "fa
  // tres dies que no canvia res" de "fa tres dies que està aturat".
  var quan = Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm');
  try { sheetSetJSON(gss, '_AppData', 'grups_mirat', quan); } catch (e) {}

  if (abans && String(abans) === ara) return { ok: true, calia: false, empremta: ara, mirat: quan };

  var r = grupsSincronitza(ss, false);
  if (r && r.ok) sheetSetJSON(gss, '_AppData', 'grups_empremta', ara);
  r.calia = true;
  r.empremta = ara;
  r.mirat = quan;
  return r;
}

/* Per al disparador: sense arguments i sense sessió de navegador.
   Es reparteix a totes les apps, però només treballa a la que
   té el permís: si no, divuit scripts escriurien el mateix full
   alhora i el LockService no els protegiria (és per script). */
/* ============================================================
   QUE UNA PASSADA QUE FALLA DEIXI RASTRE
   ------------------------------------------------------------
   El 6/9/2026, a les 20:35, la passada automàtica va fer les llistes
   (20:35) i els contactes (20:37) i es va saltar les fitxes pel mig: el
   full va quedar amb "fitxes_mirat" a les 20:21. Vaig veure-ho de
   casualitat comparant hores.

   El pas de les fitxes pot sortir per quatre portes sense apuntar res —el
   full de grups que no s'obre, el document que no s'obre, cap grup
   aparellat, l'empremta que peta— i totes tres feines van en try separats
   perquè una que peti no aturi les altres. Bé, però el resultat era que la
   sincronització SEMBLAVA que anava (dues de tres feines sí que es feien) i
   les fitxes es quedaven congelades sense que ho digués res enlloc més que
   el registre d'execucions del projecte, que no mira mai ningú.

   Un problema que no deixa rastre acaba sempre igual: algú l'ha de venir a
   buscar. Per això ara queda escrit al full, i el comAnem() ho diu. */
function _araText_() {
  try { return Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm'); }
  catch (e) { return String(new Date()); }
}

function _syncDeixaDit_(ss, falla) {
  try {
    var gss = getGrupsSpreadsheet(ss);
    if (!gss) return;
    var vell = '';
    try { vell = String(sheetGetJSON(gss, '_AppData', 'sync_estat') || ''); } catch (e) {}
    var nou = Object.keys(falla).length ? JSON.stringify({ quan: _araText_(), falla: falla }) : '';
    /* Només s'escriu quan CANVIA. Si no, serien 96 escriptures al dia per
       repetir el mateix, i la quota de Google no és infinita. */
    var senseHora = function (t) { return String(t).replace(/"quan":"[^"]*",?/, ''); };
    if (senseHora(vell) === senseHora(nou)) return;
    sheetSetJSON(gss, '_AppData', 'sync_estat', nou);
  } catch (e) {}
}

function grupsSincronitzaAuto() {
  try {
    var permis = PropertiesService.getScriptProperties().getProperty('SYNC_LLISTES');
    if (String(permis || '').toLowerCase() !== 'si') return;
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    /* ⚠ Les dues feines van en try SEPARATS. Són independents —una porta les
       llistes de l'escola i l'altra el document d'aspectes generals— i si
       comparteixen el try, el dia que la primera peti (el full de l'escola
       reanomenat, per exemple) la segona deixaria de fer-se en silenci i
       ningú no ho relacionaria. */
    var falla = {};
    try {
      var r = grupsSincronitzaSiCal(ss);
      if (r && r.ok === false) falla.llistes = r.error || 'no ha anat bé';
      if (!(r && r.ok && r.calia === false)) {
        Logger.log('grupsSincronitzaAuto (llistes): ' + JSON.stringify(r && r.total ? r.total : r));
      }
    } catch (e) { falla.llistes = e.message; Logger.log('grupsSincronitzaAuto (llistes) ha petat: ' + e.message); }

    /* Les FITXES s'han de mirar SEMPRE, encara que les llistes no hagin
       canviat: el document d'aspectes generals es toca sense que hi entri
       ni surti cap alumne —treure un nen de l'aula d'acollida, per
       exemple— i abans això no arribava a l'app fins que algú executava
       aplicaFitxesDEBO() a mà. */
    try {
      var f = fitxesAplicaSiCal(ss);
      if (f && f.ok === false) falla.fitxes = f.error || 'no ha anat bé';
      if (!(f && f.ok && f.calia === false)) {
        Logger.log('grupsSincronitzaAuto (fitxes): ' + JSON.stringify(f && f.total ? f.total : f));
      }
    } catch (e) { falla.fitxes = e.message; Logger.log('grupsSincronitzaAuto (fitxes) ha petat: ' + e.message); }

    /* I ELS CONTACTES DE LA FAMÍLIA, del full de la secretaria. Try a part,
       com les altres dues: són tres feines independents i el dia que una
       peti, les altres han de continuar. */
    try {
      var k = contactesAplicaSiCal(ss);
      if (k && k.ok === false) falla.contactes = k.error || 'no ha anat bé';
      if (!(k && k.ok && k.calia === false)) {
        Logger.log('grupsSincronitzaAuto (contactes): ' + JSON.stringify(k && k.total ? k.total : k));
      }
    } catch (e) { falla.contactes = e.message; Logger.log('grupsSincronitzaAuto (contactes) ha petat: ' + e.message); }

    /* I EL FULL DE SALUT DE DIRECCIÓ: al·lèrgies, intoleràncies, dietes i
       salut, al camp mèdic. Try a part, com les altres. No fa res fins que
       en Pol l'ha aplicat un cop a mà (veure salutAplicaSiCal). */
    try {
      var sa = salutAplicaSiCal(ss);
      if (sa && sa.ok === false) falla.salut = sa.error || 'no ha anat bé';
      if (!(sa && sa.ok && sa.calia === false)) {
        Logger.log('grupsSincronitzaAuto (salut): ' + JSON.stringify(sa && sa.total ? sa.total : sa));
      }
    } catch (e) { falla.salut = e.message; Logger.log('grupsSincronitzaAuto (salut) ha petat: ' + e.message); }

    _syncDeixaDit_(ss, falla);
  } catch (e) { Logger.log('grupsSincronitzaAuto ha petat: ' + e.message); }
}

/* ── EL MANIFEST VELL ───────────────────────────────────────
   El Code.gs s'enganxa a mà, però el appsscript.json (on hi ha
   la llista de permisos) no. Si aquell fitxer és vell, tot el
   que toqui disparadors peta amb un error en anglès que no diu
   què s'ha de fer. Va passar a l'app d'en Pol el 4/9/2026.
   ─────────────────────────────────────────────────────────── */
function _faltaPermisDisparadors_(e) {
  var m = String((e && e.message) || e || '');
  return m.indexOf('script.scriptapp') >= 0 ||
         (m.indexOf('permissions') >= 0 && m.indexOf('getProjectTriggers') >= 0) ||
         (m.indexOf('permisos') >= 0 && m.indexOf('getProjectTriggers') >= 0);
}
function _comManifestVell_() {
  return 'FALTA UN PERMIS: el fitxer appsscript.json d aquest projecte es vell.\n' +
         '\nEs arregla en un minut i nomes s ha de fer un cop:\n' +
         '  1. A l esquerra, Configuracio del projecte (la roda dentada).\n' +
         '  2. Marca "Mostra el fitxer de manifest appsscript.json a l editor".\n' +
         '  3. Torna a l editor: ara hi ha un fitxer appsscript.json. Obre l.\n' +
         '  4. Esborra el que hi ha i enganxa hi el appsscript.json que t han passat.\n' +
         '  5. Desa i torna a executar aquesta funcio. Et demanara permis: accepta l.\n' +
         '\n(El Code.gs s enganxa, pero el appsscript.json no: per aixo es queda enrere.)';
}

/* Engega la sincronització constant EN AQUESTA instal·lació.
   S'executa un cop des de l'editor, i NOMÉS a l'app de direcció.
   Es pot repetir sense por: primer treu el disparador vell. */
function configuraSincronitzacioLlistes() {
  _nomesJo_('Engegar la sincronitzacio de llistes');
  var fora = 0, txt;
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'grupsSincronitzaAuto') { ScriptApp.deleteTrigger(t); fora++; }
    });
    ScriptApp.newTrigger('grupsSincronitzaAuto').timeBased().everyMinutes(SYNC_CADA_MINUTS).create();
  } catch (e) {
    txt = _faltaPermisDisparadors_(e) ? _comManifestVell_()
                                      : 'No s ha pogut posar el disparador: ' + e.message;
    Logger.log(txt);
    return txt;
  }
  PropertiesService.getScriptProperties().setProperty('SYNC_LLISTES', 'si');
  txt = 'Sincronitzacio constant ENGEGADA en aquesta instal lacio: cada ' +
        SYNC_CADA_MINUTS + ' minuts.' + (fora ? ' N he tret ' + fora + ' de vell.' : '') +
        '\nCOMPTE: nomes ha d estar engegada en UNA app (la de direccio).' +
        '\nPer veure si va: executa provaSincronitzacio().';
  Logger.log(txt);
  return txt;
}

/* Per apagar-la (si s'ha engegat a l'app que no tocava). */
function treuSincronitzacioLlistes() {
  _nomesJo_('Aturar la sincronitzacio de llistes');
  var fora = 0;
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'grupsSincronitzaAuto') { ScriptApp.deleteTrigger(t); fora++; }
    });
  } catch (e) {
    // Encara que no puguem tocar els disparadors, treure li el permis ja
    // l atura: sense SYNC_LLISTES, grupsSincronitzaAuto no fa res.
    PropertiesService.getScriptProperties().setProperty('SYNC_LLISTES', 'no');
    var avis = 'Permis tret (ja no fara res), pero NO he pogut treure el disparador.\n' +
               (_faltaPermisDisparadors_(e) ? _comManifestVell_() : e.message);
    Logger.log(avis);
    return avis;
  }
  PropertiesService.getScriptProperties().setProperty('SYNC_LLISTES', 'no');
  var txt = 'Sincronitzacio constant APAGADA en aquesta instal lacio. Disparadors trets: ' + fora + '.';
  Logger.log(txt);
  return txt;
}

/* Què n'ha de saber la mestra: quan es va portar l'última vegada
   i si va sola. Sense això, tota aquesta feina és invisible i
   ningú no sap si funciona o si fa dies que està aturada. */
function grupsSyncEstat(ss) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var quan = null, tot = null, mirat = null;
  try {
    var raw = sheetGetJSON(gss, '_AppData', 'grups_sync');
    if (raw) { var j = JSON.parse(raw); quan = j.quan || null; tot = j.tot || null; }
  } catch (e) {}
  try { mirat = sheetGetJSON(gss, '_AppData', 'grups_mirat') || null; } catch (e) {}
  var auto = false;
  try {
    auto = ScriptApp.getProjectTriggers().some(function (t) {
      return t.getHandlerFunction() === 'grupsSincronitzaAuto';
    }) && String(PropertiesService.getScriptProperties().getProperty('SYNC_LLISTES') || '')
          .toLowerCase() === 'si';
  } catch (e) {}
  return { ok: true, quan: quan, mirat: mirat, tot: tot, auto: auto, cada: SYNC_CADA_MINUTS };
}

/* Per mirar com va, sense esperar el quart d'hora. */
function provaSincronitzacio() {
  var permis = PropertiesService.getScriptProperties().getProperty('SYNC_LLISTES');
  var quants;
  try {
    quants = ScriptApp.getProjectTriggers().filter(function (t) {
      return t.getHandlerFunction() === 'grupsSincronitzaAuto';
    }).length;
  } catch (e) {
    if (_faltaPermisDisparadors_(e)) { Logger.log(_comManifestVell_()); return _comManifestVell_(); }
    quants = '(no s han pogut mirar: ' + e.message + ')';
  }
  var r = grupsSincronitzaSiCal(SpreadsheetApp.getActiveSpreadsheet());
  var txt = 'Permis (SYNC_LLISTES): ' + (permis || '(no posat)') +
            '\nDisparadors posats: ' + quants +
            '\nCada: ' + SYNC_CADA_MINUTS + ' minuts' +
            '\nAra mateix: ' + (r.ok === false ? 'ERROR ' + r.error
              : (r.calia ? 'hi havia canvis i els he portat' : 'el full de l escola no ha canviat, no calia fer res')) +
            '\n' + JSON.stringify(r, null, 2);
  Logger.log(txt);
  return txt;
}

/* ============================================================
   L'IDENTIFICADOR PERMANENT DE CADA ALUMNE
   ------------------------------------------------------------
   Fins al setembre del 2026, l'app identificava cada alumne pel
   NÚMERO DE FILA del full "Grups" (`rowId: i+2`). D'aquest
   número hi penjaven les observacions, les entrevistes, les
   incompatibilitats de seient i les notes compartides.

   Això vol dir que si algú esborrava una fila, tots els de sota
   pujaven una posició i l'observació d'un nen passava a ser
   d'un altre. Sense error i sense avís. En Pol ho va veure venir
   abans que passés, mirant com s'actualitzen els fulls copia de
   l'escola.

   Ara cada alumne té un codi propi a la columna O que NO CANVIA
   MAI: ni si canvia de fila, ni si es reordena la llista, ni si
   li corregeixen un accent al cognom.

   ⚠ REGLA: el NOM serveix per aparellar amb els documents de
   l'escola. L'UID serveix per identificar-lo dins de l'app.
   No s'han de barrejar mai.
   ============================================================ */

/* Un codi curt, únic i que no vol dir res. Que no vulgui dir res és a
   posta: si portés el nom o el curs, deixaria de ser vàlid el dia que
   canviessin. */
function _uidNou_() {
  var lletres = 'abcdefghijkmnpqrstuvwxyz23456789';   // sense l/1/o/0, que es confonen
  var s = '';
  for (var i = 0; i < 10; i++) s += lletres.charAt(Math.floor(Math.random() * lletres.length));
  /* ⚠ Un codi tot de xifres es confondria amb un número de fila.
     `_filaDeClau_` entén que una clau `/^\d+$/` és una fila de les d'abans
     dels codis, i llavors escriuria fora de lloc. De 32 caràcters n'hi ha 8
     de xifra: la probabilitat és d'1 entre un milió per alumne, però costa
     una línia evitar-ho i el preu de l'atzar aquí és escriure les dades
     d'un nen a la fila d'un altre. Trobat al QA de l'11/9/2026. */
  if (/^\d+$/.test(s)) return _uidNou_();
  return s;
}

/* Reparteix identificadors als alumnes que encara no en tenen.
   Idempotent: passar-hi dues vegades no canvia res del que ja hi era. */
function grupsAssignaUids(gss, grup, prova) {
  var sh = gss.getSheetByName(grup);
  if (!sh) return { grup: grup, error: 'no existeix' };
  var lr = sh.getLastRow();
  if (lr < 2) return { grup: grup, posats: 0, jaEnTenien: 0 };

  var vals = sh.getRange(2, 1, lr - 1, COL_UID).getValues();
  var usats = {}, posats = 0, jaEnTenien = 0, nous = [];
  vals.forEach(function (r) {
    var u = String(r[COL_UID - 1] || '').trim();
    if (u) usats[u] = true;
  });
  vals.forEach(function (r, i) {
    var buit = !String(r[0] || '').trim() && !String(r[1] || '').trim();
    var u = String(r[COL_UID - 1] || '').trim();
    if (buit) { nous.push(['']); return; }        // fila sense alumne: es deixa buida
    if (u) { jaEnTenien++; nous.push([u]); return; }
    do { u = _uidNou_(); } while (usats[u]);
    usats[u] = true; posats++;
    nous.push([u]);
  });
  if (!prova && posats) {
    sh.getRange(2, COL_UID, nous.length, 1).setValues(nous);
    _oblidaMapaUids_();
  }
  return { grup: grup, posats: posats, jaEnTenien: jaEnTenien };
}

/* El pont entre el món vell (files) i el nou (uids), per a un grup.
   Torna { perFila: {12:'a7k…'}, perUid: {'a7k…':12} }. */
/* El mapa es demana diverses vegades dins d'una mateixa crida (alumnes,
   observacions, entrevistes…). Llegir-lo cada cop eren viatges a Google
   per res: es recorda mentre dura l'execució, que a l'Apps Script són
   segons. */
var _mapaUidsCache = {};

function _grupMapaUids_(gss, grup) {
  var clauCache = gss.getId ? (gss.getId() + '|' + grup) : ('x|' + grup);
  if (_mapaUidsCache[clauCache]) return _mapaUidsCache[clauCache];
  var sh = gss.getSheetByName(grup);
  var buit = { perFila: {}, perUid: {} };
  if (!sh) return buit;
  var lr = sh.getLastRow();
  if (lr < 2) return buit;
  var vals = sh.getRange(2, 1, lr - 1, COL_UID).getValues();
  var m = { perFila: {}, perUid: {} };
  vals.forEach(function (r, i) {
    var u = String(r[COL_UID - 1] || '').trim();
    if (!u) return;
    var fila = i + 2;
    m.perFila[fila] = u;
    m.perUid[u] = fila;
  });
  _mapaUidsCache[clauCache] = m;
  return m;
}

/* Qui escriu codis al full ha de buidar el record, o el següent que el
   demani tindrà el d'abans. */
function _oblidaMapaUids_() { _mapaUidsCache = {}; }

/* Una clau desada pot ser vella (un número de fila) o nova (un uid).
   Això la torna sempre com a uid, perquè res no es perdi pel camí
   mentre dura la convivència. */
function _clauAUid_(clau, mapa) {
  var k = String(clau);
  if (/^\d+$/.test(k)) return mapa.perFila[k] || k;   // vella: es tradueix
  return k;                                           // ja és un uid
}

/* ── PORTAR EL QUE JA HI HA AL MÓN DELS UIDS ─────────────────────────────
   Quatre coses anaven indexades pel número de fila:
     1. `obs_<grup>`            observacions   (full COMPARTIT)
     2. `entrevistes_<grup>`    entrevistes    (full de la MESTRA)
     3. `noAmb: [fila,…]`       incompatibilitats de seient (columna N)
     4. `<prefix><grup>|<mat>`  notes compartides (full COMPARTIT)

   Abans de convertir res es desa una CÒPIA del valor original. Si algun
   dia surt que la conversió va malament, es pot recuperar. Amb dades de
   criatures no es fa cap conversió sense xarxa.

   Idempotent: passar-hi dues vegades no torna a convertir el que ja és
   un uid, perquè `_clauAUid_` deixa passar els uids tal com són.       */
function _copiaSeguretat_(ss, clau, valor) {
  if (valor === null || valor === undefined || valor === '') return;
  var quan = Utilities.formatDate(new Date(), _gTz_(), 'yyyyMMdd');
  sheetSetJSON(ss, '_AppData', 'backup_' + quan + '_' + clau, String(valor));
}

function _migraClaus_(obj, mapa) {
  var fora = {}, convertits = 0, perduts = 0;
  Object.keys(obj || {}).forEach(function (k) {
    var nova = _clauAUid_(k, mapa);
    if (/^\d+$/.test(String(k))) {
      if (nova === String(k)) { perduts++; fora[k] = obj[k]; return; }  // no s'ha trobat: es deixa
      convertits++;
    }
    fora[nova] = obj[k];
  });
  return { obj: fora, convertits: convertits, perduts: perduts };
}

/* El pany ja no cal: des que la lectura tradueix les claus desades a la que
   el navegador espera (`_reclau_`), l'app funciona igual amb les dades sense
   migrar que amb les migrades. Migrar ha deixat de ser una operació delicada
   i ha passat a ser una NETEJA: deixa les dades indexades pel codi en comptes
   de per la fila, que és més clar de llegir al full i estalvia la traducció.
   Es queda com a interruptor per si algun dia s'ha de tornar a tancar. */
var UIDS_ACTIUS = true;

function grupsMigraAUids(ss, prova) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  if (!prova && !UIDS_ACTIUS) {
    return { ok: false, error: 'Encara no toca. L\'app encara busca els alumnes per número de ' +
             'fila: si es converteixen ara, les observacions deixarien de sortir. ' +
             'De moment només la passada en sec.' };
  }

  var lock = LockService.getScriptLock(), tinc = false;
  try { lock.waitLock(120000); tinc = true; } catch (e) {
    return { ok: false, error: 'Hi ha una altra feina en marxa. Torna-ho a provar.' };
  }
  try {
    var resum = { uidsPosats: 0, obs: 0, entrevistes: 0, seients: 0, notes: 0, perduts: 0 };
    var detall = [];

    GRUPS_PRIMARIA.forEach(function (grup) {
      var sh = gss.getSheetByName(grup);
      if (!sh || sh.getLastRow() < 2) return;

      // 1) Repartir uids
      var u = grupsAssignaUids(gss, grup, prova);
      resum.uidsPosats += u.posats || 0;
      // En passada en sec encara no hi són al full: es simula el mapa
      var mapa = _grupMapaUids_(gss, grup);
      if (prova && u.posats) {
        var lr = sh.getLastRow();
        var noms = sh.getRange(2, 1, lr - 1, 2).getValues();
        noms.forEach(function (r, i) {
          var fila = i + 2;
          if (!mapa.perFila[fila] && (String(r[0] || '').trim() || String(r[1] || '').trim())) {
            mapa.perFila[fila] = '(nou)';
          }
        });
      }

      var d = { grup: grup, uids: u.posats, obs: 0, entrevistes: 0, seients: 0, notes: 0, perduts: 0 };

      // 2) Observacions (full compartit)
      var vo = sheetGetJSON(gss, '_AppData', 'obs_' + grup);
      if (vo) {
        try {
          var mo = _migraClaus_(JSON.parse(vo), mapa);
          d.obs = mo.convertits; d.perduts += mo.perduts;
          if (!prova && mo.convertits) {
            _copiaSeguretat_(gss, 'obs_' + grup, vo);
            sheetSetJSON(gss, '_AppData', 'obs_' + grup, JSON.stringify(mo.obj));
          }
        } catch (e) {}
      }

      // 3) Entrevistes (full de la mestra)
      var ve = sheetGetJSON(ss, '_AppData', _entrClauDet_(grup));
      if (ve) {
        try {
          var me = _migraClaus_(JSON.parse(ve), mapa);
          d.entrevistes = me.convertits; d.perduts += me.perduts;
          if (!prova && me.convertits) {
            _copiaSeguretat_(ss, _entrClauDet_(grup), ve);
            sheetSetJSON(ss, '_AppData', _entrClauDet_(grup), JSON.stringify(me.obj));
          }
        } catch (e) {}
      }

      // 4) Incompatibilitats de seient (columna N de cada alumne)
      var lr2 = sh.getLastRow();
      if (lr2 >= 2) {
        var col = sh.getRange(2, 14, lr2 - 1, 1).getValues();
        var canviat = false;
        var noves = col.map(function (r) {
          var txt = String(r[0] || '').trim();
          if (!txt) return [''];
          try {
            var o = JSON.parse(txt);
            if (o && o.noAmb && o.noAmb.length) {
              var abans = JSON.stringify(o.noAmb);
              o.noAmb = o.noAmb.map(function (x) { return _clauAUid_(x, mapa); });
              if (JSON.stringify(o.noAmb) !== abans) { canviat = true; d.seients++; }
            }
            return [JSON.stringify(o)];
          } catch (e) { return [txt]; }
        });
        if (!prova && canviat) {
          _copiaSeguretat_(gss, 'seients_' + grup, JSON.stringify(col.map(function (r) { return r[0]; })));
          sh.getRange(2, 14, noves.length, 1).setValues(noves);
        }
      }

      // 5) Notes compartides (full compartit, una clau per assignatura)
      var totes = sheetGetAll(gss, '_AppData');
      Object.keys(totes).forEach(function (k) {
        if (k.indexOf(NOTESCOMP_PREFIX + grup + '|') !== 0) return;
        try {
          var o = JSON.parse(totes[k]);
          if (!o || !o.alumnes) return;
          var mn = _migraClaus_(o.alumnes, mapa);
          if (mn.convertits) {
            d.notes += mn.convertits; d.perduts += mn.perduts;
            if (!prova) {
              _copiaSeguretat_(gss, k, totes[k]);
              o.alumnes = mn.obj;
              sheetSetJSON(gss, '_AppData', k, JSON.stringify(o));
            }
          }
        } catch (e) {}
      });

      resum.obs += d.obs; resum.entrevistes += d.entrevistes;
      resum.seients += d.seients; resum.notes += d.notes; resum.perduts += d.perduts;
      if (d.uids || d.obs || d.entrevistes || d.seients || d.notes) detall.push(d);
    });

    return { ok: true, prova: !!prova, resum: resum, grups: detall };
  } finally { if (tinc) { try { lock.releaseLock(); } catch (e) {} } }
}

/* ── EL PONT: UNA CLAU, UNA FILA ─────────────────────────────────────────
   A partir d'ara, el que viatja entre el servidor i el navegador com a
   `rowId` és EL CODI de l'alumne, no el número de fila. El navegador no se
   n'ha d'assabentar: per a ell sempre ha estat una caixa negra que passa
   d'una banda a l'altra.

   Aquí es tradueix la caixa negra a fila de debò, i s'accepten LES DUES
   coses mentre duri la convivència:
     · un codi ("k7m3q…")  → es busca a la columna O
     · un número ("12")    → és una clau antiga: la fila, tal qual
   Així res es trenca ni abans ni després de la migració.            */
function _filaDeClau_(gss, grup, clau) {
  var k = String(clau == null ? '' : clau).trim();
  if (!k) return -1;
  if (/^\d+$/.test(k)) return parseInt(k, 10);          // clau antiga: ja és la fila
  var m = _grupMapaUids_(gss, grup);
  return m.perUid[k] || -1;
}

/* La clau que s'ha de fer servir per DESAR: sempre el codi si es pot.
   Si l'alumne encara no en té (abans de la migració), es queda la fila,
   i el dia que es migri es traduirà. */
function _clauDeFila_(gss, grup, fila) {
  var m = _grupMapaUids_(gss, grup);
  return m.perFila[String(fila)] || String(fila);
}

/* ── LLEGIR SEMPRE AMB LA CLAU QUE EL NAVEGADOR ESPERA ───────────────────
   El que hi ha desat pot estar indexat per fila (com sempre) o per codi
   (ja migrat). El navegador, en canvi, sempre demanarà pel que li hem
   donat a `getGrupAlumnes`.

   Això tradueix les claus desades a la clau que toca ARA. Amb això, l'app
   funciona igual abans, durant i després de la migració, i migrar deixa
   de ser una operació delicada: passa a ser una neteja.                */
function _reclau_(gss, grup, obj) {
  if (!obj || typeof obj !== 'object') return obj || {};
  var m = _grupMapaUids_(gss, grup);
  var fora = {};
  Object.keys(obj).forEach(function (k) {
    var nova = k;
    if (/^\d+$/.test(String(k)) && m.perFila[String(k)]) nova = m.perFila[String(k)];
    fora[nova] = obj[k];
  });
  return fora;
}

/* ============================================================
   FUNCIONS PER EXECUTAR DES DE L'EDITOR
   ------------------------------------------------------------
   L'editor del Apps Script només pot executar funcions SENSE
   arguments. Aquestes hi són perquè en Pol no hagi d'enganxar
   res per fer una comprovació: es trien al desplegable de dalt
   i es clica Executar. El resultat surt al registre.

   Cap d'aquestes toca res: totes són passades EN SEC.
   ============================================================ */

/* Què faria la neteja dels codis d'alumne, sense fer-la. */
function provaCodis() {
  var r = grupsMigraAUids(SpreadsheetApp.getActiveSpreadsheet(), true);
  Logger.log(JSON.stringify(r, null, 2));
  return r;
}

/* Què faria portar les llistes de l'escola al full "Grups", sense fer-ho.
   També diu com ha aparellat les pestanyes dels dos fulls. */
function provaLlistes() {
  var r = grupsSincronitza(SpreadsheetApp.getActiveSpreadsheet(), true);
  Logger.log(JSON.stringify(r, null, 2));
  return r;
}

/* ⚠ AQUESTA SÍ QUE TOCA LES DADES. Es diu així de lleig a posta, perquè al
   desplegable de l'editor no es cliqui per error al costat de provaCodis().

   Abans d'executar-la cal haver DESPLEGAT una versió nova, no només desat:
   si el que serveix l'app és codi antic, no sabrà llegir les claus noves i
   les observacions no li sortiran. Per això ho comprova ella mateixa. */
function migraCodisDEBO() {
  _nomesJo_('Migrar els codis');
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var r = grupsMigraAUids(ss, false);
  Logger.log(JSON.stringify(r, null, 2));
  if (r && r.ok) {
    Logger.log('');
    Logger.log('FET. Si a l\'app no et surten les observacions, és que encara');
    Logger.log('serveix codi antic: torna-hi i desplega una versió nova.');
    Logger.log('Les còpies de seguretat són al full ocult _AppData, amb');
    Logger.log('claus que comencen per "backup_".');
  }
  return r;
}

/* ============================================================
   DEIXAR EL FULL "GRUPS" LLEST PER A TOTHOM
   ------------------------------------------------------------
   Fa dues coses seguides:
     1. Treu les dades de PROVA (les columnes que omple l'app,
        les observacions i les entrevistes). En Pol va dir que
        res d'això és real.
     2. Porta els alumnes de la llista de l'escola a les 18
        pestanyes, perquè cada tutora hi trobi els seus.

   ⚠ ES NEGA A NETEJAR SI NO POT OMPLIR. Si les pestanyes dels
   dos fulls no s'aparellen, para abans de tocar res: val més
   deixar-ho com estava que deixar el full buit.

   Els codis dels alumnes (columna O) NO es toquen mai: són
   justament el que no ha de canviar.
   ============================================================ */
function grupsPrepara(ss, prova) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var llistes;
  try { llistes = SpreadsheetApp.openById(LLISTES_ID); }
  catch (e) { return { ok: false, error: 'No s\'ha pogut obrir el full de llistes: ' + e.message }; }

  // Primer de tot: es poden aparellar les pestanyes? Si no, no es toca res.
  var ap = _llistesAparella_(llistes);
  var quantes = Object.keys(ap.parelles).length;
  if (!quantes) {
    return { ok: false,
      error: 'No he sabut aparellar cap pestanya, així que no toco res. ' +
             'Al full de llistes hi ha: ' + ap.nomsOrigen.join(', ') + '. ' +
             'I al full Grups hi busco: ' + GRUPS_PRIMARIA.join(', ') + '.',
      pestanyesOrigen: ap.nomsOrigen, senseParella: ap.sense };
  }

  var lock = LockService.getScriptLock(), tinc = false;
  try { lock.waitLock(120000); tinc = true; }
  catch (e) { return { ok: false, error: 'Hi ha una altra feina en marxa.' }; }
  try {
    var net = { files: 0, claus: 0 };

    // 1) Netejar les proves
    GRUPS_PRIMARIA.forEach(function (grup) {
      var sh = gss.getSheetByName(grup);
      if (!sh) return;
      var lr = sh.getLastRow();
      if (lr >= 2) {
        // Columnes D–N: tot el que escriu l'app. La O (el codi) NO es toca.
        var buides = [];
        for (var i = 0; i < lr - 1; i++) buides.push(['', '', '', '', '', '', '', '', '', '', '']);
        var teRes = sh.getRange(2, 4, lr - 1, 11).getValues()
          .some(function (r) { return r.some(function (c) { return String(c || '').trim(); }); });
        if (teRes) {
          net.files += lr - 1;
          if (!prova) sh.getRange(2, 4, lr - 1, 11).setValues(buides);
        }
      }
      // Observacions i entrevistes de proves
      /* El farcell vell I les cel·les d'un nen cadascuna: si se n'oblidessin,
         una app acabada d'instal·lar arrossegaria observacions de proves. */
      ['obs_' + grup].concat(Object.keys(_appDataPrefix_(gss, '_AppData', 'obs_' + grup + '#')))
        .forEach(function (k) {
          if (sheetGetJSON(gss, '_AppData', k)) { net.claus++; if (!prova) sheetSetJSON(gss, '_AppData', k, ''); }
        });
      var ke = _entrClauDet_(grup);
      if (sheetGetJSON(ss, '_AppData', ke)) { net.claus++; if (!prova) sheetSetJSON(ss, '_AppData', ke, ''); }
      /* I el text de cada entrevista (eina d'entrevistes, v404): sense la
         llista, quedaria orfe i sense ningú que el pogués esborrar. */
      Object.keys(_appDataPrefix_(ss, '_AppData', 'entrevistaDet_' + grup + '#')).forEach(function (kc) {
        if (sheetGetJSON(ss, '_AppData', kc)) { net.claus++; if (!prova) sheetSetJSON(ss, '_AppData', kc, ''); }
      });
    });
    _oblidaMapaUids_();

    // 2) Omplir des de la llista de l'escola
    var resultats = [];
    Object.keys(ap.parelles).forEach(function (g) {
      resultats.push(_grupsFusiona_(gss, g, ap.parelles[g], prova));
    });
    _oblidaMapaUids_();

    // 3) Que tothom tingui codi, i ordenar per cognom
    var uids = 0, ordenats = 0;
    if (!prova) GRUPS_PRIMARIA.forEach(function (g) {
      uids += (grupsAssignaUids(gss, g, false).posats || 0);
      ordenats += (grupsOrdena(ss, gss, g, false).mogudes || 0);
    });

    var tot = { afegits: 0, jaHiEren: 0 };
    resultats.forEach(function (r) { tot.afegits += r.afegits || 0; tot.jaHiEren += r.jaHiEren || 0; });

    return { ok: true, prova: !!prova, pestanyesAparellades: quantes,
             netejat: net, alumnes: tot, codisNous: uids, filesOrdenades: ordenats,
             senseParella: ap.sense,
             grups: resultats.map(function (r) {
               return { grup: r.grup, alumnes: (r.jaHiEren || 0) + (r.afegits || 0) };
             }) };
  } finally { if (tinc) { try { lock.releaseLock(); } catch (e) {} } }
}

/* Per a l'editor: mirar sense tocar res. */
function provaPrepararGrups() {
  var r = grupsPrepara(SpreadsheetApp.getActiveSpreadsheet(), true);
  Logger.log(JSON.stringify(r, null, 2));
  return r;
}

/* ⚠ AQUESTA TOCA EL FULL: neteja les proves i omple els 18 grups. */
function preparaGrupsDEBO() {
  _nomesJo_('Preparar els grups');
  var r = grupsPrepara(SpreadsheetApp.getActiveSpreadsheet(), false);
  Logger.log(JSON.stringify(r, null, 2));
  return r;
}

/* ============================================================
   ELS ALUMNES, PER ORDRE ALFABÈTIC DE COGNOM
   ------------------------------------------------------------
   Això abans hauria estat impensable: quan un alumne s'identificava
   pel número de fila, ordenar el full barrejava les observacions
   de tota la classe. Ara que cada alumne porta el seu codi, les
   files poden anar on calgui.

   ⚠ Es mou la FILA SENCERA (les 15 columnes), no només el nom:
   si es moguessin només els noms, cada nen es quedaria amb el PI
   i l'EAP del que abans hi havia en aquella fila.

   Per seguretat, abans d'ordenar s'assegura que tothom té codi i
   que no queda cap dada indexada per fila. Si en quedés i
   ordenéssim, aquella dada passaria a un altre nen.
   ============================================================ */

/* Per comparar cognoms en català: sense accents ni majúscules, i els
   números al final (perquè "Àlvarez" i "Alvarez" quedin junts). */
function _clauOrdre_(cognom, nom) {
  var s = String(cognom || '') + ' ' + String(nom || '');
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}

function grupsOrdena(ss, gss, grup, prova) {
  var sh = gss.getSheetByName(grup);
  if (!sh) return { grup: grup, error: 'no existeix' };
  var lr = sh.getLastRow();
  if (lr < 3) return { grup: grup, mogudes: 0 };      // 0 o 1 alumne: res a fer

  // Que ningú es quedi sense codi, i que no hi hagi dades per fila.
  grupsAssignaUids(gss, grup, false);
  _oblidaMapaUids_();

  var ample = Math.max(sh.getLastColumn(), GRUP_HEADERS.length);
  var files = sh.getRange(2, 1, lr - 1, ample).getValues();

  // Es queden fora les files buides: no s'ordenen ni es perden.
  var amb = [], buides = [];
  files.forEach(function (r) {
    var te = String(r[0] || '').trim() || String(r[1] || '').trim();
    (te ? amb : buides).push(r);
  });

  var abans = amb.map(function (r) { return String(r[COL_UID - 1] || ''); }).join('|');
  amb.sort(function (a, b) {
    var ka = _clauOrdre_(a[1], a[0]), kb = _clauOrdre_(b[1], b[0]);
    return ka < kb ? -1 : (ka > kb ? 1 : 0);
  });
  var despres = amb.map(function (r) { return String(r[COL_UID - 1] || ''); }).join('|');
  if (abans === despres) return { grup: grup, mogudes: 0 };   // ja estava ordenat

  var mogudes = 0;
  amb.forEach(function (r, i) { if (String(r[COL_UID - 1] || '') !== abans.split('|')[i]) mogudes++; });

  if (!prova) {
    sh.getRange(2, 1, amb.concat(buides).length, ample).setValues(amb.concat(buides));
    _oblidaMapaUids_();
  }
  return { grup: grup, mogudes: mogudes, alumnes: amb.length };
}

/* Ordena els 18 grups. */
function grupsOrdenaTots(ss, prova) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var lock = LockService.getScriptLock(), tinc = false;
  try { lock.waitLock(120000); tinc = true; }
  catch (e) { return { ok: false, error: 'Hi ha una altra feina en marxa.' }; }
  try {
    var out = [], total = 0;
    GRUPS_PRIMARIA.forEach(function (g) {
      var r = grupsOrdena(ss, gss, g, prova);
      if (r.mogudes) { out.push(r); total += r.mogudes; }
    });
    return { ok: true, prova: !!prova, filesMogudes: total, grups: out };
  } finally { if (tinc) { try { lock.releaseLock(); } catch (e) {} } }
}

/* Per a l'editor. */
function ordenaGrupsDEBO() {
  _nomesJo_('Ordenar els grups');
  var r = grupsOrdenaTots(SpreadsheetApp.getActiveSpreadsheet(), false);
  Logger.log(JSON.stringify(r, null, 2));
  return r;
}

/* ============================================================
   DE QUIN NEN PARLA AQUESTA CASELLA?
   ------------------------------------------------------------
   El document de fitxes de grup de l'escola anomena les criatures
   com se'ls crida a classe, no com consten a la llista oficial:

     · "Nelia"  és l'Oseyomon NELIA Ebosele   (el segon nom)
     · "Tiwa"   és l'Oghenekevwe TIWA ...     (el segon nom)
     · "Mamad"  és en Mamadou-Lamine Sidibe     (escurçat)
     · "Nerea P" desfà l'empat amb l'altra Nerea del grup
     · "Ernast B" és l'Ernest, amb una lletra picada de més

   Buscar per la columna "Nom" fallaria en 71 de 143 files.

   ⚠ LA REGLA D'OR: si no està CLAR de qui es parla, no s'endevina.
   Una assignació equivocada aquí no és un número mal posat: és el
   PI d'una criatura a la fitxa d'una altra. Val més deixar-ho
   sense assignar i que surti a la llista de dubtes.
   ============================================================ */

/* Trosseja un nom en paraules comparables, sense accents ni guions.
   "Mamadou-Lamine" → ["mamadou","lamine"] */
function _mots_(s) {
  return String(s == null ? '' : s)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    .split(' ').filter(function (m) { return m.length > 0; });
}

/* Les paraules que no ajuden a distingir ningú. */
var MOTS_BUITS = { 'de': 1, 'del': 1, 'dels': 1, 'la': 1, 'el': 1, 'i': 1, 'y': 1, 'da': 1, 'dos': 1 };

function _motsUtils_(s) {
  return _mots_(s).filter(function (m) { return !MOTS_BUITS[m]; });
}

/* Prepara la llista d'un grup per poder-hi buscar. */
function _quiPrepara_(alumnes) {
  return alumnes.map(function (a) {
    var noms = _motsUtils_(a.nom || a.nomPila);
    var cogs = _motsUtils_(a.cognoms || a.cognom);
    return { ref: a, noms: noms, cogs: cogs, tots: noms.concat(cogs) };
  });
}

/* Qui és "etiqueta" dins d'aquest grup?
   Torna { alumne } si n'hi ha UN de sol, o { dubte: '...' } si no.
   MAI torna un alumne si n'hi podria haver dos. */
function _qui_(preparats, etiqueta, alies) {
  var mots = _motsUtils_(etiqueta);
  if (!mots.length) return { dubte: 'buit' };

  // 0) Un àlies que ja s'ha resolt abans i algú ha confirmat.
  var clauAlies = mots.join(' ');
  if (alies && alies[clauAlies]) {
    var trobat = null;
    preparats.forEach(function (p) { if (p.ref.uid === alies[clauAlies]) trobat = p.ref; });
    if (trobat) return { alumne: trobat, com: 'alies' };
  }

  function noms(cands) {
    return cands.map(function (p) { return p.ref.nom + ' ' + p.ref.cognoms; }).join(' / ');
  }
  function tria(cands, com, perque) {
    if (cands.length === 1) return { alumne: cands[0].ref, com: com };
    if (cands.length > 1) {
      var g = _desempata_(cands, mots);
      if (g) return { alumne: g, com: com + '+desempat' };
      return { dubte: perque + ': ' + noms(cands) };
    }
    return null;
  }

  // 1) Totes les paraules de l'etiqueta són del nom o del cognom.
  //    Cobreix "Teo Mestres", "Pere Genover" i també "Nelia" tota sola.
  var r = tria(preparats.filter(function (p) {
    return mots.every(function (m) { return p.tots.indexOf(m) >= 0; });
  }), 'exacte', 'n\'hi ha ' + '' + 'més d\'un que hi encaixa');
  if (r) return r;

  // 2) "Nerea P", "Gabri R": nom + inicial del cognom.
  //    Es mira PRIMER la inicial del PRIMER cognom, que és com ho escriu
  //    tothom. Si es miressin tots els cognoms alhora, la Nerea Morell
  //    PALAU també quadraria amb "Nerea P" i no en podríem triar cap.
  if (mots.length === 2 && mots[1].length === 1) {
    var elNom = function (p) { return _quadraMot_(p.noms, mots[0]); };
    r = tria(preparats.filter(function (p) {
      return elNom(p) && p.cogs.length && p.cogs[0].charAt(0) === mots[1];
    }), 'inicial', 'la inicial no desfà l\'empat');
    if (r) return r;
    r = tria(preparats.filter(function (p) {
      return elNom(p) && p.cogs.some(function (c) { return c.charAt(0) === mots[1]; });
    }), 'inicial', 'la inicial no desfà l\'empat');
    if (r) return r;
  }

  // 3) "M. Antonia": inicial del nom + la resta.
  if (mots.length >= 2 && mots[0].length === 1) {
    var resta = mots.slice(1);
    r = tria(preparats.filter(function (p) {
      return p.noms.some(function (n) { return n.charAt(0) === mots[0]; }) &&
             resta.every(function (m) { return _quadraMot_(p.tots, m); });
    }), 'inicial del nom', 'la inicial del nom no desfà l\'empat');
    if (r) return r;
  }

  // 4) Escurçat: "Vak" per "Vakhtang", "Mamad" per "Mamadou", "Gabri Prados"
  //    per "Gabriel Prados". Amb tres lletres n'hi ha prou PERQUÈ després
  //    s'exigeix que no hi encaixi ningú més: "Rosa" no passaria d'aquí en
  //    un grup amb una Rosalia i una Rosalinda.
  if (mots.every(function (m) { return m.length >= 3; })) {
    r = tria(preparats.filter(function (p) {
      return mots.every(function (m) { return _quadraMot_(p.tots, m); });
    }), 'escurçat', 'l\'escurçat encaixa amb més d\'un');
    if (r) return r;
  }

  // 5) Una lletra picada: "Ernast" per "Ernest", "Cardoso" per "Cardozo".
  r = tria(preparats.filter(function (p) {
    return mots.every(function (m) {
      return p.tots.some(function (t) { return t === m || (m.length >= 5 && _distancia1_(m, t)); });
    });
  }), 'quasi', 'tots dos s\'hi assemblen');
  if (r) return r;

  // 6) L'últim recurs: una part del nom quadra i la resta no s'assembla a
  //    ningú més del grup. És el cas del "Kofi Nyrako", que és en Kofi
  //    NYARKO amb el cognom mal escrit. ⚠ Només val si NOMÉS UN nen del
  //    grup té res a veure amb l'etiqueta: si en toca dos, vol dir que a
  //    la casella hi ha dos nens ("Alasane Tiwa") i no se n'ha de triar cap.
  if (mots.length >= 2) {
    var toquen = [];
    preparats.forEach(function (p) {
      var n = mots.filter(function (m) {
        return m.length >= 3 && p.tots.some(function (t) {
          return t.indexOf(m) === 0 || (m.length >= 5 && _distancia1_(m, t));
        });
      }).length;
      if (n > 0) toquen.push({ p: p, n: n });
    });
    if (toquen.length === 1 && toquen[0].n * 2 >= mots.length) {
      return { alumne: toquen[0].p.ref, com: 'parcial' };
    }
    if (toquen.length > 1) {
      // Potser no és un nom mal escrit: són DOS NENS en una casella.
      // "Alasane Tiwa" a 3r A són l'Alassane i la Tiwa, que comparteixen
      // adaptació. Val només si cada paraula toca un nen DIFERENT i no
      // en sobra cap: si dues paraules apuntessin al mateix nen, seria
      // un nom sol i no una llista.
      /* ⚠ I cada paraula ha de ser un NOM DE PILA, no un cognom.

         Al 4t C el document diu «Hiba el Berrada» al suport de biblioteca.
         A la classe hi ha la Hiba El CHAABANE i l'Amal El BERRADA: el nom
         d'una amb el cognom de l'altra. Mirant nom i cognoms alhora, això
         semblava una llista de dues nenes i totes dues rebien el suport —una
         d'elles sense que el document ho digui enlloc. És el pitjor cas que
         hi ha, i el va trobar el repàs del 6/9/2026.

         Una llista de debò («Alasane Tiwa» a 3r A) són dos noms de pila. Si un
         dels mots és un cognom, allò és UN nom i prou —i si toca dos nens,
         no se sap de qui és: val més no escriure-ho a ningú. */
      var perMot = mots.map(function (m) {
        return preparats.filter(function (p) {
          return p.noms.some(function (t) {
            return t === m || (m.length >= 3 && t.indexOf(m) === 0) ||
                   (m.length >= 5 && _distancia1_(m, t));
          });
        });
      });
      if (perMot.every(function (l) { return l.length === 1; })) {
        var uids = {}, llista = [];
        perMot.forEach(function (l) {
          if (!uids[l[0].ref.uid]) { uids[l[0].ref.uid] = 1; llista.push(l[0].ref); }
        });
        if (llista.length === mots.length) return { alumnes: llista, com: 'llista' };
      }
      return { dubte: 'l\'etiqueta toca ' + toquen.length + ' nens: ' +
                      toquen.map(function (x) { return x.p.ref.nom + ' ' + x.p.ref.cognoms; }).join(' / ') };
    }
  }

  return { dubte: 'no trobo ningú que s\'hi assembli' };
}

/* Una paraula de l'etiqueta quadra amb alguna del nen: igual, o el seu
   començament ("vak" → "vakhtang"). */
function _quadraMot_(llista, m) {
  return llista.some(function (t) { return t === m || (m.length >= 3 && t.indexOf(m) === 0); });
}

/* Quan n'hi ha més d'un que hi encaixa, dues regles desfan l'empat.
   Si no el desfan, NO es tria ningú: val més un dubte que una fitxa
   equivocada.

   1a — qui hi encaixa pel NOM guanya qui només hi encaixa pel COGNOM.
        "Youssef" és el nom d'en Youssef Alaoui i el segon cognom d'en
        Ilias Naciri Youssef. Quan una mestra escriu "Youssef", parla del
        primer.
   2a — qui el porta com a PRIMER nom guanya qui el porta de segon.
        "Valentina" és la Valentina Rivas, no la Daniela Valentina. */
function _desempata_(cands, mots) {
  var perNom = cands.filter(function (p) {
    return mots.every(function (m) { return _quadraMot_(p.noms, m); });
  });
  if (perNom.length === 1) return perNom[0].ref;

  var base = perNom.length ? perNom : cands;
  var primer = base.filter(function (p) {
    return p.noms.length && (p.noms[0] === mots[0] ||
           (mots[0].length >= 3 && p.noms[0].indexOf(mots[0]) === 0));
  });
  if (primer.length === 1) return primer[0].ref;
  return null;
}

/* Dues paraules que es diferencien en una sola lletra (canviada,
   posada o treta). No és una distància d'edició completa: no cal. */
function _distancia1_(a, b) {
  if (a === b) return true;
  var la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  if (la === lb) {
    var dif = 0;
    for (var i = 0; i < la; i++) if (a.charAt(i) !== b.charAt(i)) { dif++; if (dif > 1) return false; }
    return dif === 1;
  }
  var llarg = la > lb ? a : b, curt = la > lb ? b : a;
  for (var j = 0, k = 0, saltat = false; j < llarg.length; j++) {
    if (llarg.charAt(j) === curt.charAt(k)) { k++; }
    else { if (saltat) return false; saltat = true; }
  }
  return true;
}

/* ============================================================
   LES FITXES DE GRUP DE L'ESCOLA
   ------------------------------------------------------------
   El document on les mestres apunten els aspectes de cada alumne.
   NO és una taula: són 18 fitxes, i cada fitxa guarda la
   informació al revés del que necessita l'app —

     camp → llista de noms      ("PI Català: Salma, Jyoti i Ilias")
     i l'app vol
     alumne → camps

   O sigui que s'ha d'invertir. I abans d'invertir res, s'ha de
   saber de quin nen parla cada casella, que és la feina de
   _qui_() aquí sobre.

   ⚠ Res d'aquí no es llegeix per POSICIÓ. El grup surt de la
   casella "Grup Classe:", no del nom ni de l'ordre de la
   pestanya; i les seccions, del text de l'etiqueta. Si l'escola
   mou una pestanya o hi insereix una columna, ha de seguir
   funcionant.
   ============================================================ */

var FITXES_ID = '1muxIeGoux6wG4gMZ7Xus58ULG-99Wsb0H3yONzCHKUo';

/* El full de contactes de la secretaria. Va AQUÍ, com el de les fitxes i el
   de les llistes, i no a una propietat del projecte de cada mestra: és un
   full de sol per a tota l'escola. Si un dia canvia i visqués a la propietat
   de cadascuna, caldria entrar al projecte d'una per una per canviar-lo
   —vint-i-tantes visites per un ID. Aquí es canvia un cop i arriba a totes. */
var CONTACTES_ID_ESCOLA = '1RaISWEPb-7q0VlIfM_n-lNK6fhV1FoMr5Zt_ak6ckQA';

/* El full de salut, al·lèrgies i dietes de direcció (la còpia d'en Pol, que
   s'actualitza sola quan direcció toca l'original). Va aquí, com el de
   contactes: és un de sol per a tota l'escola i canviant-lo aquí arriba a
   totes les apps alhora. Veure SALUT, AL·LÈRGIES I DIETES més avall. */
var SALUT_ID_ESCOLA = '1xIqNlwPt6wTGFGjjAus6dKAHCGZ6v4iQYy1mk0XB7yE';

function _fnorm_(s) {
  return String(s == null ? '' : s)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    // ⚠ L'apòstrof compta com un espai. Sense això, "Aula d'acollida" mai no
    // era igual a "aula d acollida" i tota una comparació del codi era
    // lletra morta: aquelles caselles queien a la secció que tocava per
    // atzar. Es va veure a la passada en sec, no llegint el codi.
    .toLowerCase().replace(/['’]/g, ' ').replace(/\s+/g, ' ').trim();
}

/* Els suports que rep un nen. No son cap seccio: son una llista de noms,
   i el que diuen es de cada alumne. */
var FITXA_SUPORTS = {
  'aula d acollida': 'Aula d\'acollida',
  'suport biblioteca escola': 'Suport biblioteca',
  'biblioteca (beet) candidats': 'Biblioteca (BEET)',
  'alumnes biblioteca': 'Biblioteca',
  'suport tsae': 'Suport TSAE',
};

/* Les etiquetes que obren una secció. */
var FITXA_SECCIONS = {
  'trastorns': 'trastorns',
  'informes eap': 'eap',
  'informes eap (nese + nee)': 'eap',
  'pi': 'pi',
  'adaptacions': 'am',
  'altres observacions': 'obs',
  'observacions': 'obs',
  'altres': 'grup',
};

/* Llegeix UNA fitxa. Torna null si aquella pestanya no n'és una. */
function _fitxaLlegeix_(sh) {
  var d;
  try { d = sh.getDataRange().getValues(); } catch (e) { return null; }
  if (!d || !d.length) return null;

  // 1) Trobar "Grup Classe:" — d'aquí surt el grup I la columna de les etiquetes
  var fila = -1, colEtiq = -1, grup = '';
  for (var i = 0; i < d.length && fila < 0; i++) {
    for (var j = 0; j < d[i].length; j++) {
      if (_fnorm_(d[i][j]).indexOf('grup classe') === 0) {
        fila = i; colEtiq = j;
        for (var k = j + 1; k < d[i].length; k++) {
          if (String(d[i][k] || '').trim()) { grup = String(d[i][k]).trim(); break; }
        }
        break;
      }
    }
  }
  if (!grup) return null;

  var f = { grup: grup, pestanya: sh.getName(), tutor: '', descripcio: '',
            trastorns: [], eap: [], pi: [], am: [], obs: [], acollida: [], grupCamps: [] };
  var seccio = '';
  var ultimaEtiq = '';   // l'última etiqueta vista: la fan servir les cel·les combinades

  for (var r = fila + 1; r < d.length; r++) {
    var etiq = String(d[r][colEtiq] == null ? '' : d[r][colEtiq]).trim();
    // Les cel·les combinades deixen l'etiqueta buida i el text a la dreta
    var val = '';
    for (var c = colEtiq + 1; c < d[r].length; c++) {
      var t = String(d[r][c] == null ? '' : d[r][c]).trim();
      if (t && val.indexOf(t) < 0) val += (val ? ' ' : '') + t;
    }
    var brut = _fnorm_(etiq).replace(/^\[merged\]\s*/, '').trim();
    // El document mateix ho distingeix: les CAPÇALERES de secció van sense
    // dos punts ("TRASTORNS", "PI", "Adaptacions") i els CAMPS en porten
    // ("TEA:", "Català:"). Cal, perquè "Altres" obre una secció i "Altres:"
    // és un camp de les adaptacions — i si es confonguessin, les
    // adaptacions d'un grup acabarien comptades com a dades de grup.
    var teDosPunts = /:\s*$/.test(brut);
    var e = brut.replace(/:$/, '').trim();
    if (!etiq && !val) continue;

    if (e.indexOf('tutor') === 0) { f.tutor = val; continue; }
    if (e.indexOf('breu descripcio') === 0) { f.descripcio = val; continue; }

    // Una capçalera de secció. Pot portar text a la dreta i no ser cap dada:
    // "TRASTORNS | Carpeta PI 3r" és un recordatori per a la mestra, no un nen.
    var nova = teDosPunts ? null : FITXA_SECCIONS[e];
    if (nova) { seccio = nova; continue; }
    if (!teDosPunts && e.indexOf('altres observacions') === 0) { seccio = 'obs'; continue; }
    if (!teDosPunts && e.indexOf('observacions') === 0 && !val) { seccio = 'obs'; continue; }
    // Els suports no són cap secció: són una llista de qui en rep. I són
    // informació DE CADA NEN, no del grup, o sigui que van a les seves
    // adaptacions: que un alumne vagi a l'aula d'acollida importa tant com
    // que tingui una adaptació de castellà.
    if (FITXA_SUPORTS[e]) {
      // L'aula d'acollida té columna pròpia (en Pol: "necessita una nova
      // categoria, fas el mateix que trastorns"). Els altres suports
      // —biblioteca, BEET, TSAE— són una adaptació més i es queden a AM.
      var onVa = (e === 'aula d acollida') ? f.acollida : f.am;
      onVa.push({ etiqueta: FITXA_SUPORTS[e], valor: val, fila: r + 1 });
      continue;
    }

    if (!val && !etiq) continue;

    // ⚠ CEL·LES COMBINADES. Al document, un "Català:" pot valer per a
    // quatre files: només la primera porta l'etiqueta i la resta arriben
    // buides. Sense això, aquelles files es guardaven amb el camp en blanc
    // i el PI d'aquells alumnes quedava en un ": Youssef nivell I5" que no
    // diu de què és.
    //
    // No es va veure fins a la passada en sec amb les dades de debò: el
    // banc de proves es va fer a partir de l'exportació del document, i
    // aquella DESFÀ les combinacions i repeteix l'etiqueta a cada fila.
    //
    // ⚠ I la secció «Altres» TAMBÉ, que és on més mal feia. Al 3r A el bloc
    // de «Família» ocupa quatre files i només la primera porta el rètol:
    //
    //   Família (pares separats…) | Família Violeta Nadal (es van enfadar…)
    //                             | Jana Codina (pares separats, la mare té…)
    //                             | Alasane (el pare parla castellà, però…)
    //                             | Navjot (moltíssimes absències i retards…)
    //
    // Sense això, de tot aquest bloc només n'arribava la primera fila i la
    // situació familiar de la resta es perdia sencera. Ho va trobar el repàs
    // del 6/9/2026.
    if (!etiq && val && ultimaEtiq &&
        (seccio === 'pi' || seccio === 'am' || seccio === 'trastorns' || seccio === 'grup')) {
      etiq = ultimaEtiq;
    } else if (etiq) {
      ultimaEtiq = etiq;
    }

    var entrada = { etiqueta: etiq, valor: val, fila: r + 1 };

    if (seccio === 'trastorns') f.trastorns.push(entrada);
    else if (seccio === 'eap')  f.eap.push(entrada);
    else if (seccio === 'pi')   f.pi.push(entrada);
    else if (seccio === 'am')   f.am.push(entrada);
    else if (seccio === 'obs')  f.obs.push(entrada);
    else if (seccio === 'grup') f.grupCamps.push({ camp: etiq, valor: val });
  }
  return f;
}

/* Totes les fitxes, aparellades amb els grups de l'app pel que diu
   la casella "Grup Classe:", no per com es digui la pestanya. */
function _fitxesTotes_() {
  var doc = SpreadsheetApp.openById(FITXES_ID);
  var perGrup = {}, sense = [];
  doc.getSheets().forEach(function (sh) {
    var f = _fitxaLlegeix_(sh);
    if (!f) { sense.push(sh.getName()); return; }
    var clau = null;
    GRUPS_PRIMARIA.forEach(function (g) { if (_nomClau_(g, '') === _nomClau_(f.grup, '')) clau = g; });
    if (clau) perGrup[clau] = f; else sense.push(sh.getName() + ' (diu "' + f.grup + '")');
  });
  return { perGrup: perGrup, sense: sense };
}

/* Paraules que comencen en majúscula però no són cap nen. Surten de
   llegir el document de debò: "Possible Emma", "Totes les àrees",
   "Seria ideal per...", "Comencem fent adaptacions...". Sense això,
   cada frase generava un candidat fantasma que tapava els dubtes bons. */
/* ⚠ Aquí NO hi poden anar "intervenció", "derivació", "mare", "pare" ni
   "tutor": al document van seguits del nom d una PERSONA QUE NO ES CAP
   ALUMNE (la Dolors de l EAP, la Glòria logopeda, el tutor de la Llar). Si
   se saltessin, el nom de darrere es prendria per un nen, i el dia que
   coincidís amb el d un alumne li penjaríem el PI d un altre. */
var FITXA_NO_NOMS = {
  // 1 = SALTA-LA: darrere seu hi pot haver un nen de debo.
  possible: 1, possibles: 1, potser: 1, seria: 1, serien: 1, sera: 1,
  mirar: 1, vetllar: 1, vigilar: 1, llegir: 1, cal: 1, caldria: 1, calen: 1,
  totes: 1, tots: 1, tot: 1, tota: 1, nomes: 1, sempre: 1, mai: 1,
  si: 1, no: 1, hi: 1, ja: 1, ara: 1, molt: 1, molta: 1, molts: 1,

  // 2 = ATURA-HO AQUI: darrere seu NO hi ha mai cap nen, i sovint hi ha el
  // nom d una persona adulta. "Intervencio Dolors" es la Dolors de l EAP;
  // "Tutor Jordi Guerrero" es el tutor de la Llar; "Va amb la Gloria" es
  // la logopeda. El dia que un d aquests noms coincideixi amb el d un
  // alumne, li penjariem el PI d un altre. Per aixo la casella no dona res.
  intervencio: 2, derivacio: 2, tutor: 2, tutora: 2, mestre: 2, mestra: 2,
  mare: 2, pare: 2, pares: 2, familia: 2, families: 2, germans: 2, germa: 2,
  germana: 2, avia: 2, avi: 2, logopeda: 2, psicologa: 2, psicoleg: 2,
  va: 2, van: 2, veure: 2, avisar: 2, control: 2, alerta: 2, estar: 2,
  comencem: 2, comencar: 2, nou: 2, nova: 2, nouvingut: 2, nouvinguda: 2,
  nouvinguts: 2, altres: 2, altre: 2, altra: 2, nom: 2, alumne: 2, alumna: 2,
  alumnes: 2, diagnostic: 2, informe: 2, informes: 2, certificat: 2, beca: 2,
  carpeta: 2, nivell: 2, dieta: 2, allergia: 2, allergic: 2, allergica: 2,
  intolerancia: 2, intolerant: 2, problemes: 2, grup: 2, grups: 2, classe: 2,
  curs: 2, escola: 2, quan: 2, quant: 2, des: 2, durant: 2, aquest: 2,
  aquesta: 2, aquests: 2, bona: 2, bon: 2, cap: 2, algun: 2, alguns: 2,
  per: 2, amb: 2, sense: 2, fins: 2, conductual: 2, conductuals: 2,
  aspectes: 2, temes: 2, tema: 2, seguiment: 2, proves: 2, sessions: 2,
  // I les sigles, que no son el nom de cap nen.
  tea: 2, tdah: 2, tel: 2, pi: 2, am: 2, eap: 2, nese: 2, nee: 2, pas: 2,
  dtac: 2, csmij: 2, creda: 2, cretdic: 2, tsae: 2, emvic: 2, doip: 2,
  iq: 2, beet: 2, oar: 2, plv: 2, ss: 2, aij: 2,
};

/* D'una casella com "Salma, Jyoti, Ilias i Zhihao" en surten quatre
   candidats. D'una com "Vivian- Cal fer valoració. Hi ha algun retard..."
   en surt un i prou, perquè la resta és text.

/* NOMS ESCRITS UN DARRERE L'ALTRE, SENSE CAP SEPARADOR.

   Al document n'hi ha, i fins ara es perdien SENCERS:

     Biblioteca (BEET) │ Imane Harrak Soufiane Azzouzi Nawal Bakkali Lina Ayadi…
     EMVic             │ Eloi Cardús Montse Serrabona Gràcia Soldevila

   Sense comes ni «i», el lector de llistes no hi veu cap nom: es pensa que
   tot plegat és un nom de set paraules i el descarta. Vuit alumnes del 4t A
   es quedaven sense el suport de biblioteca i tres sense l'EMVic.                */


/* Hi ha el nom d'algun alumne d'aquest grup dins d'aquest text?

   Es miren les paraules en majúscula, soles i de dues en dues. No es fa
   servir `_fitxaNoms_` a posta: aquesta funció la crida ell mateix i es
   quedarien donant voltes.

   Sense `esNom` no es pot saber, i llavors val més dir que sí: fa que el
   parèntesi es respecti, que és el costat prudent —no perdre res. */
function _fitxaHiHaUnNom_(txt, esNom) {
  if (typeof esNom !== 'function') return true;
  var mots = String(txt == null ? '' : txt).split(/[^A-Za-zÀ-ÿ'’-]+/).filter(Boolean);
  for (var i = 0; i < mots.length; i++) {
    if (!/^[A-ZÀ-ÖØ-Þ]/.test(mots[i])) continue;
    if (esNom(mots[i])) return true;
    if (i + 1 < mots.length && /^[A-ZÀ-ÖØ-Þ]/.test(mots[i + 1]) &&
        esNom(mots[i] + ' ' + mots[i + 1])) return true;
  }
  return false;
}

/* Parteix una tirallonga de noms escrits sense cap separador.
   Això ho parteix comprovant-ho contra la LLISTA DEL GRUP: prova primer
   tres paraules, després dues, després una, i només es queda amb el tall si
   aquell tros és un alumne d'aquell grup de debò. Per això no s'inventa res:
   o tot el text es reparteix en alumnes que existeixen, o no es toca.        */
function _fitxaNomsSeguits_(v, esNom) {
  if (typeof esNom !== 'function') return [];
  /* El que hi hagi a partir del primer parèntesi no és cap nom: al 4t A la
     casella de la biblioteca acaba amb «Griselda (li aniria bé, però el curs
     passat no va complir)». */
  var mots = String(v == null ? '' : v).split('(')[0].trim().split(/\s+/)
               /* Fora la puntuació solta: quan un parèntesi s'ha canviat per
                  una coma, en queda una al mig que no és cap nom. */
               .filter(function (m) { return /[A-Za-zÀ-ÿ]/.test(m); });
  if (mots.length < 3) return [];
  /* Tots han de començar en majúscula: si hi ha una paraula normal pel mig,
     això no és una tirallonga de noms sinó una frase. */
  for (var k = 0; k < mots.length; k++) {
    var net = mots[k].replace(/^[^A-Za-zÀ-ÿ]+|[^A-Za-zÀ-ÿ]+$/g, '');
    if (!net || !/^[A-ZÀ-ÖØ-Þ]/.test(net)) return [];
  }
  var fora = [], i = 0;
  while (i < mots.length) {
    var trobat = 0;
    for (var n = Math.min(3, mots.length - i); n >= 1; n--) {
      var prova = mots.slice(i, i + n).join(' ');
      if (esNom(prova)) { fora.push(prova); trobat = n; break; }
    }
    if (!trobat) return [];        // si un tros no és ningú, no és una llista
    i += trobat;
  }
  return fora.length >= 2 ? fora : [];
}

/* Els noms que hi ha dins d'una casella.
   ⚠ Es prefereix perdre un nom que no pas endevinar-ne un. Al document hi
   ha molts noms propis que NO són alumnes (la Dolors de l'EAP, la Glòria
   logopeda, el CSMIJ, l'Espai Viu). Si es busqués un nom enmig d'una
   frase, un dia n'hi hauria un que coincidiria amb el d'un nen i li
   penjaríem el PI d'un altre. Per això només es mira el començament. */
function _fitxaNoms_(valor, esNom) {
  var v = String(valor == null ? '' : valor).trim();
  if (!v || v === '-') return [];

  // "M. Antonia": el punt d'una inicial no talla la frase.
  v = v.replace(/(^|[^A-Za-zÀ-ÿ])([A-Za-zÀ-ÿ])\.\s*/g, '$1$2 ');

  /* El que hi ha DINS d'un parèntesi no és cap nom, i el que ve just
     després sí. «Iddris (no diagnosticat) Samuel Cardozo (possible)» i
     «Martí Farrés (migdia lectura) Mireia Camprubí (mates)»: el segon nom
     es perdia sempre, perquè el lector es tallava al primer parèntesi. En
     Samuel es quedava sense el TEA i la Mireia sense el suport de
     biblioteca. Es canvia el parèntesi per una coma, que és el separador
     que el lector ja entén.

     ⚠ Els parèntesis que porten DOS PUNTS a dins són una llista de noms
     («però estan al límit: Cai i Jeyssel») i aquells no es toquen: allà els
     noms hi són de debò i treure'ls deixaria dos nens sense la seva. */
  v = v.replace(/\(([^)]*)\)/g, function (tot, dins) {
    if (dins.indexOf(':') >= 0) return tot;
    /* ⚠ I si a dins hi ha el NOM d'un alumne, tampoc no es toca.
       Al 4t C el document té un parèntesi que ningú no va tancar: «Doha El
       Asraoui (punt fort… Manca de concentració. Fatima Sanneh (molt tímida…»
       El primer «)» que troba és molt més avall, i pel camí s'empassa la
       Fatima. Traient-lo, ella perdia el seu PI. Un parèntesi que conté
       un nen no és cap aclariment: és que està mal tancat. */
    if (_fitxaHiHaUnNom_(dins, esNom)) return tot;
    return ' , ';
  });

  // Els noms tant poden anar abans dels dos punts ("Nabil: certificat de
  // discapacitat") com després ("Comencem fent adaptacions...: Marcel,
  // Joan"). Es miren totes dues bandes: la que és prosa no dóna res.
  /* ⚠ Primer les BARRES, i cada tros es mira sencer. El document les fa
     servir per llistar gent, i sovint darrere d'una frase acabada en punt:

       "TEL: Cristofer (possible TEL) cal fer el seguiment amb la Glòria…,
             encara no tenen el diagnòstic. / Alan Chudyga"

     Com que només es mira la primera frase de cada tros —la regla que evita
     que a una nena li pengin un text que diu que la família ho va
     rebutjar—, l'Alan quedava fora i perdia el seu TEL. Es va veure el
     5/9/2026 quan el full va passar a ser un mirall del document. */
  var fora = [];
  v.split('/').forEach(function (tros) {
    tros.split(':').forEach(function (banda) {
      _fitxaNomsBanda_(banda, esNom).forEach(function (n) { if (fora.indexOf(n) < 0) fora.push(n); });
    });
  });
  /* Si no n'ha trobat cap —o cap dels que ha trobat no és ningú d'aquell
     grup— i el text és una tirallonga de noms sense comes, es prova de
     partir-la contra la llista.

     El segon cas és el del 4t A: «Imane Harrak Soufiane Azzouzi Nawal Bakkali Lina
     Ayadi Griselda (…)». Amb pocs noms el lector en fa UN de sol de tres
     paraules —que no és ningú— i es quedava tan ample. */
  var capNingu = typeof esNom === 'function' && fora.length &&
                 !fora.some(function (n) { return esNom(n); });
  if (!fora.length || capNingu) {
    var seguits = _fitxaNomsSeguits_(v, esNom);
    if (seguits.length) return seguits;
  }
  return fora;
}

/* LES FRASES D'UNA CASELLA QUE PORTEN NOMS.

   La primera frase sempre compta. De les altres, depèn —i les dues coses
   passen de debò al document:

     "Zahra, Wiam i Youssef. Vak i Hind se'ls hi ofereix, però les famílies
      ho rebutgen."
        → la segona frase parla de qui NO en rep. Llegint-la, a la Hind li
          escrivíem «Suport biblioteca» quan el document diu el contrari.

     "Matías Zanetti (bloqueig emocional), nivell lector molt baix. Prabhjot
      Kaur (dificultats comunicatives). Doha El Asraoui (punt fort en
      l'expressió oral)."
        → aquí cada frase és UN NEN MÉS. Quedant-nos amb la primera, tres
          alumnes del 4t C es quedaven sense el seu PI. El repàs del
          6/9/2026 ho va trobar.

   La diferència no és la puntuació: és si la frase COMENÇA per un nen
   d'aquell grup. «Vak i Hind se'ls hi ofereix…» també comença per noms…
   però la frase sencera diu que no en reben, i per això la regla és més
   estreta: la frase ha de començar per un nen I no per una llista de nens
   seguida d'un verb. En la pràctica: es mira el primer tros fins a la
   primera coma o parèntesi, i ha de ser un alumne del grup i prou.

   Sense saber qui són els alumnes del grup (`esNom`), es fa el de sempre:
   només la primera frase. Val més quedar-se curt que inventar.            */
function _fitxaFrasesUtils_(v, esNom) {
  var frases = String(v == null ? '' : v).split(/\.(?:\s|$)/);
  var fora = [frases[0] || ''];
  if (typeof esNom !== 'function') return fora;
  for (var i = 1; i < frases.length; i++) {
    var f = String(frases[i] || '').trim();
    if (!f) continue;
    /* El primer tros, fins a la primera coma, parèntesi o dos punts. */
    var cap = f.split(/[(,;:]/)[0].trim();
    if (!cap || cap.split(/\s+/).length > 4) continue;
    if (esNom(cap)) fora.push(frases[i]);
  }
  return fora;
}

/* Les partícules que van dins d'un cognom, sempre en minúscula. */
var FITXA_PARTICULES = {
  de: 1, del: 1, dels: 1, da: 1, das: 1, do: 1, dos: 1, di: 1, du: 1,
  la: 1, las: 1, le: 1, les: 1, el: 1, els: 1, lo: 1, los: 1,
  van: 1, von: 1, der: 1, den: 1, ter: 1, bin: 1, ben: 1, ibn: 1, al: 1, y: 1,
};

function _fitxaNomsBanda_(v, esNom) {
  /* Dos talls, i no fan la mateixa feina.

     El GUIONET amb espais ("Youssef Alaoui - Nouvingut des del 3 de
     desembre") separa el nom de l'explicació: el que ve després NO és
     un altre nen. Entre lletres forma part del nom, i en Mamadou-Lamine
     no s'ha de partir.

     La COMA i la "i" ("Gaia i Hicham necessiten PI de tot") separen
     NOMS. Aquí el segon tros sí que comença per un nen, encara que
     després continuï amb l'explicació.

     Confondre-ho costava dues coses alhora: en Hicham es quedava
     sense l'entrada, i a la Gaia li anava a la fitxa una frase que
     parlava dels dos. */
  /* ⚠ NOMÉS LA PRIMERA FRASE.

     "Zahra, Wiam, Ibtissam, Joan, Gisela i Youssef. Vak i Hind se'ls hi
     ofereix, però les famílies ho rebutgen."

     La primera frase és la llista de qui en rep. La segona parla de qui
     NO en rep. Llegint-ho tot, a la Hind li acabàvem escrivint "Suport
     biblioteca" quan el document diu exactament el contrari.

     Val per a totes: darrere d'un punt hi ha un aclariment, no més
     noms. Els noms que vénen després d'uns dos punts sí que compten,
     i aquells ja s'han separat abans en bandes. */
  var fora = [];
  _fitxaFrasesUtils_(v, esNom).forEach(function (frase) {
  frase.split(/\s+[-–—]\s+/).forEach(function (part, kPart) {
    part.split(/\s*[,;/|\n]\s*|\s+i\s+|\s+y\s+/).forEach(function (t, kTros) {
      // Un guionet enganxat al nom i seguit d'espai ("Vivian- Cal fer...")
      // també talla; entre lletres, no.
      var cap = String(t).replace(/-(?![A-Za-zÀ-ÿ])/g, ' | ');
      cap = cap.split(/[(.|!?¡¿]/)[0].trim();
      /* Una «i» al davant del tros («… , i Asher Beltran») s'enganxa al nom
         i el fa perdre. Passa des que els parèntesis es canvien per una
         coma: el que ve després sovint comença per la conjunció. */
      cap = cap.replace(/^(i|y)\s+/i, '');
      cap = cap.replace(/^["'«»\s]+|["'«»\s]+$/g, '');
      if (!cap) return;

      var mots = cap.split(/\s+/);
      var net = function (x) { return _fnorm_(x).replace(/[^a-z]/g, ''); };
      var i = 0;
      // Salta les paraules que mai no són un nen ("Possible Emma" → Emma),
      // i atura't del tot si la primera és de les que porten un adult a
      // darrere ("Intervenció Dolors" → res).
      if (FITXA_NO_NOMS[net(mots[0])] === 2) return;
      while (i < mots.length && FITXA_NO_NOMS[net(mots[i])] === 1) i++;
      if (i < mots.length && FITXA_NO_NOMS[net(mots[i])] === 2) return;

      // Els noms van en majúscula i el que ve després, no. De "Youssef
      // nivell I5" en surt "Youssef"; de "molt mal comportament", res.
      var bons = [];
      for (; i < mots.length; i++) {
        var m = mots[i].replace(/^[^A-Za-zÀ-ÿ0-9]+|[^A-Za-zÀ-ÿ0-9]+$/g, '');
        /* Les partícules dels cognoms van en minúscula i formen part del nom:
           «Maria d'Angelo», «Abril de Lara». Només compten si al darrere hi
           ve una paraula en majúscula —així «La van derivar» segueix sense ser
           cap nen— i si ja hi ha un nom al davant. Sense això, a l'EMVic del
           4t C la Maria i l'Abril hi sortien amb el cognom com si fos un text
           que se n'hagués dit. */
        var seg = mots[i + 1] ? mots[i + 1].replace(/^[^A-Za-zÀ-ÿ0-9]+/, '') : '';
        if (m && bons.length && FITXA_PARTICULES[net(m)] && /^[A-ZÀ-ÖØ-Þ]/.test(seg)) { bons.push(m); continue; }
        if (m && bons.length && /^d[’']/i.test(m) && /^[A-ZÀ-ÖØ-Þ]/.test(m.slice(2))) { bons.push(m); continue; }
        if (!m || !/^[A-ZÀ-ÖØ-Þ]/.test(m) || /\d/.test(m)) break;
        if (FITXA_NO_NOMS[net(m)]) break;
        bons.push(m);
      }
      if (!bons.length || bons.length > 4) return;
      // ⚠ Els articles NO poden anar a la llista de paraules d'aturada: "El
      // Ghazi", "El Benali" i "El Asraoui" són cognoms de debò. Però una paraula
      // sola de dues lletres no és mai un nen —"La van derivar", "IQ alt"—,
      // i cap alumne de l'escola no en té cap de tan curt.
      if (bons.length === 1 && bons[0].length <= 2) return;

      // Un tros que després del nom continua amb prosa només val si és el
      // primer... i AIXÒ NOMÉS DESPRÉS D'UN GUIONET. Després d'una coma o
      // d'una "i", el que ve és un altre nen.
      if (kPart > 0 && kTros === 0 && bons.length < mots.length) return;

      if (fora.indexOf(bons.join(' ')) < 0) fora.push(bons.join(' '));
    });
  });
  });
  return fora;
}

/* Els alumnes d'un grup, tal com els té l'app, llestos per buscar-hi. */
function _fitxaAlumnes_(gss, grup) {
  var sh = gss.getSheetByName(grup);
  if (!sh) return [];
  var lr = sh.getLastRow();
  if (lr < 2) return [];
  // ⚠ El codi es llegeix on diu la capçalera, igual que a l'hora d'escriure.
  // Si aquí es llegís d'un lloc i allà d'un altre, tot quadraria per fora i
  // no s'escriuria res —que és exactament el que va passar el 4/9/2026.
  var cols = _colsDe_(sh);
  var d = sh.getRange(2, 1, lr - 1, Math.max(cols.uid, cols._ample)).getValues();
  var out = [];
  d.forEach(function (f) {
    var nom = String(f[0] || '').trim(), cog = String(f[1] || '').trim();
    if (!nom && !cog) return;
    out.push({ nom: nom, cognoms: cog, uid: String(f[cols.uid - 1] || '').trim() });
  });
  return out;
}

/* ============================================================
   ELS ÀLIES
   ------------------------------------------------------------
   Hi ha empats que cap regla no pot desfer. A 2n C hi ha dues
   Gaies i totes dues es diuen Gaia de primer nom; quan la mestra
   escriu "Gaia" parla de la Gaia Espinal, però això només ho
   sap ella.

   Un àlies és aquesta resposta, guardada perquè no s'hagi de
   tornar a donar mai. Va al full compartit, o sigui que serveix
   per a totes les mestres, i va lligat al CODI de l'alumne: si
   canvia de fila o de cognom, l'àlies el segueix.
   ============================================================ */
function _aliesLlegeix_(gss, grup) {
  try {
    var raw = sheetGetJSON(gss, '_AppData', 'alies_' + grup);
    return raw ? JSON.parse(raw) : {};
  } catch (e) { return {}; }
}

function _aliesDesa_(gss, grup, mapa) {
  sheetSetJSON(gss, '_AppData', 'alies_' + grup, JSON.stringify(mapa || {}));
}

/* Diu qui és, d'una vegada per totes.
     posaAlies('2n C', 'Gaia', 'Espinal')
   El tercer és qualsevol cosa que la distingeixi: un cognom, el
   nom sencer... El que calgui perquè només hi encaixi ella. */
function posaAlies(grup, etiqueta, qui) {
  _nomesJo_('Posar l alies de la biblioteca');
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return 'No s ha pogut obrir el full de grups compartit';
  var alumnes = _fitxaAlumnes_(gss, grup);
  if (!alumnes.length) return 'El grup "' + grup + '" no te cap alumne al full Grups';

  var prep = _quiPrepara_(alumnes);
  var r = _qui_(prep, qui);
  if (!r.alumne) {
    return 'No se qui es "' + qui + '" a ' + grup + ': ' + (r.dubte || 'no el trobo') +
           '\nProva-ho amb el nom i el cognom sencers.';
  }
  var mapa = _aliesLlegeix_(gss, grup);
  var clau = _motsUtils_(etiqueta).join(' ');
  mapa[clau] = r.alumne.uid;
  _aliesDesa_(gss, grup, mapa);
  var txt = 'Fet: a ' + grup + ', "' + etiqueta + '" vol dir ' +
            r.alumne.nom + ' ' + r.alumne.cognoms + '.' +
            '\nTorna a executar provaFitxes() per veure com queda.';
  Logger.log(txt);
  return txt;
}

/* Per veure què hi ha guardat. Si posaAlies() sembla que no ha fet res,
   això ho diu de seguida. */
function veureAlies(grup) {
  var gss = getGrupsSpreadsheet(SpreadsheetApp.getActiveSpreadsheet());
  if (!gss) return 'No s ha pogut obrir el full de grups compartit';
  var l = [];
  GRUPS_PRIMARIA.forEach(function (g) {
    if (grup && g !== grup) return;
    var m = _aliesLlegeix_(gss, g);
    var claus = Object.keys(m);
    if (!claus.length) return;
    var alumnes = _fitxaAlumnes_(gss, g);
    claus.forEach(function (k) {
      var qui = alumnes.filter(function (a) { return a.uid === m[k]; })[0];
      l.push('  ' + g + ' · "' + k + '" → ' +
             (qui ? qui.nom + ' ' + qui.cognoms : 'CODI QUE JA NO HI ES (' + m[k] + ')'));
    });
  });
  /* Quin codi s'està executant. Amb la biblioteca, el projecte de la mestra
     no canvia mai: aquesta és l'única manera de saber quina versió té a
     sobre, i és el que fa que es pugui comprovar que un arranjament li ha
     arribat sense haver-li de demanar res. */
  var txt = 'VedrunApp — codi ' + BACKEND_VERSIO + '\n' +
            (l.length ? 'ALIES GUARDATS\n' + l.join('\n') : 'No hi ha cap alies guardat.');
  Logger.log(txt);
  return txt;
}

/* Treu un àlies posat per error. */
function treuAlies(grup, etiqueta) {
  _nomesJo_('Treure l alies de la biblioteca');
  var gss = getGrupsSpreadsheet(SpreadsheetApp.getActiveSpreadsheet());
  if (!gss) return 'No s ha pogut obrir el full de grups compartit';
  var mapa = _aliesLlegeix_(gss, grup);
  var clau = _motsUtils_(etiqueta).join(' ');
  if (!mapa[clau]) return 'A ' + grup + ' no hi havia cap alies per a "' + etiqueta + '"';
  delete mapa[clau];
  _aliesDesa_(gss, grup, mapa);
  return 'Tret l alies "' + etiqueta + '" de ' + grup;
}

/* ============================================================
   QUÈ EN SABRÍEM TREURE, D'AQUEST DOCUMENT?
   ------------------------------------------------------------
   Abans d'escriure res enlloc: llegeix les 18 fitxes, mira de
   quin nen parla cada casella i explica quantes en sap i quantes
   no. Les que no, les diu una per una perquè es puguin arreglar.

   NO escriu res. És per mirar.
   ============================================================ */
function fitxesInforme(ss) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var doc;
  try { doc = _fitxesTotes_(); }
  catch (e) { return { ok: false, error: 'No s\'ha pogut obrir el document de fitxes: ' + e.message }; }

  // Tots els grups a la vegada: així, quan una casella parla d'un nen que
  // no és d'aquell grup, es pot dir DE QUIN és en comptes de "no el trobo".
  var prepDe = {};
  GRUPS_PRIMARIA.forEach(function (g) {
    var a = _fitxaAlumnes_(gss, g);
    if (a.length) prepDe[g] = _quiPrepara_(a);
  });
  function aQuinGrupEs(nom, excepte) {
    var on = [];
    Object.keys(prepDe).forEach(function (g) {
      if (g === excepte) return;
      var r = _qui_(prepDe[g], nom);
      if (r.alumne) on.push(g + ' (' + r.alumne.nom + ' ' + r.alumne.cognoms + ')');
    });
    return on;
  }

  var tot = { grups: 0, caselles: 0, resoltes: 0, dubtes: 0 };
  var perGrup = [], dubtes = [];

  Object.keys(doc.perGrup).forEach(function (g) {
    var f = doc.perGrup[g];
    var prep = prepDe[g];
    if (!prep) {
      dubtes.push({ grup: g, on: '(tot)', text: '', per: 'aquest grup no té cap alumne al full "Grups"' });
      return;
    }
    var alies = _aliesLlegeix_(gss, g);
    var c = { grup: g, tutor: f.tutor, caselles: 0, resoltes: 0, dubtes: 0 };

    function resol(on, nom) {
      c.caselles++;
      var r = _qui_(prep, nom, alies);
      if (r.alumne || (r.alumnes && r.alumnes.length)) { c.resoltes++; return; }
      c.dubtes++;
      var per = r.dubte;
      // ⚠ Només es mira si és d'un altre grup quan a AQUEST no hi ha ningú
      // que hi encaixi. Si n'hi ha dos (les dues Gaies de 2n C), el
      // problema és l'empat, no el grup: dir "no és d'aquest grup" seria
      // mentida i, a més, amagaria l'ordre per resoldre'l.
      if (/no trobo ningú/.test(per || '')) {
        var altres = aQuinGrupEs(nom, g);
        if (altres.length) per = 'no és d\'aquest grup: és de ' + altres.join(', ');
      }
      dubtes.push({ grup: g, on: on, text: nom, per: per });
    }

    // (a) On l'ETIQUETA és el nen: observacions i informes EAP
    [['observació', f.obs], ['informe EAP', f.eap]].forEach(function (par) {
      par[1].forEach(function (x) {
        if (!x.etiqueta || _fnorm_(x.etiqueta) === 'nom alumne/a') return;
        if (!/[A-Za-zÀ-ÿ]/.test(x.etiqueta)) return;      // un guionet i prou
        // Una observació pot ser de dos nens alhora ("Ricard i Tarik",
        // "Jyoti i Biel"). Si no es partís, no seria de cap dels dos.
        var qui = x.etiqueta.split(/\s+i\s+|\s*,\s*/).map(function (s) { return s.trim(); })
                            .filter(function (s) { return s; });
        if (!qui.length) qui = [x.etiqueta];
        qui.forEach(function (nom) { resol(par[0], nom); });
      });
    });

    // (b) On el VALOR és una llista de nens: trastorns, PI i adaptacions
    [['trastorn', f.trastorns], ['PI', f.pi], ['adaptació', f.am]].forEach(function (par) {
      par[1].forEach(function (x) {
        _fitxaNoms_(x.valor).forEach(function (nom) { resol(par[0] + ' · ' + x.etiqueta, nom); });
      });
    });

    tot.grups++; tot.caselles += c.caselles; tot.resoltes += c.resoltes; tot.dubtes += c.dubtes;
    perGrup.push(c);
  });

  return { ok: true, total: tot, grups: perGrup,
           pestanyesSenseGrup: doc.sense,
           dubtes: dubtes };
}

/* Per executar des de l'editor. NO escriu res: només mira i explica. */
function provaFitxes() {
  var r = fitxesInforme(SpreadsheetApp.getActiveSpreadsheet());
  if (!r.ok) { Logger.log('ERROR: ' + r.error); return r; }
  var l = [];
  l.push('QUE EN SABEM TREURE, DEL DOCUMENT DE FITXES');
  l.push('===========================================');
  l.push('Grups llegits: ' + r.total.grups + ' de ' + GRUPS_PRIMARIA.length);
  if (r.pestanyesSenseGrup.length) l.push('Pestanyes que no he sabut aparellar: ' + r.pestanyesSenseGrup.join(', '));
  l.push('');
  l.push('Caselles amb nom de nen: ' + r.total.caselles);
  l.push('  · se de quin nen parlen ...... ' + r.total.resoltes +
         (r.total.caselles ? '  (' + Math.round(r.total.resoltes * 100 / r.total.caselles) + '%)' : ''));
  l.push('  · NO ho se .................... ' + r.total.dubtes);
  l.push('');
  l.push('PER GRUP');
  r.grups.forEach(function (g) {
    l.push('  ' + g.grup + ' — ' + g.resoltes + '/' + g.caselles +
           (g.dubtes ? '   (' + g.dubtes + ' per mirar)' : ''));
  });
  if (r.dubtes.length) {
    l.push('');
    l.push('EL QUE NO SE (i que per tant NO tocaria):');
    var vistos = {};
    r.dubtes.forEach(function (d) {
      l.push('  ' + d.grup + ' · ' + d.on + ' · "' + d.text + '" → ' + d.per);
      // Si l'unic problema es que n'hi ha dos que hi encaixen, ho pot dir
      // una persona una vegada i no s'ha de tornar a preguntar mai mes.
      var clau = d.grup + '|' + d.text;
      if (!vistos[clau] && /hi ha mes d|hi ha més d|encaixa amb mes|encaixa amb més/.test(d.per)) {
        vistos[clau] = 1;
        l.push('        ↳ per resoldre-ho per sempre:  posaAlies(\'' + d.grup +
               '\', \'' + d.text + '\', \'<el cognom>\')');
      }
    });
    var quants = Object.keys(vistos).length;
    if (quants) {
      l.push('');
      l.push('Hi ha ' + quants + ' empat' + (quants === 1 ? '' : 's') +
             ' que nomes pot desfer una persona. Un cop dit, queda dit:');
      l.push('l alies es guarda al full compartit i el segueix encara que');
      l.push('l alumne canvii de fila o de cognom.');
    }
  }
  var txt = l.join('\n');
  Logger.log(txt);
  return txt;
}

/* ============================================================
   DEL DOCUMENT AL FULL
   ------------------------------------------------------------
   Ara sí: agafa el que diuen les fitxes de l'escola i ho posa a
   la fitxa de cada alumne. On va cada cosa:

     TRASTORNS (TEA, TDAH, TEL...)  → Aspectes específics
     PI (Català, Mates...)          → PI
     Adaptacions (Castellà...)      → AM
     INFORMES EAP                   → Informe EAP
     Altres observacions            → Observació important

   Tres regles que valen la pena:

   1. NOMÉS s'escriu el que se sap de qui és. Les caselles amb
      dubte no toquen res: es diuen i ja està.
   2. Si una casella parla d'UN sol nen, se'n guarda tot el text
      ("Nabil: certificat de discapacitat. TEA de grau 3..."). Si
      en parla de diversos, només l'etiqueta ("TEA"), perquè si
      no li penjaríem a cadascun l'explicació dels altres.
   3. Si el document no diu res d'un alumne en un camp, aquell
      camp NO es toca. El document mana on parla; on calla, no.
   ============================================================ */

/* Un resum curt d un text. Serveix per saber si el que hi ha a la casella
   segueix sent el que hi vam escriure NOSALTRES o si algu ho ha canviat.
   No cal que sigui criptografic: nomes que canvii quan canvia el text. */
function _hashCurt_(s) {
  var t = String(s == null ? '' : s), h = 5381;
  for (var i = 0; i < t.length; i++) { h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; }
  return h.toString(36) + '-' + t.length;
}

/* On va cada cosa del document. El mapa el va dictar en Pol el 4/9/2026,
   i és més net que el que jo havia fet:

     TRASTORNS (TEA, TDAH...)     → Trastorns          (columna nova)
     Aula d'acollida              → Aula d'acollida    (columna nova)
     Drets d'imatge               → Drets d'imatge     (columna nova)
     EMVic                        → EMVic              (columna nova)
     PI                           → PI
     Adaptacions + suports        → AM
     INFORMES EAP                 → Informe EAP
     Altres observacions          → Aspectes específics (conductuals)
     Relació entre iguals         → Aspectes específics
     Família                      → Aspectes específics
     Intoleràncies, al·lèrgies    → RES. Des del 16/9/2026 el mèdic surt
                                    del full de salut de direcció

   ⚠ El que hi havia abans posava les observacions de conducta al camp
   MÈDIC. A la fitxa, "Pares separats molt mala relació" sortia amb la
   creueta ✚ al costat de les al·lèrgies. */
/* ⚠ SENSE 'obs'. Des del 16/9/2026 el camp MÈDIC no el toca aquest lector:
   surt NOMÉS del full de salut de direcció (veure SALUT, AL·LÈRGIES I
   DIETES). Si 'obs' fos aquí, el mirall de les fitxes el buidaria a cada
   passada —Aspectes generals ja no en diu res— i les dues sincronitzacions
   es trepitjarien cada quart d'hora. I el repàs (fitxesNeteja) també faria
   fora les al·lèrgies que hi ha escrit direcció. */
var FITXA_CAMPS = ['pi', 'am', 'asp', 'eap', 'trastorns', 'acollida', 'drets', 'emvic'];

/* De la clau interna al nom de la columna al full. */
var FITXA_COL_NOM = {
  obs: 'obs', pi: 'pi', am: 'am', asp: 'especific', eap: 'eap',
  trastorns: 'trastorns', acollida: 'acollida', drets: 'drets', emvic: 'emvic',
};

/* ============================================================
   AIXÒ QUE HE TRET DE LA CASELLA, ÉS DE FIAR?
   ------------------------------------------------------------
   En Pol, 5/9/2026: «si dues hores després encara estàs trobant errors, no
   creus que hauríem de buscar una altra manera més fiable?». La resposta
   que vam acordar és aquesta: el que el lector no entengui, que NO ho
   escrigui i ho deixi a la llista que valida el tutor del grup.

   Els apartats «Relació entre iguals» i «Família» estan escrits en prosa
   —paràgrafs que parlen de mig grup alhora— i el partidor n'acaba traient
   bocins. El repàs del 6/9/2026 en va trobar a quatre classes:

     Dídac (2n B)      → «A»            (de «no pot coincidir amb la Bruna
                                          Crusats (A) ni amb l'Haron (A)»)
     Asher (6è A)      → «grup B»       (de «no posar-lo amb en Crixus (grup B)»)
     Moussa (4t B)     → «el cuiden»
     Wiam i Hind (4t B) → «i vigilar»
     Lena (4t B)       → «Vigilar també el trio Lena Oller i»
     Zahra (4t B)     → «força problemes amb M»

   Cap d'aquests no diu res, i tots dos són pitjors que un buit: amaguen
   que allà hi falta alguna cosa. Ningú no anirà a mirar el document per una
   fitxa que sembla plena.

   Això mira un tros i, si no és de fiar, diu PER QUÈ. La mateixa funció la
   fan servir les dues bandes: la que escriu (per no escriure'l) i la que
   fa la llista de dubtes (per dir-lo). Han de ser la mateixa, o un dia una
   escriuria el que l'altra calla.
   ============================================================ */

/* Paraules que, al davant d'un tros, volen dir que ve d'una frase tallada.
   No hi ha «no» ni «sense»: «No carn» i «Sense diagnòstic» són dades. */
var FITXA_INICI_TALLAT = {
  i: 1, y: 1, o: 1, tambe: 1, també: 1, el: 1, la: 1, els: 1, les: 1,
  al: 1, als: 1, amb: 1, de: 1, del: 1, que: 1, per: 1, un: 1, una: 1,
};
/* I al final volen dir que la frase segueix i s'ha quedat a mitges. */
var FITXA_FINAL_TALLAT = {
  i: 1, y: 1, o: 1, amb: 1, de: 1, del: 1, a: 1, el: 1, la: 1, que: 1,
  per: 1, com: 1, ni: 1,
};

function _fitxaTrosDeFiar_(txt) {
  var t = String(txt == null ? '' : txt).trim();
  if (!t) return '';                      // sense text ja es mira a part
  /* Un «Sí» o un «No» són una resposta, no cap bocí. */
  if (/^(si|sí|no|cap)$/i.test(t)) return '';
  /* ⚠ I un SÍMBOL tot sol també ho és: la creu dels drets d'imatge («❌»)
     vol dir que aquell nen NO pot sortir a cap foto. Mesurant la llargada
     en lletres, una creu en té zero i es prenia per un bocí: a la passada
     de les 19.13 del 6/9/2026, tres nens del 4t A van perdre la seva. Un nen
     amb la casella dels drets buida sembla que en tingui, i això és el
     contrari del que diu el document. */
  if (!/[A-Za-zÀ-ÿ0-9]/.test(t)) return '';
  var mots = t.split(/\s+/);
  var net = function (m) { return _fnorm_(m).replace(/[^a-z0-9]/g, ''); };

  /* Una lletra o dues no diuen res: «A», «B». */
  if (t.replace(/[^A-Za-zÀ-ÿ0-9]/g, '').length <= 2) {
    return 'és massa curt per voler dir res';
  }
  /* Comença per una conjunció: ve del mig d'una frase. */
  if (FITXA_INICI_TALLAT[net(mots[0])]) {
    return 'comença al mig d\'una frase';
  }
  /* Acaba per una conjunció: la frase segueix i s'ha quedat a mitges. */
  if (FITXA_FINAL_TALLAT[net(mots[mots.length - 1])]) {
    return 'la frase es queda a mitges';
  }
  /* Acaba amb una inicial sola: «força problemes amb M». */
  if (mots.length > 1 && /^[A-ZÀ-ÖØ-Þ]\.?$/.test(mots[mots.length - 1])) {
    return 'acaba amb un nom a mitges';
  }
  return '';
}

/* Els rètols de la secció «Altres» que, tots sols i sense cap text al
   darrere, ja diuen alguna cosa de l'alumne: veure'ls a la seva fitxa
   s'entén. Els que no hi són —«Família», «Relació entre iguals»— són el
   títol d'un apartat i no volen dir res escrits a la fitxa d'un nen. */
function _fitxaRetolSol_(e) {
  return /^(drets d imatge|emvic|intoler|al lerg|alumnes biblioteca|monoparental|pares separats)/.test(e);
}

/* L'etiqueta d'una casella, neta: "TEA:" → "TEA", "[merged] Català:" → "Català" */
function _fitxaEtiq_(e) {
  return String(e || '').replace(/^\[merged\]\s*/i, '').replace(/\s*:\s*$/, '').trim();
}

/* Ajunta trossos sense repetir-ne cap ni deixar-hi buits. */
function _fitxaJunta_(trossos) {
  var vistos = {}, out = [];
  (trossos || []).forEach(function (t) {
    var s = String(t == null ? '' : t).trim();
    if (!s) return;
    var k = _fnorm_(s);
    if (vistos[k]) return;
    vistos[k] = 1;
    out.push(s);
  });
  return out.join(' · ');
}

/* El que el document diu de cada alumne d'un grup.
   Torna { uid: {obs, pi, am, asp, eap} } amb el text ja fet. */
/* El text d una casella, anomena algun ALTRE nen del grup?
   Serveix per no guardar a la fitxa d una criatura el que es d una altra.
   Nomes es miren paraules de 4 lletres o mes: amb menys, un "Mar" o un
   "Pau" enmig d una frase faria saltar l avis sense motiu. */
function _parlaDAltres_(text, prep, uidsSeus) {
  var mots = {};
  _motsUtils_(text).forEach(function (m) { if (m.length >= 4) mots[m] = 1; });
  if (!Object.keys(mots).length) return false;
  var altri = false;
  prep.forEach(function (p) {
    if (altri || uidsSeus[p.ref.uid]) return;
    // ⚠ Només el NOM, no el cognom. A 6è C hi ha l Olga GÁLVEZ Mas i l Anna
    // Montells GÁLVEZ: amb el cognom, "Olga Gálvez (no medica)" semblava que
    // parlava de totes dues i la nena perdia el "(no medica)". Un cognom
    // compartit no vol dir que el text parli de l altra criatura; un nom
    // de pila enmig d una frase, gairebé sempre sí.
    if (p.noms.some(function (t) { return t.length >= 4 && mots[t]; })) altri = true;
  });
  return altri;
}

/* Els noms que van DINS d'un parèntesi amb un matís.

   Al 6è A el document diu:

     Dislèxia: "Ernest Roquer, Valery Molina (però estan al límit: Cai Yuste
                i Jeyssel Avilez)"

   L'Ernest i la Valery tenen dislèxia; en Cai i la Jeyssel «estan al
   límit», que vol dir que NO en tenen el diagnòstic. Posar-los-la pelada
   seria dir una cosa que no és, i no posar-los res, amagar-la. En Pol,
   5/9/2026, va triar que hi surti amb el matís: «Dislèxia (estan al límit)».

   Torna [{ matis, noms }] de cada parèntesi que porti dos punts a dins. Els
   parèntesis sense dos punts —"(lleu)", "(possible TEL)"— no compten: allà
   no hi ha cap llista de noms, és una explicació del que hi ha davant.       */
function _fitxaMatisos_(valor) {
  var v = String(valor == null ? '' : valor);
  var fora = [];
  var re = /\(([^)]*)\)/g;
  var m;
  while ((m = re.exec(v)) !== null) {
    var dins = m[1];
    var i = dins.indexOf(':');
    if (i < 0) continue;
    var matis = _fitxaNetejaMatis_(dins.slice(0, i));
    var noms = _fitxaNoms_(dins.slice(i + 1));
    if (matis && noms.length) fora.push({ matis: matis, noms: noms });
  }
  return fora;
}

/* "però estan al límit" → "estan al límit". Es treuen les conjuncions del
   davant i prou: la resta són les paraules de la mestra i no s'hi toca. */
function _fitxaNetejaMatis_(s) {
  return String(s || '')
    .replace(/^[\s,;.]+/, '')
    .replace(/^(pero|però|tot i que|encara que|i|tot i aixo|tot i això)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/* Un símbol repetit tantes vegades com noms hi ha ("❌ ❌ ❌") vol dir un per
   cap, no tres per a cadascun. Passa als Drets d'imatge, on la mestra escriu
   la creu al costat de cada nom i, en llegir-ho, les creus s'ajunten.

   Només amb símbols: "molt molt bé" no s'ha de convertir en "molt bé".      */
function _fitxaSimbolRepetit_(txt) {
  var t = String(txt || '').trim();
  if (!t) return t;
  var trossos = t.split(/\s+/);
  if (trossos.length < 2) return t;
  var primer = trossos[0];
  if (/[A-Za-zÀ-ÿ0-9]/.test(primer)) return t;
  for (var i = 1; i < trossos.length; i++) if (trossos[i] !== primer) return t;
  return primer;
}

function _fitxaPerAlumne_(f, prep, alies) {
  var acc = {};
  function per(uid) {
    if (!acc[uid]) { acc[uid] = {}; FITXA_CAMPS.forEach(function (k) { acc[uid][k] = []; }); }
    return acc[uid];
  }
  /* Resol una etiqueta i torna la llista d'alumnes (0, 1 o més). */
  function quins(nom) {
    var r = _qui_(prep, nom, alies);
    if (r.alumne) return [r.alumne];
    if (r.alumnes) return r.alumnes;
    return [];
  }
  /* «Aquest tros de text és un alumne d'aquest grup?». Serveix per decidir
     si una frase que ve després d'un punt porta MÉS NOMS o és un
     aclariment sobre els d'abans. */
  function esAlumneDaqui(txt) { return quins(txt).length > 0; }

  /* Quan el rètol és la PLANTILLA i el nom va dins del text.

     Al 2n B i al 6è C, els informes de l'EAP estan escrits així: a
     l'esquerra hi ha el text de plantilla «Nom alumne/a» —que ningú no ha
     canviat— i el nom va davant dels dos punts:

       Nom alumne/a | Nabil: certificat de discapacitat. TEA de grau 3…

     Sense això, aquells informes no arribaven a ningú, i són justament els
     que més importen. Torna { nom, text } o null.                          */
  function _plantilla_(x) {
    var e = _fnorm_(x.etiqueta || '');
    if (e && e !== 'nom alumne/a' && e !== 'nom alumne') return null;
    var v = String(x.valor || '').trim();
    var m = /^([^:]{2,40}):\s*([\s\S]+)$/.exec(v);
    if (!m) return null;
    var cands = quins(m[1].trim());
    if (cands.length !== 1) return null;      // si no en resol UN, no s'endevina
    return { nom: m[1].trim(), text: m[2].trim() };
  }

  // (a) Observacions i informes EAP: l'etiqueta és el nen, el valor el text
  [['asp', f.obs], ['eap', f.eap]].forEach(function (par) {
    par[1].forEach(function (x) {
      var pl = _plantilla_(x);
      if (pl) {
        quins(pl.nom).forEach(function (a) { per(a.uid)[par[0]].push(pl.text); });
        return;
      }
      if (!x.etiqueta || _fnorm_(x.etiqueta) === 'nom alumne/a') return;
      if (!/[A-Za-zÀ-ÿ]/.test(x.etiqueta)) return;
      var trossos = x.etiqueta.split(/\s+i\s+|\s*,\s*/).map(function (s) { return s.trim(); })
                              .filter(function (s) { return s; });
      if (!trossos.length) trossos = [x.etiqueta];
      var tots = [];
      trossos.forEach(function (n) { quins(n).forEach(function (a) { tots.push(a); }); });
      if (!tots.length) return;
      // El text és de tots els que hi surten. ⚠ Si la casella no en porta,
      // NO s'hi pot posar l'etiqueta: seria escriure-li el seu propi nom a
      // la fitxa, que no diu res ("Informe EAP: Yassin el Chraibi"). El que
      // vol dir aquella fila és que en TÉ, i això sí que val la pena.
      var text = String(x.valor || '').trim() ||
                 (par[0] === 'eap' ? 'Té informe de l\'EAP' : '');
      if (!text) return;
      tots.forEach(function (a) { per(a.uid)[par[0]].push(text); });
    });
  });

  // (b) Trastorns, PI i adaptacions: l'etiqueta és el camp, el valor la llista
  [['trastorns', f.trastorns], ['pi', f.pi], ['am', f.am], ['acollida', f.acollida]].forEach(function (par) {
    par[1].forEach(function (x) {
      var etiq = _fitxaEtiq_(x.etiqueta);
      var noms = _fitxaNoms_(x.valor, esAlumneDaqui);
      if (!noms.length) return;
      var tots = [];
      noms.forEach(function (n) { quins(n).forEach(function (a) { tots.push(a); }); });
      if (!tots.length) return;
      // ⚠ Si la casella parla d'un sol nen, se'n guarda tot el text; si en
      // parla de diversos, només l'etiqueta. Si no, a cada nen li penjaríem
      // l'explicació dels altres.
      var uid1 = {};
      tots.forEach(function (a) { uid1[a.uid] = 1; });
      var solUn = Object.keys(uid1).length === 1;
      var textLlarg = String(x.valor || '').trim();
      var teExplicacio = textLlarg.length > (noms.join(' ').length + 4);
      // ⚠ I encara que en resolgui un de sol, si el text ANOMENA UN ALTRE
      // NEN del grup, només s'hi guarda l'etiqueta. "Ernest Arqués:
      // problemes emocionals. Imane Harrak: dificultats d'aprenentatge"
      // resol només l'Ernest —la Imane va després d'un punt— i, sense això,
      // a la fitxa de l'Ernest hi acabava el que és de la Imane.
      var dAltri = solUn && _parlaDAltres_(textLlarg, prep, uid1);

      /* Qui va dins d'un parèntesi amb matís s'endú l'etiqueta AMB el
         matís: "Dislèxia (estan al límit)". Dir-la pelada seria dir una
         cosa que no és. */
      var ambMatis = {};
      _fitxaMatisos_(x.valor).forEach(function (p) {
        p.noms.forEach(function (n) {
          quins(n).forEach(function (a) { ambMatis[a.uid] = p.matis; });
        });
      });

      /* I el parèntesi que va JUST DARRERE d'un nom també és seu.

         Al 4t A: «Imane Harrak Soufiane Azzouzi Nawal Bakkali Lina Ayadi Griselda
         (li aniria bé, però el curs passat no va complir)». Sense això, a la
         Griselda li quedava «Biblioteca (BEET)» pelat —o sigui, que hi va—
         quan el document diu justament el contrari. Una marca que digui que
         un nen rep una cosa que no rep és pitjor que no tenir-ne cap: ningú
         no va a comprovar un suport que la fitxa ja dóna per fet. */
      noms.forEach(function (n) {
        var pos = String(x.valor).indexOf(n);
        if (pos < 0) return;
        var seg = /^\s*\(([^)]*)\)/.exec(String(x.valor).slice(pos + n.length));
        if (!seg || seg[1].indexOf(':') >= 0) return;   // amb dos punts és una llista, no un matís
        var matis = _fitxaNetejaMatis_(seg[1]);
        if (matis) quins(n).forEach(function (a) { ambMatis[a.uid] = matis; });
      });

      tots.forEach(function (a) {
        if (ambMatis[a.uid]) { per(a.uid)[par[0]].push(etiq + ' (' + ambMatis[a.uid] + ')'); return; }
        per(a.uid)[par[0]].push(solUn && teExplicacio && !dAltri ? etiq + ': ' + textLlarg : etiq);
      });
    });
  });

  /* (c) La secció "Altres": informació de grup on cada casella és una
     llista de noms. Fins ara no se n aprofitava res.

       Drets d imatge          → columna pròpia, amb el que digui
       EMVic                   → columna pròpia (una marca)
       Intoleràncies, al·lèrgies → INFORMACIÓ MÈDICA
       Relació entre iguals    → aspectes conductuals
       Família, pares separats → aspectes conductuals
       Pagament porteria       → NO. És cosa de secretaria, no de la fitxa. */
  (f.grupCamps || []).forEach(function (x) {
    /* ⚠ `_fitxaEtiq_` PRIMER. Quan al document la casella del rètol està
       combinada amb la del costat, el rètol arriba com a "[merged] Família
       (…)" i cap d'aquestes comparacions no hi quadrava: nou caselles de
       família i de relació entre iguals no entraven a l'app i ningú no ho
       sabia, perquè no hi ha res que es queixi d'una casella que s'ignora.
       Trobat el 5/9/2026 comparant el document amb el full un per un. */
    var e = _fnorm_(_fitxaEtiq_(x.camp));
    var on = null, ambText = true;
    if (e.indexOf("drets d imatge") === 0) { on = "drets"; }
    else if (e.indexOf("emvic") === 0) { on = "emvic"; ambText = false; }
    /* «Intoleràncies, al·lèrgies» ja no va enlloc: en Pol, 16/9/2026, «tot el
       tema d'intoleràncies i al·lèrgies, l'app ho ha de mirar del full de
       direcció» i «ja no cal mirar res de salut del full d'aspectes
       generals». S'ignora a posta (_fitxaRetolAPosta_). */
    else if (e.indexOf("relacio entre iguals") === 0) { on = "asp"; }
    else if (e.indexOf("familia") === 0) { on = "asp"; }
    /* Rètols que només fa servir un grup, però que diuen coses de família
       igual que els altres. Si no hi són, aquells alumnes es queden sense. */
    else if (e.indexOf("monoparental") === 0) { on = "asp"; }
    else if (e.indexOf("pares separats") === 0) { on = "asp"; }
    /* I aquest és un SUPORT, no una cosa de família: va amb les
       adaptacions, com "Suport biblioteca". */
    else if (e.indexOf("alumnes biblioteca") === 0) { on = "am"; }
    if (!on) return;

    // Cada tros de la casella parla d un nen (o d uns quants) i diu una
    // cosa DIFERENT de cadascun. Sense això, a tots els arribava el rètol
    // del camp i prou: "Intoleràncies, al·lèrgies..." no diu quina.
    /* Li passem com es mira si un text es un alumne d'aquest grup: es
       l'unica manera de distingir "No carn: Ghofrane" de "Gisela: al.lergia
       a la pinya", que estan escrits igual i volen dir el contrari. */
    var trossos = _fitxaGrupTrossos_(x.valor, function (txt) {
      var r = _qui_(prep, txt, alies);
      return !!(r && (r.alumne || (r.alumnes && r.alumnes.length)));
    });
    if (!trossos.length) return;
    var etiqCamp = _fitxaEtiq_(x.camp);
    trossos.forEach(function (t) {
      var qui = [];
      t.noms.forEach(function (n) { quins(n).forEach(function (a) { qui.push(a); }); });
      if (!qui.length) return;
      /* «❌ ❌ ❌» a una casella de tres noms vol dir una creu per cap. */
      var txt = _fitxaSimbolRepetit_(
        String(t.text || "").replace(/^[s.,;]*[iy][s.,;]*$/, "").trim());
      /* ⚠ Hi ha rètols que son una CATEGORIA i el text sol no s'enten:
         "bona relacio" a la fitxa d'una nena no vol dir res. Amb aquests
         s'hi posa el retol al davant —"Pares separats: bona relacio"— que
         es el que li dona sentit. Amb els altres no: "No carn" ja s'enten,
         i "Familia (pares separats, relacio amb l'escola...): mare
         conflictiva" seria illegible. Trobat el 5/9/2026 mirant com quedava
         la fitxa de la Gaia, no el codi. */
      /* «alumnes biblioteca» hi entra pel mateix motiu: allà la mestra hi
         escriu matisos («li aniria bé, però el curs passat no va complir»)
         que sols no diuen de què parlen, i que sense el rètol semblarien una
         nota qualsevol en comptes del que són: que aquella nena NO hi va. */
      var calRetol = /^(monoparental|pares separats|alumnes biblioteca)/.test(e);
      /* Els rètols que, tots sols, ja diuen alguna cosa del nen. La resta
         són títols d'apartat i no s'escriuen mai sense text. */
      qui.forEach(function (a) {
        /* Les caselles que només són una marca (EMVic) es guarden com a «Sí».
           Però si d'aquell nen se n'ha dit alguna cosa —«En Rai el curs 26-27
           no anirà a EM»— val el que se n'ha dit: marcar-lo com que hi va és
           dir el contrari del que diu el document. */
        if (!ambText) { per(a.uid)[on].push(txt ? txt : 'Sí'); return; }
        if (txt && calRetol) { per(a.uid)[on].push(etiqCamp + ': ' + txt); return; }
        /* ⚠ SENSE TEXT, EL RÈTOL NOMÉS VAL SI DIU ALGUNA COSA D'ELL.

           «Alumnes biblioteca» o «Intoleràncies» a la fitxa d'un nen ja
           expliquen per si sols què hi fa el seu nom. «Relació entre iguals»
           o «Família», no: són el TÍTOL d'un apartat. El repàs del 6/9/2026
           va trobar nou fitxes del 3r B amb «Relació entre iguals» escrit
           com si fos una dada de l'alumne, i catorze del 3r C amb un bocí de
           frase que havia quedat solt.

           Val més que hi falti: escriure el títol d'un apartat a la fitxa
           d'un nen no li diu res a ningú, i ocupa el lloc del que sí que
           importava. */
        /* ⚠ I si el que n'ha tret és un BOCÍ, no s'escriu a ningú: va a la
           llista que valida el tutor. Un «grup B» o un «i vigilar» a la fitxa
           d'un nen no diu res i, pitjor, amaga que allà hi falta alguna cosa:
           ningú no anirà a mirar el document per una fitxa que sembla plena. */
        if (_fitxaTrosDeFiar_(txt)) return;
        if (!txt && !_fitxaRetolSol_(e)) return;
        per(a.uid)[on].push(txt ? txt : etiqCamp);
      });
    });
  });

  var fora = {};
  Object.keys(acc).forEach(function (uid) {
    fora[uid] = {};
    FITXA_CAMPS.forEach(function (k) { fora[uid][k] = _fitxaJunta_(acc[uid][k]); });
  });
  return fora;
}

/* ============================================================
   PORTAR-HO AL FULL
   ------------------------------------------------------------
   Amb prova=true no escriu res: només diu què faria, camp per
   camp. És com s'ha de mirar SEMPRE abans de deixar-ho anar.
   ============================================================ */
/* ============================================================
   LES FITXES TAMBE S'ACTUALITZEN SOLES
   ------------------------------------------------------------
   En Pol, 5/9/2026: «he esborrat els nens d'aula d'acollida de 2n C perque
   no es real, i segueix marcats... quan els fulls queden actualitzats,
   l'app, tambe!!!». I tenia raó: la sincronitzacio de cada quart d'hora
   portava les LLISTES de l'escola, pero el pas del document de fitxes a les
   dades de cada alumne nomes es feia quan algu executava aplicaFitxesDEBO()
   a ma. O sigui que corregir el document no arribava enlloc.

   Per que no s'aplica sempre i prou: llegir el document, aparellar tots els
   noms i escriure als 18 grups son mig minut llarg. Fer-ho cada quart
   d'hora sense que hagi canviat res seria cremar la quota de l'script per
   no res, i el dia que faci falta de debo no quedaria marge.

   Per aixo una EMPREMTA, igual que amb les llistes: es llegeix el document
   (que s'ha de llegir igualment), se'n fa un resum curt, i si es el mateix
   d'abans no es toca res. Si ha canviat una lletra, s'aplica.
   ============================================================ */

/* Un resum de tot el que diu el document. Ha de canviar si canvia
   qualsevol cosa que acabi a la fitxa d'un alumne. */
function _fitxesEmpremta_(doc, gss) {
  var trossos = [];
  Object.keys(doc.perGrup).sort().forEach(function (g) {
    var f = doc.perGrup[g];
    trossos.push('#' + g);
    ['obs', 'eap', 'pi', 'am', 'trastorns', 'acollida', 'grupCamps'].forEach(function (k) {
      (f[k] || []).forEach(function (x) {
        trossos.push(k + ':' + String(x.etiqueta || x.camp || '') + '=' + String(x.valor || ''));
      });
    });
  });
  /* ⚠⚠ LA VERSIÓ DEL CODI TAMBÉ COMPTA, I AIXÒ ÉS EL MÉS IMPORTANT D'AQUÍ.

     Fins al 5/9/2026 l'empremta era NOMÉS del document. Vol dir que, si el
     document no canviava, els fulls no es tornaven a escriure MAI —i per
     tant cap arranjament del lector no hi arribava. En Pol obria una fitxa,
     hi trobava una errada que jo ja havia arreglat feia estona, i amb raó
     deia «UN ERROR MÉS DELS MOLTÍSSIMS QUE PORTEM... JA HI TORNEM A SER».
     L'errada no era del lector: era que ningú no havia tornat a passar-lo.

     A la fitxa de l'Aurora Sofia del 2n C hi havia el que és de la Gaia
     Espinal. Amb el codi d'ara la lectura és correcta; el full guardava una
     resta d'una versió d'abans, i res no l'havia de treure.

     Posant-hi la versió del codi, enganxar una biblioteca nova torna a
     passar-ho tot UNA vegada, i els arranjaments arriben sols.

     I els àlies també: dir de qui és un nom canvia el que s'ha d'escriure
     tant com canviar-ho al document. */
  trossos.push('@codi=' + BACKEND_VERSIO);
  try {
    if (gss) Object.keys(doc.perGrup).sort().forEach(function (g) {
      var a = _aliesLlegeix_(gss, g);
      Object.keys(a).sort().forEach(function (k) { trossos.push('@alies ' + g + ' ' + k + '=' + a[k]); });
    });
  } catch (e) {}

  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, trossos.join('\n'), Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
}

/* Aplica les fitxes NOMES si el document ha canviat des de l'ultima vegada. */
function fitxesAplicaSiCal(ss) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };

  var doc;
  try { doc = _fitxesTotes_(); }
  catch (e) { return { ok: false, error: 'No s\'ha pogut obrir el document de fitxes: ' + e.message }; }
  if (!Object.keys(doc.perGrup).length) {
    return { ok: false, error: 'No he sabut aparellar cap fitxa amb cap grup: no toco res.' };
  }

  var ara = _fitxesEmpremta_(doc, gss);
  var abans = null;
  try { abans = sheetGetJSON(gss, '_AppData', 'fitxes_empremta') || null; } catch (e) {}

  /* Sempre s'apunta quan s'ha mirat, hagi canviat o no: si nomes es desés
     en canviar, una data vella voldria dir dues coses (fa estona que no
     canvia / fa estona que no es mira) i no es podria distingir. */
  try {
    sheetSetJSON(gss, '_AppData', 'fitxes_mirat',
                 Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm'));
  } catch (e) {}

  if (abans === ara) return { ok: true, calia: false, empremta: ara };

  var r = fitxesAplica(ss, false);
  if (r && r.ok) {
    try { sheetSetJSON(gss, '_AppData', 'fitxes_empremta', ara); } catch (e) {}
  }
  if (r) { r.calia = true; r.empremta = ara; }
  return r;
}

function fitxesAplica(ss, prova, nomesGrup) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var doc;
  try { doc = _fitxesTotes_(); }
  catch (e) { return { ok: false, error: 'No s\'ha pogut obrir el document de fitxes: ' + e.message }; }
  if (!Object.keys(doc.perGrup).length) {
    return { ok: false, error: 'No he sabut aparellar cap fitxa amb cap grup: no toco res.' };
  }

  var lock = LockService.getScriptLock(), tinc = false;
  try { lock.waitLock(120000); tinc = true; }
  catch (e) { return { ok: false, error: 'Hi ha una altra feina en marxa.' }; }

  try {
    var total = { alumnes: 0, camps: 0, iguals: 0 };
    var perGrup = [], canvis = [];

    Object.keys(doc.perGrup).forEach(function (g) {
      /* Amb grup, només aquell. Ho fa servir la mestra quan resol un dubte des
         d'Alumnes: ha de veure el resultat de seguida, i repassar els divuit
         grups per a un sol nen seria fer-la esperar mig minut per res. */
      if (nomesGrup && g !== nomesGrup) return;
      var sh = gss.getSheetByName(g);
      if (!sh) return;
      var lr = sh.getLastRow();
      if (lr < 2) return;

      var alumnes = _fitxaAlumnes_(gss, g);
      if (!alumnes.length) return;
      // Si hi ha alumnes però cap no té codi, no es pot escriure res i cal
      // dir-ho: en silenci sembla que tot estigui al dia.
      if (!alumnes.filter(function (a) { return a.uid; }).length) {
        perGrup.push({ grup: g, alumnes: 0, camps: 0, iguals: 0,
                       error: 'cap alumne no té codi: executa afegeixColumnesDEBO() i despres grupsAssignaUids' });
        return;
      }
      var prep = _quiPrepara_(alumnes);
      var alies = _aliesLlegeix_(gss, g);
      var diu = _fitxaPerAlumne_(doc.perGrup[g], prep, alies);

      // Una sola lectura de tot el bloc, i una sola escriptura per columna
      var cols = _colsDe_(sh);
      var d = sh.getRange(2, 1, lr - 1, cols._ample).getValues();
      var c = { grup: g, alumnes: 0, camps: 0, iguals: 0 };
      var toca = {};   // columna → {fila: valor}

      /* ⚠⚠ EL FULL ÉS UN MIRALL DEL DOCUMENT, NO UN CALAIX QUE S'HI VA
         AFEGINT. Aquesta és la decisió que ho arregla d'arrel.

         Fins al 5/9/2026 només s'escrivia el que el document deia i només
         s'esborrava «el que recordàvem haver escrit nosaltres». Sona
         prudent i és el contrari: cada versió del codi hi deixava restes, i
         la següent no les podia treure perquè no en tenia constància. En
         Pol va obrir una fitxa i hi havia «No carn» a tres nenes quan el
         document només ho diu d'una, i a una altra li havia desaparegut el
         seu text. Cap de les dues coses les havia escrit el codi d'aquell
         moment: eren pòsits de versions anteriors.

         Ara cada camp de fitxa s'escriu SEMPRE amb el que digui el
         document, i es deixa BUIT si el document no en diu res. O sigui
         que el full no pot acumular res: passi el que passi, després
         d'aplicar-lo diu exactament el que diu el document.

         Es pot fer perquè aquestes nou columnes són NOSTRES: des de la
         v177 l'app no les deixa escriure (a la fitxa només es miren) i
         surten totes del document. Les altres columnes del full —el
         gènere, les condicions de seient, els contactes— no es toquen.

         I abans d'escriure es desa una còpia del que hi havia (més avall):
         si algun dia això s'endugués res que no tocava, es pot recuperar. */
      /* Es guarda constància del que hi escrivim. Amb el mirall ja no fa
         falta per decidir res —s'escriu tot—, però el repàs
         (`provaNetejarFitxes`) l'usa per saber què és nostre. */
      var escritesAra = {};

      d.forEach(function (fila, i) {
        var uid = String(fila[cols.uid - 1] || '').trim();
        if (!uid) return;
        var meu = diu[uid] || {};
        var teCanvi = false;

        FITXA_CAMPS.forEach(function (camp) {
          var col = cols[FITXA_COL_NOM[camp]];
          if (!col) return;                    // la columna encara no hi és
          var nou = meu[camp] || '';           // el document, o RES
          if (nou) {
            if (!escritesAra[uid]) escritesAra[uid] = {};
            escritesAra[uid][camp] = _hashCurt_(nou);
          }
          var vell = String(fila[col - 1] == null ? '' : fila[col - 1]).trim();
          if (vell === nou) { if (nou) c.iguals++; return; }
          if (!toca[col]) toca[col] = {};
          toca[col][i + 2] = nou;
          c.camps++; teCanvi = true;
          if (canvis.length < 40) {
            canvis.push({ grup: g, alumne: fila[0] + ' ' + fila[1],
                          camp: camp + (nou ? '' : ' (TREURE)'),
                          abans: vell.slice(0, 60), ara: String(nou).slice(0, 60) });
          }
        });
        if (teCanvi) c.alumnes++;
      });

      if (!prova) {
        // ⚠ Abans d'escriure a sobre: còpia del que hi HAVIA, però només
        // del que no era buit. La primera passada no en guardarà res
        // (els camps estan buits); les següents, només allò que de debò
        // es destrueix. Va lligat al CODI de l'alumne, o sigui que serveix
        // encara que després canviï de fila.
        //
        // Si la còpia falla, NO s'escriu: val més no portar les dades que
        // no pas trepitjar el que ha escrit una mestra sense poder-ho
        // desfer.
        var vell = {};
        d.forEach(function (fila, i) {
          var uid = String(fila[cols.uid - 1] || '').trim();
          if (!uid) return;
          FITXA_CAMPS.forEach(function (camp) {
            var col = cols[FITXA_COL_NOM[camp]];
            if (!col || !toca[col] || toca[col][i + 2] === undefined) return;
            var q = String(fila[col - 1] == null ? '' : fila[col - 1]).trim();
            if (!q) return;
            if (!vell[uid]) vell[uid] = {};
            vell[uid][camp] = q;
          });
        });
        if (Object.keys(vell).length) {
          try { _copiaSeguretat_(gss, 'fitxes_' + g, JSON.stringify(vell)); }
          catch (e) {
            perGrup.push({ grup: g, alumnes: 0, camps: 0, iguals: 0,
                           error: 'no he pogut desar la copia de seguretat, o sigui que no toco res: ' + e.message });
            return;
          }
        }
        Object.keys(toca).forEach(function (col) {
          Object.keys(toca[col]).forEach(function (fila) {
            sh.getRange(Number(fila), Number(col)).setValue(toca[col][fila]);
          });
        });
        try { sheetSetJSON(gss, '_AppData', 'fitxes_camps_' + g, JSON.stringify(escritesAra)); }
        catch (e) {}
      }
      total.alumnes += c.alumnes; total.camps += c.camps; total.iguals += c.iguals;
      perGrup.push(c);
    });

    if (!prova) sheetSetJSON(gss, '_AppData', 'fitxes_aplicat', JSON.stringify({
      quan: Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm'), total: total }));

    return { ok: true, prova: !!prova, total: total, grups: perGrup, mostra: canvis };
  } finally { if (tinc) { try { lock.releaseLock(); } catch (e) {} } }
}


/* ============================================================
   COM ANEM? — la funció que et diu on ets
   ------------------------------------------------------------
   En Pol, 6/9/2026: «ja no sé ni per on vaig... aquest matí t'he parlat des
   del PC portàtil i ja no sé què he actualitzat i què no».

   És culpa del disseny, no seva: hi ha divuit funcions per executar i cap
   que digui QUÈ FALTA. Recordar-ho de memòria, entre dos ordinadors i a
   trossos, no ho pot fer ningú.

   Això ho mira tot i acaba amb una llista del que queda per fer, amb el nom
   exacte del que s'ha d'executar. Si no hi ha res a fer, ho diu en una
   línia. Es pot executar sempre que es vulgui: no toca res.
   ============================================================ */
/* ============================================================
   LES CASELLES LLIURES DEL PONT
   ------------------------------------------------------------
   En Pol, 6/9/2026: «NO PUC HAVER DE TOCAR CAP PONT UN COP JA
   L'HAGI INSTAL·LAT PER RES, NI PER ENGANXAR CODI, NI PER
   EXECUTAR FUNCIONS NI PER IMPLEMENTAR».

   Tenia raó i el disseny d'abans no ho complia. Hi havia una
   escapatòria al pont amb un  var EINA = '…'  que s'havia
   d'EDITAR abans d'executar. Al projecte d'una altra mestra
   això no es pot fer: al botó d'Executar només s'hi TRIA d'una
   llista, no s'hi escriu. L'escapatòria estava tancada per dins.

   Ara el pont porta deu caselles buides (eina1…eina10) i cinc
   disparadors de recanvi (disparador1…disparador5). Els noms ja
   hi són des del primer dia i no canvien mai; QUÈ FAN es decideix
   en aquestes dues taules, que viuen a la biblioteca i per tant
   arriben soles a tothom.

   Per estrenar una eina nova: se li assigna una casella aquí
   sota i prou. La mestra tria "eina1" al desplegable i prem
   Executar. No enganxa res, no desplega res, no escriu res.

   ⚠ Assigna una casella NOMÉS quan li hagis dit a la mestra què
   hi has posat. Si un dia executa una casella pensant que fa el
   d'abans i mentrestant l'has canviada, li faràs fer una cosa
   que no volia. El comAnem() sempre diu què hi ha a cada casella:
   és allà on ho ha de mirar, no a la memòria.
   ============================================================ */
var EINES_LLIURES = {
  /* El full de salut de direcció (16/9/2026): primer es mira què faria i
     després s'aplica. Un cop aplicat, va sol cada quart d'hora. */
  1: 'provaSalut',
  2: 'aplicaSalutDEBO',
};
var DISPARADORS_LLIURES = {
  /* 1: 'repassaLesFitxes', */
};

/* El pont pregunta: «la casella eina1, avui, què és?». Decidir-ho aquí
   (i no al pont) és tot el truc: aquí s'hi arriba sol. */
function quinaEina(mena, n) {
  var taula = (mena === 'disparador') ? DISPARADORS_LLIURES : EINES_LLIURES;
  return String(taula[n] || taula[String(n)] || '');
}

/* Les caselles que avui tenen feina, per al comAnem(). */
function einesAssignades() {
  var fora = [];
  var mira = function (mena, taula) {
    Object.keys(taula).forEach(function (n) {
      if (taula[n]) fora.push({ mena: mena, n: Number(n), fa: String(taula[n]) });
    });
  };
  mira('eina', EINES_LLIURES);
  mira('disparador', DISPARADORS_LLIURES);
  fora.sort(function (a, b) { return a.mena === b.mena ? a.n - b.n : (a.mena < b.mena ? -1 : 1); });
  return fora;
}

/* La sincronització automàtica va? Es mira ABANS de res, perquè decideix una
   cosa important: si va, res del que estigui per repassar és feina de ningú. */
function _syncEngegada_() {
  var permis = '', disparador = false, error = '';
  try { permis = String(PropertiesService.getScriptProperties().getProperty('SYNC_LLISTES') || '').toLowerCase(); }
  catch (e) { error = e.message; }
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'grupsSincronitzaAuto') disparador = true;
    });
  } catch (e) { error = e.message; }
  return { permis: permis, disparador: disparador, ok: (permis === 'si' && disparador), error: error };
}

/* La data de l últim repàs es desa com a text, però el full la converteix en
   data i en tornar-la a llegir surt "Sun Sep 06 2026 20:06:00 GMT+0200", que
   no és manera de dir-li a ningú quan es va mirar una cosa. */
function _quanText_(v) {
  if (!v) return 'mai';
  try {
    if (Object.prototype.toString.call(v) === '[object Date]') {
      return Utilities.formatDate(v, _gTz_(), 'yyyy-MM-dd HH:mm');
    }
  } catch (e) {}
  return String(v);
}

/* La sincronització automàtica va? Es mira ABANS de res, perquè decideix una
   cosa important: si va, res del que estigui per repassar és feina de ningú. */
function _syncEngegada_() {
  var permis = '', disparador = false, error = '';
  try { permis = String(PropertiesService.getScriptProperties().getProperty('SYNC_LLISTES') || '').toLowerCase(); }
  catch (e) { error = e.message; }
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'grupsSincronitzaAuto') disparador = true;
    });
  } catch (e) { error = e.message; }
  return { permis: permis, disparador: disparador, ok: (permis === 'si' && disparador), error: error };
}

/* La data de l últim repàs es desa com a text, però el full la converteix en
   data i en tornar-la a llegir surt "Sun Sep 06 2026 20:06:00 GMT+0200", que
   no és manera de dir-li a ningú quan es va mirar una cosa. */
function _quanText_(v) {
  if (!v) return 'mai';
  try {
    if (Object.prototype.toString.call(v) === '[object Date]') {
      return Utilities.formatDate(v, _gTz_(), 'yyyy-MM-dd HH:mm');
    }
  } catch (e) {}
  return String(v);
}

function comAnem() {
  var l = [], cal = [];
  function mira(titol, fn) {
    try { fn(); } catch (e) { l.push('  ✗ ' + titol + ': ' + e.message); }
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  /* ⚠ En Pol, 6/9/2026: «Ja hi tornem a ser executant coses al pont... no et
     queda clar que no ho podré fer?». Tenia raó. Aquest informe li deia
     "executa provaAplicarFitxes() i aplicaFitxesDEBO()" per una feina que la
     sincronització automàtica ja tenia encarregada i que faria tota sola al
     cap de pocs minuts. Una mestra no ha d obrir mai l Apps Script després
     d instal·lar: si això ho demana, el que està trencat és això. */
  var sync = _syncEngegada_();
  function perAplicar(que, perque) {
    if (sync.ok) {
      l.push('  ▲ ' + perque + ', i ho aplicarà la sincronització tota sola');
      l.push("    (com a molt d'aquí a " + SYNC_CADA_MINUTS + " minuts). No has de fer res.");
    } else {
      l.push('  ▲ hi ha canvis per aplicar (' + perque + ')');
      cal.push('Engega la sincronització automàtica (mira-ho més avall): és qui aplica ' + que + ' sola.');
    }
  }

  l.push('COM ANEM');
  l.push('==========================================');
  l.push('Codi de la biblioteca: ' + BACKEND_VERSIO);
  l.push('');

  /* 0. EL MANIFEST. El `appsscript.json` no viatja amb el `Codi.gs`: és un
     fitxer a part, amagat per defecte, i es queda enrere sense que ho vegi
     ningú (en Pol, 4/9/2026). Des del 6/9 hi ha el permís `userinfo.email`,
     i sense ell `Session.getActiveUser().getEmail()` torna buit i el pany de
     `_nomesJo_()` —el que impedeix que un visitant de la pàgina de les
     famílies cridi les eines de l'editor amb `google.script.run`— es queda
     OBERT sense dir-ho. Executant això des de l'editor el correu hi ha de
     ser: si no hi és, el manifest és vell. */
  l.push('ELS PERMISOS (el fitxer appsscript.json)');
  mira('els permisos', function () {
    var jo = '';
    try { jo = String(Session.getActiveUser().getEmail() || '').trim(); } catch (e) {}
    if (jo) {
      l.push('  ✔ el manifest és al dia (et reconec: ' + jo + ')');
    } else {
      l.push('  ✗ EL MANIFEST ÉS VELL: hi falta el permís userinfo.email');
      l.push('    Mentre hi falti, el pany que impedeix que un visitant de la');
      l.push("    pàgina de les famílies executi les eines de l'editor no tanca.");
      cal.push('Enganxa el appsscript.json nou en AQUEST projecte: Configuració del ' +
               'projecte (la roda dentada) → marca «Mostra el fitxer de manifest ' +
               "appsscript.json a l'editor» → obre'l, esborra-ho i enganxa-hi el bo → " +
               'Desa, torna a executar comAnem() i accepta el permís.');
    }
  });
  l.push('');

  /* 1. Les credencials */
  l.push('ELS FULLS');
  mira('els fulls', function () {
    [['GRUPS_ID', 'full de grups'], ['DESDOB_ID', 'desdoblaments'],
     ['CONTACTES_ID', 'contactes de secretaria']].forEach(function (p) {
      var v = _prop(p[0]);
      if (v) l.push('  ✔ ' + p[1] + ' configurat');
      else {
        l.push('  ✗ FALTA ' + p[0] + ' (' + p[1] + ')');
        cal.push('Posa la propietat ' + p[0] + ' a Configuració del projecte → Propietats del script.');
      }
    });
  });

  /* 2. Les columnes del full de grups */
  l.push('');
  l.push('LES COLUMNES DEL FULL DE GRUPS');
  mira('les columnes', function () {
    var gss = getGrupsSpreadsheet(ss);
    if (!gss) { l.push('  ✗ no puc obrir el full de grups'); return; }
    var falten = [];
    GRUPS_PRIMARIA.forEach(function (g) {
      var sh = gss.getSheetByName(g);
      if (!sh) return;
      var c = _colsDe_(sh);
      var cap = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 20)).getValues()[0]
                  .map(function (x) { return _fnorm_(x); });
      if (!c.telefons || cap.indexOf(_fnorm_('Tutor 1')) < 0) falten.push(g);
    });
    if (falten.length) {
      l.push('  ✗ a ' + falten.length + ' grup(s) hi falten les columnes noves (' + falten.slice(0, 4).join(', ') + (falten.length > 4 ? '…' : '') + ')');
      cal.push('Executa  afegeixColumnesDEBO()  —posa «Tutor 1/2», «Correu 1/2» i «Telèfons».');
    } else {
      l.push('  ✔ totes les pestanyes tenen les columnes al dia');
    }
  });

  /* 3. El document d'aspectes generals */
  l.push('');
  l.push('EL DOCUMENT «ASPECTES GENERALS»');
  mira('les fitxes', function () {
    var gss = getGrupsSpreadsheet(ss);
    var mirat = gss ? sheetGetJSON(gss, '_AppData', 'fitxes_mirat') : null;
    var abans = gss ? sheetGetJSON(gss, '_AppData', 'fitxes_empremta') : null;
    var doc = _fitxesTotes_();
    var ara = _fitxesEmpremta_(doc, gss);
    l.push('  Grups trobats al document: ' + Object.keys(doc.perGrup).length);
    l.push('  Mirat per última vegada: ' + _quanText_(mirat));
    if (abans === ara) {
      l.push('  ✔ les fitxes estan al dia amb el document I amb aquest codi');
    } else {
      perAplicar('les fitxes', 'el document, o el codi, han canviat');
    }
  });

  /* 4. Els contactes */
  l.push('');
  l.push('EL FULL DE CONTACTES DE SECRETARIA');
  mira('els contactes', function () {
    if (!_resolContactesId(ss)) { l.push('  ✗ encara no hi ha cap full configurat'); return; }
    var gss = getGrupsSpreadsheet(ss);
    var mirat = gss ? sheetGetJSON(gss, '_AppData', 'contactes_mirat') : null;
    var abans = gss ? sheetGetJSON(gss, '_AppData', 'contactes_empremta') : null;
    var doc = _contactesTots_(ss);
    var ara = _contactesEmpremta_(doc);
    l.push('  Pestanyes llegides: ' + doc.pestanyes + ' · grups: ' + Object.keys(doc.perGrup).length +
           ' · alumnes: ' + doc.files);
    if (doc.resum && doc.resum.length) l.push('  (ignorades, són un resum: ' + doc.resum.join(', ') + ')');
    l.push('  Mirat per última vegada: ' + _quanText_(mirat));
    if (abans === ara) {
      l.push('  ✔ els contactes estan al dia');
    } else {
      perAplicar('els contactes', 'el full de la secretaria, o el codi, han canviat');
    }
  });

  /* 4b. El full de salut de direcció */
  l.push('');
  l.push('EL FULL DE SALUT I AL·LÈRGIES DE DIRECCIÓ');
  mira('el full de salut', function () {
    var gss = getGrupsSpreadsheet(ss);
    var doc = _salutTots_(ss);
    l.push('  Pestanyes llegides: ' + doc.pestanyes.length + ' · nens amb alguna cosa: ' + doc.files);
    if (doc.senseGrup.length) l.push('  ⚠ ' + doc.senseGrup.length + ' fila(es) amb una classe que no entenc');
    var activa = '';
    try { activa = gss ? String(sheetGetJSON(gss, '_AppData', 'salut_activa') || '') : ''; } catch (e) {}
    if (activa !== 'si') {
      l.push('  ✗ encara no s\'ha aplicat mai: el camp mèdic és el d\'abans');
      cal.push('Executa  eina1  (mira què faria el full de salut) i, si el registre et sembla bé,  eina2  (l\'aplica i a partir d\'aquí va sol).');
      return;
    }
    l.push('  Mirat per última vegada: ' + _quanText_(sheetGetJSON(gss, '_AppData', 'salut_mirat')));
    var res = null;
    try { res = JSON.parse(sheetGetJSON(gss, '_AppData', 'salut_aplicat') || 'null'); } catch (e) {}
    if (res && res.senseParella && res.senseParella.length) {
      l.push('  ⚠ ' + res.senseParella.length + ' nen(s) del full de direcció que no sé qui són (NO surten a l\'app):');
      res.senseParella.slice(0, 25).forEach(function (x) { l.push('      ' + x.grup + ' · ' + x.qui + ' — ' + x.motiu); });
    }
    if (_salutEmpremta_(doc, gss) === sheetGetJSON(gss, '_AppData', 'salut_empremta')) {
      l.push('  ✔ el camp mèdic està al dia');
    } else {
      perAplicar('el camp mèdic', 'el full de direcció, les llistes o el codi han canviat');
    }
  });

  /* 5. La sincronització que ho manté tot sol */
  l.push('');
  l.push('LA SINCRONITZACIÓ AUTOMÀTICA (cada ' + SYNC_CADA_MINUTS + ' minuts)');
  mira('la sincronització', function () {
    if (sync.error) l.push('  (no puc mirar els disparadors: ' + sync.error + ')');
    if (sync.ok) {
      l.push('  ✔ engegada: les llistes, les fitxes i els contactes es mantenen sols');
    } else if (sync.permis === 'si') {
      l.push('  ▲ té permís però ara mateix no hi ha disparador');
      l.push('    (es torna a posar sol la propera vegada que obri l' + Q + 'app)');
    } else {
      l.push('  ✗ apagada en aquesta instal·lació');
      cal.push('Executa  configuraSincronitzacioLlistes()  —només a UNA app de tota l\'escola.');
    }
  });

  /* Si l'última passada automàtica va fallar, dir-ho. Sense això només ho
     sap el registre d'execucions del projecte, que no mira ningú. */
  mira('la passada automàtica', function () {
    var gss = getGrupsSpreadsheet(ss);
    var brut = gss ? sheetGetJSON(gss, '_AppData', 'sync_estat') : null;
    if (!brut) return;
    var d = {};
    try { d = JSON.parse(brut) || {}; } catch (x) { return; }
    if (!d.falla || !Object.keys(d.falla).length) return;
    l.push('');
    l.push("▲ L'ÚLTIMA PASSADA AUTOMÀTICA NO VA PODER FER-HO TOT (" + (d.quan || "") + ")");
    Object.keys(d.falla).forEach(function (q) { l.push('  · ' + q + ': ' + d.falla[q]); });
    l.push('  Si era cosa passatgera, la propera passada ho arregla sola.');
  });

  /* Les caselles lliures del pont (les que avui tenen feina assignada) */
  var caselles = einesAssignades();
  if (caselles.length) {
    l.push('');
    l.push('LES CASELLES DEL PONT QUE AVUI TENEN FEINA');
    caselles.forEach(function (c) {
      l.push('  ' + c.mena + c.n + '  →  ' + c.fa + '()');
    });
    l.push('  (les tries al desplegable de dalt i prems Executar. No cal');
    l.push('   enganxar res ni desplegar: el pont no es toca mai més.)');
  }

  /* I el que queda per fer */
  l.push('');
  l.push('==========================================');
  if (!cal.length) {
    l.push('NO HAS DE FER RES' + (sync.ok ? ': el que quedi per repassar es fa sol.' : '.'));
  } else {
    l.push('EL QUE ET QUEDA PER FER (' + cal.length + '), per aquest ordre:');
    cal.forEach(function (x, i) { l.push('  ' + (i + 1) + '. ' + x); });
    l.push('');
    l.push("(Són coses d'instal·lació. Un cop fetes no s'ha de tornar a obrir");
    l.push(" mai més l'Apps Script: la resta es manté sola.)");
  }

  var txt = l.join('\n');
  Logger.log(txt);
  return txt;
}

/* Mira què faria, sense tocar res. */
/* Posa les columnes noves a totes les pestanyes. Es fa un cop, i es pot
   repetir sense por: nomes escriu les que falten. */
function afegeixColumnesDEBO() {
  _nomesJo_('Afegir columnes al full de l escola');
  var r = grupsAfegeixColumnes(SpreadsheetApp.getActiveSpreadsheet());
  var txt = r.ok ? (r.fets.length ? 'COLUMNES AFEGIDES\n' + r.fets.join('\n')
                                  : 'Ja hi eren totes.') : 'ERROR: ' + r.error;
  Logger.log(txt);
  return txt;
}

/* ============================================================
   ELS CONTACTES, DES DE L'EDITOR
   ------------------------------------------------------------
   provaContactes()      — diu què faria, sense tocar res. SEMPRE primer.
   aplicaContactesDEBO() — ho fa.
   ============================================================ */
function provaContactes() { return _contactesTxt_(true); }
function aplicaContactesDEBO() {
  _nomesJo_('Aplicar els contactes'); return _contactesTxt_(false); }

function _contactesTxt_(prova) {
  var r = contactesAplica(SpreadsheetApp.getActiveSpreadsheet(), prova);
  if (!r.ok) { Logger.log('ERROR: ' + r.error); return r; }
  var l = [];
  l.push(prova ? 'AIXO ES EL QUE FARIA (no he tocat res)' : 'FET');
  l.push('======================================');
  l.push('Alumnes amb alguna cosa a canviar: ' + r.total.alumnes);
  l.push('Caselles a escriure ............... ' + r.total.camps);
  l.push('Caselles que ja estaven be ........ ' + r.total.iguals);
  l.push('');
  r.perGrup.forEach(function (g) {
    if (g.error) { l.push(g.grup + ': ' + g.error); return; }
    if (g.alumnes) l.push(g.grup + ': ' + g.alumnes + ' alumnes, ' + g.camps + ' caselles');
  });
  /* Les dues llistes que expliquen tot el que no ha quadrat. Han de sortir
     SEMPRE: si es callessin, "0 caselles" en un grup voldria dir dues coses
     (tot al dia / no he sabut aparellar ningu) i no es podria distingir. */
  if (r.senseParella.length) {
    l.push('');
    l.push('DEL FULL DE CONTACTES, NO SE DE QUIN ALUMNE SON (' + r.senseParella.length + '):');
    r.senseParella.forEach(function (x) { l.push('  ' + x.grup + ' · ' + x.qui + ' (' + x.motiu + ')'); });
    l.push('  → o han marxat, o al full de la secretaria estan en un altre grup.');
  }
  if (r.sensContactes.length) {
    l.push('');
    l.push('ALUMNES SENSE FILA AL FULL DE CONTACTES (' + r.sensContactes.length + '):');
    r.sensContactes.forEach(function (x) { l.push('  ' + x); });
    l.push('  → es queden amb els contactes que ja tinguessin. No se ls buida.');
  }
  /* Un grup saltat s'ha de dir SEMPRE i ben clar: vol dir que aquell grup
     no s'ha actualitzat, i callar-ho faria pensar que sí. */
  if (r.saltats && r.saltats.length) {
    l.push('');
    l.push('GRUPS QUE NO S HAN TOCAT (' + r.saltats.length + '):');
    r.saltats.forEach(function (x) { l.push('  ' + x.grup + ' — ' + x.motiu); });
    l.push('  → abans aixo els hauria buidat els contactes a tots. Ara no s hi toca.');
    l.push('  → mira aquell grup al full de contactes de secretaria.');
  }
  var txt = l.join('\n');
  Logger.log(txt);
  return txt;
}

/* Diu quin full de contactes s'esta mirant i si es pot obrir. Val mes
   descobrir aqui que l'ID no hi es que no pas a la tercera passada muda de
   la sincronitzacio. */
function provaFullContactes() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var id = _resolContactesId(ss);
  if (!id) {
    var txt = 'NO hi ha cap full de contactes configurat.\n' +
              'Posa la propietat CONTACTES_ID a Configuracio del projecte → Propietats del script,\n' +
              'amb l ID del full "Dades de contacte alumnes".';
    Logger.log(txt); return txt;
  }
  try {
    var doc = _contactesTots_(ss);
    var grups = Object.keys(doc.perGrup);
    var t = 'Full de contactes: ' + id + '\n' +
            'Pestanyes llegides: ' + doc.pestanyes + '\n' +
            'Grups trobats: ' + grups.length + ' (' + grups.join(', ') + ')\n' +
            'Alumnes: ' + doc.files +
            (doc.resum.length ? '\nPestanyes ignorades (son un resum): ' + doc.resum.join(', ') : '') +
            (doc.repetits.length
              ? '\n\nGRUPS QUE SURTEN MES D UNA VEGADA (val la primera, la resta s ignora):\n  ' +
                doc.repetits.join('\n  ')
              : '');
    Logger.log(t); return t;
  } catch (e) {
    var e2 = 'NO he pogut llegir el full de contactes (' + id + '): ' + e.message;
    Logger.log(e2); return e2;
  }
}


function provaAplicarFitxes() { return _fitxesAplicaTxt_(true); }
/* I ara sí. */
function aplicaFitxesDEBO() {
  _nomesJo_('Aplicar les fitxes'); return _fitxesAplicaTxt_(false); }

function _fitxesAplicaTxt_(prova) {
  var r = fitxesAplica(SpreadsheetApp.getActiveSpreadsheet(), prova);
  if (!r.ok) { Logger.log('ERROR: ' + r.error); return r; }
  var l = [];
  l.push(prova ? 'AIXO ES EL QUE FARIA (no he tocat res)' : 'FET');
  l.push('======================================');
  l.push('Alumnes amb alguna cosa a canviar: ' + r.total.alumnes);
  l.push('Caselles a escriure ............... ' + r.total.camps);
  l.push('Caselles que ja estaven bé ........ ' + r.total.iguals);
  l.push('');
  r.grups.forEach(function (g) {
    if (g.camps || g.alumnes) l.push('  ' + g.grup + ' — ' + g.camps + ' caselles, ' + g.alumnes + ' alumnes');
  });
  if (r.mostra.length) {
    l.push('');
    l.push('MOSTRA (les ' + r.mostra.length + ' primeres):');
    r.mostra.forEach(function (m) {
      l.push('  ' + m.grup + ' · ' + m.alumne + ' · ' + m.camp);
      if (m.abans) l.push('      abans: ' + m.abans);
      l.push('      ara:   ' + m.ara);
    });
  }
  var txt = l.join('\n');
  Logger.log(txt);
  return txt;
}

/* ============================================================
   ELS DUBTES, PERQUÈ ELS RESOLGUI UNA MESTRA
   ------------------------------------------------------------
   Hi ha empats que cap regla no pot desfer: a 2n C hi ha dues
   Gaies i totes dues es diuen Gaia de primer nom.

   ⚠ Això NO es pot resoldre des de l'editor de l'Apps Script:
   allà només es poden executar funcions SENSE arguments, i
   posaAlies() en demana tres. Va passar el 4/9/2026: en Pol no
   tenia cap manera d'executar-la i el missatge d'error li va
   passar per alt.

   Per això els dubtes surten a l'app, amb la llista de
   candidats, i es resolen clicant.
   ============================================================ */

/* Els alumnes del grup que tenen res a veure amb aquesta etiqueta.
   Serveix per oferir-los a la mestra, no per triar-ne cap. */
function _quiCandidats_(preparats, etiqueta) {
  var mots = _motsUtils_(etiqueta);
  if (!mots.length) return [];
  var fora = [];
  preparats.forEach(function (p) {
    var toca = mots.some(function (m) {
      return p.tots.some(function (t) {
        return t === m || (m.length >= 3 && t.indexOf(m) === 0) ||
               (m.length >= 5 && _distancia1_(m, t));
      });
    });
    if (toca) fora.push({ uid: p.ref.uid, nom: p.ref.nom, cognoms: p.ref.cognoms });
  });
  return fora;
}

/* La llista de dubtes que una persona pot resoldre. */
/* Els rètols de la secció "Altres" que el lector sap col·locar. Si un dia
   n'apareix un de nou, no es perd en silenci: va a la llista del tutor.

   En Pol, 5/9/2026, després de dues hores trobant errors un per un: «si dues
   hores després encara estàs trobant errors, no creus que hauríem de buscar
   una altra manera més fiable?». Té raó: fer el lector més llest no s'acaba
   mai, perquè el document és prosa de divuit mestres. El defecte de debò no
   és que s'equivoqui, és que s'equivocava EN SILENCI —"Monoparentals" i
   "Pares separats" del 1r A es van ignorar durant dies i cinc alumnes es van
   quedar sense la seva situació familiar sense que res ho digués. */
function _fitxaRetolConegut_(camp) {
  var e = _fnorm_(_fitxaEtiq_(camp));
  return e.indexOf('drets d imatge') === 0 || e.indexOf('emvic') === 0 ||
         e.indexOf('intoler') === 0 || e.indexOf('al lerg') === 0 ||
         e.indexOf('relacio entre iguals') === 0 || e.indexOf('familia') === 0 ||
         e.indexOf('monoparental') === 0 || e.indexOf('pares separats') === 0 ||
         e.indexOf('alumnes biblioteca') === 0 ||
         _fitxaRetolAPosta_(camp);
}

/* Els que s'ignoren A POSTA i que, per tant, no són cap dubte: no són dades
   de cap alumne i no han d'anar a la fitxa de ningú. */
function _fitxaRetolAPosta_(camp) {
  var e = _fnorm_(_fitxaEtiq_(camp));
  return e.indexOf('pagament porteria') === 0 || e.indexOf('pares delegats') === 0 ||
         /* Des del 16/9/2026, la salut surt del full de direcció. Si no fos
            aquí, el que hi hagi escrit sortiria cada dia a la llista de
            dubtes del tutor com si calgués fer-hi alguna cosa. */
         e.indexOf('intoler') === 0 || e.indexOf('al lerg') === 0;
}

function fitxesDubtes(ss, nomesGrup) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var doc;
  try { doc = _fitxesTotes_(); }
  catch (e) { return { ok: false, error: 'No s\'ha pogut obrir el document de fitxes: ' + e.message }; }

  var fora = [], vistos = {};
  Object.keys(doc.perGrup).forEach(function (g) {
    /* Amb grup: només els d'aquell grup. És el que demana l'app d'una
       tutora, que no ha de veure els dubtes de tota l'escola. */
    if (nomesGrup && g !== nomesGrup) return;
    var alumnes = _fitxaAlumnes_(gss, g);
    if (!alumnes.length) return;
    var prep = _quiPrepara_(alumnes);
    var alies = _aliesLlegeix_(gss, g);
    var f = doc.perGrup[g];

    function mira(on, nom) {
      var clau = g + '|' + _motsUtils_(nom).join(' ');
      if (vistos[clau]) { vistos[clau].on.push(on); return; }
      var r = _qui_(prep, nom, alies);
      if (r.alumne || (r.alumnes && r.alumnes.length)) return;
      var cands = _quiCandidats_(prep, nom);
      var d = { grup: g, etiqueta: nom, on: [on], candidats: cands,
                motiu: r.dubte || '', teCandidats: cands.length > 0 };
      vistos[clau] = d;
      fora.push(d);
    }

    [['observació', f.obs], ['informe EAP', f.eap]].forEach(function (par) {
      par[1].forEach(function (x) {
        if (!x.etiqueta || _fnorm_(x.etiqueta) === 'nom alumne/a') return;
        if (!/[A-Za-zÀ-ÿ]/.test(x.etiqueta)) return;
        x.etiqueta.split(/\s+i\s+|\s*,\s*/).forEach(function (n) {
          n = n.trim(); if (n) mira(par[0], n);
        });
      });
    });
    [['trastorn', f.trastorns], ['PI', f.pi], ['adaptació', f.am]].forEach(function (par) {
      par[1].forEach(function (x) {
        _fitxaNoms_(x.valor).forEach(function (n) { mira(par[0] + ' · ' + _fitxaEtiq_(x.etiqueta), n); });
      });
    });

    /* L'ALTRA MENA DE DUBTE: una casella amb un rètol que el lector no sap
       col·locar. Abans s'ignorava sencera i no ho deia ningú —és el que va
       passar amb "Monoparentals" i "Pares separats" del 1r A. */
    (f.grupCamps || []).forEach(function (x) {
      if (!x.valor || !String(x.valor).trim()) return;
      if (_fitxaRetolConegut_(x.camp)) return;
      fora.push({ grup: g, mena: 'casella', etiqueta: _fitxaEtiq_(x.camp),
                  text: String(x.valor).trim(), on: ['secció «Altres»'],
                  candidats: [], teCandidats: false,
                  motiu: 'no sé a quin apartat de la fitxa va' });
    });

    /* I LA TERCERA MENA: un tros que s'ha sabut de qui és, però el que se
       n'ha tret és un BOCÍ i no s'ha escrit enlloc.

       Passa als apartats escrits en prosa —«Relació entre iguals»,
       «Família»—, on un paràgraf parla de mig grup alhora. El repàs del
       6/9/2026 en va trobar a quatre classes: «grup B» a l'Asher, «A» al
       Dídac, «i vigilar» a la Wiam i la Hind, «el cuiden» al Moussa.

       Cap regla no partirà bé un paràgraf sempre, i per això el bocí ja no
       s'escriu. Però callar seria tornar al problema d'abans: la mestra no
       sabria que allà hi ha alguna cosa que el document sí que diu. */
    (f.grupCamps || []).forEach(function (x) {
      if (!x.valor || !String(x.valor).trim()) return;
      if (!_fitxaRetolConegut_(x.camp) || _fitxaRetolAPosta_(x.camp)) return;
      var esNomDaqui = function (t) {
        var r = _qui_(prep, t, alies);
        return !!(r && (r.alumne || (r.alumnes && r.alumnes.length)));
      };
      _fitxaGrupTrossos_(x.valor, esNomDaqui).forEach(function (t) {
        var perque = _fitxaTrosDeFiar_(t.text);
        if (!perque) return;
        var dequi = [];
        t.noms.forEach(function (n) {
          _quiCandidats_(prep, n).forEach(function (a) {
            var nom = a.nom + ' ' + (a.cognoms || '');
            if (dequi.indexOf(nom) < 0) dequi.push(nom.trim());
          });
        });
        fora.push({ grup: g, mena: 'tros', etiqueta: _fitxaEtiq_(x.camp),
                    text: String(x.valor).trim(), tros: t.text,
                    dequi: dequi, on: ['secció «Altres»'],
                    candidats: [], teCandidats: false, motiu: perque });
      });
    });
  });

  /* ON ÉS ARA, AQUEST NEN?
     En Pol, 5/9/2026: «l'única cosa que em diu que no ha sabut col·locar és
     d'un nen que no hi és a la llista... ha marxat... això no pot passar».
     Té raó que una targeta sense sortida no serveix de res. Ara, abans de
     donar-ho per perdut, es miren els altres grups: gairebé sempre el nen no
     ha marxat de l'escola, ha canviat de classe, i llavors el que toca no és
     triar ningú aquí sinó moure'l al document.

     Els grups són els que el mateix document coneix: no cal endevinar quins
     fulls són de grup i quins no.

     Es fa NOMÉS si hi ha algun nom sense resoldre. Si no, serien divuit
     lectures de full per no res, cada vegada que s'obre Alumnes. */
  var senseNingu = fora.filter(function (d) { return d.mena !== 'casella' && !d.teCandidats; });
  if (senseNingu.length) {
    var altres = [];
    Object.keys(doc.perGrup).forEach(function (g2) {
      if (nomesGrup && g2 === nomesGrup) return;
      var a2 = _fitxaAlumnes_(gss, g2);
      if (a2.length) altres.push({ grup: g2, prep: _quiPrepara_(a2) });
    });
    senseNingu.forEach(function (d) {
      var on = [];
      altres.forEach(function (x) {
        if (x.grup === d.grup) return;
        var r = _qui_(x.prep, d.etiqueta, {});
        var qui = r.alumne || (r.alumnes && r.alumnes.length === 1 ? r.alumnes[0] : null);
        if (qui) on.push({ grup: x.grup, nom: (qui.nom + ' ' + (qui.cognoms || '')).trim() });
      });
      /* Només si n'hi ha UN: si el nom surt a dos grups, dir-ne un seria
         jugar-se-la, i aquí precisament el que no volem és endevinar. */
      if (on.length === 1) d.araEs = on[0];
    });
  }

  // Primer els que es poden resoldre clicant
  fora.sort(function (a, b) { return (b.teCandidats ? 1 : 0) - (a.teCandidats ? 1 : 0); });
  return { ok: true, dubtes: fora };
}

/* Desa un àlies des de l'app: la mestra ha triat de quin nen es tracta. */
function fitxesPosaAlies(ss, grup, etiqueta, uid) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  if (!grup || !etiqueta || !uid) return { ok: false, error: 'Falta el grup, el nom o l\'alumne' };
  var alumnes = _fitxaAlumnes_(gss, grup);
  var qui = alumnes.filter(function (a) { return a.uid === uid; })[0];
  if (!qui) return { ok: false, error: 'Aquest alumne ja no és a ' + grup };
  var mapa = _aliesLlegeix_(gss, grup);
  mapa[_motsUtils_(etiqueta).join(' ')] = uid;
  _aliesDesa_(gss, grup, mapa);
  /* I s'aplica AQUELL grup de seguida. Si s'esperés la passada del quart
     d'hora, la mestra diria de qui es tracta, obriria la fitxa del nen i no
     hi trobaria res —i pensaria que no ha funcionat. */
  var posat = null;
  try { var r = fitxesAplica(ss, false, grup); if (r && r.ok) posat = r; } catch (e) {}
  return { ok: true, grup: grup, etiqueta: etiqueta,
           alumne: qui.nom + ' ' + qui.cognoms, aplicat: !!posat };
}


/* ============================================================
   ELS CONTACTES DE LA FAMÍLIA
   ------------------------------------------------------------
   El full de la secretaria («Dades de contacte alumnes») és la font: allà
   s'hi escriu i d'allà surt. L'app no els edita mai, igual que no edita el
   PI ni les al·lèrgies.

   Ja no hi ha «mare» i «pare»: hi ha TUTOR 1 i TUTOR 2, que no sempre són
   això. En Pol, 5/9/2026: «fins ara teníem nom mare, nom pare, correu mare,
   correu pare... ja no serà així».

   Els TELÈFONS van tots junts en una casella, l'un al costat de l'altre,
   sense dir de qui són. També és decisió d'ell, i és la bona: al full de la
   secretaria van repartits en set columnes («Telèfon 1 1», «Telèfon 2 2»,
   «Telèfon 3 1»…) que ni tan sols diuen sempre de qui és cada número, i
   cada nen en té una quantitat diferent —de cap a set.

   ⚠ MIRALL, com les fitxes: el que digui el full de contactes és el que hi
   ha; el que no hi digui, queda BUIT. Així no s'hi acumulen restes.
   ============================================================ */

/* Les columnes del full de la secretaria, pel nom de la capçalera. */
var CONTACTES_CAP = {
  cognom1: 'Primer cognom', cognom2: 'Segon cognom', nom: 'Nom',
  nom1: 'Nom 1', cognoms1: 'Cognoms 1', correu1: 'Correu electrònic 1',
  nom2: 'Nom 2', cognoms2: 'Cognoms 2', correu2: 'Correu electrònic 2',
};
/* Tot el que sigui un telèfon: la capçalera comença per "Telèfon". No es
   miren d'un en un a posta —al full n'hi ha set columnes amb noms que no
   segueixen cap patró fiable— i el dia que la secretaria n'hi afegeixi una
   més, entrarà sola. */
function _contacteEsTelefon_(cap) { return /^tel/.test(_fnorm_(cap)); }

/* La pestanya de resum, la que es diu «de 1r a 6è», NO es llegeix. En Pol,
   5/9/2026: «l'última pestanya que es diu de 1r a 6è, ignora-la». Hi ha una
   còpia dels alumnes que ja són a les pestanyes de cada curs, i comptar-los
   dues vegades faria que cap fila no s'aparellés amb ningú —perquè
   n'encaixarien dos— i grups sencers es quedessin sense contactes.

   Es mira pel NOM i no per ser l'última: el dia que la moguin de lloc o
   n'afegeixin una altra al darrere, això seguiria valent. */
/* ⚠ LES PESTANYES COPIADES DELS FULLS DE L'ESCOLA (27/9/2026).

   En Pol manté còpies seves dels documents oficials de l'escola, que s'hi
   sincronitzen amb un `onEdit` + `copyTo`. Aquell mecanisme va deixant
   pestanyes «Còpia de …» i «… (sync-temp)» que ningú no esborra: el dia que
   ho vam mirar, el full de salut de direcció en tenia **45 de còpia i 4 de
   temporals** al costat de les 6 bones.

   I nosaltres les llegíem totes. Cada alumne comptava una vegada per còpia,
   i el camp mèdic de la seva fitxa acabava dient «Fructosa estricte ·
   Fructosa estricte · …» vint vegades (en Pol ho va veure a la primera
   fitxa que va obrir).

   Treure els repetits del text ja ho tapa, però no n'hi ha prou: una còpia
   VELLA porta dades velles, i llavors els textos són DIFERENTS i hi
   entrarien tots dos. Una al·lèrgia que direcció ha esborrat tornaria a
   sortir a la fitxa. Per això aquí no es llegeixen: només es mira el que hi
   ha de debò. */
function _pestanyaCopia_(nom) {
  var n = _fnorm_(nom);
  return n.indexOf('copia de') === 0 || n.indexOf('copy of') === 0 ||
         n.indexOf('sync-temp') >= 0 || n.indexOf('sync temp') >= 0;
}

function _contacteEsPestanyaResum_(nom) {
  var n = _fnorm_(nom);
  return n.indexOf('1r') >= 0 && n.indexOf('6') >= 0;
}

/* Del nom llarg del full de la secretaria al nom curt de l'app:
   "Primer de Primària-A" → "1r A". */
var CONTACTES_CURSOS = { primer: '1r', segon: '2n', tercer: '3r',
                         quart: '4t', cinque: '5è', sise: '6è' };
function _contacteGrup_(txt) {
  var m = String(txt || '').match(/^(\S+)\s+de\s+Prim[aà]ria\s*-\s*([ABC])\s*$/i);
  if (!m) return null;
  var curs = CONTACTES_CURSOS[_fnorm_(m[1])];
  return curs ? curs + ' ' + m[2].toUpperCase() : null;
}

/* Un telèfon tal com ha de quedar a la fitxa.
   · fora el "34-" del davant (804 dels 1.008 números el porten i no diu res);
   · el TEXT que hi ha apuntat es queda: "654126515 mare", "611309742 Àvia",
     "938836990 FEINA MARE", "938891199 (Ext 1803/1806)". És informació que
     ha escrit algú a posta, i treure-la seria perdre saber de qui és el
     número de la feina o de l'àvia.
   Torna '' si a la casella no hi ha cap número (n'hi ha dues amb un tros de
   correu enganxat). */
function _contacteTelefon_(v) {
  var t = String(v == null ? '' : v).trim();
  if (!t) return '';
  if (!/\d{6}/.test(t.replace(/[\s.\-]/g, ''))) return '';   // no hi ha cap número
  t = t.replace(/^\+?34[\s.\-]+/, '');
  return t.replace(/\s+/g, ' ').trim();
}

/* Els telèfons d'una fila, de costat i sense repetir-ne cap.
   57 alumnes tenen el mateix número a dues columnes del full de la
   secretaria; a la fitxa hi sortiria dues vegades i no vol dir res. */
function _contacteTelefons_(valors) {
  var fora = [], vistos = {};
  (valors || []).forEach(function (v) {
    var t = _contacteTelefon_(v);
    if (!t) return;
    var nu = t.replace(/[^0-9]/g, '');
    if (!nu || vistos[nu]) return;
    vistos[nu] = 1;
    fora.push(t);
  });
  return fora.join(' · ');
}

/* "Fadwa" + "Zemmouri Lamrani" → "Fadwa Zemmouri Lamrani" */
function _contacteQui_(nom, cognoms) {
  return (String(nom || '').trim() + ' ' + String(cognoms || '').trim()).replace(/\s+/g, ' ').trim();
}

function _resolContactesId(ss) {
  /* Si aquesta app en té un de propi, mana (per si una mestra ha de mirar un
     full a part). Si no, el de l'escola, que és el normal. */
  var propi = sheetGetJSON(ss, '_AppData', 'contactes_sheet_id');
  if (propi && propi.toString().trim()) return propi.toString().trim();
  if (CONTACTES_ID_ESCOLA) return CONTACTES_ID_ESCOLA;
  return (FULLS_COMPARTITS.contactes || '').toString().trim();
}

/* Llegeix el full sencer. Torna { perGrup: { '1r A': [fila…] } }.

   ⚠ TOTES LES PESTANYES, no la primera. El full de la secretaria en té UNA
   PER CURS —1r, 2n, 3r…— i llegint-ne només una en sortien 3 grups i 63
   alumnes en comptes de 18 i 432. Ho vaig deduir de l'exportació, que me les
   aplana totes en un sol text, i no ho vaig comprovar; en Pol ho va veure a
   la primera executant provaFullContactes().

   I si un grup surt a DUES pestanyes (al full d'ara n'hi ha una amb una còpia
   de 1r i 2n), val la primera i la segona s'ignora sencera. Sumar-les
   duplicaria cada alumne, i llavors cap fila no s'aparellaria amb ningú
   —perquè n'encaixarien dos— i tot el grup es quedaria sense contactes. */
function _contactesTots_(ss) {
  var id = _resolContactesId(ss);
  if (!id) throw new Error('Falta l\'ID del full de contactes (CONTACTES_ID).');
  var perGrup = {}, files = 0, pestanyes = 0, repetits = [], resum = [];

  SpreadsheetApp.openById(id).getSheets().forEach(function (sh) {
    if (_pestanyaCopia_(sh.getName())) return;   // veure _pestanyaCopia_
    if (_contacteEsPestanyaResum_(sh.getName())) { resum.push(sh.getName()); return; }
    var lr = sh.getLastRow(), lc = sh.getLastColumn();
    if (lr < 2 || lc < 2) return;
    var d = sh.getRange(1, 1, lr, lc).getValues();

    /* La capçalera pot no ser a la primera fila: al full d'ara hi ha dues
       files buides al davant. Es busca la que porta "Nom 1". */
    var capFila = -1;
    for (var i = 0; i < Math.min(d.length, 10); i++) {
      if (d[i].some(function (c) { return _fnorm_(c) === _fnorm_('Nom 1'); })) { capFila = i; break; }
    }
    if (capFila < 0) return;   // una pestanya que no és de contactes: es deixa estar
    pestanyes++;

    var cap = d[capFila], on = {}, tels = [];
    cap.forEach(function (c, j) {
      var k = _fnorm_(c);
      if (!k) return;
      if (_contacteEsTelefon_(c)) { tels.push(j); return; }
      Object.keys(CONTACTES_CAP).forEach(function (nom) {
        if (on[nom] === undefined && k === _fnorm_(CONTACTES_CAP[nom])) on[nom] = j;
      });
    });
    ['nom', 'cognom1', 'nom1', 'correu1'].forEach(function (k) {
      if (on[k] === undefined) {
        throw new Error('A la pestanya "' + sh.getName() + '" del full de contactes hi falta la columna "' +
                        CONTACTES_CAP[k] + '".');
      }
    });

    var grup = null;
    for (var r = capFila + 1; r < d.length; r++) {
      var f = d[r];
      var possible = _contacteGrup_(f[0]);
      if (possible) {
        if (perGrup[possible]) { grup = null; repetits.push(possible + ' (a "' + sh.getName() + '")'); }
        else { grup = possible; perGrup[grup] = []; }
        continue;
      }
      if (!grup) continue;
      var nom = String(f[on.nom] || '').trim();
      var cog = _contacteQui_(f[on.cognom1], on.cognom2 !== undefined ? f[on.cognom2] : '');
      if (!nom && !cog) continue;
      perGrup[grup].push({
        nom: nom, cognoms: cog,
        tutor1: _contacteQui_(f[on.nom1], on.cognoms1 !== undefined ? f[on.cognoms1] : ''),
        correu1: String(f[on.correu1] || '').trim(),
        tutor2: on.nom2 === undefined ? '' : _contacteQui_(f[on.nom2], on.cognoms2 !== undefined ? f[on.cognoms2] : ''),
        correu2: on.correu2 === undefined ? '' : String(f[on.correu2] || '').trim(),
        telefons: _contacteTelefons_(tels.map(function (j) { return f[j]; })),
      });
      files++;
    }
  });

  if (!pestanyes) throw new Error('No trobo la capçalera del full de contactes a cap pestanya (hi busco "Nom 1").');
  return { perGrup: perGrup, files: files, pestanyes: pestanyes, repetits: repetits, resum: resum };
}

/* De qui és aquesta fila de contactes, dins d'un grup.
   Aparella pels MOTS del nom sencer, sense accents ni majúscules: tots els
   mots del nom més curt han de ser a l'altre, i compten com a iguals els que
   només es diferencien en una lletra.

   Amb les 432 files de debò del curs 2026-27 això n'aparella 431 d'un a un,
   cap ambigua. Els set que el full de la secretaria escriu diferent hi
   entren sols: "Alasane / Alassane Camara", "Hajar El Asraoui Hakimi / Hajar El
   Asraoui", "Abril Yaneth / Yaneth Abril Tapullima Chuquin"… El que queda és la
   Carina Cortes Galvez de 4t A, que ja no és al grup. */
function _contacteEncaixa_(a, b) {
  var A = _motsUtils_(a), B = _motsUtils_(b);
  if (!A.length || !B.length) return false;
  var curt = A.length <= B.length ? A : B, llarg = A.length <= B.length ? B : A;
  return curt.every(function (m) {
    return llarg.some(function (t) {
      return m === t || (m.length >= 4 && _distancia1_(m, t));
    });
  });
}

/* ============================================================
   PORTAR-HO AL FULL DE GRUPS
   ------------------------------------------------------------
   Amb prova=true no escriu res: només diu què faria.
   ============================================================ */
function contactesAplica(ss, prova, nomesGrup) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var doc;
  try { doc = _contactesTots_(ss); }
  catch (e) { return { ok: false, error: 'No s\'ha pogut llegir el full de contactes: ' + e.message }; }
  if (!Object.keys(doc.perGrup).length) {
    return { ok: false, error: 'No he sabut trobar cap grup al full de contactes: no toco res.' };
  }

  var lock = LockService.getScriptLock(), tinc = false;
  try { lock.waitLock(60000); tinc = true; }
  catch (e) { return { ok: false, error: 'Hi ha una altra feina en marxa.' }; }

  try {
    var total = { alumnes: 0, camps: 0, iguals: 0 }, perGrup = [], senseParella = [], sensContactes = [], saltats = [];

    Object.keys(doc.perGrup).forEach(function (g) {
      if (nomesGrup && g !== nomesGrup) return;
      var sh = gss.getSheetByName(g);
      if (!sh) return;
      var lr = sh.getLastRow();
      if (lr < 2) return;
      var cols = _colsDe_(sh);
      if (!cols.telefons) {
        perGrup.push({ grup: g, error: 'falta la columna Telèfons: executa afegeixColumnesDEBO()' });
        return;
      }
      var d = sh.getRange(2, 1, lr - 1, cols._ample).getValues();
      var alumnes = [];
      d.forEach(function (f, i) {
        var nom = String(f[0] || '').trim(), cog = String(f[1] || '').trim();
        if (!nom && !cog) return;
        alumnes.push({ i: i, nom: nom, cognoms: cog, sencer: nom + ' ' + cog });
      });

      /* Cada fila de contactes, a un alumne i només un. Si n'encaixen dos
         —no ha passat mai amb les dades de debò, però podria— no se
         n'escull cap: val més que hi falti a que vagi al nen equivocat. */
      var seu = {};
      doc.perGrup[g].forEach(function (c) {
        var toca = alumnes.filter(function (a) {
          return _contacteEncaixa_(c.nom + ' ' + c.cognoms, a.sencer);
        });
        if (toca.length !== 1) { senseParella.push({ grup: g, qui: c.nom + ' ' + c.cognoms,
                                                     motiu: toca.length ? 'n\'encaixen ' + toca.length : 'no és al grup' }); return; }
        seu[toca[0].i] = c;
      });

      var c = { grup: g, alumnes: 0, camps: 0, iguals: 0 };
      var toca = {};
      [['tutor1', cols.tutor1], ['correu1', cols.correu1], ['tutor2', cols.tutor2],
       ['correu2', cols.correu2], ['telefons', cols.telefons]].forEach(function (par) {
        toca[par[1]] = {};
      });

      /* ⚠ AIXÒ PODIA BUIDAR ELS CONTACTES DE TOTA UNA CLASSE.

         Trobat al QA de l'11/9/2026. Aquest full és un mirall del document
         de secretaria, i el mirall no tenia terra: l'únic guard era global
         («si no trobo CAP grup, no toco res»). Per grup no n'hi havia cap.
         N'hi havia prou que un bloc del document es quedés sense files
         llegibles —o que el nom d'un grup hi sortís dues vegades, que la
         línia de dalt descarta— perquè `seu` quedés buit i els cinc camps
         de TOTS els alumnes d'aquell grup s'omplissin de res. Sense error,
         sense avís, i cada quart d'hora tot sol.

         Dos talls, i el segon és el que de debò ho tanca:
           1) si el document no diu res d'aquest grup, no s'hi toca;
           2) un alumne que NO surt al document no es toca mai. Que no hi
              sigui vol dir «no en sé res», no «esborra-li el telèfon».
         Quan l'alumne SÍ que hi surt i el camp hi és buit, sí que es buida:
         allò és secretaria dient que aquell contacte ja no hi és. */
      if (!(doc.perGrup[g] || []).length) {
        saltats.push({ grup: g, motiu: 'el document de contactes no en diu res' });
        return;
      }
      if (alumnes.length && !Object.keys(seu).length) {
        saltats.push({ grup: g, motiu: 'cap fila del document no encaixa amb cap alumne del grup' });
        return;
      }

      alumnes.forEach(function (a) {
        var meu = seu[a.i] || {};
        var elTincAlDoc = !!seu[a.i];
        if (!elTincAlDoc) sensContactes.push(g + ' · ' + a.sencer);
        var canviat = false;
        [['tutor1', cols.tutor1], ['correu1', cols.correu1], ['tutor2', cols.tutor2],
         ['correu2', cols.correu2], ['telefons', cols.telefons]].forEach(function (par) {
          var nou = meu[par[0]] || '';
          var vell = String(d[a.i][par[1] - 1] == null ? '' : d[a.i][par[1] - 1]).trim();
          if (vell === nou) { if (nou) c.iguals++; return; }
          // Res a dir d'aquest alumne i el full ja hi té una cosa: es queda.
          if (!elTincAlDoc && !nou && vell) return;
          toca[par[1]][a.i + 2] = nou;
          c.camps++; canviat = true;
        });
        if (canviat) c.alumnes++;
      });

      if (!prova) {
        Object.keys(toca).forEach(function (col) {
          var files = Object.keys(toca[col]);
          if (!files.length) return;
          files.forEach(function (fila) {
            sh.getRange(Number(fila), Number(col)).setValue(toca[col][fila]);
          });
        });
      }
      total.alumnes += c.alumnes; total.camps += c.camps; total.iguals += c.iguals;
      perGrup.push(c);
    });

    if (!prova) SpreadsheetApp.flush();
    return { ok: true, prova: !!prova, total: total, perGrup: perGrup,
             senseParella: senseParella, sensContactes: sensContactes, saltats: saltats };
  } finally { if (tinc) lock.releaseLock(); }
}

/* L'empremta del full de contactes. Com la de les fitxes, hi entra la
   versió del codi: si no, un arranjament de la lectura no arribaria mai a
   les fitxes mentre la secretaria no toqués el full. */
function _contactesEmpremta_(doc) {
  var trossos = ['@codi=' + BACKEND_VERSIO];
  Object.keys(doc.perGrup).sort().forEach(function (g) {
    trossos.push('#' + g);
    doc.perGrup[g].forEach(function (c) {
      trossos.push([c.nom, c.cognoms, c.tutor1, c.correu1, c.tutor2, c.correu2, c.telefons].join('|'));
    });
  });
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, trossos.join('\n'), Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
}

/* ============================================================
   ES MIRA SOL, CADA QUART D'HORA
   ------------------------------------------------------------
   Va amb la sincronització que ja hi ha (`grupsSincronitzaAuto`), com les
   llistes i les fitxes. Per això no cal cap disparador nou i cap mestra no
   ha de tocar res del seu projecte de l'Apps Script.

   Cada passada només LLEGEIX el full de la secretaria i compara l'empremta
   amb la d'abans; només escriu quan hi ha hagut un canvi de debò.
   ============================================================ */
function contactesAplicaSiCal(ss) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var doc;
  try { doc = _contactesTots_(ss); }
  catch (e) { return { ok: false, error: 'No s\'ha pogut llegir el full de contactes: ' + e.message }; }
  if (!Object.keys(doc.perGrup).length) {
    return { ok: false, error: 'No he sabut trobar cap grup al full de contactes: no toco res.' };
  }
  var ara = _contactesEmpremta_(doc), abans = null;
  try { abans = sheetGetJSON(gss, '_AppData', 'contactes_empremta') || null; } catch (e) {}
  try {
    sheetSetJSON(gss, '_AppData', 'contactes_mirat',
                 Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm'));
  } catch (e) {}
  if (abans === ara) return { ok: true, calia: false, empremta: ara };

  /* Abans d'escriure res, que les columnes hi siguin. La primera vegada, al
     full encara hi diu «Nom mare» i no hi ha cap columna de telèfons: sense
     això, la sincronització es queixaria cada quart d'hora d'una cosa que
     s'arregla sola. És repetible sense por i no fa res quan ja està bé. */
  try { grupsAfegeixColumnes(ss); } catch (e) {}

  var r = contactesAplica(ss, false);
  if (r && r.ok) { try { sheetSetJSON(gss, '_AppData', 'contactes_empremta', ara); } catch (e) {} }
  if (r) { r.calia = true; r.empremta = ara; }
  return r;
}

/* ============================================================
   SALUT, AL·LÈRGIES I DIETES: EL FULL DE DIRECCIÓ
   ------------------------------------------------------------
   En Pol, 16/9/2026: «direcció ha elaborat un document d'intoleràncies i
   al·lèrgies on hi ha registrats tots els nens que tenen alguna cosa...
   necessito que tot el tema d'intoleràncies i al·lèrgies, l'app ho miri
   directament d'aquest full i no del full anomenat aspectes generals».

   I en veure que el full no porta només al·lèrgies —hi ha l'espina bífida,
   convulsions, diabetis, asma, dietes—: «doncs tot a l'apartat mèdic i ja
   no cal mirar res de salut del full d'aspectes generals».

   O sigui:
     · El camp MÈDIC de la fitxa (columna «Observació important» del full
       de grups) surt NOMÉS d'aquest full. Aspectes generals ja no hi escriu
       res: la seva casella «Intoleràncies» s'ignora a posta
       (veure _fitxaRetolAPosta_).
     · Una sola font: no hi pot haver cap duplicat entre dos apartats.
     · És un MIRALL, i aquí sí que BUIDA. El full de direcció és la llista
       sencera dels nens que tenen alguna cosa: un nen que no hi surt vol
       dir «no en té cap». És el contrari dels contactes, on no sortir al
       full de secretaria vol dir «no en sé res».
     · També les dietes («No porc», «Vegetarià»): en Pol va dir que sí,
       que importen al menjador i a les sortides.

   Com és el full (setembre 2026): una pestanya per curs, amb la capçalera
   «Alumne/a | Classe | Pare/mare | Telèfon | Observacions | REVISAT |
   Data». A la pestanya de 4t la primera es diu «Columna 1». La classe porta
   la tutora al darrere: «1r C- Marta Sellarès», «4rt A- Gemma Monclús».
   Els noms, uns «Nom Cognoms» i uns altres «Cognoms, Nom». I a la de 1r,
   «NO PORC» està escrit a la columna Data: en Pol va decidir llegir-ho
   igualment.

   ⚠ Tres talls perquè un full trencat no esborri al·lèrgies de debò:
     1) si del full no en surt NI UN nen, no es toca res enlloc;
     2) si falta la pestanya d'un curs, els grups d'aquell curs no es toquen;
     3) si el full parla d'un grup però no n'encaixa cap nom, aquell grup
        no es toca (el que falla són els noms, no els nens).
   I abans d'escriure a sobre d'un camp que no era buit, es desa una còpia.

   ⚠ NO VA SOL FINS QUE EN POL L'HA APLICAT UN COP A MÀ. La primera passada
   reescriu el camp mèdic de tota l'escola i és de dades de salut de nens:
   s'ha de mirar abans (provaSalut) i aplicar-la ell (aplicaSalutDEBO).
   Mentrestant, el camp es queda com estava.
   ============================================================ */

function _resolSalutId(ss) {
  var propi = sheetGetJSON(ss, '_AppData', 'salut_sheet_id');
  if (propi && propi.toString().trim()) return propi.toString().trim();
  return SALUT_ID_ESCOLA || '';
}

/* «1r C- Marta Sellarès» → «1r C» · «4rt A- Gemma Monclús» → «4t A».
   Torna null si no hi ha cap grup que s'entengui. */
var SALUT_CURSOS = { '1': '1r', '2': '2n', '3': '3r', '4': '4t', '5': '5è', '6': '6è' };
function _salutGrup_(txt) {
  var m = String(txt == null ? '' : txt)
    .match(/^\s*([1-6])\s*[a-zàèéíòóú]{0,2}\.?\s*[-.]?\s*([ABC])(?![a-zàèéíòóú])/i);
  if (!m) return null;
  return SALUT_CURSOS[m[1]] + ' ' + m[2].toUpperCase();
}

/* Dos noms s'assemblen si comparteixen algun mot de debò (tres lletres o
   més), comptant com a iguals els que només es diferencien en una lletra.
   Tolerant a posta: s'equivoca cap al costat de protegir. Un cognom comú
   compartit fa que el grup no es buidi, que és molt millor que al revés. */
function _salutSemblen_(a, b) {
  var A = _motsUtils_(a), B = _motsUtils_(b);
  return A.some(function (m) {
    return m.length >= 3 && B.some(function (t) {
      return m === t || (m.length >= 4 && t.length >= 4 && _distancia1_(m, t));
    });
  });
}

/* «El Chaabane , Nabil» → «Nabil El Chaabane». Els que ja van «Nom Cognoms»
   es deixen com estan. L'aparellament no mira l'ordre, però l'informe sí
   que el llegeix una persona. */
function _salutNom_(v) {
  var t = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  if (!t) return '';
  var p = t.split(',');
  if (p.length === 2 && p[0].trim() && p[1].trim()) t = p[1].trim() + ' ' + p[0].trim();
  return t;
}

/* La columna Data. Si hi ha una data («2025», «feb 2025», «Novembre»,
   «Gener 2026»), no és cap informació del nen i es deixa estar. Si hi ha
   text que no és una data —«NO PORC» a la pestanya de 1r—, sí que ho és.

   ⚠ Els mesos es comparen SENCERS, no pel començament: «Marisc» o «Setmana»
   començarien com un mes i es perdrien. */
var SALUT_MOTS_DATA = {
  gener: 1, gen: 1, febrer: 1, feb: 1, febr: 1, marc: 1, mar: 1, abril: 1, abr: 1,
  maig: 1, juny: 1, jun: 1, juliol: 1, jul: 1, agost: 1, ago: 1, setembre: 1,
  set: 1, sep: 1, octubre: 1, oct: 1, novembre: 1, nov: 1, desembre: 1, des: 1,
  de: 1, del: 1, d: 1,
};
function _salutEsData_(v) {
  if (v == null || v === '') return true;
  if (Object.prototype.toString.call(v) === '[object Date]') return true;
  var t = _fnorm_(v).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return true;
  if (/\d/.test(t)) return true;
  return t.split(' ').every(function (m) { return SALUT_MOTS_DATA[m] === 1; });
}

/* Llegeix el full sencer: totes les pestanyes que tinguin «Classe» i
   «Observacions» a la capçalera.
   Torna { perGrup: {'1r A': [{qui, text}]}, files, pestanyes, cursos, senseGrup }. */
function _salutTots_(ss) {
  var id = _resolSalutId(ss);
  if (!id) throw new Error('Falta l\'ID del full de salut de direcció.');
  var perGrup = {}, files = 0, pestanyes = [], cursos = {}, senseGrup = [];

  SpreadsheetApp.openById(id).getSheets().forEach(function (sh) {
    if (_pestanyaCopia_(sh.getName())) return;   // veure _pestanyaCopia_
    var lr = sh.getLastRow(), lc = sh.getLastColumn();
    /* Una pestanya amb la capçalera i cap nen es llegeix igual: així, si
       direcció la buida, el missatge diu «no hi ha cap alumne» i no pas
       «no trobo la capçalera», que faria buscar el problema on no és. */
    if (lr < 1 || lc < 2) return;
    var d = sh.getRange(1, 1, lr, lc).getValues();

    var capFila = -1, on = {};
    for (var i = 0; i < Math.min(d.length, 10); i++) {
      var ks = d[i].map(function (c) { return _fnorm_(c); });
      var teClasse = ks.indexOf('classe') >= 0;
      var teObs = ks.some(function (k) { return k.indexOf('observacions') === 0; });
      if (!teClasse || !teObs) continue;
      capFila = i;
      ks.forEach(function (k, j) {
        if (k === 'classe' && on.classe === undefined) on.classe = j;
        else if (k.indexOf('observacions') === 0 && on.obs === undefined) on.obs = j;
        else if (k === 'data' && on.data === undefined) on.data = j;
        else if (k.indexOf('alumne') === 0 && on.nom === undefined) on.nom = j;
      });
      break;
    }
    if (capFila < 0) return;          // una pestanya que no és d'això
    /* El nom és la primera columna encara que la capçalera no ho digui: a la
       pestanya de 4t es diu «Columna 1». */
    if (on.nom === undefined) on.nom = 0;
    pestanyes.push(sh.getName());

    for (var r = capFila + 1; r < d.length; r++) {
      var f = d[r];
      var qui = _salutNom_(f[on.nom]);
      if (!qui) continue;
      var parts = [];
      var o = String(f[on.obs] == null ? '' : f[on.obs]).replace(/\s+/g, ' ').trim();
      if (o) parts.push(o);
      if (on.data !== undefined && !_salutEsData_(f[on.data])) {
        parts.push(String(f[on.data]).replace(/\s+/g, ' ').trim());
      }
      var text = parts.join(' · ');
      var grup = _salutGrup_(f[on.classe]);
      if (!grup) {
        if (text) senseGrup.push({ qui: qui, classe: String(f[on.classe] == null ? '' : f[on.classe]).trim(), text: text });
        continue;
      }
      cursos[grup.split(' ')[0]] = true;
      if (!text) continue;
      if (!perGrup[grup]) perGrup[grup] = [];
      perGrup[grup].push({ qui: qui, text: text });
      files++;
    }
  });

  if (!pestanyes.length) {
    throw new Error('No trobo la capçalera del full de salut a cap pestanya (hi busco «Classe» i «Observacions»).');
  }
  return { perGrup: perGrup, files: files, pestanyes: pestanyes, cursos: cursos, senseGrup: senseGrup };
}

/* ============================================================
   PORTAR-HO AL FULL DE GRUPS
   ------------------------------------------------------------
   Amb prova=true no escriu res: només diu què faria.
   ============================================================ */
function salutAplica(ss, prova, nomesGrup) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var doc;
  try { doc = _salutTots_(ss); }
  catch (e) { return { ok: false, error: 'No s\'ha pogut llegir el full de salut de direcció: ' + e.message }; }
  /* Tall 1: si no en surt NI UN nen, alguna cosa no va (una pestanya buidada,
     el full canviat de lloc). Buidar el camp mèdic de tota l'escola seria el
     pitjor que podria passar. */
  if (!doc.files) {
    return { ok: false, error: 'Al full de salut de direcció no hi he trobat cap alumne: no toco res.' };
  }

  var lock = LockService.getScriptLock(), tinc = false;
  try { lock.waitLock(60000); tinc = true; }
  catch (e) { return { ok: false, error: 'Hi ha una altra feina en marxa.' }; }

  try {
    var total = { alumnes: 0, iguals: 0, buidats: 0, omplerts: 0, protegits: 0 };
    var perGrup = [], senseParella = [], saltats = [], canvis = [], repetits = [];

    GRUPS_PRIMARIA.forEach(function (g) {
      if (nomesGrup && g !== nomesGrup) return;
      var sh = gss.getSheetByName(g);
      if (!sh) return;
      var lr = sh.getLastRow();
      if (lr < 2) return;

      /* Tall 2: sense la pestanya del curs no se sap res d'aquells nens. */
      var curs = g.split(' ')[0];
      if (!doc.cursos[curs]) {
        saltats.push({ grup: g, motiu: 'al full de salut no hi ha cap pestanya amb els de ' + curs });
        return;
      }

      var cols = _colsDe_(sh);
      var colObs = cols.obs || 8;
      var ample = Math.max(cols._ample || 0, colObs, cols.uid || 0);
      var d = sh.getRange(2, 1, lr - 1, ample).getValues();
      var alumnes = [];
      d.forEach(function (f, i) {
        var nom = String(f[0] || '').trim(), cog = String(f[1] || '').trim();
        if (!nom && !cog) return;
        alumnes.push({ i: i, sencer: (nom + ' ' + cog).trim(),
                       uid: cols.uid ? String(f[cols.uid - 1] || '').trim() : '' });
      });

      /* Cada fila del full de direcció, a un alumne i només un. Si n'encaixen
         dos, no se n'escull cap: una al·lèrgia al nen equivocat és pitjor
         que no tenir-la. */
      var files = doc.perGrup[g] || [];
      var seu = {}, senseParellaAqui = 0;
      files.forEach(function (x) {
        var toca = alumnes.filter(function (a) { return _contacteEncaixa_(x.qui, a.sencer); });
        if (toca.length !== 1) {
          /* Per al TALL 4 (més avall): una fila sense parella només protegeix
             el grup si pot ser d'algun nen d'AQUEST grup. N'encaixen dos → sí.
             No n'encaixa cap però comparteix algun mot amb un alumne («Mikel
             Fajarnés Calvet» / «Mikel Alexis Fajarnés Vilella», «Adeola
             Olumide Adebayo» / «Olumide Adeola Lawal») → sí: és un nom mal
             escrit d'un nen que hi és. No s'assembla a NINGÚ → no: és d'un nen
             que ja no hi és. En Pol, 16/9/2026: «Seyf ja no hi és». Sense
             això, la seva fila deixava 2n C congelat per sempre. */
          var potSerDaqui = toca.length > 1 || alumnes.some(function (a) { return _salutSemblen_(x.qui, a.sencer); });
          if (potSerDaqui) senseParellaAqui++;
          senseParella.push({ grup: g, qui: x.qui, text: x.text,
                              motiu: toca.length ? 'n\'encaixen ' + toca.length
                                   : (potSerDaqui ? 'no el trobo al grup (el nom s\'assembla a algun alumne: potser està mal escrit)'
                                                  : 'no s\'assembla a cap alumne del grup: segurament ja no hi és') });
          return;
        }
        var k = toca[0].i;
        /* ⚠ «Fructosa estricte · Fructosa estricte · Fructosa estricte · …»
           (en Pol, 27/9/2026, a la primera fitxa que va obrir).

           Aquí s'anaven enganxant TOTES les files del full de direcció que
           encaixaven amb aquell nen, sense mirar si el text ja hi era. Si al
           full hi ha la mateixa línia repetida —i n'hi havia una vintena—,
           el camp mèdic de la fitxa quedava il·legible. I el que fa mal de
           debò no és que sigui lleig: una mestra que hi busca una al·lèrgia
           entre vint repeticions acaba no llegint-lo.

           Ara cada text hi entra UN COP. Es compara sense accents ni
           majúscules, perquè «No carn» i «no carn» són el mateix. */
        if (!seu[k]) seu[k] = { parts: [], vistos: {}, repetits: 0 };
        var _clau = _fnorm_(x.text);
        if (_clau && seu[k].vistos[_clau]) { seu[k].repetits++; }
        else if (_clau) { seu[k].vistos[_clau] = true; seu[k].parts.push(x.text); }
      });
      /* De l'acumulador al text que s'escriurà. */
      Object.keys(seu).forEach(function (k) {
        var v = seu[k];
        if (v && v.parts) {
          if (v.repetits) repetits.push({ grup: g, fila: Number(k) + 2, quantes: v.repetits + 1, text: v.parts[0] });
          seu[k] = v.parts.join(' · ');
        }
      });

      /* Tall 3: el full parla d'aquest grup però no n'encaixa cap nom. */
      if (files.length && !Object.keys(seu).length) {
        saltats.push({ grup: g, motiu: 'cap nom del full de salut no encaixa amb cap alumne del grup' });
        return;
      }

      var c = { grup: g, alumnes: 0, iguals: 0 };
      var toca = {}, vell = {};
      alumnes.forEach(function (a) {
        var nou = seu[a.i] || '';
        var abans = String(d[a.i][colObs - 1] == null ? '' : d[a.i][colObs - 1]).trim();
        /* ⚠ TALL 4: si en aquest grup hi ha alguna fila del full de direcció
           que no s'ha sabut de qui és, NO es buida ningú del grup.

           Trobat en fer la passada en sec amb les dades de debò (16/9/2026):
           la Adeola de 3r B surt al full de direcció com «Adeola Olumide
           Adebayo» i al de grups com «Olumide Adeola Lawal». No encaixa, i
           fa bé de no endevinar-ho. Però sense aquest tall passava el pitjor:
           la seva al·lèrgia PLV del full de direcció no arribava, i la que
           tenia d'abans s'esborrava pel mirall. La nena quedava sense cap
           al·lèrgia a l'app.

           Aquella fila perduda pot ser de qualsevol nen del grup que ja tingui
           alguna cosa. Mentre no se sàpiga de qui és, no se li treu res a
           ningú; els que sí que encaixen s'omplen igualment. Quan es corregeixi
           el nom al full de direcció, la passada següent ja ho deixa bé. */
        if (!nou && abans && senseParellaAqui) { total.protegits++; return; }
        if (abans === nou) { if (nou) c.iguals++; return; }
        toca[a.i + 2] = nou;
        if (abans) vell[a.uid || a.sencer] = abans;
        c.alumnes++;
        if (nou) total.omplerts++; else total.buidats++;
        if (canvis.length < 400) canvis.push({ grup: g, alumne: a.sencer, abans: abans, ara: nou });
      });

      if (!prova && Object.keys(toca).length) {
        if (Object.keys(vell).length) {
          /* ⚠ AMB L'HORA. `_copiaSeguretat_` fa una clau per dia i grup: si el
             mateix dia s'escrivia dues vegades al mateix grup, la segona
             còpia trepitjava la primera. El 16/9/2026, la de l'activació era
             l'ÚNICA constància de set informacions de salut que el full de
             direcció no porta (les convulsions del Moussa, els desmais del
             Roc…): n'hi hauria hagut prou que direcció toqués el 4t B aquell
             mateix vespre perquè es perdessin. Amb l'hora al darrere cada
             còpia és una fila pròpia i no se'n trepitja cap. */
          try {
            _copiaSeguretat_(gss, 'salut_' + g + '_' +
                             Utilities.formatDate(new Date(), _gTz_(), 'HHmmss'), JSON.stringify(vell));
          }
          catch (e) {
            c.error = 'no he pogut desar la còpia de seguretat, o sigui que no toco res: ' + e.message;
            perGrup.push(c);
            return;
          }
        }
        Object.keys(toca).forEach(function (fila) {
          sh.getRange(Number(fila), colObs).setValue(toca[fila]);
        });
      }
      total.alumnes += c.alumnes; total.iguals += c.iguals;
      perGrup.push(c);
    });

    if (!prova) SpreadsheetApp.flush();
    /* Els repetits es diuen al resultat perquè `provaSalut` els ensenyi: si
       al full de direcció hi ha vint files iguals d'un nen, això s'ha
       d'arreglar allà, no amagar-ho aquí. */
    return { ok: true, prova: !!prova, total: total, perGrup: perGrup, canvis: canvis,
             senseParella: senseParella, senseGrup: doc.senseGrup, saltats: saltats,
             repetits: repetits, files: doc.files, pestanyes: doc.pestanyes };
  } finally { if (tinc) { try { lock.releaseLock(); } catch (e) {} } }
}

/* L'empremta. Hi entren el full de direcció, la versió del codi i les
   LLISTES de l'escola: si un nen canvia de grup o n'arriba un de nou, el que
   diu el full de salut s'ha de tornar a repartir encara que direcció no
   l'hagi tocat. */
function _salutEmpremta_(doc, gss) {
  var trossos = ['@codi=' + BACKEND_VERSIO];
  try { trossos.push('@llistes=' + (sheetGetJSON(gss, '_AppData', 'grups_empremta') || '')); } catch (e) {}
  Object.keys(doc.cursos).sort().forEach(function (c) { trossos.push('%' + c); });
  Object.keys(doc.perGrup).sort().forEach(function (g) {
    trossos.push('#' + g);
    doc.perGrup[g].forEach(function (x) { trossos.push(x.qui + '|' + x.text); });
  });
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, trossos.join('\n'), Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
}

/* El que va passar l'última vegada, perquè el comAnem() ho pugui dir sense
   haver de tornar-ho a calcular. Sobretot els nens que no s'han sabut
   aparellar: la seva al·lèrgia NO surt a l'app, i això s'ha de veure. */
function _salutDesaResum_(gss, r) {
  try {
    sheetSetJSON(gss, '_AppData', 'salut_aplicat', JSON.stringify({
      quan: Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm'),
      total: r.total,
      senseParella: (r.senseParella || []).slice(0, 60).map(function (x) {
        return { grup: x.grup, qui: x.qui, motiu: x.motiu };
      }),
      senseGrup: (r.senseGrup || []).length,
      saltats: (r.saltats || []).map(function (x) { return x.grup + ': ' + x.motiu; }),
    }));
  } catch (e) {}
}

/* ============================================================
   ES MIRA SOL, CADA QUART D'HORA (un cop en Pol l'ha aplicat)
   ============================================================ */
function salutAplicaSiCal(ss) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  /* Abans de llegir res: si encara no s'ha aplicat mai a mà, no es fa
     res i tampoc no es llegeix el full (cap cost cada quart d'hora). */
  var activa = '';
  try { activa = String(sheetGetJSON(gss, '_AppData', 'salut_activa') || ''); } catch (e) {}
  if (activa !== 'si') return { ok: true, calia: false, inactiu: true };

  var doc;
  try { doc = _salutTots_(ss); }
  catch (e) { return { ok: false, error: 'No s\'ha pogut llegir el full de salut de direcció: ' + e.message }; }
  if (!doc.files) {
    return { ok: false, error: 'Al full de salut de direcció no hi he trobat cap alumne: no toco res.' };
  }
  var ara = _salutEmpremta_(doc, gss), abans = null;
  try { abans = sheetGetJSON(gss, '_AppData', 'salut_empremta') || null; } catch (e) {}
  try {
    sheetSetJSON(gss, '_AppData', 'salut_mirat',
                 Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm'));
  } catch (e) {}
  if (abans === ara) return { ok: true, calia: false, empremta: ara };

  var r = salutAplica(ss, false);
  if (r && r.ok) {
    try { sheetSetJSON(gss, '_AppData', 'salut_empremta', ara); } catch (e) {}
    _salutDesaResum_(gss, r);
  }
  if (r) { r.calia = true; r.empremta = ara; }
  return r;
}

/* ============================================================
   LES DUES EINES D'EN POL (caselles eina1 i eina2 del pont)
   ============================================================ */
function provaSalut() { return _salutTxt_(true); }
function aplicaSalutDEBO() {
  _nomesJo_('Aplicar el full de salut'); return _salutTxt_(false); }

function _salutTxt_(prova) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var r = salutAplica(ss, prova);
  if (!r.ok) { Logger.log('ERROR: ' + r.error); return 'ERROR: ' + r.error; }

  /* Aplicat a mà i ha anat bé: a partir d'ara ja va sol. */
  if (!prova) {
    var gss = getGrupsSpreadsheet(ss);
    if (gss) {
      try {
        sheetSetJSON(gss, '_AppData', 'salut_activa', 'si');
        sheetSetJSON(gss, '_AppData', 'salut_empremta', _salutEmpremta_(_salutTots_(ss), gss));
        sheetSetJSON(gss, '_AppData', 'salut_mirat',
                     Utilities.formatDate(new Date(), _gTz_(), 'yyyy-MM-dd HH:mm'));
      } catch (e) {}
      _salutDesaResum_(gss, r);
    }
  }

  var l = [];
  l.push(prova ? 'AIXÒ ÉS EL QUE FARIA (no he tocat res)' : 'FET — a partir d\'ara es manté sol cada quart d\'hora');
  l.push('======================================');
  l.push('Pestanyes llegides del full de direcció: ' + r.pestanyes.join(', '));
  l.push('Nens amb alguna cosa al full de direcció: ' + r.files);
  l.push('');
  l.push('Alumnes amb el camp mèdic a canviar ...... ' + r.total.alumnes);
  l.push('   · que passen a tenir el que diu direcció: ' + r.total.omplerts);
  l.push('   · que es queden SENSE res (no surten al full de direcció): ' + r.total.buidats);
  l.push('Alumnes que ja estaven bé ................ ' + r.total.iguals);
  if (r.total.protegits) {
    l.push('Alumnes que NO es buiden perquè al seu grup hi ha noms sense aparellar: ' + r.total.protegits);
    l.push('   (es queden amb el que tenien fins que es corregeixi el nom al full de direcció)');
  }

  if (r.canvis.length) {
    l.push('');
    l.push('ALUMNE PER ALUMNE:');
    r.canvis.forEach(function (x) {
      l.push('  ' + x.grup + ' · ' + x.alumne);
      if (x.abans) l.push('      abans: ' + x.abans);
      l.push('      ara:   ' + (x.ara || '(res)'));
    });
  }
  /* Aquestes llistes surten SEMPRE que hi hagi res: són nens amb una
     al·lèrgia al full de direcció que NO surt a l'app. */
  if (r.senseParella.length) {
    l.push('');
    l.push('⚠ DEL FULL DE DIRECCIÓ, NO SÉ DE QUIN ALUMNE SÓN (' + r.senseParella.length + '):');
    r.senseParella.forEach(function (x) {
      l.push('  ' + x.grup + ' · ' + x.qui + ' — ' + x.motiu);
      l.push('      diu: ' + x.text);
    });
    l.push('  → NO surten a l\'app. Mira si el nom és ben escrit al full de direcció');
    l.push('    o si el nen és en un altre grup.');
  }
  if (r.senseGrup.length) {
    l.push('');
    l.push('⚠ FILES AMB UNA CLASSE QUE NO ENTENC (' + r.senseGrup.length + '):');
    r.senseGrup.forEach(function (x) { l.push('  «' + x.classe + '» · ' + x.qui + ' — ' + x.text); });
  }
  if (r.saltats.length) {
    l.push('');
    l.push('GRUPS QUE NO S\'HAN TOCAT (' + r.saltats.length + '):');
    r.saltats.forEach(function (x) { l.push('  ' + x.grup + ' — ' + x.motiu); });
  }
  var txt = l.join('\n');
  Logger.log(txt);
  return txt;
}

/* ============================================================
   TREURE EL QUE EL DOCUMENT NO DIU
   ------------------------------------------------------------
   La sincronització normal ja treu el que ha deixat de dir-se,
   però només d'allò que sap que hi va escriure ella. El que hi
   va escriure una versió anterior amb un error —a la Hind li
   vaig posar "Suport biblioteca" quan el document deia que la
   seva família ho havia rebutjat— no en queda constància, i
   s'hi quedaria per sempre.

   Això ho repassa tot: cada camp que l'app ompla, on ara hi ha
   alguna cosa i el document no en diu res.

   ⚠ Amb prova=true NO toca res: només diu què trauria. S'ha de
   mirar SEMPRE abans, perquè aquí dins hi pot haver text escrit
   a mà per una mestra, i això no s'ha de tocar.
   ============================================================ */
function fitxesNeteja(ss, prova) {
  var gss = getGrupsSpreadsheet(ss);
  if (!gss) return { ok: false, error: 'No s\'ha pogut obrir el full de grups compartit' };
  var doc;
  try { doc = _fitxesTotes_(); }
  catch (e) { return { ok: false, error: 'No s\'ha pogut obrir el document de fitxes: ' + e.message }; }
  if (!Object.keys(doc.perGrup).length) {
    return { ok: false, error: 'No he sabut aparellar cap fitxa amb cap grup: no toco res.' };
  }

  var lock = LockService.getScriptLock(), tinc = false;
  try { lock.waitLock(120000); tinc = true; }
  catch (e) { return { ok: false, error: 'Hi ha una altra feina en marxa.' }; }

  try {
    var total = 0, sobren = [], perCamp = {}, copies = 0;
    var deixats = 0, deixo = [];
    Object.keys(doc.perGrup).forEach(function (g) {
      var sh = gss.getSheetByName(g);
      if (!sh) return;
      var lr = sh.getLastRow();
      if (lr < 2) return;
      var alumnes = _fitxaAlumnes_(gss, g);
      if (!alumnes.length) return;
      var prep = _quiPrepara_(alumnes);
      var diu = _fitxaPerAlumne_(doc.perGrup[g], prep, _aliesLlegeix_(gss, g));

      var cols = _colsDe_(sh);
      var d = sh.getRange(2, 1, lr - 1, cols._ample).getValues();
      var treure = [];
      /* El que hi vam escriure nosaltres, per codi d'alumne. Es el que
         separa "aixo ho hem posat nosaltres" de "aixo ja hi era". */
      var escritesAbans = {};
      try {
        var rawN = sheetGetJSON(gss, '_AppData', 'fitxes_camps_' + g);
        if (rawN) escritesAbans = JSON.parse(rawN) || {};
      } catch (e) {}
      d.forEach(function (fila, i) {
        var uid = String(fila[cols.uid - 1] || '').trim();
        if (!uid) return;
        FITXA_CAMPS.forEach(function (camp) {
          var col = cols[FITXA_COL_NOM[camp]];
          if (!col) return;
          var ara = String(fila[col - 1] == null ? '' : fila[col - 1]).trim();
          if (!ara) return;
          if (diu[uid] && diu[uid][camp]) return;      // el document en parla: es queda
          /* ⚠ El que decideix si es pot treure amb els ulls tancats: que el
             MATEIX text ja hi sigui en una altra columna d'aquest alumne.
             Llavors no es perd res —només es desfà una còpia—, i és el cas
             de les 106 fitxes del 5/9/2026: les observacions es van escriure
             a la columna mèdica abans que en Pol digués que van a aspectes
             específics, i van quedar a totes dues. Les que NO són còpia s'han
             de mirar una per una, que és el que costa de veure en una llista
             llarga i el que fa que algú acabi esborrant una nota d'algú. */
          var copiaDe = '';
          FITXA_CAMPS.forEach(function (altre) {
            if (copiaDe || altre === camp) return;
            var c2 = cols[FITXA_COL_NOM[altre]];
            if (!c2) return;
            var altreTxt = String(fila[c2 - 1] == null ? '' : fila[c2 - 1]).trim();
            /* No cal que sigui igual lletra per lletra: n'hi ha prou que el
               text ja hi sigui SENCER a l'altra columna. El 5/9/2026, 25 de
               les còpies no es van veure per una coma o un espai de més
               ("arribar mig curs" dins de "arribar mig curs · només mare"). */
            if (altreTxt && (altreTxt === ara || _fnorm_(altreTxt).indexOf(_fnorm_(ara)) !== -1)) {
              copiaDe = altre;
            }
          });

          /* ⚠⚠ I AQUÍ ES DECIDEIX SI ES POT TREURE.
             Que el document no en parli NO vol dir que ho haguem escrit
             nosaltres. Al full compartit hi ha coses que no vénen de cap
             fitxa —les al·lèrgies i les intoleràncies hi són, i les porta
             l'escola—, i esborrar-les seria el pitjor que pot fer aquesta
             eina. El 5/9/2026 estava a punt de fer-ho amb 11 alumnes: "No
             porc", "Al·lèrgic peix", "⚠ Gluten ⚠", "al·lèrgia PLV"…

             O sigui que només es treu si se sap del cert que és nostre:
               · o és una còpia del que l'alumne ja té en una altra columna
                 (no es perd res: el text es queda on toca),
               · o en tenim constància d'haver-lo escrit i ningú no l'ha
                 tocat des de llavors.
             La resta es deixa i s'informa. Si algun dia s'ha de treure, es
             treu a mà, mirant-lo. */
          var nostre = _hashCurt_(ara) === (escritesAbans[uid] || {})[camp];
          if (!copiaDe && !nostre) {
            deixats++;
            if (deixo.length < 60) {
              deixo.push({ grup: g, alumne: fila[0] + ' ' + fila[1], camp: camp, text: ara.slice(0, 70) });
            }
            return;
          }
          treure.push({ fila: i + 2, col: col });
          total++;
          perCamp[camp] = (perCamp[camp] || 0) + 1;
          if (copiaDe) copies++;
          if (sobren.length < 150) {
            sobren.push({ grup: g, alumne: fila[0] + ' ' + fila[1], camp: camp,
                          copiaDe: copiaDe, text: ara.slice(0, 70) });
          }
        });
      });
      if (!prova && treure.length) {
        var copia = {};
        d.forEach(function (fila, i) {
          treure.forEach(function (t) {
            if (t.fila !== i + 2) return;
            var uid = String(fila[cols.uid - 1] || '').trim();
            if (!copia[uid]) copia[uid] = {};
            copia[uid]['col' + t.col] = String(fila[t.col - 1] || '');
          });
        });
        try { _copiaSeguretat_(gss, 'neteja_' + g, JSON.stringify(copia)); }
        catch (e) { return; }      // sense còpia, no es toca res d'aquest grup
        treure.forEach(function (t) { sh.getRange(t.fila, t.col).setValue(''); });
      }
    });
    return { ok: true, prova: !!prova, total: total, sobren: sobren,
             perCamp: perCamp, copies: copies,
             deixats: deixats, deixo: deixo };
  } finally { if (tinc) { try { lock.releaseLock(); } catch (e) {} } }
}

function provaNetejarFitxes() { return _fitxesNetejaTxt_(true); }
function netejaFitxesDEBO() {
  _nomesJo_('Netejar les fitxes'); return _fitxesNetejaTxt_(false); }

function _fitxesNetejaTxt_(prova) {
  var r = fitxesNeteja(SpreadsheetApp.getActiveSpreadsheet(), prova);
  if (!r.ok) { Logger.log('ERROR: ' + r.error); return r; }
  var l = [];
  l.push(prova ? 'AIXO TREURIA (no he tocat res)' : 'TRET');
  l.push('==============================');
  l.push('Caselles que el document no diu: ' + r.total);
  var noms = { obs: 'Observacio important', pi: 'PI', am: 'AM', asp: 'Aspectes especifics',
               eap: 'Informe EAP', trastorns: 'Trastorns', acollida: 'Aula d acollida',
               drets: 'Drets d imatge', emvic: 'EMVic' };
  Object.keys(r.perCamp || {}).forEach(function (k) {
    l.push('   · ' + (noms[k] || k) + ': ' + r.perCamp[k]);
  });
  l.push('');
  /* Les que són còpia d'una altra columna del mateix alumne no fan perdre
     res: el text es queda on toca. Les altres desapareixen, i aquestes són
     les que s'han de mirar. Dir-ho separat és el que fa que una llista de
     150 línies es pugui decidir sense llegir-les totes. */
  l.push('D aquestes, ' + (r.copies || 0) + ' son una COPIA del mateix text que');
  l.push('l alumne ja te en una altra columna: treure-la no perd res.');
  l.push('La resta les vam escriure nosaltres i ningu no les ha tocat.');
  l.push('');
  l.push('NO ES TOCA res que no sigui una d aquestes dues coses.');
  l.push('');
  if (r.deixats) {
    l.push('DEIXO ESTAR ' + r.deixats + ' caselles: el document no en parla, pero');
    l.push('tampoc les hem escrit nosaltres (les al lergies, per exemple, les');
    l.push('porta l escola). Si alguna s ha de treure, treu-la a ma.');
    l.push('');
    r.deixo.forEach(function (s) {
      l.push('  · ' + s.grup + ' · ' + s.alumne + ' · ' + s.camp + ': ' + s.text);
    });
    if (r.deixats > r.deixo.length) l.push('  ... i ' + (r.deixats - r.deixo.length) + ' mes');
    l.push('');
  }
  l.push('AIXO SI QUE ES TREU:');
  l.push('');
  r.sobren.forEach(function (s) {
    l.push('  ' + s.grup + ' · ' + s.alumne + ' · ' + s.camp +
           (s.copiaDe ? '   [COPIA, ja el te a ' + (noms[s.copiaDe] || s.copiaDe) + ']'
                      : '   [el vam escriure nosaltres]'));
    l.push('      ' + s.text);
  });
  if (r.total > r.sobren.length) l.push('  ... i ' + (r.total - r.sobren.length) + ' mes');
  var txt = l.join('\n');
  Logger.log(txt);
  return txt;
}

/* ============================================================
   QUÈ DIU LA CASELLA DE GRUP DE CADA NEN
   ------------------------------------------------------------
   Les caselles de la secció "Altres" no són una llista pelada:
   diuen una cosa DIFERENT de cada criatura. I segueixen dos
   patrons, sempre els mateixos:

     "condició: noms"
        No xarxes: Dídac, Antoni, Juliet. No Revistes: Nabil, Pau.
        Al·lèrgic peix: Leo No porc: Youssef, Tarik i Nabil.

     "nom (què li passa)"
        Harleen (només mare), Aleix (família molt pendent),
        Mireia (mare pendent)

   Sense això, a cada nen li arribava el RÈTOL del camp
   ("Intoleràncies, al·lèrgies...") i prou, que no diu res: sembla
   que en tingui una però no diu quina.
   ============================================================ */
/* Parteix una casella de la secció "Altres" en trossos {noms, text}.

   ⚠ EL DOCUMENT ESCRIU DE DUES MANERES OPOSADES, i confondre-les vol dir
   penjar a un nen el que és d'un altre. En Pol ho va trobar el 5/9/2026
   obrint la primera fitxa que va mirar:

     "No porc: Seyf, Raed  No carn: Ghofrane"      → CONDICIO: noms
     "Moussa Sidibe: Convulsions febrils  Gisela: Al.lergica a la pinya"
                                                    → NOM: condicio

   Fins ara nomes s'entenia la primera. Amb la segona, el codi es pensava
   que el nom era la condicio i li penjava al vei: la Gisela va acabar amb
   "Moussa Sidibe" com a informacio medica.

   Per saber quina de les dues es, es MIRA si el que hi ha davant dels dos
   punts es un alumne d'aquell grup. Aixo no es pot endevinar pel text —hi
   ha condicions que semblen noms i noms que semblen condicions—, o sigui
   que qui crida ha de passar `esNom`.                            */

/* DE QUI ÉS CADA PARÈNTESI.

   El repàs del 6/9/2026 va trobar que la secció «Altres» es llegia malament
   de tres maneres, i les tres escrivien una cosa per una altra:

     "Agnès i Eric (només fotos a la plataforma) i Queralt (NI a la
      plataforma)"
        → la Queralt s'enduia el matís dels altres dos. A la seva fitxa hi
          deia que se li poden fer fotos quan el document diu que no.

     "…els de l'Olga Garrigós (reunions junts) Eloi Cardús, té dues mares"
        → «reunions junts» anava a l'Eloi, que és el nom de DARRERE.

     "Rai, Jana, Maurici (En Rai el curs 26-27 no anirà a EM)"
        → el parèntesi es llençava i en Rai quedava marcat com que hi va.

   Les regles, que surten de com escriu la gent i no de cap teoria:

   · Un parèntesi és del que té JUST AL DAVANT. Si aquells noms van units
     per una «i» («Agnès i Eric»), és de tots dos; si hi ha una coma pel
     mig («Candid, Griselda»), només de l'últim.
   · Si DINS del parèntesi hi ha el nom d'un alumne del grup, el parèntesi
     parla d'ELL, no de la llista de davant —i aleshores ell surt de la
     llista, perquè el que se'n diu sovint és justament que no hi va.
   · El que queda darrere de l'últim parèntesi és un tros més.               */
function _fitxaTrossosParens_(v, sapQuiEs) {
  /* «Agnès i Eric (…) i Queralt (…)»: el tros de davant del segon parèntesi
     és « i Queralt», i aquella «i» del principi s'enganxa al nom i el fa
     perdre. Es treu abans de llegir-hi res. */
  function neteja(t) {
    return String(t == null ? '' : t).replace(/^[\s,;.]+/, '').replace(/^(i|y)\s+/i, '');
  }
  var out = [], i = 0;
  function afegeix(noms, text) {
    if (noms && noms.length) out.push({ noms: noms, text: String(text || '').trim() });
  }
  while (true) {
    var obre = v.indexOf('(', i);
    if (obre < 0) break;
    var tanca = v.indexOf(')', obre);
    if (tanca < 0) break;
    var abans = v.slice(i, obre);
    var dins = v.slice(obre + 1, tanca).trim();
    i = tanca + 1;

    /* La tirallonga que toca el parèntesi: des de l'última coma o punt i
       coma fins aquí. La resta de noms d'abans van sense text. */
    var tall = Math.max(abans.lastIndexOf(','), abans.lastIndexOf(';'));
    var previs = tall >= 0 ? abans.slice(0, tall) : '';
    var run = tall >= 0 ? abans.slice(tall + 1) : abans;

    var nomsDins = _fitxaNoms_(dins, sapQuiEs).filter(sapQuiEs);
    var nomsRun = _fitxaNoms_(neteja(run), sapQuiEs);
    /* Si el tros de davant és prosa —«…només hi ha els de l'Olga Garrigós
       (reunions junts)»— el nom hi és al FINAL, no al principi, i el lector
       de llistes no el veu.

       ⚠ I ha de començar en MAJÚSCULA. Sense això, «Pares Ariadna mal
       separats, parlar amb les mares (informes no cal…)» acabava donant el
       parèntesi a un nen que es diu Idahosa Mores: «mares» està a una lletra
       de «Mores», i la comparació tolerant —que hi és per als noms mal
       escrits— s'empassava un mot qualsevol d'una frase. En català un nom
       va en majúscula; una paraula solta en minúscula no ho és mai. */
    if (!nomsRun.length) {
      var final = _fitxaTallaNomFinal_(run, sapQuiEs);
      if (final && final.nom && /^[A-ZÀ-ÖØ-Þ]/.test(final.nom)) nomsRun = [final.nom];
    }
    var nomsPrevis = _fitxaNoms_(neteja(previs), sapQuiEs);

    if (nomsDins.length) {
      /* El parèntesi parla d'algú del grup: és seu, i surt de la llista. */
      var fora = {};
      nomsDins.forEach(function (n) { fora[_fnorm_(n)] = 1; });
      afegeix(nomsDins, dins);
      afegeix(nomsPrevis.concat(nomsRun).filter(function (n) { return !fora[_fnorm_(n)]; }), '');
    } else {
      afegeix(nomsRun, dins);
      afegeix(nomsPrevis, '');
    }
  }
  /* I el que queda al final, sense cap parèntesi. */
  var resta = v.slice(i);
  if (resta.trim()) {
    var noms = _fitxaNoms_(resta, sapQuiEs);
    if (noms.length) {
      var text = resta;
      noms.forEach(function (n) { text = text.split(n).join(' '); });
      text = text.replace(/[()]/g, '').replace(/^[\s,;.i]+|[\s,;.]+$/g, '').replace(/\s+/g, ' ').trim();
      afegeix(noms, text);
    }
  }
  return out;
}

/* Torna [{ noms, text }] d'una casella de la secció «Altres».
   `esNom(text)` -> cert si aquell text és un alumne del grup.              */
function _fitxaGrupTrossos_(valor, esNom) {
  var v = String(valor == null ? '' : valor).trim();
  if (!v || v === '-' || /^cap$/i.test(v)) return [];
  var sapQuiEs = (typeof esNom === 'function') ? esNom : function () { return false; };

  if (v.indexOf(':') >= 0) {
    var fora = _fitxaTrossosDosPunts_(v, sapQuiEs);
    if (fora.length) return fora;
  }

  /* ⚠ PRIMER LES FRASES, i cada frase per separat.

     La casella de «Família» del 4t B és un paràgraf sencer:

       «Pares de l'Hèctor i l'Olga separats. No es porten bé. Maria Antonia
        custòdia només mare. Només pot marxar amb ella o Jordi (fer
        autorització inici de curs). Marcel viu a la Llar juvenil. Joan nen
        adoptat. En Vak va venir a l'escola a 1r.»

     Cada frase parla d'un nen diferent. Mirant la casella sencera, el
     parèntesi del mig se n'enduia tota la primera meitat i el que venia
     després quedava fet una sopa: en Joan perdia el «nen adoptat» i en Vak
     el «va venir a l'escola a 1r». Es va veure a la passada en sec del
     6/9/2026, comparant el «abans» amb el «ara».

     Partint per frases, cada una es llegeix pel seu compte: la que porta
     parèntesis va pel camí dels parèntesis i la que és una llista, pel de
     les llistes. */
  var fora2 = [];
  _fitxaFrases_(v).forEach(function (frase) {
    frase = frase.trim();
    if (!frase) return;
    if (frase.indexOf('(') >= 0) {
      _fitxaTrossosParens_(frase, sapQuiEs).forEach(function (t) { fora2.push(t); });
      return;
    }
    _fitxaTrossosLlista_(frase, sapQuiEs).forEach(function (t) { fora2.push(t); });
  });
  return fora2;
}

/* Les frases d'una casella: es parteix pel punt i per la barra, però mai
   dins d'un parèntesi —«(Ext 1803/1806)» no són dues frases— ni darrere
   d'una inicial («M. Antonia»). */
function _fitxaFrases_(v) {
  var fora = [], actual = '', nivell = 0;
  for (var k = 0; k < v.length; k++) {
    var c = v.charAt(k);
    if (c === '(') nivell++;
    if (c === ')') nivell = Math.max(0, nivell - 1);
    if (nivell === 0 && (c === '/' || (c === '.' && !/[A-ZÀ-ÖØ-Þ]/.test(v.charAt(k - 1) || '')))) {
      fora.push(actual); actual = ''; continue;
    }
    actual += c;
  }
  fora.push(actual);
  return fora;
}

/* Una llista de noms separats per comes, sense cap parèntesi. */
function _fitxaTrossosLlista_(v, sapQuiEs) {

  /* Els noms van separats per comes; el que queda de cada tros, si en
     queda res, és el que se n'ha dit. */
  var trossos = v.split(/[,./]/);
  var out = [];
  trossos.forEach(function (t) {
    t = t.trim();
    if (!t) return;
    var noms = _fitxaNoms_(t, sapQuiEs);
    if (!noms.length) return;
    var resta = t;
    noms.forEach(function (n) { resta = resta.split(n).join(' '); });
    out.push({ noms: noms, text: resta.replace(/\s+/g, ' ').trim() });
  });
  return out;
}

/* La part dels dos punts, que és on hi havia el mal.

   ⚠ NO es pot decidir mirant el text. El 5/9/2026 es va provar de mirar si
   el que hi ha davant dels dos punts és un alumne, i al 2n B hi ha una
   Juliet PARÉS: «Pares separats: Aday, Leo» es va llegir com si «Pares»
   fos el seu cognom, i li va donar el text de dos companys.

   O sigui que es proven LES DUES lectures i es guanya la que fa quadrar
   més alumnes. És una manera humil de decidir-ho, i és la que aguanta: si
   el document diu «Pares separats: Aday, Leo. Família monoparental: Dídac»,
   llegir-ho com a condició dona tres alumnes i llegir-ho com a nom en dona
   un; si diu «Bruna Sala: Convulsions Nora Vidal: Al·lèrgia», és al revés.
   En cas d'empat mana «condició: noms», que és la forma més corrent.       */
function _fitxaTrossosDosPunts_(v, esNom) {
  var comCond = _fitxaLlegeixCondNoms_(v);
  var comNom = _fitxaLlegeixNomCond_(v, esNom);
  return (_fitxaQuantsResolen_(comNom, esNom) > _fitxaQuantsResolen_(comCond, esNom))
    ? comNom : comCond;
}

/* Quants alumnes DIFERENTS fa quadrar una lectura. Els trossos sense text
   no compten: dir el nom d'un nen sense dir-ne res no és informació. */
function _fitxaQuantsResolen_(trossos, esNom) {
  var vistos = {};
  (trossos || []).forEach(function (t) {
    if (!t || !t.text) return;
    (t.noms || []).forEach(function (n) {
      var net = _fitxaNetejaCond_(n);
      if (net && esNom(net)) vistos[net.toLowerCase()] = 1;
    });
  });
  return Object.keys(vistos).length;
}

/* "CONDICIO: noms  CONDICIO: noms …" */
function _fitxaLlegeixCondNoms_(v) {
  var parts = v.split(':');
  var fora = [], cond = _fitxaNetejaCond_(parts[0]);
  for (var j = 1; j < parts.length; j++) {
    var t2 = parts[j];
    var noms = _fitxaNoms_(t2);
    if (noms.length && cond) fora.push({ noms: noms, text: _fitxaNetejaCond_(cond) });
    var resta = t2;
    noms.forEach(function (n) { resta = resta.split(n).join(' '); });
    resta = resta.replace(/^[\s,;.i]+/, '').split(/\.\s*/).pop().trim();
    cond = resta || cond;
  }
  return fora;
}

/* "NOM: condicio  NOM: condicio …". El nom de cada parella és al FINAL del
   tros anterior; la condició, tot el que queda al davant. */
function _fitxaLlegeixNomCond_(v, esNom) {
  var parts = v.split(':');
  var fora = [], clau = _fitxaNetejaCond_(parts[0]);
  for (var i = 1; i < parts.length; i++) {
    var tros = parts[i], seguent = '';
    if (i < parts.length - 1) {
      var tall = _fitxaTallaNomFinal_(tros, esNom);
      tros = tall.abans;
      seguent = tall.nom;
    }
    var text = _fitxaNetejaCond_(tros);
    if (clau && text) fora.push({ noms: [clau], text: text });
    clau = seguent;
  }
  return fora;
}

/* Es aquest text un alumne? Es prova sencer i, si no, les seves ultimes
   paraules: al document hi ha "Moussa Sidibe" pero tambe nomes "Gisela". */
function _fitxaMiraSiEsNom_(text, esNom) {
  var net = _fitxaNetejaCond_(text);
  if (!net) return false;
  var mots = net.split(/\s+/);
  if (mots.length > 3) return false;          // una frase no es un nom
  return !!esNom(net);
}

/* Talla el nom que hi ha al FINAL d'un tros. Torna { abans, nom }. */
function _fitxaTallaNomFinal_(tros, esNom) {
  var mots = String(tros || '').trim().split(/\s+/).filter(function (m) { return m; });
  if (!mots.length) return { abans: '', nom: '' };

  /* ⚠ Un nom son paraules en MAJUSCULA, i per aixo la cua s'atura a la
     primera que no ho es. Sense aquesta regla, el resolutor —que perdona
     molt— s'empassava "febrils Nora Vidal" com si fos un nom i la condicio
     de la companya es quedava en "Convulsions". Al document els noms
     sempre van en majuscula; les condicions, no. */
  var maxim = 0;
  for (var p = 1; p <= 3 && p <= mots.length; p++) {
    var mot = mots[mots.length - p];
    if (!/^[A-ZÀ-ÖØ-Þ]/.test(mot)) break;
    maxim = p;
  }

  /* Del mes llarg al mes curt: "Nora Vidal" ha de guanyar "Vidal". */
  for (var n = maxim; n >= 1; n--) {
    var cua = _fitxaNetejaCond_(mots.slice(mots.length - n).join(' '));
    if (cua && esNom(cua)) {
      return { abans: mots.slice(0, mots.length - n).join(' '), nom: cua };
    }
  }
  /* Cap alumne al final: es queda l'ultima paraula com a clau i ja
     s'ignorara sola si no resol. */
  return { abans: mots.slice(0, mots.length - 1).join(' '), nom: mots[mots.length - 1] || '' };
}

/* Treu de la condició el que hi hagi quedat penjat del tros anterior. */
function _fitxaNetejaCond_(s) {
  return String(s || '').replace(/^[\s,;.]+|[\s,;.]+$/g, '').replace(/\s+/g, ' ').trim();
}

/* ============================================================
   POSSIBLES ACTUALITZACIONS — «Jo la vull!»
   ------------------------------------------------------------
   La mestra veu una llista de millores que ja funcionen a l'app d'algu
   altre i en demana una. Aixo li envia un correu a en Pol dient QUI la
   demana i QUINA, perque ell pugui anar a la conversa d'aquella mestra i
   fer-la-hi.

   Qui la demana surt de DUES bandes i les dues hi van:
     · el nom del seu perfil (el que ella hi ha escrit),
     · i el correu del compte que executa l'script, que es el seu de debo.
   El primer pot estar mal escrit o buit; el segon no menteix.

   ⚠ L'adreca no es cap credencial: es el correu de feina d'en Pol i surt a
   tot arreu. Es deixa aqui perque si visques a les propietats de l'script
   caldria posar-la a ma a cada instal.lacio i el dia que algu se n'oblides,
   la peticio no arribaria enlloc i ningu no ho sabria. Si algun dia s'ha de
   canviar sense tocar el codi, posa CORREU_MILLORES a les propietats.
   ============================================================ */
var CORREU_MILLORES = 'poldelpozo@escorialvic.cat';

function _milloraCorreu_() {
  try {
    var p = PropertiesService.getScriptProperties().getProperty('CORREU_MILLORES');
    if (p && p.indexOf('@') !== -1) return p.trim();
  } catch (e) {}
  return CORREU_MILLORES;
}

function demanaMillora(millora, titol, qui, nota) {
  var id = String(millora || '').trim();
  if (!id) return { ok: false, error: 'No se quina millora es' };

  var correuSeu = '';
  try { correuSeu = Session.getActiveUser().getEmail() || ''; } catch (e) {}

  var nom = String(qui || '').trim();
  var quiEs = nom || correuSeu || 'algu sense nom al perfil';

  var cos = [
    nom ? ('Nom del perfil: ' + nom) : 'El perfil no te nom posat.',
    correuSeu ? ('Compte: ' + correuSeu) : '',
    '',
    'Demana: ' + (String(titol || '').trim() || id),
    'Codi de la millora: ' + id,
    '',
    String(nota || '').trim() ? ('Hi ha afegit:\n' + String(nota).trim()) : 'No hi ha afegit res mes.',
    '',
    '---',
    'Enviat des de l\'app de gestio de curs.',
  ].filter(function (l) { return l !== ''; }).join('\n');

  try {
    MailApp.sendEmail({
      to: _milloraCorreu_(),
      subject: 'Vull aquesta actualitzacio: ' + (String(titol || '').trim() || id) + ' (' + quiEs + ')',
      body: cos,
      name: 'App de gestio de curs',
      replyTo: correuSeu || undefined,
    });
  } catch (e) {
    return { ok: false, error: 'No s\'ha pogut enviar el correu: ' + e.message };
  }
  return { ok: true, a: _milloraCorreu_(), qui: quiEs };
}

/* ============================================================
   «TINC UNA IDEA!» — la targeta fluixa de la pagina d'Eines
   ------------------------------------------------------------
   Com el «Jo la vull!», pero sense llista: aqui la mestra escriu el que
   li faria servei i prou. Va al mateix correu, amb un assumpte diferent
   perque es vegi d'una ullada que no es cap peticio de la llista, sino
   una idea nova que encara no existeix enlloc.
   ============================================================ */
function enviaIdea(qui, idea) {
  var text = String(idea || '').trim();
  if (!text) return { ok: false, error: 'No hi ha res escrit' };
  /* Un correu no es un lloc on abocar-hi mig llibre: si algu hi enganxa un
     document sencer, s'hi talla. */
  if (text.length > 4000) text = text.slice(0, 4000) + '\n\n[…tallat: era massa llarg]';

  var correuSeu = '';
  try { correuSeu = Session.getActiveUser().getEmail() || ''; } catch (e) {}

  var nom = String(qui || '').trim();
  var quiEs = nom || correuSeu || 'algu sense nom al perfil';

  var cos = [
    nom ? ('Nom del perfil: ' + nom) : 'El perfil no te nom posat.',
    correuSeu ? ('Compte: ' + correuSeu) : '',
    '',
    'La seva idea:',
    text,
    '',
    '---',
    'Enviat des de la pagina d\'Eines de l\'app de gestio de curs.',
  ].filter(function (l) { return l !== ''; }).join('\n');

  try {
    MailApp.sendEmail({
      to: _milloraCorreu_(),
      subject: 'Tinc una idea! (' + quiEs + ')',
      body: cos,
      name: 'App de gestio de curs',
      replyTo: correuSeu || undefined,
    });
  } catch (e) {
    return { ok: false, error: 'No s\'ha pogut enviar el correu: ' + e.message };
  }
  return { ok: true, a: _milloraCorreu_(), qui: quiEs };
}

/* ============================================================
   «AVÍS D'ERROR» DELS ASSOLIMENTS
   ------------------------------------------------------------
   Des de la v340 els objectius d'aprenentatge els publica direcció i
   venen fets dins l'app: la mestra no els escriu. Aixo vol dir que si
   un objectiu hi surt mal retallat, repetit, a l'assignatura que no
   toca o directament no hi surt, ella NO ho pot arreglar —i abans si
   que podia, perque eren seus.

   Per aixo el boto «Avis d'error» de la pantalla d'Assoliments: escriu
   que veu malament i arriba aqui. Va al mateix correu que les idees,
   amb un assumpte diferent perque es vegi d'una ullada que no es cap
   peticio sino una cosa espatllada. I porta a dins el curs, el
   trimestre i l'assignatura, que es la meitat de la feina de trobar-ho.

   ⚠ El que arriba del navegador es text escrit per una persona: aqui
   nomes es talla si es massa llarg i es posa al cos del correu. No
   s'executa res ni s'escriu enlloc del full.
   ============================================================ */
function enviaErrorAssoliments(qui, text, ubicacio) {
  var cos0 = String(text || '').trim();
  if (!cos0) return { ok: false, error: 'No hi ha res escrit' };
  if (cos0.length > 4000) cos0 = cos0.slice(0, 4000) + '\n\n[…tallat: era massa llarg]';

  var correuSeu = '';
  try { correuSeu = Session.getActiveUser().getEmail() || ''; } catch (e) {}

  var nom = String(qui || '').trim();
  var quiEs = nom || correuSeu || 'algu sense nom al perfil';

  var on = String(ubicacio || '').trim();

  var cos = [
    nom ? ('Nom del perfil: ' + nom) : 'El perfil no te nom posat.',
    correuSeu ? ('Compte: ' + correuSeu) : '',
    on ? ('On ho ha vist: ' + on) : '',
    '',
    'Que hi veu malament:',
    cos0,
    '',
    '---',
    'Enviat des de la pantalla d\'Assoliments de l\'app de gestio de curs.',
    'Els objectius oficials son a js/objectius.js (generats dels documents',
    'de direccio del Drive). Si l\'error es del document, s\'arregla al',
    'document; si es del retall, al fitxer.',
  ].filter(function (l) { return l !== ''; }).join('\n');

  try {
    MailApp.sendEmail({
      to: _milloraCorreu_(),
      subject: 'Error als assoliments' + (on ? ' — ' + on : '') + ' (' + quiEs + ')',
      body: cos,
      name: 'App de gestio de curs',
      replyTo: correuSeu || undefined,
    });
  } catch (e) {
    return { ok: false, error: 'No s\'ha pogut enviar el correu: ' + e.message };
  }
  return { ok: true, a: _milloraCorreu_(), qui: quiEs };
}

/* ============================================================
   AULES AUXILIARS LLIURES
   ------------------------------------------------------------
   El full «Horari aules auxiliars» de l'escola té una pestanya per
   aula i, a dins, la graella de la setmana: les hores a la columna de
   l'esquerra i els cinc dies a dalt. Una casella amb text vol dir que
   algu hi es; una casella buida, que l'aula es lliure.

   Aqui NOMES es llegeix el full i es torna tal com esta. Qui diu
   quines aules son lliures a una hora o a una altra es el navegador:
   aixi, canviar l'hora a la pantalla no fa cap altra volta al
   servidor i l'eina va igual de rapid amb connexio dolenta.

   ⚠ ON ES EL FULL: a la propietat `AULES_FULL` de la BIBLIOTECA, no
   escrita aqui. Aquest fitxer viatja dins el repositori PUBLIC de
   cada app; aquell full de l'escola esta obert a qui en tingui
   l'enllac, o sigui que escriure-hi l'identificador seria repartir-
   l'hi a tothom. Es posa UN SOL COP a la biblioteca i val per a totes
   les apps alhora, com el `LOGIN_DOMINI`.

   Una mestra pot tenir-ne un altre amb la propietat `AULES_FULL` del
   seu projecte (mateix nom, el seu mana).
   ============================================================ */
var AULES_CACHE_SEG = 1800;   // mitja hora: l'horari gairebe no canvia

function _aulesFullId() {
  var seu = (_prop('AULES_FULL') || '').toString().trim();
  return seu || _propBiblioteca('AULES_FULL');
}

/* Text comparable: sense accents, sense majuscules i sense espais de mes. */
function _aulesNet(x) {
  return String(x == null ? '' : x)
    .replace(/\s+/g, ' ').trim().toLowerCase()
    .replace(/[àáâä]/g, 'a').replace(/[èéêë]/g, 'e').replace(/[ìíîï]/g, 'i')
    .replace(/[òóôö]/g, 'o').replace(/[ùúûü]/g, 'u').replace(/ç/g, 'c');
}

/* "8:50" → { txt:'8:50', min:530 }. Res que no sigui una hora torna null. */
function _aulesHora(x) {
  var m = /^(\d{1,2})\s*[:.h]\s*(\d{2})/.exec(String(x == null ? '' : x).trim());
  if (!m) return null;
  var h = parseInt(m[1], 10), mi = parseInt(m[2], 10);
  if (h > 23 || mi > 59) return null;
  return { txt: h + ':' + (mi < 10 ? '0' + mi : mi), min: h * 60 + mi };
}
function _aulesTxtHora(min) {
  var h = Math.floor(min / 60) % 24, mi = min % 60;
  return h + ':' + (mi < 10 ? '0' + mi : mi);
}

/* Una pestanya del full → { nom, franges:[{h,m,fi,fiM,pati,ocup[5]}] }.
   Torna null si aquella pestanya no te cap graella que es pugui llegir. */
function _aulesDelFull(sh) {
  var nf = sh.getLastRow(), nc = sh.getLastColumn();
  if (nf < 3 || nc < 3) return null;

  var rang = sh.getRange(1, 1, nf, nc);
  var v = rang.getDisplayValues();

  /* ⚠ ELS BLOCS AJUNTATS. Al full n'hi ha per tot arreu: una activitat
     que ocupa dues hores seguides, l'ESBARJO que travessa la setmana...
     D'un bloc ajuntat, el text nomes hi es a la casella de dalt a
     l'esquerra; les altres tornen BUIDES. Sense escampar-lo, una aula
     ocupada de 11:10 a 12:50 sortiria lliure a les 12:00. */
  try {
    rang.getMergedRanges().forEach(function (m) {
      var f0 = m.getRow(), c0 = m.getColumn();
      if (!v[f0 - 1]) return;
      var text = v[f0 - 1][c0 - 1];
      for (var f = f0; f < f0 + m.getNumRows(); f++) {
        for (var c = c0; c < c0 + m.getNumColumns(); c++) {
          if (v[f - 1] && c - 1 < v[f - 1].length) v[f - 1][c - 1] = text;
        }
      }
    });
  } catch (e) {}

  // La fila dels dies: la que diu "Dilluns". Les hores son a la seva esquerra.
  var fDies = -1, cDia = -1;
  for (var f = 0; f < v.length && fDies === -1; f++) {
    for (var c = 1; c < v[f].length; c++) {
      if (_aulesNet(v[f][c]) === 'dilluns') { fDies = f; cDia = c; break; }
    }
  }
  if (fDies === -1 || cDia + 4 >= v[fDies].length + 1) return null;

  var franges = [];
  for (var f2 = fDies + 1; f2 < v.length; f2++) {
    var h = _aulesHora(v[f2][cDia - 1]);
    if (!h) continue;
    var ocup = [], pati = false;
    for (var d = 0; d < 5; d++) {
      var t = String(v[f2][cDia + d] == null ? '' : v[f2][cDia + d]).replace(/\s+/g, ' ').trim();
      /* L'ESBARJO no es ningu dins de l'aula: al pati l'aula es buida.
         Es marca la franja per poder-ho dir, i la casella es neteja. */
      if (_aulesNet(t) === 'esbarjo' || _aulesNet(t) === 'pati') { pati = true; t = ''; }
      ocup.push(t);
    }
    franges.push({ h: h.txt, m: h.min, pati: pati, ocup: ocup });
  }
  if (franges.length < 2) return null;

  /* L'ULTIMA FILA ES L'HORA DE TANCAR, no una franja. Al full hi es
     sempre i sempre es buida: serveix per saber fins quan dura l'ultima
     classe. Si algun dia algu hi escriu res, es respecta com a franja i
     se li dona una durada normal. */
  var fi = franges[franges.length - 1];
  var buida = true;
  for (var k = 0; k < fi.ocup.length; k++) { if (fi.ocup[k]) { buida = false; break; } }
  if (buida) franges.pop();
  else fi = { h: _aulesTxtHora(fi.m + 55), m: fi.m + 55 };
  if (!franges.length) return null;

  for (var i = 0; i < franges.length; i++) {
    var seg = franges[i + 1] || fi;
    franges[i].fi = seg.h;
    franges[i].fiM = seg.m;
  }
  return { nom: sh.getName(), franges: franges };
}

/* ⚠ `refresca` NO ES DECORATIU, i tampoc no hi es nomes per al boto de
   «tornar a llegir l'horari». El generador del pont posa al projecte de
   cada mestra totes les funcions SENSE ARGUMENTS, perque son les que
   s'executen des de l'editor. Sense aquest argument, aquesta hi anava
   tambe: el pont canviava i, per una eina que el navegador ja crida sol,
   totes les mestres haurien de tornar a enganxar-lo. En Pol, 6/9/2026:
   «NO PUC HAVER DE TOCAR CAP PONT UN COP JA L'HAGI INSTAL.LAT». */
function getAulesLliures(refresca) {
  var id = _aulesFullId();
  if (!id) {
    return { ok: false, error: 'L\'horari de les aules encara no està connectat. Digues-ho a en Pol.' };
  }
  var cache = null, clau = 'aules_' + id.slice(-16);
  try {
    cache = CacheService.getScriptCache();
    var guardat = refresca ? null : cache.get(clau);
    if (guardat) return JSON.parse(guardat);
  } catch (e) { cache = null; }

  var ss;
  try { ss = SpreadsheetApp.openById(id); }
  catch (e) {
    return { ok: false, error: 'No es pot obrir el full de les aules. Potser no te\'l tenen compartit.' };
  }

  var aules = [];
  ss.getSheets().forEach(function (sh) {
    try { if (sh.isSheetHidden()) return; } catch (e) {}
    var a = null;
    try { a = _aulesDelFull(sh); } catch (e) { a = null; }
    if (a) aules.push(a);
  });
  if (!aules.length) {
    return { ok: false, error: 'El full de les aules no te cap horari que es pugui llegir.' };
  }

  var r = {
    ok: true,
    aules: aules,
    quan: Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Europe/Madrid', 'yyyy-MM-dd HH:mm'),
  };
  try { if (cache) cache.put(clau, JSON.stringify(r), AULES_CACHE_SEG); } catch (e) {}
  return r;
}
