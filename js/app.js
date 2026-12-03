/* ============================================================
   Vedruna Escorial Vic — Gestió de Notes · app.js
   ============================================================ */

/* ⚠ LA CARPETA VIATGERA ÉS D'UNA SOLA MESTRA (en Pol, 7/10/2026: «és una
   cosa que només faig servir jo»).

   Aquí hi ha el seu RÈTOL perquè, a qui la tingui com a assignatura al seu
   perfil o com a pestanya al seu full, la pantalla de notes la pugui
   anomenar bé. Però no és a `MATERIA_KEYS`, o sigui que no s'ofereix a
   ningú: surt només si la mestra se l'ha posada ella.

   Per això NO és al `manual.html`: un manual que explica una cosa que no
   tens et fa buscar-la i no trobar-la.
   Si algun dia s'ha d'oferir a més gent, va al catàleg de
   `js/millores.js` amb el seu interruptor, com les altres eines. */
const MATERIES = {
  general:      'General',
  matematiques: 'Matemàtiques',
  catala:       'Català',
  medi:         'Medi Natural',
  musica:       'Música',
  angles:       'Anglès',
  carpeta:      'Carpeta Viatgera',
};
const MATERIA_KEYS = ['general','matematiques','catala','medi','musica','angles'];

/* ============================================================
   QUI TÉ LA CARPETA VIATGERA
   ------------------------------------------------------------
   És una eina d'una sola mestra, com les rúbriques: neix apagada
   i només la veu qui tingui `window.EINES_CARPETA = true` al seu
   `js/personal.js`.

   ⚠ Abans no hi havia interruptor: n'hi havia prou que la mestra
   tingués la pestanya «Carpeta Viatgera» al seu full de càlcul o
   l'assignatura al perfil, i la columna li sortia. Això volia dir
   que prou que se la posés sense voler i ja la tenia, i que treure-la
   d'una app passava per anar-li a tocar el full. Amb l'interruptor
   es decideix des de l'app i no es toca res del que ella té escrit.

   Quan està apagada NO es filtra només la pantalla: la columna surt
   també de la llista d'ítems, perquè si no comptaria per a la mitjana
   sense que es veiés enlloc —i això és pitjor que ensenyar-la.      */
function carpetaEncesa() {
  try { return window.EINES_CARPETA === true; } catch (e) { return false; }
}
/* Les dues claus amb què arriba: la del full (`carpeta`) i la que surt
   de normalitzar l'assignatura del perfil (`carpetaviatgera`). */
function esClauCarpeta(clau) {
  const k = String(clau == null ? '' : clau);
  return k === 'carpeta' || k === 'carpetaviatgera';
}

const MATERIA_COLORS = {
  general:      { bg: '#F1F5F9', text: '#475569' },
  matematiques: { bg: '#EEF2FF', text: '#3730A3' },
  catala:       { bg: '#FEF3C7', text: '#92400E' },
  medi:         { bg: '#ECFDF5', text: '#065F46' },
  musica:       { bg: '#FDF4FF', text: '#7C3AED' },
  angles:       { bg: '#FFF7ED', text: '#9A3412' },
};

const TRIM_LABELS = { '1':'1r Trimestre', '2':'2n Trimestre', '3':'3r Trimestre' };

/* --- Debounce helper (agrupa crides ràpides al servidor) --- */
const _debounceTimers = {};
/* `_debounceFns` té les funcions que encara ESPEREN torn: així, si la pàgina
   se'n va (es recarrega, es tanca, el mòbil passa a una altra app), es poden
   fer córrer de cop en lloc de perdre-les (veure `_buidaElQueEspera`). */
const _debounceFns = {};
function debounce(key, fn, ms = 1200) {
  clearTimeout(_debounceTimers[key]);
  _debounceFns[key] = fn;
  _debounceTimers[key] = setTimeout(() => { delete _debounceFns[key]; fn(); }, ms);
}
function _debounceBuida() {
  Object.keys(_debounceFns).forEach(k => {
    clearTimeout(_debounceTimers[k]);
    const f = _debounceFns[k];
    delete _debounceFns[k];
    try { f(); } catch (e) {}
  });
}

/* --- State --- */
/* ============================================================
   AQUEST NAVEGADOR, ÉS EL D'AQUESTA APP?
   ------------------------------------------------------------
   Trobat a l'auditoria del 6/9/2026, i és un problema que només es veurà
   quan hi hagi diverses mestres: totes les apps viuran al mateix domini
   (`poldpm.github.io`), i per al navegador el mateix domini vol dir el
   MATEIX calaix de dades. Les claus no porten cap prefix (`tasques`,
   `postits`, `horari`, `vedruna_cfg`…), o sigui que obrir l'app d'una altra
   mestra al mateix ordinador li deixava les seves tasques a sobre —i al
   primer canvi, l'app les pujava al full d'aquesta.

   No es canvien els noms de totes les claus: això deixaria sense res tothom
   qui ja té dades. El que es fa és més senzill i més segur: es marca de qui
   és el calaix i, si es troba que és d'una altra app, es buida el que és
   d'aquesta app abans de llegir-ne res. Les dades de debò són al full: el
   que hi ha aquí és una còpia per anar de pressa.

   ⚠ DES DEL 22/11/2026 AIXÒ JA NO ES FA SERVIR (veure `js/memoria.js`).
   Ara cada app té el seu calaix propi —cada clau porta el nom de la carpeta
   al davant— i no cal anar canviant de calaix en obrir-la. Aquest guard
   només hi és per si un navegador no deixés posar-lo: llavors tot funciona
   com abans. També s'executa als bancs de mentida, que no tenen
   `localStorage` de debò, igual que sempre.
   ============================================================ */
(function _calaixDAquestaApp() {
  if (typeof window !== 'undefined' && window._memoria && window._memoria.propia) return;
  try {
    /* ⚠ window.APP_TOKEN, no APP_TOKEN: més avall es torna a declarar amb
       const, i el nom queda a la zona morta fins llavors —un typeof aquí hi
       peta i el guard no s executava mai. */
    const _tok = String((typeof window !== 'undefined' && window.APP_TOKEN) || '');
    const _rol = String((typeof window !== 'undefined' && window.APP_ROL) || 'tutor');
    /* ⚠ QUÈ DISTINGEIX UNA APP D'UNA ALTRA (arreglat el 27/9/2026).

       Abans l'empremta era només el token i el rol. Com que el token és el
       MATEIX per a tot el claustre —així no s'ha de tocar el config.local.js
       de cada app—, dues tutores tenien empremtes idèntiques i aquest guard
       no separava res: la segona app que s'obrís en aquell navegador llegia
       la configuració i el cache de la primera. Ara hi entra també la
       carpeta d'on se serveix l'app, que sí que és única de cadascuna. */
    const _on = (typeof location !== 'undefined' && location.pathname)
      ? location.pathname.replace(/[^/]*$/, '') : '';
    // Una empremta curta: no cal desar el token en clar enlloc.
    const _empremtaDe = s => {
      let h = 0;
      for (let i = 0; i < s.length; i++) { h = ((h * 31) + s.charCodeAt(i)) | 0; }
      return String(h);
    };
    const empremta = _empremtaDe(_on + '|' + _tok + '|' + _rol);
    const abans = localStorage.getItem('vedruna_app');
    if (abans === empremta) return;                 // som a casa
    /* La mateixa app de sempre, però amb l'empremta calculada d'una altra
       manera: NO és una altra mestra. Sense això, en actualitzar l'app la
       mestra hauria perdut fins i tot l'adreça del seu servidor i li hauria
       tornat a sortir «Pas 1: configura la connexió». */
    if (abans !== null && abans === _empremtaDe(_tok + '|' + _rol)) {
      localStorage.setItem('vedruna_app', empremta);
      return;
    }
    const PREFIXOS = ['vedruna_cfg', 'vedruna_perfil', 'vedruna_cache_main', 'vedruna_pendents',
      'vedruna_autosetup_fet', 'tasques', 'tasques_malmes', 'postits', 'horari', 'grup_treball',
      'direccio_grup', 'enllacos_propis', 'coment_estil', 'actitud_aspectes', 'notifEnabled',
      'trimAlertSup', 'main_sheet_id', 'grups_sheet_id_local', 'desdob_sheet_id_local',
      'cal_escola_seed', 'plan_', 'cal2_', 'assim_', 'actitud_', 'notescache_', 'tutoriacache_',
      'gcal_', 'seients_', 'obs_'];
    const esNostra = k => k && PREFIXOS.some(p => k === p || k.indexOf(p) === 0);

    if (abans !== null) {
      /* Hi havia una ALTRA app en aquest navegador. El seu no s'esborra: es
         desa a part amb el seu nom, i el nostre —si en tenim de guardat—
         es torna a posar. Així dues mestres poden compartir ordinador sense
         que cap de les dues hagi de tornar a configurar res, i sense que
         l'una vegi les dades de l'altra. */
      const seu = {};
      const fora = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (esNostra(k)) { seu[k] = localStorage.getItem(k); fora.push(k); }
      }
      try { localStorage.setItem('vedruna_calaix_' + abans, JSON.stringify(seu)); } catch (e) {}
      fora.forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
    }

    /* I si aquesta app ja havia estat en aquest navegador, torna-li el seu. */
    const meu = localStorage.getItem('vedruna_calaix_' + empremta);
    if (meu) {
      try {
        const d = JSON.parse(meu) || {};
        Object.keys(d).forEach(k => { if (d[k] !== null) localStorage.setItem(k, d[k]); });
        localStorage.removeItem('vedruna_calaix_' + empremta);
      } catch (e) {}
    }
    localStorage.setItem('vedruna_app', empremta);
  } catch (e) { /* si el navegador no en deixa, no passa res: es llegirà del full */ }
})();

let config        = JSON.parse(localStorage.getItem('vedruna_cfg') || '{}');
/* ⚠ L'ADREÇA DEL SERVIDOR NO VIVIA ENLLOC MÉS QUE AQUÍ.

   Fins a la v279, la `/exec` només existia dins del `localStorage` d'aquell
   aparell concret: ni al repositori, ni al full, ni al compte de ningú. Per
   això, cada mòbil nou, cada ordinador nou i cada esborrada de les dades del
   navegador deixaven l'app en blanc i la mestra havia de demanar que li
   tornessin a enganxar. Amb set es podia anar fent; amb vint-i-set, no.

   Ara l'adreça pot venir de `js/config.local.js`, que és el fitxer propi de
   cada app —viatja amb el seu repositori i el `sync` no el toca mai—, igual
   que ja hi anava el token. Això vol dir: aparell nou, ja connectada.

   ⚠ El que hi hagi desat MANA per sobre del fitxer, i és a posta: a qui ja
   li funciona no se li ha de moure res, i si algun dia se li ha de posar una
   adreça diferent des de Configuració, aquella ha de guanyar. El fitxer
   només omple el buit. */
try {
  if (!config.scriptUrl && typeof window.APP_SCRIPT_URL === 'string' && window.APP_SCRIPT_URL.trim()) {
    config.scriptUrl = window.APP_SCRIPT_URL.trim();
  }
} catch (e) { /* si no hi és, es demana a Configuració com s'ha fet sempre */ }
/* Els documents que llegeix el servidor, tal com els va dir l ultim cop. Aixi
   els botons de «Aspectes generals grup» i «Llistat d alumnes» ja porten al
   lloc bo abans que arribi el bootstrap. */
try {
  const _dg = localStorage.getItem('vedruna_docs_ids');
  if (_dg && !config.docsIds) config.docsIds = JSON.parse(_dg);
} catch (e) {}
let students      = [];
let observacions  = {};   // { studentId: { '1_matematiques': text, ... } }

/* ⚠ LES OBSERVACIONS D'UN NEN SORTIEN A UN ALTRE NEN, D'UNA ALTRA CLASSE
   (auditoria del 13/11/2026).

   `observacions` va pel NÚMERO de l'alumne a la llista (0, 1, 2…), i de
   llistes n'hi ha moltes: la tutoria, cada assignatura d'un altre grup, el
   grup que tria una especialista. Les observacions es carreguen per a UNA
   llista; si després la pantalla passa a una altra (el generador de
   comentaris d'una assignatura d'un altre grup, per exemple), el nen número
   0 d'ara es trobava les observacions del nen número 0 d'abans. Reproduït a
   l'app d'una especialista: el generador de «Música · 2n A» feia servir, per
   al primer nen de 2n A, les observacions del primer nen de 3r A. I d'allà
   anaven al comentari que llegeix la família.

   Ara cada cop que s'omple `observacions` s'apunta DE QUI és cada número
   (el codi permanent del nen al full, `rowId`). Qui les llegeix passa per
   `_obsDe()`, que les torna només si són del nen que hi ha ARA en aquell
   número. Si no se sap de qui són (la còpia d'arrencada del navegador, un
   full sense codis), es fa com sempre: no s'amaga res que abans es veiés. */
let _obsAmo = {};         // número d'alumne → rowId del nen de qui són
function _obsRowIdDAra(studentId) {
  const p = (typeof personal !== 'undefined' && personal) ? personal[studentId] : null;
  if (p && p.rowId !== undefined && p.rowId !== null && p.rowId !== '') return String(p.rowId);
  const st = (typeof students !== 'undefined' && students)
    ? students.find(x => String(x.id) === String(studentId)) : null;
  if (st && st.rowId !== undefined && st.rowId !== null && st.rowId !== '') return String(st.rowId);
  return null;
}
function _obsSonDAquestNen(studentId) {
  const amo = _obsAmo[studentId];
  if (amo === undefined || amo === null) return true;        // no se sap: com sempre
  const ara = _obsRowIdDAra(studentId);
  return ara === null || String(amo) === ara;
}
/* Les observacions de l'alumne que hi ha ARA en aquest número. */
function _obsDe(studentId) {
  const o = observacions ? observacions[studentId] : null;
  if (!o) return {};
  return _obsSonDAquestNen(studentId) ? o : {};
}
/* Abans d'ESCRIURE-hi: si el que hi ha en aquest número és d'un altre nen,
   es treu (no és seu), i el número queda apuntat a nom del nen d'ara. */
function _obsPrepara(studentId) {
  if (!_obsSonDAquestNen(studentId)) delete observacions[studentId];
  if (!observacions[studentId]) observacions[studentId] = {};
  const ara = _obsRowIdDAra(studentId);
  if (ara !== null) _obsAmo[studentId] = ara;
  return observacions[studentId];
}
let personal      = {};   // { studentId: { tutor1, correu1, tutor2, correu2, telefons, obs } }
/* Les caselles de text del registre que encara no han sortit cap al full.
   Es buiden totes de cop quan es canvia de grup, de pantalla o es tanca. */
const _regPendents = new Set();
function _regBuidaPendents() { [..._regPendents].forEach(f => { try { f(); } catch (e) {} }); _regPendents.clear(); }
let registreItems = [];
let registreData  = {};
let currentObsStudentId      = null;
let currentPersonalStudentId = null;
let currentFitxaStudentId    = null;

/* ============================================================
   NAVEGACIÓ
   ============================================================ */
let _currentPage = 'home';

// Pàgines que només tenen sentit si ets tutor/a d'un grup: la pàgina d'Alumnes
// (que treballa amb "els teus" alumnes) i la distribució de l'aula (un sol
// plànol de la teva classe). A l'app dels especialistes no hi surten.
const PAGINES_NOMES_TUTOR = ['alumnes', 'seients'];

// Pàgines que només són a l'app de direcció: el claustre de primària (qui
// tutoritza cada grup, qui coordina cada cicle). Als altres dos rols ni el
// botó del menú hi surt, però es tanca també aquí per si algú hi arriba per
// l'adreça (#docents) o pel botó d'enrere.
const PAGINES_NOMES_DIRECCIO = ['docents'];

function showPage(pageId, _fromPop) {
  if (typeof _regBuidaPendents === 'function') _regBuidaPendents();
  /* ⚠ UN APARTAT QUE EL ROL NO POT VEURE DEIXAVA L'ADREÇA MENTINT.

     Segona auditoria (8/9/2026). Si una tutora obria #docents —un apartat que
     només és de direcció—, aquí es redirigia a l'Inici, però l'adreça es
     quedava dient #docents i l'historial hi apuntava: a partir d'aquell
     moment el gest «enrere» s'encallava anant i venint del mateix lloc.

     Quan la redirecció ve d'un `popstate` o d'un canvi de # fet a mà,
     `_fromPop` és cert i el bloc de sota no toca l'historial. Aquí es marca
     que S'HA REDIRIGIT, i llavors l'adreça sí que s'ha d'arreglar: ha de dir
     on som de debò. */
  const _demanat = pageId;
  if (typeof esEspecialista === 'function' && esEspecialista() && PAGINES_NOMES_TUTOR.indexOf(pageId) !== -1) {
    pageId = 'home';
  }
  if (!_rolDireccio() && PAGINES_NOMES_DIRECCIO.indexOf(pageId) !== -1) {
    pageId = 'home';
  }
  /* Les eines que només té qui les ha demanades, aquí dalt amb les altres:
     redirigint més avall es deixava una entrada d'historial de més i el
     primer «enrere» semblava que no fes res (és el bug d'#docents del
     8/9/2026, trobat de nou a l'auditoria del 29/9/2026). */
  if (pageId === 'rubaval' &&
      !(typeof RubAvalUI !== 'undefined' && RubAvalUI.hiEs && RubAvalUI.hiEs())) {
    pageId = 'home';
  }
  /* Temporitzador: una altra eina que només té qui l'ha demanada. */
  if (pageId === 'temporitzador' &&
      !(typeof Temporitzador !== 'undefined' && Temporitzador.hiEs && Temporitzador.hiEs())) {
    pageId = 'home';
  }
  /* Aules lliures: una altra eina que només té qui l'ha demanada. */
  if (pageId === 'aules' &&
      !(typeof Aules !== 'undefined' && Aules.hiEs && Aules.hiEs())) {
    pageId = 'home';
  }
  /* Anàlisi del curs: una altra eina que només té qui l'ha demanada. */
  if (pageId === 'analisi' &&
      !(typeof Analisi !== 'undefined' && Analisi.hiEs && Analisi.hiEs())) {
    pageId = 'home';
  }
  /* Entrevistes (preparar-les i el resum per a ClickEdu): una altra eina que
     només té qui l'ha demanada. */
  if (pageId === 'entrevistes' &&
      !(typeof PreparaEntrevistes !== 'undefined' && PreparaEntrevistes.hiEs && PreparaEntrevistes.hiEs())) {
    pageId = 'home';
  }
  /* La meva llibreta: una altra eina que només té qui l'ha demanada. */
  if (pageId === 'llibreta' &&
      !(typeof Llibreta !== 'undefined' && Llibreta.hiEs && Llibreta.hiEs())) {
    pageId = 'home';
  }
  if (_fromPop && pageId !== _demanat) {
    try { history.replaceState({ page: pageId }, '', '#' + pageId); } catch (e) {}
  }
  document.querySelectorAll('.page-content').forEach(p => p.classList.add('page-hidden'));
  document.getElementById('page-' + pageId).classList.remove('page-hidden');
  _currentPage = pageId;
  // Gestió de l'historial: si anem a una secció interna (no home) i no venim
  // del botó "enrere", afegim una entrada perquè el gest enrere torni a home.
  if (!_fromPop) {
    try {
      if (pageId !== 'home') {
        history.pushState({ page: pageId }, '', '#' + pageId);
      } else {
        // A home, substituïm l'estat (no acumulem entrades de home)
        history.replaceState({ page: 'home' }, '', '#home');
      }
    } catch(e) {}
  }
  // títol topbar fix: sempre "2n de Primària C"
  // nav-item actiu
  document.querySelectorAll('.nav-item').forEach(el => { el.classList.remove('active'); el.removeAttribute('aria-current'); });
  const match = [...document.querySelectorAll('.nav-item')].find(el =>
    el.getAttribute('onclick') && el.getAttribute('onclick').includes("'" + pageId + "'")
  );
  /*  diu on som a qui fa servir un lector de pantalla: la
     classe  només és un color (auditoria 6/9/2026). */
  if (match) { match.classList.add('active'); match.setAttribute('aria-current', 'page'); }
  closeSidebar();
  // Alumnes, Registres i Observacions són del grup SENCER. Si venim de les
  // notes d'una assignatura desdoblada, `students` només té mitja classe:
  // s'ha de tornar a posar la llista de la tutoria abans de pintar-les.
  // (A l'app dels especialistes això no fa res: no hi ha tutoria, i el grup
  // el tria ella amb el selector de dalt.)
  if (pageId === 'alumnes')      { if (typeof _restoreTutoriaStudents === 'function') _restoreTutoriaStudents(); if (typeof _dirRenderGrupPicker === 'function') _dirRenderGrupPicker(); renderAlumnesList(); if (typeof dubtesMira === 'function') dubtesMira(); }
  if (pageId === 'registres')    { if (typeof _restoreTutoriaStudents === 'function') _restoreTutoriaStudents(); _rolRenderGrupPicker('registres'); _dirAvisRegistres(); renderRegistre(); }
  if (pageId === 'observacions') { if (typeof _restoreTutoriaStudents === 'function') _restoreTutoriaStudents(); _rolRenderGrupPicker('observacions'); _dirAvisObservacions(); if (typeof _perfilRenderObsSelector === 'function') _perfilRenderObsSelector(); renderObsGrid();
    /* Les apuntades corregint vénen a part (veure `carregaComentarisActivitats`).
       Quan arriben es torna a pintar: si no, els nens que només en tenen
       d'aquestes es veurien com a «Sense observacions». */
    carregaComentarisActivitats().then(() => {
      if (document.getElementById('page-observacions') &&
          !document.getElementById('page-observacions').classList.contains('page-hidden')) renderObsGrid();
      if (currentObsStudentId !== null && currentObsStudentId !== undefined) renderObsDrawerContent(currentObsStudentId);
    }).catch(() => {});
  }
  /* L'inici també és de la classe sencera: si no, en tornar de les notes
     d'una assignatura, els comptadors i el panell d'alumnes eren d'aquella. */
  if (pageId === 'home')         { if (typeof _restoreTutoriaStudents === 'function') _restoreTutoriaStudents(); renderHome(); }
  if (pageId === 'planning')   { renderPlanning(); if (typeof _planRefrescaVisible === 'function') _planRefrescaVisible(); }
  if (pageId === 'assoliments')  { _initAssolimentsPage(); }
  if (pageId === 'comentaris')   { initComentaris(); renderComentRubrica(); }
  /* Rúbriques d'avaluació: és una eina que només té qui l'ha demanada
     (window.EINES_RUBAVAL al seu js/personal.js). Si no la té, l'adreça
     #rubaval no l'ha de portar a una pàgina buida. */
  if (pageId === 'rubaval') RubAvalUI.obrePagina();
  if (pageId === 'eines')        renderEines();
  if (pageId === 'aules')        { if (typeof Aules !== 'undefined') Aules.obrePagina(); }
  if (pageId === 'llibreta')     { if (typeof Llibreta !== 'undefined') Llibreta.obrePagina(); }
  if (pageId === 'analisi')      { if (typeof Analisi !== 'undefined') Analisi.obrePagina(); }
  if (pageId === 'entrevistes')  { if (typeof PreparaEntrevistes !== 'undefined') PreparaEntrevistes.obrePagina(); }
  if (pageId === 'temporitzador') { if (typeof Temporitzador !== 'undefined') Temporitzador.obre(); }
  if (pageId === 'grups')        initGrups();
  if (pageId === 'seients')      initSeients();
  if (pageId === 'postits')      initPostits();
  if (pageId === 'reunions')     { if (typeof initReunions === 'function') initReunions(); try { _reuAvisEntesos(); } catch (e) {} }
  if (pageId === 'perfil')       initPerfil();
  if (pageId === 'calendari')    { renderCalendari(); }
  if (pageId === 'tasques')      renderTasques();
  if (pageId === 'horari')       { if (typeof initHorari === 'function') initHorari(); }
  if (pageId === 'docents')      { if (typeof initDocents === 'function') initDocents(); }
}

function showFitxa(studentId, _fromPop) {
  currentFitxaStudentId = studentId;
  const s = students.find(x => String(x.id) === String(studentId));
  if (!s) return;
  document.getElementById('fitxaAvatar').textContent = getInitials(s.nom);
  document.getElementById('fitxaNom').textContent    = nomAlumne(s);
  /* ⚠ De quin grup es aquest nen. Una especialista entra a divuit grups i la
     fitxa no ho deia enlloc: obria la fitxa de la Julia i no sabia si era la
     de 3r A o la de 5e B (auditoria 6/9/2026). Als tutors, que nomes en tenen
     un, no els hi surt: ja ho saben. */
  const _fSub = document.getElementById('fitxaGrupSub');
  if (_fSub) {
    const _g = (typeof senseTutoria === 'function' && senseTutoria() &&
                typeof _grupDeTreball === 'function') ? _grupDeTreball() : '';
    _fSub.textContent = _g || '';
    _fSub.style.display = _g ? '' : 'none';
  }
  // títol topbar fix — no canviar
  document.querySelectorAll('.page-content').forEach(p => p.classList.add('page-hidden'));
  document.getElementById('page-fitxa').classList.remove('page-hidden');
  _currentPage = 'fitxa';
  if (!_fromPop) {
    try { history.pushState({ page: 'fitxa', studentId }, '', '#fitxa'); } catch(e) {}
  }
  closeSidebar();
  renderFitxa(studentId);
}

// Tanca qualsevol modal/panell/menú obert. Retorna true si n'ha tancat algun.
function _tancaObertsPerEnrere() {
  // Menú lateral obert
  const sidebar = document.querySelector('.sidebar.open, #sidebar.open');
  if (sidebar) { if (typeof closeSidebar === 'function') closeSidebar(); return true; }
  // Qualsevol modal-overlay obert (el darrer obert primer)
  const oberts = [...document.querySelectorAll('.modal-overlay.open, .panel-overlay.open')];
  if (oberts.length) {
    const ultim = oberts[oberts.length - 1];
    /* ⚠ EL GEST «ENRERE» LLENÇAVA EL QUE S'ESTAVA ESCRIVINT.

       Trobat a l'auditoria del 6/9/2026: aquí es treia la classe `open` i
       prou. La finestra desapareixia sense fer la neteja que fa el seu botó
       de tancar —i, sobretot, sense preguntar res: al mòbil, un gest cap
       enrere sense voler et podia esborrar una observació a mig escriure.
       Ara es prem el seu propi botó de tancar, com fa la tecla Escape: la
       finestra que hagi de preguntar alguna cosa, la pregunta. */
    if (typeof _finestraTanca === 'function') _finestraTanca(ultim);
    else { ultim.classList.remove('open'); document.body.style.overflow = ''; }
    return true;
  }
  return false;
}

// Gestor del botó/gest "enrere" del mòbil
function _onPopState(e) {
  // 1) Si hi ha coses obertes (modals, menú), tanca-les primer i no naveguis
  if (_tancaObertsPerEnrere()) {
    // Reposem una entrada perquè el següent "enrere" torni a funcionar
    try { history.pushState({ page: _currentPage }, '', '#' + _currentPage); } catch(err) {}
    return;
  }
  // 2) Determina on tornar segons l'estat de l'historial
  const st = e.state || {};
  const desti = st.page || 'home';
  if (desti === 'fitxa' && st.studentId != null) {
    showFitxa(st.studentId, true);
  } else if (desti === 'docents') {
    // Docents té eines a dins (llistat, coordinació): l'enrere ha de tornar
    // a la portada de l'apartat, no fer-ne fora d'una revolada.
    showPage('docents', true);
    if (typeof docentsVista === 'function') docentsVista(st.vista || 'hub', true);
  } else if (desti === 'home') {
    // Ja tornem a home (o hi som): mostra home sense afegir historial
    showPage('home', true);
  } else {
    showPage(desti, true);
  }
}

/* ⚠ REFRESCAR ET TREIA D'ON ERES.

   Trobat a l'auditoria del 6/9/2026. L'app ja escriu l'apartat a l'adreça
   (#registres, #planning…) quan hi entres —per això el botó d'enrere va—,
   però en arrencar l'ignorava i sempre et deixava a l'Inici. O sigui: F5 al
   mig d'una feina, o desar-se l'adreça d'un apartat a les preferides, o el
   navegador del mòbil que recarrega sol la pestanya en tornar-hi, i a
   començar de nou pel menú. Ara torna on eres.

   Només s'accepten apartats que existeixen de debò i que aquest rol pot
   veure: `showPage` ja fa fora els que no toquen. La fitxa d'un alumne NO
   es recupera a posta —quan arrenca l'app encara no hi ha la llista
   d'alumnes, i portaria a una fitxa buida. */
function _apartatDeLAdreca() {
  let h = '';
  try { h = String(location.hash || '').replace('#', '').trim(); } catch (e) { return ''; }
  if (!h || h === 'home' || h === 'fitxa') return '';
  if (!/^[a-z0-9-]{1,30}$/.test(h)) return '';
  try { if (!document.getElementById('page-' + h)) return ''; } catch (e) { return ''; }
  return h;
}

// Inicialitza la gestió d'historial (crida-ho un cop a l'arrencada)
function _initHistoryNav() {
  const apartat = _apartatDeLAdreca();
  try {
    // Estat inicial = l'apartat de l'adreça, o l'Inici
    history.replaceState({ page: apartat || 'home' }, '', '#' + (apartat || 'home'));
  } catch(e) {}
  window.addEventListener('popstate', _onPopState);
  /* I si algú escriu l'apartat a la barra d'adreces amb l'app ja oberta
     (canviar només el # no recarrega res), que hi vagi igualment. Si ja hi
     som no es toca: `showPage` torna a pintar-ho tot i es perdria el que
     s'estigués fent. */
  window.addEventListener('hashchange', () => {
    const a = _apartatDeLAdreca() || 'home';
    if (a !== _currentPage) { try { showPage(a, true); } catch (e) {} }
    /* ⚠ CANVIAR EL # A MÀ TRENCAVA L'ENRERE PER SEMPRE.

       Segona auditoria (8/9/2026). El navegador afegeix una entrada
       d'historial quan canvia el #, però amb l'estat a `null`; com que aquí
       es crida `showPage(a, true)` —que a posta no toca l'historial—, aquell
       `null` s'hi quedava. A partir d'aquell moment, `_onPopState` no sabia
       de quin apartat venia i l'enrere anava sempre a l'Inici amb l'adreça
       d'un altre apartat.

       Es marca l'entrada amb l'apartat on som de debò: l'historial torna a
       tenir sentit i l'enrere torna a funcionar. */
    try {
      if (!history.state || history.state.page !== _currentPage) {
        history.replaceState({ page: _currentPage }, '', '#' + _currentPage);
      }
    } catch (e) {}
  });
  if (apartat) { try { showPage(apartat, true); } catch (e) {} }
}

/* ============================================================
   SIDEBAR
   ============================================================ */
/* El desplegable del menú va desaparèixer amb la pàgina d'Eines (v296) i
   amb ell l'única secció que es plegava. Si algun dia n'hi torna a haver
   una, la funció era aquesta: mira el git. */

/* ============================================================
   LA PÀGINA D'EINES (una targeta per eina)
   ============================================================
   El botó «Eines» del menú obre una pàgina amb una targeta per eina. Fins
   a la v295 hi havia un desplegable al menú i això era opcional; des de la
   v296 és l'única manera, per a tothom i sense cap interruptor.

   ⚠ La llista de targetes NO és aquí escrita a mà: surt dels botons que hi
   ha a `#einesItems` de l'index.html, una llista amagada que és on viu de
   debò quines eines hi ha. Així una eina nova hi apareix sola, i les que
   aquesta mestra no té (la distribució de l'aula a una especialista, les
   rúbriques o les aules lliures a qui no les ha demanades) no hi surten,
   perquè el seu botó ja està amagat. */
const EINES_DESC = {
  grups:      'Reparteix la classe en grups equilibrats amb les condicions que hi posis.',
  comentaris: 'Omple la rúbrica i et surt el comentari de l\'informe.',
  seients:    'Munta les taules, reparteix els alumnes i evita repetir parelles.',
  reunions:   'Marca quan tens lliure, envia l\'enllaç i cada família tria la seva hora.',
  postits:    'Apunta idees ràpid. Es guarden soles.',
  rubaval:    'Els teus criteris, amb el pes que vulguis. La nota va al registre.',
  aules:      'Quines aules auxiliars s\u00f3n buides ara, i fins a quina hora.',
  temporitzador: 'Un compte enrere gran, per projectar: «cinc minuts i recollim».',
  llibreta:   'El que no vols oblidar, apuntat per dies. Es busca, i d\'una línia en surt una tasca o un event.',
  analisi:    'Com va la classe, en gràfics: qui aprova, qui no, què costa més i qui cal mirar.',
  entrevistes: 'Prepara cada entrevista, apunta el que es parla i en surt el text per a ClickEdu.',
};

function renderEines() {
  const cont = document.getElementById('einesGraella');
  if (!cont) return;
  const font = document.getElementById('einesItems');
  const botons = font ? [...font.querySelectorAll('.nav-item')] : [];
  let html = '';
  botons.forEach(el => {
    if (el.style.display === 'none') return;   // una eina que aquesta mestra no té
    const crida = el.getAttribute('onclick') || '';
    const quin = crida.match(/showPage\('([a-z]+)'\)/);
    if (!quin) return;
    const svg = el.querySelector('svg');
    const titol = (el.textContent || '').trim();
    const desc = EINES_DESC[quin[1]] || '';
    html += '<button type="button" class="eina-card" onclick="showPage(\'' + quin[1] + '\')">' +
            '<span class="eina-card-icona">' + (svg ? svg.outerHTML : '') + '</span>' +
            '<span class="eina-card-titol">' + escapeHtml(titol) + '</span>' +
            '<span class="eina-card-desc">' + escapeHtml(desc) + '</span>' +
            '</button>';
  });
  if (!html) html = '<p class="eines-buit">Ara mateix no tens cap eina activada.</p>';
  /* I l'última, sempre: la que no és una eina sinó una manera de demanar-ne
     una. Es pinta a posta més fluixa que les altres —vora de ratlletes, sense
     fons— perquè no sembli una eina més i no competeixi amb les que de debò
     fan alguna cosa. */
  html += '<button type="button" class="eina-card eina-card-idea" onclick="obreIdea()">' +
          '<span class="eina-card-icona">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14"/></svg>' +
          '</span>' +
          '<span class="eina-card-titol">Tinc una idea!</span>' +
          '<span class="eina-card-desc">Explica\'ns què et faria servei i li arribarà a en Pol.</span>' +
          '</button>';
  cont.innerHTML = html;
}

/* ============================================================
   «TINC UNA IDEA!»
   ------------------------------------------------------------
   La targeta fluixa del final de la pàgina d'Eines. La mestra hi
   explica el que li faria servei —una eina nova, o una cosa que li
   aniria millor d'una altra manera— i a en Pol li arriba un correu,
   igual que quan demana una actualització de la llista.

   ⚠ Aquí no hi ha cap llista de la qual triar: per això no es marca
   enlloc com a «demanada». Se'n poden enviar tantes com vulgui. */
function obreIdea() {
  const t = document.getElementById('ideaText');
  if (t) t.value = '';
  document.getElementById('ideaOverlay').classList.add('open');
  setTimeout(() => { if (t) t.focus(); }, 60);
}
function tancaIdea() {
  document.getElementById('ideaOverlay').classList.remove('open');
}

async function ideaEnvia() {
  if (typeof _unSolCop === 'function') return _unSolCop('ideaEnvia', _ideaEnviaFer);
  return _ideaEnviaFer();
}
async function _ideaEnviaFer() {
  const camp = document.getElementById('ideaText');
  const idea = ((camp && camp.value) || '').trim();
  if (!idea) {
    showToast('Explica-la una mica i te l\'envio', 'error');
    if (camp) camp.focus();
    return;
  }
  if (!config.scriptUrl) {
    showToast('Cal estar connectat per enviar-la', 'error');
    return;
  }
  /* Nom I COGNOM: al claustre hi ha mestres que es diuen igual. */
  const p = (typeof _perfil !== 'undefined' && _perfil) ? _perfil : {};
  const qui = [(p.nom || '').trim(), (p.cognom || '').trim()]
    .filter(x => x).join(' ');
  try {
    const r = await appsScriptPost({ action: 'enviaIdea', qui: qui, idea: idea });
    if (!r || !r.ok) throw new Error((r && r.error) || 'no s\'ha pogut enviar');
    tancaIdea();
    showToast('Enviada ✓ En Pol ja la té', 'success');
  } catch (e) {
    /* No es tanca la finestra: el que ha escrit s'hi queda i ho pot tornar
       a provar sense haver-ho de reescriure. */
    showToast('No s\'ha pogut enviar: ' + ((typeof errorHuma === 'function' ? errorHuma(e) : (e && e.message) || '') || 'prova-ho més tard'), 'error');
  }
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebarOverlay').classList.toggle('open');
}
function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('open');
}

/* ============================================================
   DRAWER GESTIONAR ALUMNES
   ============================================================ */
function openPanel() {
  document.getElementById('panelOverlay').classList.add('open');
  document.body.style.overflow = 'hidden';
  renderPanelStudents(students);
}
function closePanel() {
  document.getElementById('panelOverlay').classList.remove('open');
  document.body.style.overflow = '';
  // Refresca la llista pàgina alumnes si és visible
  if (!document.getElementById('page-alumnes').classList.contains('page-hidden')) renderAlumnesList();
}

/* ============================================================
   DRAWER DADES PERSONALS
   ============================================================ */
/* Una foto del que hi ha ara als camps de la fitxa. Es compara amb la de
   quan es va obrir per saber que ha tocat la mestra de debo. */
let _fitxaOriginal = null;
function _fitxaFoto() {
  const v = id => { const e = document.getElementById(id); return e ? (e.type === 'checkbox' ? e.checked : e.value) : null; };
  return JSON.stringify({
    obs: v('pObs'), pi: v('pPICheck'), piA: (typeof _piAssigs !== 'undefined' ? _piAssigs.slice() : []),
    am: v('pAMCheck'), amA: (typeof _amAssigs !== 'undefined' ? _amAssigs.slice() : []),
    especific: v('pEspecific'), eapC: v('pEAPCheck'), eap: v('pEAP'),
    sm: v('pSeatMestre'), sp: v('pSeatPorta'), sf: v('pSeatFinestra'), sx: v('pSeatFixat'),
    inc: (typeof _seatIncompatibles !== 'undefined' ? _seatIncompatibles.slice() : []),
  });
}

async function openPersonalDrawer(studentId) {
  /* ⚠ El rètol de què ha passat s'ha de netejar SEMPRE en obrir. En Pol,
     5/9/2026: «quan obres el full de dades, ja comença amb el missatge
     desant». Hi quedava el de l'última vegada, i llavors no vol dir res:
     ni quan diu que desa ni quan diu que ja està. */
  /* ⚠ Si quedava una desada per sortir del nen D'ABANS, es fa ara, abans de
     canviar de nen (14/11/2026). Aquí s'aturava el rellotge i prou: passar al
     calaix del nen següent dins del quart de segon perdia l'últim canvi. */
  if (_fitxaDesaTemps) {
    clearTimeout(_fitxaDesaTemps); _fitxaDesaTemps = null;
    if (currentPersonalStudentId !== null) { try { _fitxaDesaAra(); } catch (e) {} }
  }
  _fitxaEstat('');
  currentPersonalStudentId = studentId;
  const s = students.find(x => String(x.id) === String(studentId));
  /* `nomAlumne()` i no `s.nom`: és qui hi posa el número quan la classe té dos
     «Clara Vidal Roca». La targeta i la fitxa ja ho feien; aquests tres llocs
     no, i es podia obrir la fitxa d'un nen creient que era la de l'altre
     (segona auditoria, 8/9/2026). */
  document.getElementById('personalDrawerName').textContent = s ? nomAlumne(s) : '—';
  fillPersonalForm(personal[studentId] || {});
  /* Com estava la fitxa en obrir-la. Serveix per enviar NOMES el que la
     mestra canvii: si s envia tot, es reescriu a sobre del que l escola
     hagi tocat al full compartit mentrestant (auditoria 6/9/2026). */
  _fitxaOriginal = _fitxaFoto();
  document.getElementById('personalOverlay').classList.add('open');
  document.body.style.overflow = 'hidden';
  if (!personal[studentId] && config.scriptUrl) {
    try {
      const s2 = students.find(x => String(x.id) === String(studentId));
      const rowId = s2 ? (s2.rowId || studentId) : studentId;
      const r = await appsScriptGet({ action: 'getPersonal', studentId: rowId });
      if (r.ok) { personal[studentId] = r.dades; fillPersonalForm(r.dades); _fitxaOriginal = _fitxaFoto(); }
    } catch (_) {}
  }
}
// Assignatures per a PI/AM
const PIAM_ASSIGS = ['Matemàtiques','Català','Castellà','Medi','Anglès','Música','Ed. Física','Plàstica'];
let _piAssigs = [];  // assignatures marcades amb PI
let _amAssigs = [];  // assignatures marcades amb AM

function fillPersonalForm(d) {
  _omplintFitxa = true;
  try { _fillPersonalForm(d); } finally { _omplintFitxa = false; }
}
function _fillPersonalForm(d) {
  // El gènere: l'única dada de l'alumne que es tria aquí. La resta ve dels
  // documents de l'escola i només es mostra.
  var g = document.getElementById('pGenere');
  if (g) {
    var st = students.filter(function (x) { return x.id === currentPersonalStudentId; })[0];
    g.value = (st && st.genere === 'f') ? 'f' : 'm';
  }
  /* Els contactes de la família. Des del 5/9/2026 no són «mare» i «pare»:
     l'escola parla de tutor 1 i tutor 2, que no sempre és això. Surten del
     full de la secretaria i aquí NOMÉS es miren. */
  document.getElementById('pTutor1').value   = d.tutor1   || '';
  document.getElementById('pCorreu1').value  = d.correu1  || '';
  document.getElementById('pTutor2').value   = d.tutor2   || '';
  document.getElementById('pCorreu2').value  = d.correu2  || '';
  document.getElementById('pTelefons').value = d.telefons || '';
  document.getElementById('pObs').value       = d.obs       || '';
  document.getElementById('pEspecific').value = d.especific || '';

  // Informe de l'EAP
  const eap = d.eap || '';
  document.getElementById('pEAPCheck').checked = !!(eap && eap.trim());
  document.getElementById('pEAP').value = eap;
  document.getElementById('pEAPWrap').style.display = (eap && eap.trim()) ? 'block' : 'none';

  // Condicions de seient
  const seient = d.seient || {};
  document.getElementById('pSeatMestre').checked   = !!seient.mestre;
  document.getElementById('pSeatPorta').checked    = !!seient.llunyPorta;
  document.getElementById('pSeatFinestra').checked = !!seient.llunyFinestra;
  document.getElementById('pSeatFixat').checked    = !!seient.fixat;
  _toggleSeatFixat();
  // Companys incompatibles: desats per rowId, els convertim a id actual
  _seatIncompatibles = [];
  if (seient.noAmb && seient.noAmb.length) {
    seient.noAmb.forEach(rowId => {
      const comp = students.find(s => {
        const sRow = (personal[s.id] && personal[s.id].rowId) || s.rowId;
        return String(sRow) === String(rowId);
      });
      if (comp) _seatIncompatibles.push(comp.id);
    });
  }
  _renderIncompatibles();

  // PI / AM: la cadena guardada és una llista d'assignatures separades per '|'
  _piAssigs = d.pi ? d.pi.split('|').filter(Boolean) : [];
  _amAssigs = d.am ? d.am.split('|').filter(Boolean) : [];
  document.getElementById('pPICheck').checked = _piAssigs.length > 0;
  document.getElementById('pAMCheck').checked = _amAssigs.length > 0;
  document.getElementById('pPIAssigWrap').style.display = _piAssigs.length > 0 ? 'block' : 'none';
  document.getElementById('pAMAssigWrap').style.display = _amAssigs.length > 0 ? 'block' : 'none';
  _renderPIAMAssigs('pi');
  _renderPIAMAssigs('am');
}

function _togglePIAM(tipus) {
  const checked = document.getElementById(tipus === 'pi' ? 'pPICheck' : 'pAMCheck').checked;
  document.getElementById(tipus === 'pi' ? 'pPIAssigWrap' : 'pAMAssigWrap').style.display = checked ? 'block' : 'none';
  if (!checked) { // desmarcar → buida les assignatures
    if (tipus === 'pi') _piAssigs = []; else _amAssigs = [];
  }
  _renderPIAMAssigs(tipus);
}

function _toggleEAP() {
  const checked = document.getElementById('pEAPCheck').checked;
  document.getElementById('pEAPWrap').style.display = checked ? 'block' : 'none';
  if (!checked) document.getElementById('pEAP').value = '';
}

function _toggleSeatFixat() {
  const checked = document.getElementById('pSeatFixat').checked;
  const hint = document.getElementById('pSeatFixatHint');
  if (hint) hint.style.display = checked ? 'block' : 'none';
  _fitxaCanviada();
}

// Companys amb qui l'alumne actual no pot seure (llista d'ids)
let _seatIncompatibles = [];

// Renderitza les etiquetes i el selector de companys incompatibles
function _renderIncompatibles() {
  const cont = document.getElementById('pSeatIncompatibles');
  const sel = document.getElementById('pSeatIncompatSel');
  if (!cont || !sel) return;
  const currentId = currentPersonalStudentId;

  // Etiquetes dels ja seleccionats
  cont.innerHTML = _seatIncompatibles.map(id => {
    const s = students.find(x => x.id === id);
    const nom = s ? s.nom : '(?)';
    return `<span class="seient-incompat-tag">${escapeHtml(nom)}<button type="button" onclick="_treureIncompatible(${id})" title="Treure">×</button></span>`;
  }).join('');

  // Opcions del selector: tots els companys menys ell mateix i els ja triats
  const opcions = students
    .filter(s => s.id !== currentId && !_seatIncompatibles.includes(s.id))
    .map(s => `<option value="${s.id}">${escapeHtml(nomAlumne(s))}</option>`)
    .join('');
  sel.innerHTML = '<option value="">+ Afegir company…</option>' + opcions;
}

function _afegirIncompatible() {
  const sel = document.getElementById('pSeatIncompatSel');
  const id = parseInt(sel.value);
  if (isNaN(id)) return;
  if (!_seatIncompatibles.includes(id)) _seatIncompatibles.push(id);
  _renderIncompatibles();
  _fitxaCanviada();
}

function _treureIncompatible(id) {
  _seatIncompatibles = _seatIncompatibles.filter(x => x !== id);
  _renderIncompatibles();
  _fitxaCanviada();
}

// Assignatures per a PI/AM segons el curs de l'alumne que s'està editant.
// El curs es dedueix del grup carregat (tutoria o el grup en edició).
function _piamAssigsDelCurs() {
  // Grup actual: el de tutoria o l'últim grup carregat
  let grup = null;
  if (typeof _tutoriaGrup !== 'undefined' && _tutoriaGrup) grup = _tutoriaGrup;
  if (typeof _grupStudentsCarregat !== 'undefined' && _grupStudentsCarregat) {
    const g = _grupStudentsCarregat.split('|')[0];
    if (g) grup = g;
  }
  if (grup) {
    const curs = grup.split(' ')[0]; // "4t B" → "4t"
    if (typeof PERFIL_ASSIGS_PER_CURS !== 'undefined' && PERFIL_ASSIGS_PER_CURS[curs]) {
      return PERFIL_ASSIGS_PER_CURS[curs];
    }
  }
  // Reserva: llista genèrica
  return PIAM_ASSIGS;
}

/* ⚠ UN CLIC DESCUIDAT TREIA UNA ASSIGNATURA DEL PI DEL FULL COMPARTIT.

   Trobat a la segona auditoria (8/9/2026). Tot l'apartat «Atenció a la
   diversitat» ve del document de l'escola i és de només mirar: la casella
   «PI» ja és `disabled` a l'HTML. Però els botons de les assignatures no ho
   eren. Un clic a sobre en treia una de la llista sense dir res, sense cap
   rètol de «Desant…», i el següent canvi que la mestra fes a la fitxa
   (marcar una casella de seient, per exemple) pujava el PI mutilat al full
   compartit que veu tot el claustre.

   Ara són etiquetes, no botons: el que digui el document de l'escola, mana. */
function _renderPIAMAssigs(tipus) {
  const wrap = document.getElementById(tipus === 'pi' ? 'pPIAssigs' : 'pAMAssigs');
  if (!wrap) return;
  const sel = tipus === 'pi' ? _piAssigs : _amAssigs;
  const assigs = _piamAssigsDelCurs();
  const nom = tipus === 'pi' ? 'PI' : 'AM';
  wrap.innerHTML = assigs.map(a => {
    const te = sel.includes(a);
    const titol = (te ? a + ' té ' + nom : a + ' no té ' + nom) +
                  ', segons el document de l\'escola. Aquí només es pot mirar.';
    return `<button type="button" disabled aria-disabled="true" class="pi-am-assig-btn ${te?'active':''}" title="${escapeHtml(titol)}">${escapeHtml(a)}</button>`;
  }).join('');
}

/* Es queda per si algun handler antic la crida: ha de no tocar res i dir per què. */
function _togglePIAMAssig(tipus, assig) {
  if (typeof showToast === 'function') {
    showToast('El PI i l\'AM surten del document de l\'escola: aquí només es poden mirar.', 'info');
  }
}
function closePersonalDrawer() {
  /* ⚠ Si quedava una desada per sortir, es fa ARA. És literalment el que li
     va passar a en Pol: canviar el gènere i tancar de seguida. Mig segon de
     marge i s'hauria perdut. */
  if (_fitxaDesaTemps) { clearTimeout(_fitxaDesaTemps); _fitxaDesaTemps = null; _fitxaDesaAra(); }
  document.getElementById('personalOverlay').classList.remove('open');
  document.body.style.overflow = '';
  currentPersonalStudentId = null;
}
/* El botó "Dades de contacte alumnes" encara no té document. Però un botó
   que no fa res és el pitjor que hi pot haver: la mestra hi clica, no passa
   res, i deixa de fiar-se de tota l'app. O sigui que, mentre no en tingui,
   diu que no en té. */
function _dadesContacte() {
  const msg = 'Aquest botó encara no té document. Digues-li al Pol quin ha de ser i l\'hi posem.';
  if (typeof showToast === 'function') showToast(msg, 'info');
  else alert(msg);
}

/* Treu l alumne des del calaix. És el mateix esborrat de sempre; només
   canvia des d on es demana, perquè el botó de "Gestionar alumnes" ja no hi
   és. */
async function _esborraDesDelCalaix() {
  const id = currentPersonalStudentId;
  const st = students.filter(function (x) { return x.id === id; })[0];
  const nom = st ? st.nom : "aquest alumne";

  /* ⚠ AIXÒ NO POT PROMETRE UNA COSA QUE NO FARÀ.

     Trobat a l'auditoria del 6/9/2026: el missatge deia «Perdràs les seves
     observacions i entrevistes, i no es pot desfer», i en canvi l'alumne
     TORNAVA a sortir en recarregar. Quan la llista ve del full «Grups» de
     l'escola —que és el cas de qualsevol tutora, especialista o direcció—
     l'app no pot treure ningú de la classe: la llista la fa la secretaria.

     Val més dir-ho que fer veure que s'ha esborrat una cosa que hi continua
     sent. Només es deixa treure de la llista quan els alumnes són del full
     PERSONAL de la mestra, que és l'únic cas en què això s'aguanta. */
  const _delFullCompartit = (typeof _grupDeTreball === 'function' && _grupDeTreball()) ||
                            (typeof _tutoriaGrup !== 'undefined' && _tutoriaGrup);
  if (_delFullCompartit) {
    showToast('Els alumnes de ' + _delFullCompartit + ' surten del full de l\'escola: des d\'aquí no se\'n pot treure cap. ' +
              'Si algú ja no és a la classe, digues-ho a secretaria i desapareixerà sol.', 'error');
    return;
  }

  if (!confirm('Treure ' + nom + ' de la llista?\n\nPerdràs les seves observacions i entrevistes, i no es pot desfer.')) return;
  if (typeof closePersonalDrawer === "function") closePersonalDrawer();
  /* ⚠ Dues confirmacions seguides per a la mateixa cosa, i la segona («Eliminar
     aquest alumne?») deia menys que la primera: qui hi arribava ja no llegia i
     hi clicava a sobre (auditoria 6/9/2026). `deleteStudent` la fa per als
     altres camins; aquí es diu que ja s'ha preguntat. */
  await deleteStudent(id, true);
}

/* ============================================================
   LA FITXA DE L'ALUMNE ES DESA SOLA
   ------------------------------------------------------------
   En Pol, 5/9/2026: «canviava el gènere i tancava la finestra pensant que
   es guardava sol». I és el que qualsevol farà: de tota la fitxa només
   se'n poden tocar quatre coses —el gènere i les condicions del lloc—, la
   resta és de només mirar, i baixar fins al final a buscar un botó per a
   una casella que has clicat a dalt no se li acut a ningú.

   Per això no hi ha botó: es desa sol i es diu que s'ha desat. Un botó de
   Guardar en una pantalla que es desa sola és pitjor que no tenir-ne, perquè
   qui el vegi pensarà que sense clicar-lo no s'ha desat res.

   S'espera mig segon abans d'enviar: marcar tres caselles seguides és una
   sola desada, no tres. I en tancar es desa el que quedi pendent, que és
   exactament el que li va passar a ell.
   ============================================================ */

let _fitxaDesaTemps = null;
let _fitxaDesant = false;

function _fitxaEstat(text, mena) {
  const el = document.getElementById('personalDesatEstat');
  if (!el) return;
  el.textContent = text;
  el.className = 'personal-desat' + (mena ? ' ' + mena : '');
}

/* MENTRE S'OMPLE EL FORMULARI, RES NO COMPTA COM UN CANVI.

   En Pol, 5/9/2026: «quan obres el full de dades, ja comença amb el missatge
   desant». No era només el rètol: `fillPersonalForm()` crida
   `_toggleSeatFixat()` per ensenyar o amagar un avís, i aquell cridava
   `_fitxaCanviada()`. O sigui que OBRIR la fitxa d'un alumne ja la marcava
   com a canviada i, un quart de segon després, l'app escrivia al full
   compartit sense que ningú hagués tocat res.

   Es posa la marca aquí i no al `_toggleSeatFixat` a posta: així també val
   per a qualsevol altra cosa que un dia s'afegeixi a omplir el formulari. */
let _omplintFitxa = false;

/* ⚠ TANCAR L'APP AMB FEINA A MIG DESAR.

   Trobat a l'auditoria del 6/9/2026: si es recarregava la pàgina dins del
   quart de segon del desat automàtic, el canvi de la fitxa es perdia sense
   dir res —i a tota l'app no hi havia cap `beforeunload`.

   Ara el navegador pregunta si de debò vol marxar quan hi ha res a mig
   desar: la fitxa esperant, una desada en marxa, o coses a la cua del que
   no s'ha pogut pujar. Si no hi ha res pendent no pregunta mai: un avís que
   surt sempre és un avís que ningú no llegeix. */
function _hiHaFeinaAMigDesar() {
  if (typeof _regPendents !== 'undefined' && _regPendents.size) return true;
  if (_fitxaDesaTemps || _fitxaDesant) return true;
  if (typeof _pendents !== 'undefined' && _pendents.length) return true;
  if (typeof _casellesHiHa === 'function' && _casellesHiHa()) return true;
  /* ⚠ UNA OBSERVACIÓ A MIG ESCRIURE ES PERDIA EN RECARREGAR SENSE DIR RES.

     Segona auditoria (8/9/2026). Aquí es miraven el registre, la fitxa i la
     cua de pendents, però no el quadre d'observacions, que és on la mestra
     escriu els textos més llargs. Un F5 sense voler i el text volava. */
  try {
    const _ov = document.getElementById('addObsOverlay');
    const _ta = document.getElementById('obsText');
    if (_ov && _ov.classList.contains('open') && _ta &&
        String(_ta.value || '').trim() !== String(_obsTextOriginal || '').trim()) return true;
  } catch (e) {}
  return false;
}
/* ⚠ EL QUE S'ACABA D'ESCRIURE, A LA CUA ABANS QUE LA PÀGINA MARXI (14/11/2026).

   Les caselles esperen una mica abans de desar (per no enviar cada lletra).
   Si en aquell instant es recarrega, es tanca la pestanya o —al mòbil— es
   passa a una altra app, aquell últim valor no arribava enlloc: l'avís de
   «segur que vols sortir?» no surt al mòbil, i a l'ordinador molta gent el
   passa sense llegir. Ara, quan la pàgina s'amaga o se'n va, el que estava
   esperant es posa de seguida a la cua —que es guarda al navegador— i surt
   cap al full la propera vegada que s'obri l'app. */
function _buidaElQueEspera() {
  try { if (typeof _regPendents !== 'undefined') Array.from(_regPendents).forEach(function (f) { try { f(); } catch (e) {} }); } catch (e) {}
  try { if (typeof _notesBuidaTecles === 'function') _notesBuidaTecles(); } catch (e) {}
  // El planning, les tasques, els assoliments… que esperaven el seu segon.
  try { _debounceBuida(); } catch (e) {}
  try {
    if (_fitxaDesaTemps && currentPersonalStudentId !== null) {
      clearTimeout(_fitxaDesaTemps); _fitxaDesaTemps = null; _fitxaDesaAra();
    }
  } catch (e) {}
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('pagehide', _buidaElQueEspera);
  document.addEventListener('visibilitychange', function () { if (document.hidden) _buidaElQueEspera(); });
  window.addEventListener('beforeunload', function (e) {
    _buidaElQueEspera();
    if (!_hiHaFeinaAMigDesar()) return;
    e.preventDefault();
    e.returnValue = '';
    return '';
  });
}

/* Ho crida qualsevol de les coses que es poden tocar. */
function _fitxaCanviada() {
  if (_omplintFitxa) return;
  if (currentPersonalStudentId === null) return;
  _fitxaEstat('Desant…');
  if (_fitxaDesaTemps) clearTimeout(_fitxaDesaTemps);
  /* Prou curt perquè sembli immediat i prou llarg perquè marcar tres
     caselles seguides sigui una sola desada i no tres. */
  _fitxaDesaTemps = setTimeout(function () { _fitxaDesaTemps = null; _fitxaDesaAra(); }, 250);
}

/* ⚠ EL DESAT AUTOMÀTIC DE LA FITXA PERDIA CANVIS (auditoria del 14/11/2026).

   Dues maneres, totes dues amb el servidor trigant el que triga (un segon i
   mig) i una mestra que va de pressa:
     · marcar una casella, marcar-ne una altra i tancar: la segona desada
       s'esperava que acabés la primera, i quan hi tornava el calaix ja era
       tancat i no desava res;
     · canviar el gènere i una casella, i obrir el nen següent: el gènere es
       desava primer i, en acabar, la resta es LLEGIA DE LA PANTALLA —que ja
       ensenyava l'altre nen. El canvi no es desava i la còpia del primer nen
       quedava amb les dades del segon.

   Ara, en el moment de desar es fa una FOTO del que hi ha escrit i de quin
   nen és (`_fitxaPrenFoto`), sense esperar res. El que viatja és la foto, i
   les fotos s'envien una darrere l'altra, en ordre (`_fitxaCua`). Tancar el
   calaix o obrir-ne un altre ja no hi pot fer res. */
let _fitxaEnMarxa = 0;
let _fitxaCua = Promise.resolve();
async function _fitxaDesaAra() {
  if (currentPersonalStudentId === null) return;
  const idMeu = currentPersonalStudentId;
  const _st = students.filter(function (x) { return x.id === idMeu; })[0];
  const _nom = _st ? _st.nom : '';
  const _encaraHiSoc = () => currentPersonalStudentId === idMeu;
  _fitxaEnMarxa++; _fitxaDesant = true;
  try {
    await savePersonalDrawer(true);                 // true = no tanquis la finestra
    /* Sense connexió, el canvi es queda al navegador i prou. Dir «Desat ✓»
       seria mentir-li: quan obrís l'app en un altre lloc no hi seria. */
    if (_encaraHiSoc() && _fitxaEnMarxa <= 1 && !_fitxaDesaTemps) {
      _fitxaEstat(config.scriptUrl ? 'Desat ✓' : 'Desat només en aquest ordinador',
                  config.scriptUrl ? 'ok' : 'mal');
    }
  } catch (e) {
    /* Si no s'ha pogut desar s'ha de veure AQUÍ i quedar-s'hi: un toast que
       marxa sol, en una pantalla que es desa sola, no el llegirà ningú. */
    if (_encaraHiSoc()) _fitxaEstat('No s\'ha pogut desar', 'mal');
    /* ...però si ja ha tancat la finestra (o ja mira un altre nen), aquell
       rètol no el veurà mai. Com que ara es desa en segon pla, la resposta
       pot arribar amb el calaix tancat: llavors sí que s'ha de cridar.
       Callar seria el pitjor: hauria tancat convençuda que ja estava. */
    const _obert = document.getElementById('personalOverlay');
    if ((!_obert || !_obert.classList.contains('open') || !_encaraHiSoc()) && typeof showToast === 'function') {
      showToast('No s\'ha pogut desar el canvi de ' + (_nom || 'l\'alumne') +
                '. Torna a obrir la seva fitxa.', 'error');
    }
  } finally {
    _fitxaEnMarxa = Math.max(0, _fitxaEnMarxa - 1);
    if (!_fitxaEnMarxa) _fitxaDesant = false;
  }
}

/* EL GÈNERE VA AL FULL DE GRUPS, COM TOTA LA RESTA DE LA FITXA.

   En Pol, 5/9/2026: «entrar el gènere dels nens i el desat automàtic no
   funciona bé, alguns els desa de cop, altres tarda molt, d'altres ni els
   desa… i pel que veig no s'està guardant al full de grups».

   Tenia raó i eren tres coses alhora, totes del mateix camí:

   · anava per `saveStudents()`, que escriu la llista del full PERSONAL de la
     mestra i no toca la columna Gènere del full de grups compartit. O sigui
     que al full de grups no hi arribava mai;
   · `saveStudents()` fa DUES crides al servidor (la llista i la còpia al
     registre) per a un canvi d'una casella: d'aquí que de vegades es desés
     de seguida i de vegades trigués;
   · i l'error se'l menjava un `catch` buit, o sigui que el rètol deia
     «Desat ✓» encara que no s'hagués desat res.

   Ara va pel mateix camí que la resta de la fitxa —una sola escriptura al
   full de grups, la mateixa que fa el botó de la llista— i si falla, es
   diu. */
async function _desaGenereAlGrup(id, genere) {
  const grup = (typeof _tutoriaGrup !== 'undefined' && _tutoriaGrup) ? _tutoriaGrup : grupActual();
  const st = students.filter(function (x) { return x.id === id; })[0];
  const rowId = (personal[id] && personal[id].rowId) || (st && st.rowId) || id;
  if (!grup) { await saveStudents(true); return; }   // sense grup (mestra sense tutoria)
  const r = await appsScriptPost({ action: 'saveGrupGenere', grup: grup, rowId: rowId, genere: genere });
  if (!r || !r.ok) throw new Error((r && r.error) || 'no s\'ha pogut desar el gènere');
}

/* La FOTO del calaix: què hi ha escrit ARA i de quin nen és. Tot el que es
   llegeix de la pantalla es llegeix aquí, d'una tirada i sense esperar res
   (veure el comentari de `_fitxaDesaAra`). També posa al dia la còpia del
   navegador, que per això no cal esperar el servidor. */
function _fitxaPrenFoto() {
  const id    = currentPersonalStudentId;
  let genereNou;                       // undefined = no ha canviat
  const gSel = document.getElementById("pGenere");
  if (gSel) {
    const st = students.filter(function (x) { return x.id === id; })[0];
    if (st && st.genere !== gSel.value) {
      st.genere = gSel.value;
      genereNou = st.genere;
      /* També a la còpia de la llista del grup: si no, el primer cop que es
         torni a pintar la pantalla hi tornaria a sortir el d'abans. */
      if (typeof _tutoriaAlumnes !== 'undefined' && _tutoriaAlumnes) {
        const ta = _tutoriaAlumnes.filter(function (x) { return x.id === id; })[0];
        if (ta) ta.genere = st.genere;
      }
    }
  }
  /* ⚠ Els contactes de la família NO viatgen: surten del full de la
     secretaria i el servidor no els escriu des d'aquí. Si s'enviessin,
     l'app s'estaria discutint amb la seva pròpia font. */
  const dades = {
    obs:       document.getElementById('pObs').value.trim(),
    pi:        document.getElementById('pPICheck').checked ? _piAssigs.join('|') : '',
    am:        document.getElementById('pAMCheck').checked ? _amAssigs.join('|') : '',
    especific: document.getElementById('pEspecific').value.trim(),
    eap:       document.getElementById('pEAPCheck').checked ? document.getElementById('pEAP').value.trim() : '',
    seient: {
      mestre:        document.getElementById('pSeatMestre').checked,
      llunyPorta:    document.getElementById('pSeatPorta').checked,
      llunyFinestra: document.getElementById('pSeatFinestra').checked,
      fixat:         document.getElementById('pSeatFixat').checked,
      noAmb:         _seatIncompatibles.map(cid => {
        const c = students.find(s => s.id === cid);
        return (c && ((personal[c.id] && personal[c.id].rowId) || c.rowId)) || cid;
      }),
    },
  };
  /* ⚠ DESAR LA FITXA BUIDAVA ELS CONTACTES DE LA FAMÍLIA I MITJA FITXA MÉS.

     Trobat a la segona auditoria (8/9/2026). Aquí es feia `personal[id] =
     dades;` amb un objecte acabat de fer que només porta el que s'edita en
     aquest calaix, i només se'n rescataven `rowId` i `dataNaix`. Tota la
     resta —tutor1, correu1, tutor2, correu2, telèfons, trastorns, aula
     d'acollida, drets d'imatge, EMVic, grup d'origen— es llençava de la
     còpia del navegador. Al full no s'hi perdia res, però la mestra que
     marcava una casella de seient veia tot seguit una fitxa que deia que
     aquell nen no té drets d'imatge apuntats ni cap contacte de família:
     la resposta contrària a la bona, i just la que es va a mirar.

     Ara es parteix del que ja hi havia i només s'hi sobreescriu el que
     aquest calaix edita de debò. */
  const prev = personal[id] || {};
  personal[id] = Object.assign({}, prev, dades);

  /* ⚠ QUÈ S'ENVIA AL FULL: només el que la mestra ha canviat de debò.

     Abans s'enviava tot el que hi havia als camps, i els camps s'omplen en
     obrir la fitxa. Si l'escola havia tocat el full compartit mentrestant
     —una al·lèrgia greu nova, un PI— n'hi havia prou que la mestra marqués
     una casella de seient perquè li tornés el valor vell i li deixés els
     altres camps en blanc, amb un «Desat ✓» al peu. */
  const _ara = _fitxaFoto();
  const _abans = _fitxaOriginal;
  const _canviat = {};
  if (_abans === null || _abans !== _ara) {
    let a = {}, b = {};
    try { a = JSON.parse(_abans || '{}'); } catch (e) {}
    try { b = JSON.parse(_ara || '{}'); } catch (e) {}
    const dif = (...claus) => claus.some(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    if (_abans === null || dif('obs'))                       _canviat.obs = dades.obs;
    if (_abans === null || dif('pi', 'piA'))                 _canviat.pi = dades.pi;
    if (_abans === null || dif('am', 'amA'))                 _canviat.am = dades.am;
    if (_abans === null || dif('especific'))                 _canviat.especific = dades.especific;
    if (_abans === null || dif('eapC', 'eap'))               _canviat.eap = dades.eap;
    if (_abans === null || dif('sm', 'sp', 'sf', 'sx', 'inc')) _canviat.seient = dades.seient;
  }
  _fitxaOriginal = _ara;   // el que hi ha ara passa a ser el punt de partida
  return { id: id, genereNou: genereNou, dades: dades, canviat: _canviat, abans: _abans };
}

async function savePersonalDrawer(noTanquis) {
  const foto = _fitxaPrenFoto();
  const id = foto.id;
  // Tanca la finestra… si no s'està desant sol (llavors ha de quedar oberta)
  if (!noTanquis) closePersonalDrawer();
  // Refresca fitxa si és oberta
  if (currentFitxaStudentId === id) renderFitxa(id);
  renderAlumnesList();
  /* Les fotos surten una darrere l'altra, en l'ordre en què s'han fet. */
  const meva = _fitxaCua.then(function () { return _fitxaEnvia(foto, noTanquis); });
  _fitxaCua = meva.catch(function () {});
  return meva;
}

async function _fitxaEnvia(foto, noTanquis) {
  const id = foto.id, dades = foto.dades, _canviat = foto.canviat, _abans = foto.abans;
  if (foto.genereNou !== undefined) {
    if (config.scriptUrl) await _desaGenereAlGrup(id, foto.genereNou);
    _saveMainToCache();
  }
  if (config.scriptUrl) {
    try {
      const s2 = students.find(x => x.id === id);
      const rowId = (personal[id] && personal[id].rowId) || (s2 && s2.rowId) || id;
      let r;
      // Si treballem amb el grup de tutoria del full "grups", desa allà
      if (typeof _tutoriaGrup !== 'undefined' && _tutoriaGrup) {
        // conserva el rowId a personal per a properes desades
        personal[id].rowId = rowId;
        /* Només el que ha canviat. La crida es fa igualment encara que no
           hagi canviat res: el peu de la fitxa dirà «Desat ✓», i això només
           ho pot dir si de debò s'ha parlat amb el servidor. Amb `dades`
           buides el servidor no escriu res (mira camp per camp). */
        /* ⚠ SI EL DESAT DE LA FITXA FALLAVA, ES PERDIA.

           Trobat a l'auditoria del 6/9/2026: el canvi es quedava pintat a la
           pantalla com si fos bo, sortia un toast que se'n va als vuit
           segons i no es tornava a provar mai. Ara va per la cua de
           pendents, com la resta: es reintenta sol quan torna la connexió i
           mentrestant el comptador de dalt diu quants canvis hi ha
           esperant. */
        r = await _desaAlFull({ action: 'saveGrupPersonal', grup: _tutoriaGrup, rowId: rowId, dades: _canviat }, { callat: true });
      } else {
        r = await _desaAlFull({ action: 'savePersonal', studentId: rowId, dades }, { callat: true });
      }
      if (r && r._pendent) {
        /* No ha anat, però queda a la cua: es diu clar i s'apunta que la
           foto de partida no val, perquè el proper desat hi torni a incloure
           el que encara no ha pujat. */
        if (currentPersonalStudentId === id) _fitxaOriginal = _abans;
        showToast('Això encara no ha arribat al full. Ho tornaré a provar sol; ' +
                  'no cal que ho tornis a escriure.', 'error');
        if (noTanquis) throw new Error(r.error || 'pendent');
        return;
      }
      if (!r || !r.ok) throw new Error((r && r.error) || 'no s\'ha pogut desar');
      if (!noTanquis) showToast('Dades guardades', 'success');
    } catch (e) {
      /* Quan es desa sol, l'error el diu el rètol de la mateixa fitxa i qui
         crida se n'ha d'assabentar; el toast només val quan hi ha hagut un
         clic al darrere. */
      if (noTanquis) throw e;
      showToast('Error: ' + errorHuma(e), 'error');
    }
  }
}

/* ============================================================
   DRAWER OBSERVACIONS (des de pàg. observacions)
   ============================================================ */
function openObsDrawer(studentId) {
  currentObsStudentId = studentId;
  const s   = students.find(x => String(x.id) === String(studentId));
  const obs = _obsDe(studentId);
  const tot = Object.values(obs).filter(v => v && v.trim()).length;
  const nAct = _comentarisDe(studentId).length;
  document.getElementById('obsDrawerName').textContent = s ? nomAlumne(s) : '—';
  document.getElementById('obsDrawerMeta').textContent =
    (tot || nAct) ? _obsCompteText(tot, nAct) + ' amb observacions' : 'Sense observacions';
  document.getElementById('obsDrawerOverlay').classList.add('open');
  document.body.style.overflow = 'hidden';
  renderObsDrawerContent(studentId);
}
function closeObsDrawer() {
  document.getElementById('obsDrawerOverlay').classList.remove('open');
  document.body.style.overflow = '';
  currentObsStudentId = null;
}

/* ============================================================
   MODAL NOVA OBSERVACIÓ
   ============================================================ */
function openAddObsModal(studentId) {
  /* ⚠ UNA OBSERVACIÓ SENSE CAP ALUMNE.

     Trobat a l'auditoria del 6/9/2026: sense alumnes carregats (una
     especialista que encara no ha triat grup, la direcció acabada d'obrir,
     o el servidor caigut) la finestra s'obria amb el desplegable buit. La
     mestra escrivia l'observació, clicava Desar i s'esvaïa sense anar
     enlloc. Ara no s'obre: es diu què falta. */
  if (!students.length) {
    showToast(typeof senseTutoria === 'function' && senseTutoria()
      ? 'Primer tria el grup a dalt: encara no hi ha cap alumne carregat.'
      : 'Encara no hi ha cap alumne carregat. Prova de refrescar o mira la connexió.', 'error');
    return;
  }
  if (typeof _perfilRenderObsSelector === 'function') _perfilRenderObsSelector();
  const sel = document.getElementById('obsAlumne');
  sel.innerHTML = students.map(s =>
    `<option value="${s.id}" ${String(s.id) === String(studentId) ? 'selected' : ''}>${escapeHtml(nomAlumne(s))}</option>`
  ).join('');
  document.getElementById('obsText').value      = '';
  /* ⚠ «General» és cosa del tutor: a l'app de les especialistes aquella opció
     es treu del desplegable a posta. Posar-la igualment deixava el selector
     en blanc i l'observació es desava amb la clau «1_», SENSE assignatura: al
     full compartit hi quedava {"2nC-u1":{"1_":"…"}} i al calaix sortia amb
     l'etiqueta buida (auditoria 6/9/2026). Ara es tria la primera opció que
     hi hagi de debò. */
  /* ⚠ I ALLÒ DE «LA PRIMERA OPCIÓ» ARXIVAVA L'OBSERVACIÓ A L'ALTRA LÍNIA.

     Segona auditoria (8/9/2026). Una especialista que fa Música a 2n A, 2n B
     i 2n C tria «Música · 2n C» al selector de dalt, la llista passa als 12
     alumnes de 2n C, clica «Nova observació»… i la finestra proposava
     «Música · 2n A», la primera de la llista. Si no se n'adonava, al full
     compartit hi quedava l'alumne bo amb l'assignatura d'una altra línia.

     Ara mana el que la mestra té triat a la pàgina (`_entradaTreball`). La
     primera opció només és el darrer recurs. */
  const _selMat = document.getElementById('obsMateria');
  const _teGeneral = !!(_selMat && _selMat.querySelector('option[value="general"]'));
  if (_selMat) {
    const _hiEs = (typeof _entradaTreball !== 'undefined' && _entradaTreball)
      ? [..._selMat.options].some(o => o.value === _entradaTreball) : false;
    const _triada = _hiEs ? _entradaTreball : '';
    _selMat.value = _triada || (_teGeneral ? 'general' : ((_selMat.options[0] && _selMat.options[0].value) || ''));
  }
  /* El trimestre que toca ARA, no sempre el primer: al febrer proposava el
     1r trimestre i l'observació anava a parar al trimestre que ja s'ha tancat. */
  const _trimAra = (typeof getTrimestreProposat === 'function') ? getTrimestreProposat() : 1;
  document.getElementById('obsTrimestre').value = String(_trimAra);
  resetSaveObsBtn();
  _obsTextOriginal = '';
  document.getElementById('addObsOverlay').classList.add('open');
  setTimeout(() => document.getElementById('obsText').focus(), 100);
}

/* ⚠ UN GEST CAP ENRERE LLENÇAVA L OBSERVACIÓ A MIG ESCRIURE.

   Trobat a la segona auditoria (8/9/2026). El gest «enrere» i la tecla
   Escape premen el boto de tancar de la finestra —aixo ja es va arreglar—,
   pero el boto de tancar D AQUESTA finestra no preguntava res. Al mobil,
   un gest sense voler i l observacio escrita desapareixia.

   Es guarda el text que hi havia en obrir-la i nomes es pregunta si de debo
   s hi ha escrit alguna cosa: preguntar sempre seria pitjor que no fer-ho. */
let _obsTextOriginal = '';
function closeAddObsModal(forcat) {
  const ta = document.getElementById('obsText');
  const ara = ta ? String(ta.value || '').trim() : '';
  if (!forcat && ara !== String(_obsTextOriginal || '').trim() &&
      !confirm('Has escrit una observació i encara no l\'has desat. Si tanques, es perdrà.\n\nVols tancar igualment?')) return;
  _obsTextOriginal = '';
  document.getElementById('addObsOverlay').classList.remove('open');
}

/* ============================================================
   CONFIG / REGISTRE MODALS
   ============================================================ */
function openConfig() { document.getElementById('cfgScriptUrl').value = config.scriptUrl || ''; const gk = document.getElementById('cfgGeminiKey'); if(gk) gk.value = config.geminiKey || ''; document.getElementById('configOverlay').classList.add('open'); _renderNotifStatus(); _loadGrupsSheetCfg(); _avisaTokenDExemple(); _cfgPintaBackend(); _cfgPintaOrigenUrl(); _cfgPintaJo(); _cfgPintaApp(); _cfgPintaGemini(); _cfgPintaDiagnostic(); }

/* ── QUI ETS ───────────────────────────────────────────────────────────
   El primer que es veu en obrir Configuració. Abans el primer de tot era
   l'adreça del servidor: el més tècnic de l'app i, des de la v286, una cosa
   que ja no s'ha de tocar mai. Una mestra que obre això ve a mirar si té els
   avisos posats o amb quin compte ha entrat, no a enganxar una URL. */
function _cfgEsTutora() {
  try { return !(typeof senseTutoria === 'function' && senseTutoria()); }
  catch (e) { return true; }
}
function _cfgPintaJo() {
  const el = document.getElementById('cfgJo');
  if (!el) return;
  const nom = (() => {
    try { return [(_perfil && _perfil.nom) || '', (_perfil && _perfil.cognom) || ''].join(' ').trim(); }
    catch (e) { return ''; }
  })();
  const rol = (() => {
    try {
      if (typeof esDireccio === 'function' && esDireccio()) return 'Equip directiu';
      if (typeof esEspecialista === 'function' && esEspecialista()) return 'Especialista';
      return 'Tutor/a';
    } catch (e) { return ''; }
  })();
  const grup = (() => { try { return grupActual() || ''; } catch (e) { return ''; } })();
  const correu = (() => { try { return (typeof loginQui === 'function') ? loginQui() : ''; } catch (e) { return ''; } })();

  let html = '<div class="cfg-jo-dalt">' +
    '<div class="student-avatar cfg-jo-avatar">' + escapeHtml(getInitials(nom || '?')) + '</div>' +
    '<div class="cfg-jo-text">' +
      '<div class="cfg-jo-nom">' + escapeHtml(nom || 'Encara no has dit com et dius') + '</div>' +
      /* ⚠ A direcció i a les especialistes, el grup NO és el seu: és el que
         tenen triat ara mateix. Posat just al costat del rol semblava que en
         fossin tutores. */
      '<div class="cfg-jo-sub">' + escapeHtml(rol) +
        (grup ? (_cfgEsTutora() ? ' · ' + escapeHtml(grup)
                                : ' · ara estàs a ' + escapeHtml(grup)) : '') + '</div>' +
    '</div></div>';

  if (correu) {
    html += '<div class="cfg-jo-compte">' +
      '<span>Has entrat amb <strong>' + escapeHtml(correu) + '</strong></span>' +
      '<button type="button" class="btn btn-ghost btn-sm" onclick="_cfgSurt()">Sortir</button>' +
      '</div>';
  }
  html += '<div class="cfg-actions" style="margin-top:10px">' +
    '<button class="btn btn-ghost btn-sm" onclick="closeConfig(); showPage(\'perfil\');">' +
    'Obrir el meu perfil</button></div>';
  el.innerHTML = html;
}

/* Sortir del compte. Només té sentit a les apps amb el login encès, i per
   això el botó només es pinta quan n'hi ha un. Es pregunta: en un ordinador
   compartit és el que es vol, però clicat sense voler deixa l'app tancada. */
function _cfgSurt() {
  if (!confirm('Vols sortir del teu compte en aquest aparell?\n\n' +
               'El que tens escrit no es perd: viu al teu full de càlcul. ' +
               'Per tornar a entrar només has de clicar el botó de Google.')) return;
  try { if (typeof loginSurt === 'function') loginSurt(); } catch (e) {}
  closeConfig();
}

/* ── L'APP ─────────────────────────────────────────────────────────────
   Quina versió té i des d'on. Serveix per a ella (per saber si està al dia)
   i per a en Pol quan li preguntin per telèfon què li passa. */
function _cfgPintaApp() {
  const el = document.getElementById('cfgDadesApp');
  if (!el) return;
  /* ⚠ `VERSIO_APP` viu dins del js/versio.js i NO és global: només en surt
     per `window.versioApp`. Escrit a pèl, aquí hi hauria sortit un guionet
     per sempre i ningú no se n'hauria adonat. */
  const v = (window.versioApp && window.versioApp.actual) || '—';
  let instal = false;
  try { instal = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches; } catch (e) {}
  el.innerHTML =
    '<div class="cfg-dada"><span>Versió</span><strong>' + escapeHtml(v) + '</strong></div>' +
    '<div class="cfg-dada"><span>Com l\'obres</span><strong>' +
      (instal ? 'Instal·lada a l\'aparell' : 'Des del navegador') + '</strong></div>';
}

/* Mira si n'hi ha una de nova SENSE esperar l'avís automàtic, i ho diu
   TAMBÉ quan ja està al dia: saber que no et falta res és la meitat de la
   gràcia de tenir el botó. L'avís de sèrie només parla quan n'hi ha una de
   nova, i per això aquí es mira el versio.json directament (que mai no se
   serveix del cache: veure sw.js). */
async function _cfgMiraVersio() {
  const meva = (window.versioApp && window.versioApp.actual) || '';
  try {
    const r = await fetch('versio.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const info = await r.json();
    if (info && info.versio && info.versio !== meva) {
      showToast('N\'hi ha una de nova (' + info.versio + '). Ara te la proposa.', 'info');
      try { if (window.versioApp && window.versioApp.comprova) window.versioApp.comprova(); } catch (e) {}
    } else {
      showToast('Ja tens l\'última (' + meva + '). No et falta res ✓', 'success');
    }
  } catch (e) {
    showToast('Ara mateix no s\'ha pogut mirar. Tens la ' + meva + '.', 'error');
  }
}

/* ── LA CLAU DE GEMINI D'AQUEST APARELL ────────────────────────────────
   ⚠ Abans aquí hi havia una casella buida esperant. La clau de debò va a
   les propietats del servidor —una per mestra, la posa en Pol en instal·lar—
   i el que s'escrivia aquí es desava NOMÉS en aquell aparell: al mòbil no hi
   era i s'esborrava amb les dades del navegador. Una casella buida en un
   apartat que es diu «Configuració» convida a enganxar-hi la clau bona.

   Ara la casella no hi és. Això només surt si aquest aparell ja en té una de
   posada d'abans, per poder-la treure. */
function _cfgPintaGemini() {
  const bloc = document.getElementById('cfgGeminiBloc');
  const txt  = document.getElementById('cfgGeminiText');
  if (!bloc || !txt) return;
  const k = (config && config.geminiKey && String(config.geminiKey).trim()) || '';
  bloc.style.display = k ? '' : 'none';
  if (!k) return;
  txt.innerHTML = 'Aquest aparell té una clau pròpia posada (acaba en <code>' +
    escapeHtml(k.slice(-4)) + '</code>) i la fa servir en comptes de la del servidor. ' +
    'Només val aquí: al mòbil no hi és. Si la treus, tornarà a fer servir la del servidor, ' +
    'que és la que toca.';
}
function _cfgTreuGemini() {
  if (!confirm('Vols treure la clau de Gemini d\'aquest aparell?\n\n' +
               'L\'app tornarà a fer servir la del servidor.')) return;
  try {
    delete config.geminiKey;
    localStorage.setItem('vedruna_cfg', JSON.stringify(config));
  } catch (e) {}
  _cfgPintaGemini();
  showToast('Treta ✓ Ara fa servir la del servidor', 'success');
}

/* D'on ha sortit l'adreça que hi ha a la casella. Si ve del fitxer de l'app i
   no l'ha enganxada ningú, val més dir-ho: si no, la mestra (o en Pol d'aquí
   a un any) la veu escrita i no sap qui l'hi ha posat ni si la pot tocar. */
function _cfgPintaOrigenUrl() {
  const el = document.getElementById('cfgUrlOrigen');
  if (!el) return;
  let desada = '';
  try { desada = (JSON.parse(localStorage.getItem('vedruna_cfg') || '{}').scriptUrl) || ''; } catch (e) {}
  const delFitxer = !desada && !!(config.scriptUrl || '').trim();
  el.style.display = delFitxer ? '' : 'none';
  if (delFitxer) {
    el.innerHTML = '✓ <strong>Ja ve posada amb l\'app.</strong> No l\'has de tocar: ' +
                   'és així a tots els teus aparells i no es perd encara que ' +
                   'esborris les dades del navegador.';
  }
}

/* Quina versió porta el servidor, a Configuració. Dues línies i s'acaba la
   pregunta de sempre després d'enganxar la biblioteca: «hi ha arribat?». */
let _backendVersio = (function () {
  try { return localStorage.getItem('vedruna_backend_versio') || ''; } catch (e) { return ''; }
})();

/* ⚠ EL NÚMERO DEL SERVIDOR NO S'HA DE COMPARAR AMB EL DE L'APP.

   La primera versió d'això deia «l'app és la v259» quan el servidor anava
   per la v258, i semblava que hi faltés alguna cosa. No: el servidor NOMÉS
   puja de número quan canvia el `Code.gs`, i la majoria de versions són de
   pantalla. Anar-hi darrere és el normal, no un problema.

   El que importa de debò és una altra cosa: si el servidor és més vell que
   el mínim que l'app necessita (`BACKEND_MINIM`). Això ja ho vigila la
   franja groga; aquí només es diu que està bé, o que no ho està.
   En Pol, 30/9/2026, just després d'enganxar la biblioteca. */
function _cfgPintaBackend() {
  const el = document.getElementById('cfgBackendVersio');
  if (!el) return;
  if (!config.scriptUrl) { el.textContent = ''; return; }
  if (!_backendVersio) { el.textContent = 'Servidor: encara no ho sé (obre l\'app amb connexió).'; return; }
  const minim = (typeof window.versioApp === 'object' && window.versioApp && window.versioApp.minimServidor) || '';
  const prouNou = !minim || _numVersio(_backendVersio) >= _numVersio(minim);
  el.innerHTML = 'Servidor: <strong>' + escapeHtml(_backendVersio) + '</strong>' +
    (prouNou ? ' · correcte ✓'
             : ' · massa antic (li cal la ' + escapeHtml(minim) + ' o més nova)');
}

/* ── DIAGNÒSTIC (22/11/2026) ──────────────────────────────────────────
   La Mireia va obrir l'app en un MacBook i li sortia mig buida; per saber
   què passava només hi havia fotos. Aquí hi ha el que cal per entendre-ho
   d'una ullada: quina app i quina versió, quin navegador, com ha arribat el
   perfil i els darrers errors d'aquesta pestanya (els recull js/espera.js). */
function _diagNavegador() {
  const ua = (navigator && navigator.userAgent) || '';
  let nav = 'Altre navegador', m;
  if ((m = ua.match(/Edg\/(\d+)/))) nav = 'Edge ' + m[1];
  else if ((m = ua.match(/(?:Chrome|CriOS)\/(\d+)/))) nav = 'Chrome ' + m[1];
  else if ((m = ua.match(/(?:Firefox|FxiOS)\/(\d+)/))) nav = 'Firefox ' + m[1];
  else if ((m = ua.match(/Version\/(\d+(?:\.\d+)?).*Safari/))) nav = 'Safari ' + m[1];
  const so = /iPhone|iPad|iPod/.test(ua) ? 'iPhone o iPad' : /Android/.test(ua) ? 'Android'
           : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows'
           : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '';
  return nav + (so ? ' · ' + so : '');
}
/* De qui és el que l'app té guardat en aquest navegador (`js/memoria.js`).
   Si un dia una mestra veu dades d'una altra, és el primer que s'ha de mirar. */
function _diagMemoria() {
  const m = window._memoria;
  if (!m) return '?';
  if (!m.propia) return 'compartida amb les altres apps (' + (m.estat || '') + ')';
  let t = 'només d\'aquesta app · ' + m.claus().length + ' coses guardades';
  const mc = m.marca ? m.marca() : null;
  const ORIGEN = {
    nostre: 'portat de la versió d\'abans',
    calaix: 'portat de la versió d\'abans (estava desat a part)',
    'd-una-altra': 'el que hi havia era d\'una altra app: no s\'ha tocat',
    buit: 'no hi havia res d\'abans',
  };
  if (mc && mc.origen) {
    t += ' · ' + (ORIGEN[mc.origen] || mc.origen);
    if (mc.quan) t += ' el ' + String(mc.quan).slice(0, 10).split('-').reverse().join('/');
  } else if (!mc) {
    t += ' · encara no s\'hi ha pogut portar tot el d\'abans';
  }
  return t;
}
function _diagText() {
  const l = [];
  const v = (typeof VERSIO_APP !== 'undefined') ? VERSIO_APP : ((window.versioApp && window.versioApp.actual) || '?');
  l.push('App: ' + v + ' · Servidor: ' + (_backendVersio || 'encara no ho sé'));
  l.push('Adreça: ' + location.host + location.pathname);
  l.push('Memòria del navegador: ' + _diagMemoria());
  l.push('Navegador: ' + _diagNavegador());
  let pf = 'BUIT';
  try {
    if (typeof _perfilEsBuit === 'function' ? !_perfilEsBuit(_perfil) : (_perfil && _perfil.nom)) {
      let n = 0;
      [_perfil.classes, _perfil.altres].forEach(o => { if (o && typeof o === 'object') Object.keys(o).forEach(k => { n += (o[k] || []).length; }); });
      pf = ((_perfil.nom || '') + ' ' + (_perfil.cognom || '')).trim() +
           (_perfil.tutorCurs ? ' · tutora de ' + _perfil.tutorCurs + ' ' + (_perfil.tutorLinia || '') : '') +
           ' · ' + n + ' assignatures';
    }
    if (typeof _perfilCarregat !== 'undefined' && !_perfilCarregat) pf += ' (encara no ha arribat del full)';
  } catch (e) { pf = '? (' + e.message + ')'; }
  l.push('Perfil: ' + pf);
  l.push('Alumnes a la pantalla: ' + ((typeof students !== 'undefined' && students) ? students.length : 0));
  l.push('Connexió: ' + (navigator.onLine === false ? 'sense' : 'sí') +
         ' · Canvis sense desar: ' + ((typeof _pendents !== 'undefined' && _pendents) ? _pendents.length : 0));
  const errs = (typeof diagErrors === 'function') ? diagErrors() : [];
  l.push('');
  l.push(errs.length ? 'Darrers errors:' : 'Cap error en aquesta pestanya.');
  errs.slice(-12).forEach(e => l.push('  ' + e));
  return l.join('\n');
}
function _cfgPintaDiagnostic() {
  const el = document.getElementById('cfgDiagText');
  if (el) el.textContent = _diagText();
}
async function cfgCopiaDiagnostic() {
  const text = _diagText();
  _cfgPintaDiagnostic();
  try {
    await navigator.clipboard.writeText(text);
    showToast('Diagnòstic copiat: enganxa\'l al missatge per a en Pol', 'success');
  } catch (e) {
    const el = document.getElementById('cfgDiagText');
    if (el && window.getSelection) {
      const r = document.createRange(); r.selectNodeContents(el);
      const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    }
    showToast('No l\'he pogut copiar sol: ja està seleccionat, fes Copia (Ctrl+C o ⌘C)', 'info');
  }
}

/* L'avís del token d'exemple, dins de Configuració. Es pinta un sol cop i es
   queda: no és una cosa que es pugui «tancar» i oblidar. */
function _avisaTokenDExemple() {
  const dins = document.getElementById('configOverlay');
  if (!dins) return;
  let avis = document.getElementById('cfgAvisToken');
  if (!_tokenEsDExemple()) { if (avis) avis.remove(); return; }
  if (avis) return;
  const cos = dins.querySelector('.modal-body');
  if (!cos) return;
  avis = document.createElement('div');
  avis.id = 'cfgAvisToken';
  avis.className = 'callout warn';
  avis.style.cssText = 'margin-bottom:12px;padding:10px 12px;border-radius:8px;background:#FEF3C7;color:#7C2D12;font-size:12px;line-height:1.5';
  avis.innerHTML = '<strong>La clau d\'aquesta app encara és la d\'exemple.</strong> ' +
    'Les teves dades funcionen igual, però el pany és una clau que surt escrita al codi ' +
    'que tothom pot llegir. Digues-ho a en Pol perquè te la canviï: és un minut i es fa ' +
    'un sol cop.';
  cos.insertBefore(avis, cos.firstChild);
}

// Obre els fulls de càlcul construint la URL des dels IDs guardats localment
// (mai hardcodejats al codi públic).
function _obreFull(id, event) {
  if (event) event.preventDefault();
  if (!id) { showToast('Configura primer l\'enllaç del full a la configuració', 'error'); return false; }
  window.open('https://docs.google.com/spreadsheets/d/' + id + '/edit', '_blank');
  return false;
}
function _obreFullPrincipal(event) {
  // El full principal és el que conté el teu Apps Script; guardem el seu ID a config
  return _obreFull(config.mainSheetId || localStorage.getItem('main_sheet_id') || '', event);
}
function _obreFullGrups(event) {
  return _obreFull(config.grupsSheetId || localStorage.getItem('grups_sheet_id_local') || '', event);
}
function _obreFullDesdob(event) {
  return _obreFull(config.desdobSheetId || localStorage.getItem('desdob_sheet_id_local') || '', event);
}
async function _loadGrupsSheetCfg() {
  if (!config.scriptUrl) return;
  try {
    const rM = await appsScriptGet({ action: 'getMainSheetId', _fons: true });
    if (rM.ok && rM.id) {
      config.mainSheetId = rM.id;
      try { localStorage.setItem('main_sheet_id', rM.id); } catch(e) {}
    }
  } catch(e) {}
  try {
    const r = await appsScriptGet({ action: 'getGrupsSheetId', _fons: true });
    const el = document.getElementById('cfgGrupsSheet');
    if (r.ok && r.id) {
      if (el) el.value = r.id;
      config.grupsSheetId = r.id;
      try { localStorage.setItem('grups_sheet_id_local', r.id); } catch(e) {}
    }
  } catch(e) {}
  try {
    const r2 = await appsScriptGet({ action: 'getDesdobSheetId', _fons: true });
    const el2 = document.getElementById('cfgDesdobSheet');
    if (r2.ok && r2.id) {
      if (el2) el2.value = r2.id;
      config.desdobSheetId = r2.id;
      try { localStorage.setItem('desdob_sheet_id_local', r2.id); } catch(e) {}
    }
  } catch(e) {}
  _actualitzaEnllacosFulls();
}

// Actualitza el text i estat dels enllaços als fulls (sense exposar IDs al codi)
function _actualitzaEnllacosFulls() {
  const l1 = document.getElementById('linkFullPrincipal');
  if (l1) l1.textContent = 'Full de càlcul';
  const l2 = document.getElementById('linkFullGrups');
  const l3 = document.getElementById('linkFullDesdob');
  // El text ja és a l'HTML; aquí només ens assegurem que els botons hi són
}
function closeConfig() { document.getElementById('configOverlay').classList.remove('open'); }
// Extreu l'ID d'un enllaç de Google Sheets (o accepta l'ID directament)
function _extractSheetId(input) {
  if (!input) return '';
  const s = input.trim();
  const m = s.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (m) return m[1];
  return s; // ja és un ID
}

async function diagGrupsSheet() {
  if (!config.scriptUrl) { showToast('Primer configura la connexió', 'error'); return; }
  const res = document.getElementById('diagGrupsResult');
  const btn = document.getElementById('diagGrupsBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Comprovant…'; }
  res.textContent = 'Comprovant accés al full "Grups"…';
  try {
    const r = await appsScriptGet({ action: 'diagGrups' });
    if (r.ok) {
      res.innerHTML = `✅ Accés correcte al full <strong>"${escapeHtml(r.nom)}"</strong>.<br>Pestanyes: ${r.pestanyes.length} (${r.pestanyes.slice(0,6).map(escapeHtml).join(', ')}${r.pestanyes.length>6?'…':''})`;
      res.style.color = '#166534';
    } else {
      res.innerHTML = `⚠ ${escapeHtml(r.error || 'error desconegut')}`;
      res.style.color = '#B91C1C';
    }
  } catch(e) {
    res.innerHTML = '⚠ ' + escapeHtml(errorHuma(e));
    res.style.color = '#B91C1C';
  }
  if (btn) { btn.disabled = false; btn.textContent = 'Comprovar accés'; }
}

async function saveGrupsSheetCfg() {
  if (!config.scriptUrl) { showToast('Primer configura la connexió', 'error'); return; }
  const rawG = document.getElementById('cfgGrupsSheet').value.trim();
  const rawD = document.getElementById('cfgDesdobSheet').value.trim();
  const idG = rawG ? _extractSheetId(rawG) : null;
  const idD = rawD ? _extractSheetId(rawD) : null;
  if (!idG && !idD) { showToast('Enganxa almenys un enllac', 'error'); return; }
  const btn = document.getElementById('saveGrupsSheetBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Desant...'; }
  let oks = [];
  try {
    if (idG) {
      const r = await appsScriptPost({ action: 'saveGrupsSheetId', id: idG });
      if (r.ok) { oks.push('grups'); config.grupsSheetId = idG; try { localStorage.setItem('grups_sheet_id_local', idG); } catch(e){} }
    }
    if (idD) {
      const r2 = await appsScriptPost({ action: 'saveDesdobSheetId', id: idD });
      if (r2.ok) { oks.push('desdoblaments'); config.desdobSheetId = idD; try { localStorage.setItem('desdob_sheet_id_local', idD); } catch(e){} }
    }
    if (oks.length) showToast('Fulls desats: ' + oks.join(' i ') + ' \u2713', 'success');
    else showToast('No s\'ha pogut desar cap full', 'error');
  } catch(e) {
    showToast('Error desant: ' + errorHuma(e), 'error');
  }
  if (btn) { btn.disabled = false; btn.textContent = 'Desar fulls'; }
}

async function setupGrupsSheets() {
  if (!config.scriptUrl) { showToast('Primer configura la connexió', 'error'); return; }
  const btn = document.getElementById('setupGrupsBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Creant…'; }
  try {
    const r = await appsScriptPost({ action: 'setupGrups' });
    if (r.ok) {
      const nous = r.creats && r.creats.length ? r.creats.length : 0;
      showToast(nous ? `${nous} pestanyes creades ✓` : 'Les pestanyes ja existien', 'success');
    } else {
      showToast('Error: ' + (r.error || 'desconegut'), 'error');
    }
  } catch(e) {
    showToast('Error creant les pestanyes: ' + errorHuma(e), 'error');
  }
  if (btn) { btn.disabled = false; btn.textContent = 'Crear les pestanyes de grup'; }
}

async function ajustarColumnesSheets() {
  if (!config.scriptUrl) { showToast('Primer configura la connexió', 'error'); return; }
  const btn = document.getElementById('ajustarColumnesBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Ajustant…'; }
  try {
    const r = await appsScriptPost({ action: 'ajustarColumnes' });
    if (r.ok !== false) {
      showToast(`${r.ajustats || 0} fulls ajustats ✓`, 'success');
    } else {
      showToast('Error: ' + (r.error || 'desconegut'), 'error');
    }
  } catch(e) {
    showToast('Error ajustant les columnes: ' + errorHuma(e), 'error');
  }
  if (btn) { btn.disabled = false; btn.textContent = 'Ajustar amplada columnes'; }
}

async function protegirFullsSheets() {
  if (!config.scriptUrl) { showToast('Primer configura la connexió', 'error'); return; }
  const btn = document.getElementById('protegirFullsBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Protegint…'; }
  try {
    const r = await appsScriptPost({ action: 'protegirFulls' });
    if (r.ok !== false) {
      const total = (r.personal||0) + (r.grups||0) + (r.desdob||0);
      showToast(`${total} fulls protegits ✓`, 'success');
    } else {
      showToast('Error: ' + (r.error || 'desconegut'), 'error');
    }
  } catch(e) {
    showToast('Error protegint els fulls: ' + errorHuma(e), 'error');
  }
  if (btn) { btn.disabled = false; btn.textContent = 'Protegir tots els fulls'; }
}

function saveConfig() {
  const _cfgGeminiAbans = (config && config.geminiKey) || '';
  const url       = document.getElementById('cfgScriptUrl').value.trim();
  const geminiKey = document.getElementById('cfgGeminiKey')?.value.trim() || '';
  // Validació amb missatges específics
  /* Buidar la casella i desar = tornar a la que ve amb l'app. Sense això, qui
     n'havia enganxada una a mà no tenia cap manera de desfer-ho: la seva
     manava per sempre i la del fitxer no tornava a entrar mai. */
  if (!url && typeof window.APP_SCRIPT_URL === 'string' && window.APP_SCRIPT_URL.trim()) {
    try {
      const _c = JSON.parse(localStorage.getItem('vedruna_cfg') || '{}');
      delete _c.scriptUrl;
      localStorage.setItem('vedruna_cfg', JSON.stringify(_c));
    } catch (e) {}
    config.scriptUrl = window.APP_SCRIPT_URL.trim();
    closeConfig();
    showToast('Tornem a la connexió que ve amb l\'app', 'success');
    loadAll();
    return;
  }
  if (!url) { showToast('Enganxa la URL del Web App', 'error'); return; }
  /* ⚠ AIXÒ ERA UN «CONTÉ script.google.com», I NO N'HI HA PROU.

     Trobat a l'auditoria del 6/9/2026: una adreça com
     `https://script.google.com.qui-sigui.com/x/exec` passava la comprovació,
     i a partir d'aquell moment l'app hi enviava el token i totes les dades
     dels alumnes. Ara es mira el DOMINI de debò, no si el text hi apareix. */
  let _u = null;
  try { _u = new URL(url); } catch (e) { _u = null; }
  if (!_u || _u.protocol !== 'https:' ||
      (_u.hostname !== 'script.google.com' && _u.hostname !== 'script.googleusercontent.com')) {
    showToast('Aquesta no és una adreça de Google Apps Script. Ha de començar per https://script.google.com/…', 'error');
    return;
  }
  if (!_u.pathname.endsWith('/exec')) {
    showToast('L\'adreça ha d\'acabar en /exec. Si no la tens, demana-la en Pol.', 'error');
    return;
  }
  /* ⚠ CANVIAR DE SERVIDOR NO TORNAVA A FER LA POSADA EN MARXA.

     Trobat a l'auditoria del 6/9/2026. `vedruna_autosetup_fet` es posa un cop
     i no es neteja mai. Si la mestra enganxa una URL NOVA —perquè li han fet
     un projecte nou, o perquè s'havia equivocat—, el full nou es queda sense
     pestanyes creades, sense protegir i sense columnes ajustades, i no ho diu
     ningú: l'app va donant errors estranys durant dies. */
  const _urlAbans = config && config.scriptUrl;
  if (_urlAbans && _urlAbans !== url) {
    try { localStorage.removeItem('vedruna_autosetup_fet'); } catch (e) {}
  }
  config = { scriptUrl: url };
  /* Els identificadors dels fulls compartits no s'han de perdre en desar la
     connexió: abans `config` es tornava a fer de zero i se'ls emportava. */
  try {
    const _g = localStorage.getItem('grups_sheet_id_local');
    const _d = localStorage.getItem('desdob_sheet_id_local');
    if (_g) config.grupsSheetId = _g;
    if (_d) config.desdobSheetId = _d;
    const _ids = localStorage.getItem('vedruna_docs_ids');
    if (_ids) config.docsIds = JSON.parse(_ids);
  } catch (e) {}
  /* ⚠ `config` es torna a fer de zero unes línies més amunt, o sigui que
     tot el que no es torni a posar aquí es perd en desar. La clau de Gemini
     d'aquest aparell ja no té casella (va al servidor, no aquí), i sense
     aquesta línia desar la Configuració l'hauria esborrada a qui en tingués
     una — i el generador de comentaris li hauria deixat de funcionar sense
     que res digués per què. */
  if (geminiKey) config.geminiKey = geminiKey;
  else if (_cfgGeminiAbans) config.geminiKey = _cfgGeminiAbans;
  localStorage.setItem('vedruna_cfg', JSON.stringify(config));
  closeConfig();
  showToast('Connectant…', 'success');
  // Posada en marxa automàtica: crea pestanyes, protegeix i ajusta (un sol cop)
  _autoSetupInicial().then(() => loadAll());
}

// Fa tota la posada en marxa automàticament, sense que el mestre cliqui res.
// Es marca a localStorage perquè no es repeteixi a cada connexió.
async function _autoSetupInicial(forcar) {
  if (!config.scriptUrl) return;
  const fet = localStorage.getItem('vedruna_autosetup_fet');
  if (fet && !forcar) return; // ja s'ha fet en aquest dispositiu
  try {
    // 1) Crear les pestanyes de grup si no existeixen
    await appsScriptPost({ action: 'setupGrups' });
    // 2) Protegir tots els fulls
    await appsScriptPost({ action: 'protegirFulls' });
    // 3) Ajustar amplada de columnes
    await appsScriptPost({ action: 'ajustarColumnes' });
    localStorage.setItem('vedruna_autosetup_fet', '1');
  } catch(e) {
    // Silenciós: si falla, es pot reintentar; no bloqueja l'app
  }
}
/* El mateix modal serveix per als dos registres: el d'aula (files = alumnes)
   i el de docents de l'app de direcció (files = mestres). Nomes canvia on va
   a parar l'item i els textos que parlen d'alumnes. */
let _newItemDesti = 'aula';

function openNewItemModal(desti) {
  _newItemDesti = (desti === 'docents') ? 'docents' : 'aula';
  const doc = _newItemDesti === 'docents';
  const sub = document.getElementById('newItemSub');
  if (sub) sub.textContent = doc
    ? 'Es crearà una nova columna al registre de docents'
    : 'Es crearà una nova columna al full «Registres d\'aula»';
  const perA = doc ? 'per cada docent' : 'per cada alumne';
  const cb = document.getElementById('newItemSubCasella');
  if (cb) cb.textContent = 'Sí / No ' + perA;
  document.getElementById('newItemName').value = '';
  selectTypeByValue('checkbox');
  document.getElementById('newItemOverlay').classList.add('open');
  setTimeout(() => document.getElementById('newItemName').focus(), 100);
}

// El botó "Crear ítem" del modal: cadascú al seu registre.
function newItemCrear() {
  if (_newItemDesti === 'docents' && typeof regdocAfegeixItem === 'function') return regdocAfegeixItem();
  return addRegistreItem();
}
function closeNewItemModal() { document.getElementById('newItemOverlay').classList.remove('open'); }

/* ============================================================
   API
   ============================================================ */
// Token de seguretat: es llegeix de js/config.local.js (window.APP_TOKEN),
// un fitxer que NO se substitueix en actualitzar l'app, així no l'has de
// tornar a posar mai. Ha de coincidir amb el token de les propietats del
// Code.gs (clau APP_TOKEN). És una cadena que TU inventes, no és cap
// credencial de Google (per això és segur al codi; GitHub no el bloqueja).
const APP_TOKEN = (typeof window !== 'undefined' && window.APP_TOKEN) ? window.APP_TOKEN : '';

/* ⚠ EL TOKEN D'EXEMPLE QUE NINGÚ NO HAVIA CANVIAT.

   Trobat a l'auditoria del 6/9/2026. El `js/config.local.js` de la plantilla
   porta un token d'exemple que està escrit al codi públic de tothom. Si en
   crear una app nova ningú no el canvia, l'app funciona igual de bé —i per
   això no se'n adona ningú— però el «pany» de les dades és una clau que
   qualsevol pot llegir. Ara ho diu, a l'apartat de Configuració i a
   l'arrencada, i no calla fins que es canvia. */
function _tokenEsDExemple() {
  const t = String(APP_TOKEN || '');
  return !t || /canvia-per-una-cadena|posa-aqui|el-teu-token|exemple/i.test(t);
}

// La clau de Gemini viu al backend (Apps Script), MAI al codi públic.
// Les crides a Gemini es fan a través del backend (acció 'gemini').
// Si un mestre configura una clau pròpia al dispositiu, s'usa directament.
function _getGeminiKey() {
  return (config.geminiKey && config.geminiKey.trim()) ? config.geminiKey.trim() : '';
}

// Genera text amb Gemini. Si hi ha clau local la fa servir directament;
// si no, passa la petició pel backend (que té la clau compartida).
// Retorna el text generat o llança un error (amb .is429 si és límit de quota).
// Detecta si l'error de Gemini es "model saturat" (Google respon en angles:
// "high demand", "overloaded", "UNAVAILABLE", HTTP 503). Es temporal: reintentant
// sol funcionar, per aixo es tracta diferent d'un error de debo.
/* ============================================================
   QUI ESCRIU L'ESBORRANY DEL COMENTARI
   ------------------------------------------------------------
   Hi ha dues ajudes: la de sempre (Gemini, amb la clau de cada mestra) i
   la de Claude, que va amb una sola clau que paga en Pol. Qui en faci
   servir quina ho diu `IA_CLAUDE` al seu `js/personal.js`, que no se
   sincronitza: ara mateix només l'app d'en Pol, per veure què costa de
   debò abans de donar-ho a ningú més.

   ⚠ SI CLAUDE NO POT, ES FA SERVIR GEMINI I LA MESTRA NO S'ASSABENTA DE
   RES. Passa en dos casos: el sostre del mes s'ha omplert, o la crida ha
   fallat. Tots dos cauen justament la setmana dels informes, que és quan
   una mestra no es pot quedar plantada davant d'una pantalla que no
   escriu. Val més un comentari fet amb l'altra ajuda que no pas cap.
   ============================================================ */
function _iaQuina() {
  try { return (window.IA_CLAUDE === true) ? 'claude' : 'gemini'; } catch (e) { return 'gemini'; }
}

/* L'última crida, per a qui tingui el comptador encès (window.IA_COST). */
let _iaUltimUs = null;
/* ⚠ I PER QUÈ NO HA POGUT, SI NO HA POGUT.

   La primera versió es guardava el motiu per a ella sola: queia al Gemini
   i no deixava cap rastre. Per a una mestra enmig dels informes això és
   just el que ha de passar; per a qui ho està MESURANT, no: en Pol va
   generar el primer comentari (18/10/2026) i no hi havia manera de saber
   si l'havia escrit Claude, si faltava la clau o si el servidor no hi
   arribava. Amb `IA_COST` encès, el motiu es diu. */
let _iaUltimError = null;

async function _claudeGenerate(prompt) {
  const r = await appsScriptPost({ action: 'claude', prompt });
  if (!r || r.ok === false) {
    const err = new Error((r && r.error) || 'Error de l\'ajuda a escriure');
    err.esSostre = !!(r && r._sostre);
    err.isBusy   = !!(r && r.isBusy);
    throw err;
  }
  _iaUltimUs = r.us || null;
  return r.text;
}

async function _iaGenerate(prompt) {
  _iaUltimUs = null;
  _iaUltimError = null;
  if (_iaQuina() === 'claude') {
    try {
      return await _claudeGenerate(prompt);
    } catch (e) {
      /* El sostre i una errada es tracten igual: provar-ho amb l'altra.
         Només es deixa passar si TAMBÉ falla la de sempre. */
      _iaUltimError = (e && e.message) ? String(e.message) : 'no se sap per què';
      if (e && e.esSostre) _iaUltimError = 'sostre del mes ple';
      try { console.warn('Claude no ha pogut, es prova amb Gemini:', _iaUltimError); } catch (x) {}
      _iaUltimUs = null;
    }
  }
  return await _geminiGenerate(prompt);
}

function _geminiEsSaturat(msg) {
  return /high demand|overload|unavailable|try again later|503/i.test(String(msg || ''));
}

async function _geminiGenerate(prompt) {
  const localKey = _getGeminiKey();
  if (localKey) {
    // Crida directa amb la clau del dispositiu
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${localKey}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }) }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data?.error?.message || ('HTTP ' + res.status));
      err.is429  = res.status === 429;
      err.isBusy = res.status === 503 || _geminiEsSaturat(err.message);
      throw err;
    }
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) throw new Error('Resposta buida');
    return text;
  }
  // Sense clau local: via backend
  const r = await appsScriptPost({ action: 'gemini', prompt });
  if (!r || r.ok === false) {
    const err = new Error((r && r.error) || 'Error de Gemini');
    err.is429  = !!(r && r.is429);
    err.isBusy = _geminiEsSaturat(err.message);
    throw err;
  }
  return r.text;
}

/* ============================================================
   NO DEMANIS DUES VEGADES EL MATEIX
   ------------------------------------------------------------
   Cada crida al servidor de Google són uns quants segons, i n'hi ha que
   es demanen una vegada i una altra: la mestra va i torna entre els grups
   de Tallers per mirar si les llistes estan bé, i cada tornada tornava a
   esperar el mateix que ja havia esperat.

   Dues coses, i les dues només per a LECTURES:

   · Si la MATEIXA petició ja està en marxa, no se'n fa una altra: s'espera
     la que hi ha. Això sol ja mata el mal de clicar tres vegades el mateix
     botó —les tres esperen la mateixa resposta.
   · I la resposta es guarda un minut. Tornar a un grup que acabes de mirar
     és instantani.

   NOMÉS lectures, i NOMÉS un minut: aquests fulls els comparteix tota
   l'escola i ensenyar dades velles seria pitjor que anar lent. I qualsevol
   cosa que ESCRIU (`appsScriptPost`) buida el guardat de cop, perquè just
   després de desar no es pugui veure el d'abans.
   ============================================================ */
const _GET_ES_LECTURA = new Set([
  'getGrupAlumnes', 'getDesdobGrup', 'getGrupObs', 'getRegistre',
  /* ⚠ `getDesdobGrups` (amb essa) hi faltava, i és de les que més es
     demanen: una per assignatura marcada cada cop que s'obre el perfil.
     En canvi hi havia `getDesdoblaments` i `getGrupsCurs`, que no existeixen
     al servidor. Trobat a l'auditoria del 29/9/2026. */
  'getDesdobGrups', 'getDesdoblament'
]);
const _GET_DURA = 60000;            // 1 minut
const _getGuardat = new Map();      // clau → { ts, dades }
const _getEnMarxa = new Map();      // clau → promesa que encara no ha tornat

function _oblidaLectures() { _getGuardat.clear(); }

async function appsScriptGet(params, _retry = true) {
  /* `_fons: true` = refresc de coses que ja es veuen a la pantalla: només la
     ratlla de dalt, sense vel. No viatja al servidor ni entra a la clau. */
  const _fons = !!(params && params._fons);
  if (params && '_fons' in params) { params = Object.assign({}, params); delete params._fons; }
  const clau = JSON.stringify(params);
  const esLectura = _GET_ES_LECTURA.has(params.action);

  if (esLectura) {
    const g = _getGuardat.get(clau);
    if (g && Date.now() - g.ts < _GET_DURA) {
      /* Còpia: qui ho rep de vegades hi escriu a sobre, i no ha de tocar
         el que tenim guardat per als altres. */
      try { return JSON.parse(JSON.stringify(g.dades)); } catch (e) { return g.dades; }
    }
  }
  const jaHiVa = _getEnMarxa.get(clau);
  if (jaHiVa) return jaHiVa;

  /* ⚠ Una resposta demanada ABANS d'un desat no es pot guardar (13/11/2026).
     Desar buida el guardat, però una lectura que ja viatjava tornava després
     i s'hi quedava un minut sencer: durant aquell minut, tornar a demanar el
     mateix donava la foto d'abans del desat —sense l'observació o la creu
     que s'acabava de posar. */
  const _t0 = Date.now();
  const p = _appsScriptGetXarxa(params, _retry, _fons).then(r => {
    if (esLectura && r && r.ok &&
        !(typeof _hiHaEscripturaDesDe === 'function' && _hiHaEscripturaDesDe(_t0))) {
      _getGuardat.set(clau, { ts: Date.now(), dades: r });
    }
    return r;
  }).finally(() => { _getEnMarxa.delete(clau); });

  _getEnMarxa.set(clau, p);
  return p;
}

/* Envolta qualsevol crida al servidor amb el que s'ha de veure mentre dura:
   la ratlla de dalt sempre, i el vel només si la mestra acaba de clicar (o
   sigui, si està esperant de cara). Tot passa per aquí, i per això no cal
   anar posant-ho botó per botó: hi entren tots, també els de demà. */
function _ambSenyalDEspera(fer, text) {
  if (typeof _ocupatEntra === 'function') _ocupatEntra();
  let p = (async () => {
    try { return await fer(); }
    finally { if (typeof _ocupatSurt === 'function') _ocupatSurt(); }
  })();
  /* Amb `text === false` no es tapa la pantalla: només la ratlla de dalt.
     És per a les crides que van SOTA el que la mestra està fent —anar a
     buscar què no s'ha sabut col·locar en obrir Alumnes, per exemple—, on
     el vel només seria una paret al davant d'una llista que ja hi és. */
  if (text !== false && typeof _veniaDUnClic === 'function' &&
      typeof esperaVisual === 'function' && _veniaDUnClic()) {
    p = esperaVisual(p, text);
  }
  return p;
}

async function _appsScriptGetXarxa(params, _retry = true, _fons = false) {
  /* `getPersonal` es demana just en obrir el calaix d'un alumne: el calaix
     ja és a la pantalla i tapar-l'hi amb un vel seria estrany. */
  const _sensVel = _fons || (params && params.action === 'getPersonal');
  return _ambSenyalDEspera(() => _appsScriptGetFetch(params, _retry),
                           _sensVel ? false : 'Carregant…');
}

async function _appsScriptGetFetch(params, _retry = true) {
  /* Si cal entrar i encara no se sap qui és, s'espera aquí. I si al final no
     s'ha pogut entrar, NO s'envia: es contesta el mateix que contestaria el
     servidor, que l'app ja sap tractar (es queda a la cua i es torna a provar
     quan entri). Enviar-la seria gastar una crida que el servidor rebutjarà
     igualment. Veure `loginEspera()` a js/login.js: hi passen TOTES, també
     les dels mòduls que es posen en marxa pel seu compte en carregar-se. */
  if (typeof loginCal === 'function' && loginCal()) {
    try { await loginEspera(); } catch (e) {}
    if (typeof loginToken === 'function' && !loginToken()) {
      return { ok: false, _loginError: true,
               error: 'Cal entrar amb el compte de l\'escola.' };
    }
  }
  const url = new URL(config.scriptUrl);
  /* ⚠ UN VALOR BUIT ARRIBAVA AL SERVIDOR COM EL TEXT «null».

     En Pol, 16/9/2026: les notes de Tallers eren al full i l'app no les
     ensenyava. Tallers no té grup (`grup: null`), i a l'adreça hi anava
     `grup=null`: el servidor buscava la pestanya «1T_Tallers_3r_null», que no
     existeix, i tornava la llista buida. Desar no passa per aquí (va per POST,
     on null és null), per això les notes sí que eren al full. Ara el que és
     buit no s'envia, que és el que el servidor entén com «sense grup». */
  Object.entries(params).forEach(([k, v]) => {
    if (v === null || v === undefined) return;
    url.searchParams.set(k, v);
  });
  if (APP_TOKEN) url.searchParams.set('token', APP_TOKEN);
  /* Qui truca. Només hi va a les apps que tinguin el login encès; a la resta
     `loginToken()` no existeix o torna '' i l'adreça queda com sempre.
     Són uns mil caràcters de més a l'adreça, que tant Google com els
     navegadors admeten de sobres (el límit de debò són desenes de milers). */
  try { if (typeof loginToken === 'function') { const _t = loginToken(); if (_t) url.searchParams.set('idToken', _t); } } catch (e) {}
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 45000); // 45s timeout
  try {
    const res = await fetch(url.toString(), { signal: ctrl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } catch (e) {
    // Reintent automàtic: la 1a crida a Apps Script pot fallar si estava "adormit"
    if (_retry) {
      clearTimeout(timeout);
      await new Promise(r => setTimeout(r, 1500));
      // Va al fetch directament, no a `appsScriptGet`: si hi tornés, es
      // trobaria la seva pròpia crida "en marxa" i s'esperaria a si mateixa.
      return _appsScriptGetFetch(params, false); // segon intent sense més reintents
    }
    // Error final: retorna un objecte segur (mai llança) perquè cap crida peti l'app
    return { ok: false, error: (typeof errorHuma === 'function' ? errorHuma(e) : ((e && e.message) || 'Error de connexió')), _networkError: true };
  } finally { clearTimeout(timeout); }
}
/* QUÈ HI DIU MENTRE ESPERA, I PER QUÈ IMPORTA.

   En Pol, 5/9/2026: «comprova que els missatges de carregant surten quan
   realment s'està carregant i el de desant quan realment s'està desant...
   quan obro alumnes em surt el missatge de desant».

   Tenia raó, i el motiu era una drecera meva: tot el que va per POST deia
   «Desant…», escrivís o no. Hi ha coses que van per POST només perquè la
   pregunta és massa llarga per a una adreça —demanar què no s'ha sabut
   col·locar, calcular una previsualització de reunions, preguntar a
   l'assistent— i cap d'elles no desa res. Dir «Desant…» mentre només
   llegeixes no és un detall: la mestra creu que ha tocat alguna cosa que no
   ha tocat, i el dia que de debò desi no s'ho creurà.

   Aquestes accions, a més, NO han de llençar el que tenim guardat de les
   lectures: no han canviat res, i buidar-ho fa que la propera pantalla
   torni a esperar per no res. */
const _POST_NOMES_LLEGEIX = {
  /* `false` = ratlla de dalt i prou, sense tapar la pantalla: es demana en
     obrir Alumnes, i la llista d'alumnes ja s'hi veu. */
  fitxesDubtes:    false,
  reunionsPreview: 'Mirant quines hores queden lliures…',
  gemini:          'Pensant…',
};

/* ⚠ «DESANT…» QUAN NO ES DESAVA RES.

   Trobat a l'auditoria del 6/9/2026, i és la mateixa queixa que en Pol ja
   havia fet un cop: aquestes accions SÍ que escriuen (i per tant han de
   llençar el que teníem guardat de les lectures, com totes les altres), però
   el que fan no és desar el que la mestra ha escrit. Enviar un correu,
   preparar les pestanyes del full o ajustar les columnes no és «desar», i
   dir-ho fa que el dia que de debò desi no s'ho cregui.

   Per això la llista és a part de `_POST_NOMES_LLEGEIX`: allà hi ha les que
   NO escriuen; aquí, les que escriuen però diuen una altra cosa. */
const _POST_TEXT_PROPI = {
  demanaMillora:        'Enviant la petició…',
  enviaAvisEsmorzar:    'Enviant el correu…',
  reunionsMissatge:     'Enviant…',
  setupGrups:           'Preparant els fulls…',
  protegirFulls:        'Protegint els fulls…',
  ajustarColumnes:      'Ajustant les columnes…',
  syncAlumnesARegistre: 'Posant la llista al dia…',
  reunionsCrea:         'Creant les hores…',
  reunionsAfegeixHores: 'Afegint les hores…',
  reunionsEsborra:      'Esborrant…',
  reunionsAllibera:     'Alliberant l\'hora…',
  completaGoogleTask:   'Marcant-ho al Google…',
  gwriteSync:           'Passant-ho al Google…',
  buidaLesDades:        'Esborrant-ho tot…',
};

/* Escriptures que NO toquen res del que llegim dels fulls compartits: no cal
   llençar el guardat. `saveProfile` és el cas que importa —desar quin grup
   estàs mirant no canvia cap llista d'alumnes— i si no fos aquí, cada canvi
   de grup buidaria el guardat i tornar enrere tornaria a esperar. */
const _POST_NO_TOCA_LECTURES = new Set(['saveProfile']);

/* ESCRIURE EN SEGON PLA, SENSE TAPAR LA PANTALLA.

   En Pol, 5/9/2026: «vull que sigui tan immediat com: obro full de dades,
   trio nena, tanco i ja s'ha desat. Si cal que ho desi en segon pla, però
   que sigui així... és com ho farà tothom perquè així és com funcionen
   totes les apps». I té raó: la fitxa es desa sola, i una pantalla que es
   desa sola no pot posar-te una paret al davant cada cop que toques una
   casella —encara menys DESPRÉS d'haver-la tancat.

   Aquestes escriptures segueixen sortint a la ratlla de dalt (es veu que
   hi ha feina) i el rètol del peu de la fitxa diu com ha anat. El vel, no. */
/* I les caselles (notes, NE, creus del registre, actitud, comentari d'una
   nota) i el que va darrere seu: es desen soles mentre la mestra continua
   escrivint. En Pol, 16/9/2026: el vel a cada nota feia l'entrada de notes
   «molt lenta». */
/* I els desats que una mestra repeteix moltes vegades seguides: una
   observació darrere l'altra, les entrevistes, els esmorzars i el registre del
   claustre. Tots tenen el seu propi avís a la pantalla i, si fallen, ho diuen i
   tornen a deixar el text on era; el vel només hi afegia una paret de dos
   segons entre nen i nen (QA del 27/9/2026). */
const _POST_SENSE_VEL = new Set(['saveGrupGenere', 'saveGrupPersonal', 'savePersonal', 'saveComentari',
  'saveGrupObs', 'saveObservacio', 'deleteObservacio', 'saveEntrevista', 'deleteEntrevista',
  'saveEsmorzars', 'saveRegistreDocents',
  /* Auditoria del 27/9/2026: aquesta llista s'havia quedat curta. Tot això són
     desats automàtics o canvis d'estat (un interruptor, una preferència, el
     plànol de l'aula, un post-it): la mestra no els ha demanat com a acció i
     no pot ser que li tapin la pantalla. */
  'saveSeients', 'savePostits', 'saveProfile', 'saveRubrica', 'saveActitudAspectes',
  'saveComentEstil', 'saveCompartirNotes', 'saveCalendari', 'saveCalendariCats',
  'saveAjustosPropis', 'saveAssimObjectius', 'saveHorari', 'saveHorariAssigs',
  'completaGoogleTask',
  'desaCaselles', 'updateNota', 'setNoEntregat', 'updateRegistreCell', 'updateActitudBatch',
  'saveNotaComentari', 'publicaNotesResum', 'syncAssoliments',
  /* En Pol, 22/11/2026, als Assoliments: «que et surti la targeta de desant…
     cada dos per tres dona molt pel cul. Talla el ritme». Cada marca es desa
     sola (agrupades, al cap d'un moment) i el puntet de dalt ja diu si ha
     anat bé o si queda a la cua; la targeta no aportava res i tapava la
     graella just quan s'hi està treballant. */
  'saveAssimValors']);

/* ⚠ EL QUE S'ACABAVA DE DESAR DESAPAREIXIA DE LA PANTALLA
   (auditoria del 13/11/2026; en Pol: «que totes les observacions es guardin»).

   L'app es posa al dia sola: cada tres minuts i cada cop que es torna a la
   pestanya demana al servidor «com està tot?». La resposta triga uns segons,
   i és una FOTO del full feta al moment de demanar-la. Si en aquells segons
   la mestra apuntava una observació (o marcava una creu, o escrivia una
   nota) i el desat acabava abans que arribés la foto, la foto —que encara
   no ho portava— es posava a sobre i allò desapareixia de la pantalla. Al
   full hi era; a l'app, no, fins al refresc següent. I qui veu que una
   observació li ha desaparegut la torna a escriure, i llavors hi és dues
   vegades.

   Fins ara només es protegia el que encara era A LA CUA. El forat era el
   que ja havia sortit de la cua: desat de debò, però després de la foto.

   Ara cada escriptura deixa un segell d'hora (quan surt i quan torna), i
   una lectura que s'ha demanat abans d'aquell segell es dona per vella: no
   s'aplica, i es torna a demanar quan ja no s'escrigui res. Les notes tenen
   el seu segell per assignatura, perquè desar a Mates no faci repetir la
   lectura de Català. */
let _escriptEnMarxa = 0;          // escriptures que encara viatgen
let _escriptTs = 0;               // l'últim cop que en va sortir o en va tornar una
const _escriptNotes = {};         // «matèria|trimestre|grup» → { enMarxa, ts }
const _ESCRIU_NOTES = new Set(['desaCaselles', 'addNotaItem', 'deleteNotaItem', 'updateNota',
                               'setNoEntregat', 'saveNotaComentari']);
function _notesClauEscript(b) {
  return (b.materia || '') + '|' + String(b.trimestre) + '|' + (b.grup || '');
}
/* «>» i no «>=»: una escriptura que ha ACABAT en el mateix mil·lisegon en
   què es demana la lectura és d'abans de la lectura, no de després. Amb
   «>=», dues crides seguides en un ordinador ràpid es donaven per barrejades
   una de cada tantes vegades (ho va caçar `comprova-espera.js`). */
function _hiHaEscripturaDesDe(t0) { return _escriptEnMarxa > 0 || _escriptTs > t0; }
/* Les observacions, a part: tornar a llegir les d'un grup només s'ha de
   repetir si s'ha desat una OBSERVACIÓ, no qualsevol cosa (en arrencar l'app
   hi ha desats de manteniment que durarien uns quants segons d'espera). */
const _ESCRIU_OBS = new Set(['saveGrupObs', 'saveObservacio', 'deleteObservacio', 'obsAlFullLot', 'obsArreglaGrups']);
const _escriptObs = { enMarxa: 0, ts: 0 };
function _obsEscritDesDe(t0) { return _escriptObs.enMarxa > 0 || _escriptObs.ts > t0; }
function _notesEscritDesDe(ctx, t0) {
  const e = ctx && _escriptNotes[_notesClauEscript(ctx)];
  return !!(e && (e.enMarxa > 0 || e.ts > t0));
}
function _notesEscrivint(ctx) {
  const e = ctx && _escriptNotes[_notesClauEscript(ctx)];
  return !!(e && e.enMarxa > 0);
}

async function appsScriptPost(body, _retry = true) {
  const accio = body && body.action;
  const nomesLlegeix = Object.prototype.hasOwnProperty.call(_POST_NOMES_LLEGEIX, accio);
  // Acabem d'escriure: el que teníem guardat pot haver quedat vell.
  if (!nomesLlegeix && !_POST_NO_TOCA_LECTURES.has(accio)) _oblidaLectures();
  const text = nomesLlegeix ? _POST_NOMES_LLEGEIX[accio]
             : _POST_SENSE_VEL.has(accio) ? false
             : (Object.prototype.hasOwnProperty.call(_POST_TEXT_PROPI, accio) ? _POST_TEXT_PROPI[accio]
             : 'Desant…');
  if (nomesLlegeix) return _ambSenyalDEspera(() => _appsScriptPostFetch(body, _retry), text);

  // El segell (veure el comentari de sobre): en sortir i en tornar.
  const deNotes = _ESCRIU_NOTES.has(accio) && body.tipus !== 'registre' && body.materia;
  const en = deNotes ? (_escriptNotes[_notesClauEscript(body)] ||
                        (_escriptNotes[_notesClauEscript(body)] = { enMarxa: 0, ts: 0 })) : null;
  const eo = _ESCRIU_OBS.has(accio) ? _escriptObs : null;
  _escriptEnMarxa++; _escriptTs = Date.now();
  if (en) { en.enMarxa++; en.ts = Date.now(); }
  if (eo) { eo.enMarxa++; eo.ts = Date.now(); }
  try {
    return await _ambSenyalDEspera(() => _appsScriptPostFetch(body, _retry), text);
  } finally {
    _escriptEnMarxa--; _escriptTs = Date.now();
    if (en) { en.enMarxa--; en.ts = Date.now(); }
    if (eo) { eo.enMarxa--; eo.ts = Date.now(); }
  }
}

/* ⚠ EL REINTENT NO POT FER LA FEINA DUES VEGADES.

   Trobat a l'auditoria del 6/9/2026: quan la petició arriba al servidor però
   la resposta es perd pel camí (wifi dolenta), el reintent automàtic de sota
   la torna a enviar i el servidor la torna a fer. Amb un sol clic a «Nou
   ítem» quedaven DUES columnes iguals al full de registres, i l'app deia
   «Ítem creat». El mateix passava amb els ítems de nota i amb l'avís de
   l'esmorzar, que enviava dos correus.

   El remei ja existia al projecte per a les reunions: una clau d'operació
   que NO canvia entre l'intent i el reintent, i el servidor que se'n recorda.
   Aquí es fa per a TOTES les escriptures, i així també per a les que es facin
   demà: la clau es posa una sola vegada, abans del primer enviament, i el
   reintent reutilitza el mateix cos. */
function _posaOpId(body) {
  if (!body || typeof body !== 'object' || body.opId) return body;
  const a = Math.random().toString(36).slice(2, 10);
  const b = Date.now().toString(36);
  body.opId = a + b;
  return body;
}

async function _appsScriptPostFetch(body, _retry = true) {
  /* Si cal entrar i encara no se sap qui és, s'espera aquí. I si al final no
     s'ha pogut entrar, NO s'envia: es contesta el mateix que contestaria el
     servidor, que l'app ja sap tractar (es queda a la cua i es torna a provar
     quan entri). Enviar-la seria gastar una crida que el servidor rebutjarà
     igualment. Veure `loginEspera()` a js/login.js: hi passen TOTES, també
     les dels mòduls que es posen en marxa pel seu compte en carregar-se. */
  if (typeof loginCal === 'function' && loginCal()) {
    try { await loginEspera(); } catch (e) {}
    if (typeof loginToken === 'function' && !loginToken()) {
      return { ok: false, _loginError: true,
               error: 'Cal entrar amb el compte de l\'escola.' };
    }
  }
  if (_retry) _posaOpId(body);     // només al primer intent: el reintent el reaprofita
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 45000);
  try {
    let bodyAmbToken = APP_TOKEN ? Object.assign({}, body, { token: APP_TOKEN }) : body;
    /* Qui truca (veure `_appsScriptGetFetch`). A les apps sense login encès
       no s'hi afegeix res i el cos viatja exactament com sempre. */
    try {
      if (typeof loginToken === 'function') {
        const _t = loginToken();
        if (_t) bodyAmbToken = Object.assign({}, bodyAmbToken, { idToken: _t });
      }
    } catch (e) {}
    const res = await fetch(config.scriptUrl, { method: 'POST', body: JSON.stringify(bodyAmbToken), signal: ctrl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } catch (e) {
    if (_retry) {
      clearTimeout(timeout);
      await new Promise(r => setTimeout(r, 1500));
      return _appsScriptPostFetch(body, false);
    }
    throw e;
  } finally { clearTimeout(timeout); }
}

/* ============================================================
   CÀRREGA INICIAL
   ============================================================ */
// Pinta la UI amb les dades que tinguem (cache o fresques)
function _paintAllViews() {
  updateHomeCounters();
  const isVisible = id => {
    const el = document.getElementById('page-' + id);
    return el && !el.classList.contains('page-hidden');
  };
  if (isVisible('home'))         renderHome();
  if (isVisible('alumnes'))      renderAlumnesList();
  if (isVisible('registres'))    renderRegistre();
  if (isVisible('observacions')) renderObsGrid();
  if (isVisible('planning'))     renderPlanning();
  if (isVisible('tasques'))      renderTasques();
  if (isVisible('assoliments'))  renderAssoliments();
  if (isVisible('calendari'))    renderCalendari();
  if (isVisible('fitxa') && currentFitxaStudentId !== null) renderFitxa(currentFitxaStudentId);
  if (document.getElementById('panelOverlay').classList.contains('open')) renderPanelStudents(students);
  if (isVisible('comentaris')) initComentaris();
}

// Carrega l'estat principal des del cache local (instantani, sense xarxa)
function _loadMainFromCache() {
  try {
    const c = JSON.parse(localStorage.getItem('vedruna_cache_main') || 'null');
    if (!c) return false;
    if (c.students)   students      = c.students;
    if (c.registreItems) registreItems = c.registreItems;
    if (c.registreData)  registreData  = c.registreData;
    if (c.observacions)  { observacions = c.observacions; _obsAmo = {}; }
    if (c.personal)      personal      = c.personal;
    return !!c.students;
  } catch(e) { return false; }
}

/* ⚠ La còpia d'arrencada ha de ser SEMPRE la classe sencera de la tutoria.
   Si es desava amb la pantalla en una assignatura (mitja classe, o un altre
   grup), la propera vegada l'app arrencava amb aquells nens com si fossin
   la tutoria, i fins que no arribava el servidor en faltaven (7/10/2026). */
function _saveMainToCache() {
  try {
    let st = students, pe = personal;
    if (typeof _llistaDAssignatura !== 'undefined' && _llistaDAssignatura &&
        typeof _tutoriaAlumnes !== 'undefined' && _tutoriaAlumnes && _tutoriaAlumnes.length) {
      st = _tutoriaAlumnes.map(a => ({ id: a.id, nom: a.nom, genere: a.genere, rowId: a.rowId }));
      pe = {};
      _tutoriaAlumnes.forEach(a => {
        pe[a.id] = { tutor1:a.tutor1, correu1:a.correu1, tutor2:a.tutor2, correu2:a.correu2, telefons:a.telefons,
          obs:a.obs, pi:a.pi, am:a.am, especific:a.especific, eap:a.eap, seient:a.seient, dataNaix:a.dataNaix, rowId:a.rowId };
      });
    }
    localStorage.setItem('vedruna_cache_main', JSON.stringify({
      students: st, registreItems, registreData, observacions, personal: pe,
    }));
  } catch(e) {}
}

/* ============================================================
   LA PANTALLA D'ARRENCADA
   ------------------------------------------------------------
   En Pol, 5/9/2026: «a mi mateix em costa haver-me d'esperar i també
   identificar quan ha acabat de pensar». Surt SEMPRE en obrir l'app, tant
   si hi ha dades guardades com si no: mentre hi és, l'app no s'ha de poder
   tocar, i quan se'n va vol dir que ja està.

   Se n'ha d'anar sí o sí. Una pantalla que es queda enganxada deixa l'app
   inservible i l'única sortida seria tancar-la, o sigui que hi ha dues
   xarxes: als 6 segons apareix un botó per entrar igualment, i als 20 se'n
   va sola. Val més entrar amb dades velles que no poder entrar.
   ============================================================ */

let _arrencadaFeta = false;
let _arrencadaBoto = null;
let _arrencadaMort = null;

function _arrencadaEstat(txt) {
  const e = document.getElementById('arrencadaEstat');
  if (e && txt) e.textContent = txt;
}

function _arrencadaFora(aPols) {
  if (_arrencadaFeta) return;
  _arrencadaFeta = true;
  if (_arrencadaBoto) { clearTimeout(_arrencadaBoto); _arrencadaBoto = null; }
  if (_arrencadaMort) { clearTimeout(_arrencadaMort); _arrencadaMort = null; }
  const el = document.getElementById('arrencada');
  if (!el) return;
  if (!aPols) _arrencadaEstat('Ja està');
  el.classList.add('fora');
  /* Es treu del tot: si es quedés, encara que no es vegi, taparia els clics
     i l'app semblaria morta. */
  setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 500);
}

function _arrencadaComenca() {
  const el = document.getElementById('arrencada');
  if (!el) return;
  _arrencadaBoto = setTimeout(() => {
    _arrencadaEstat('El servidor de Google està trigant més del compte…');
    const b = document.getElementById('arrencadaSurt');
    if (b) b.hidden = false;
  }, 6000);
  _arrencadaMort = setTimeout(() => _arrencadaFora(true), 20000);
}

async function loadAll() {
  _arrencadaComenca();
  if (!config.scriptUrl) {
    /* Encara no està connectada: no hi ha res a esperar i seria una pantalla
       negra per sempre. Que entri i vegi el «Pas 1». */
    updateSync('', 'No configurat');
    _arrencadaFora(true);
    return;
  }

  // 1) PINTA IMMEDIATAMENT des del cache local (l'app es veu plena a l'instant)
  /* I d'aquí surt si l'arrencada s'ha de tapar o no. Si el cache ha pintat,
     l'app JA es veu plena: tapar-la seria bloquejar-la per res i faria l'efecte
     contrari, semblar més lenta. Si NO ha pintat —el primer cop, un ordinador
     nou, o just després d'una versió nova— tot són pantalles buides: la mestra
     obriria apartats i els trobaria sense res, que és exactament el que fa
     pensar que l'app està espatllada. Llavors sí que s'espera. */
  /* ⚠ Amb xarxa pròpia: si el que hi ha guardat al navegador està tocat i
     pintar-ho peta, això passa ABANS del try de la connexió i l'error se
     n'aniria amunt sense que ningú el reculli —amb la pantalla d'arrencada
     al davant per sempre i l'app inservible. Val més arrencar sense el que
     hi havia guardat que no arrencar. */
  let _hiHaviaDades = false;
  try {
    _hiHaviaDades = _loadMainFromCache();
    if (_hiHaviaDades) {
      document.getElementById('setupBanner').style.display = 'none';
      _paintAllViews();
    }
  } catch (e) { _hiHaviaDades = false; }
  updateSync('syncing', _hiHaviaDades ? 'Actualitzant…' : 'Sincronitzant…');

  // 2) UNA SOLA CRIDA que ho porta TOT (bootstrap): dades principals, planning,
  //    tasques, calendari, assoliments, perfil, IDs dels fulls i alumnes del
  //    grup de tutoria. Substitueix 5-7 crides encadenades → molt més ràpid.
  try {
    const weekIds = [getPlanWeekId(-1), getPlanWeekId(0), getPlanWeekId(1)];
    const _t0Boot = Date.now();
    let _peticio = appsScriptGet({ action: 'bootstrap', weekIds: JSON.stringify(weekIds) });
    /* Arrencada amb l'app buida: es tapa. Ningú no ha clicat res —o sigui que
       el vel no sortiria sol— però és el moment en què més fàcil és pensar que
       està espatllada, perquè tot es veu buit. */
    /* Res de vel: ja hi ha la pantalla d'arrencada al davant, que fa la
       mateixa feina i millor. Un vel damunt d'un altre només enfosquiria
       el logo. */
    _arrencadaEstat(_hiHaviaDades ? 'Posant-ho tot al dia…' : 'Carregant les teves dades…');
    const boot = await _peticio;

    /* El servidor diu que qui truca no s'ha identificat, o que la seva
       credencial ja ha caducat. Es prova de renovar-la en silenci —que és el
       cas de cada dia: l'app oberta des d'ahir— i, si no es pot, s'ensenya
       el botó d'entrar. No es tracta com un error de connexió, perquè no ho
       és i l'avís confondria. */
    /* ⚠ AQUESTA VA PRIMERA, I NO ÉS CAP CAPRITX D'ORDRE.

       La resposta de «aquesta app no és teva» també porta `_loginError`
       —l'ha de portar, perquè una app endarrerida sàpiga que és cosa de
       l'entrada i no de la xarxa—. Si es mirés primer la de baix, es
       demanaria una credencial nova, Google tornaria la mateixa (que és
       bona) i l'app ho tornaria a demanar tot: voltes i voltes. Va
       passar el 18/10/2026. */
    if (boot && boot._loginAltri) {
      try { if (typeof loginNoEsTeva === 'function') loginNoEsTeva(); } catch (e) {}
      _arrencadaFora(true);
      return;
    }

    if (boot && boot._loginError) {
      try { if (typeof loginCaducat === 'function') loginCaducat(); } catch (e) {}
      _arrencadaFora(true);
      return;
    }

    // Error d'autorització: el token no coincideix
    if (boot && boot._authError) {
      updateSync('error', 'No autoritzat');
      _arrencadaFora(true);
      /* Amb la pantalla buida cal explicar-ho tot; amb dades a la cache la
         pantalla s omple igualment i el perill es el contrari: que sembli que
         va be. Aquesta bifurcacio hi era a la branca de xarxa i aqui no, o
         sigui que qui tenia dades no llegia enlloc que el que escrivis no es
         desaria (segona auditoria, 8/9/2026). */
      if (!students.length) _mostraErrorConnexio('auth');
      else _avisDadesVelles('auth');
      /* ⚠ «ENCARA NO HAS DIT QUE FAS» AMB EL PROBLEMA A LA CONNEXIO.

         Segona auditoria (8/9/2026): sense connexio i sense copia al
         navegador, Alumnes deia que no tenia assignatures al perfil i la
         manava a omplir-lo. `_ultimaFallidaAlumnes` nomes s omplia dins de
         `_carregaTutoriaAlumnes`, i alla no s hi arriba si el que ha fallat
         es el PERFIL. Es marca aqui, que es on de debo se sap. */
      _ultimaFallidaAlumnes = _ultimaFallidaAlumnes || 'no s ha pogut parlar amb el servidor';

      /* I es continua provant. Si no, l app es quedava amb la franja
         vermella per sempre. */
      _startBackgroundRefresh();
      return;
    }
    // Error de xarxa: no s'ha pogut arribar al servidor
    if (boot && boot._networkError) {
      updateSync('error', 'Sense connexió');
      _arrencadaFora(true);
      /* Amb la pantalla buida cal explicar-ho tot; amb dades a la cache la
         pantalla s'omple igualment i el perill és el contrari: que sembli que
         va bé. Per això aquí també s'avisa —d'una altra manera. */
      if (!students.length) _mostraErrorConnexio('network');
      else _avisDadesVelles('network');
      /* ⚠ «ENCARA NO HAS DIT QUE FAS» AMB EL PROBLEMA A LA CONNEXIO.

         Segona auditoria (8/9/2026): sense connexio i sense copia al
         navegador, Alumnes deia que no tenia assignatures al perfil i la
         manava a omplir-lo. `_ultimaFallidaAlumnes` nomes s omplia dins de
         `_carregaTutoriaAlumnes`, i alla no s hi arriba si el que ha fallat
         es el PERFIL. Es marca aqui, que es on de debo se sap. */
      _ultimaFallidaAlumnes = _ultimaFallidaAlumnes || 'no s ha pogut parlar amb el servidor';

      /* I es continua provant. Si no, l app es quedava amb la franja
         vermella per sempre. */
      _startBackgroundRefresh();
      return;
    }
    if (boot.ok) {
      /* Si mentre arribava s'ha desat res (el que havia quedat a la cua de
         l'altre dia surt just en arrencar), aquesta foto és d'abans: s'ha
         d'aplicar igualment —és la primera—, però se'n demana una de nova
         de seguida. Veure `_hiHaEscripturaDesDe`. ⚠ Es mira ABANS d'aplicar:
         aplicar-la ja engega les seves pròpies escriptures de manteniment, i
         comptar-les faria demanar-ho tot dues vegades a cada arrencada. */
      const _fotoVella = _hiHaEscripturaDesDe(_t0Boot);
      _applyBootstrap(boot);
      if (_fotoVella) _refrescTornaHi();
    } else {
      // Resposta rebuda però amb error del backend
      updateSync('error', 'Error');
      _arrencadaFora(true);
      if (!students.length) _mostraErrorConnexio('backend', boot && boot.error);
      else _avisDadesVelles('backend');
      /* ⚠ «ENCARA NO HAS DIT QUE FAS» AMB EL PROBLEMA A LA CONNEXIO.

         Segona auditoria (8/9/2026): sense connexio i sense copia al
         navegador, Alumnes deia que no tenia assignatures al perfil i la
         manava a omplir-lo. `_ultimaFallidaAlumnes` nomes s omplia dins de
         `_carregaTutoriaAlumnes`, i alla no s hi arriba si el que ha fallat
         es el PERFIL. Es marca aqui, que es on de debo se sap. */
      _ultimaFallidaAlumnes = _ultimaFallidaAlumnes || 'no s ha pogut parlar amb el servidor';

      /* I es continua provant. Si no, l app es quedava amb la franja
         vermella per sempre. */
      _startBackgroundRefresh();
      return;
    }

    _ultimaFallidaAlumnes = null;   // ha anat bé: fora la marca de l'última fallada
    _saveMainToCache(); // desa per a la propera arrencada instantània
    try { _posaEnllacosDocs(); } catch (e) {}   // els botons dels documents, al dia
    /* La ratlla la decideix `_finalitzaRefresc`, no aqui: si queda res a la
       cua ha de dir-ho, no pas «Sincronitzat» (segona auditoria, 8/9/2026). */
    _finalitzaRefresc(boot);
    document.getElementById('setupBanner').style.display = 'none';
    _paintAllViews();
    /* Ja hi ha les dades i la pantalla està pintada: fora l'arrencada. Aquí
       i no abans —el que ha de dir la pantalla és «ja pots mirar», no «ja
       he demanat les dades». */
    _arrencadaFora();

    // A l'app de direcció el bootstrap no porta cap grup (no en tenen de
    // tutoria): es torna a obrir el que miraven l'últim cop.
    if (_rolDireccio() && _dirGrup()) _dirCarregaGrup(_dirGrup());

    // === CÀRREGUES EN SEGON PLA (no bloquegen; el botó ja és verd) ===
    loadGoogleTasksSilent();

    // Google Calendar del mes actual (i el següent) — a 1s
    setTimeout(() => {
      const _now = new Date();
      const _y = _now.getFullYear(), _m = _now.getMonth();
      const _nextY = _m === 11 ? _y + 1 : _y;
      const _nextM = _m === 11 ? 0 : _m + 1;
      _loadGCalEvents(_y, _m).then(() => {
        const planVisible = !document.getElementById('page-planning').classList.contains('page-hidden');
        const homeVisible = !document.getElementById('page-home').classList.contains('page-hidden');
        if (planVisible) renderPlanning();
        if (homeVisible) renderHome();
        // El mes següent, encara més tard
        setTimeout(() => _loadGCalEvents(_nextY, _nextM), 3000);
      });
    }, 1000);

    // Resum de notes per a les fitxes — a 4s
    setTimeout(() => { if (typeof _prefetchNotesResum === 'function') _prefetchNotesResum(); }, 4000);

    // Notes de totes les assignatures — l'últim, a 6s (i internament una rere l'altra)
    setTimeout(() => { if (typeof prefetchAllNotes === 'function') prefetchAllNotes(); }, 6000);

    /* Publicar el resum de les assignatures d'altres grups, perquè el tutor/a
       i la direcció les vegin a la fitxa. Va l'últim de tot i d'una en una:
       no ha de fer esperar res. Veure `publicaTotesLesMevesNotes()`. */
    setTimeout(() => { if (typeof publicaTotesLesMevesNotes === 'function') publicaTotesLesMevesNotes(); }, 12000);

    initNotifications();

    // Activa el refresc automàtic en segon pla (només un cop)
    _startBackgroundRefresh();
  } catch (e) {
    updateSync('error', 'Error');
    /* ⚠ SI L ARRENCADA FALLAVA, L APP NO S HI TORNAVA MAI.

       Trobat a la segona auditoria (8/9/2026): `_startBackgroundRefresh()`
       nomes es cridava al cami felic. Amb una arrencada fallida, l app es
       quedava amb la franja vermella per sempre i no tornava a provar-ho ni
       quan tornava la connexio —just el contrari del que promet la versio. */
    _startBackgroundRefresh();
    if (typeof _pendentsTe === 'function' && _pendentsTe()) _pendentsEngegaRellotge();
    /* ⚠ Passi el que passi, l'arrencada se'n va. Si petés aquí i es quedés,
       l'app seria una pantalla granada i prou, i l'única sortida seria
       tancar-la. */
    _arrencadaFora(true);
    /* Amb cache no es fa l'error gran (l'app ja va), pero SI que s'avisa que
       el que es veu es del darrer cop: la pantalla plena no ha de fer creure
       que la connexio va be. */
    /* ⚠ AIXÒ NO ÉS LA CONNEXIÓ (22/11/2026). Les fallades de xarxa no arriben
       aquí (`appsScriptGet` no llança: torna `_networkError`); el que arriba
       aquí és una part de l'app que ha petat. Dir «No es pot connectar» feia
       buscar el problema on no era. */
    if (typeof diagApunta === 'function') diagApunta('En arrencar: ' + ((e && e.message) || e));
    if (!students.length) _mostraErrorConnexio('app', e && e.message);
    else _avisDadesVelles('app');
  }
}

// Mostra un missatge d'error de connexió clar segons el tipus de problema.
// Ajuda els companys a saber què passa sense haver de demanar ajuda.
function _mostraErrorConnexio(tipus, detall) {
  let titol, missatge;
  switch (tipus) {
    case 'auth':
      titol = 'No autoritzat';
      missatge = 'La clau de seguretat no coincideix amb la del servidor. Això no ho pots arreglar tu: digues-ho en Pol.';
      break;
    case 'network':
      titol = 'No es pot connectar';
      missatge = 'No s\'ha pogut arribar al servidor. Mira que tinguis connexió a internet i torna-ho a provar d\'aquí a un moment. Si continua, digues-ho en Pol.';
      break;
    case 'backend':
      titol = 'Error del servidor';
      missatge = (detall || 'El servidor ha respost amb un error.') +
        ' Si parla de permisos, potser no tens accés al full de grups o desdoblaments: cal que el propietari te\'ls comparteixi.';
      break;
    case 'app':
      titol = 'Una part de l\'app ha fallat';
      missatge = 'No és la connexió' + (detall ? ' (' + detall + ')' : '') +
        '. Ves a Configuració → Diagnòstic, fes-ne una foto i envia-la a en Pol.';
      break;
    default:
      titol = 'Error';
      missatge = detall || 'Hi ha hagut un problema desconegut.';
  }
  showToast(titol + ': ' + missatge, 'error');
  // El toast se'n va als 8 segons i abans el bàner es quedava dient
  // "Pas 1: Configura la connexió" — que és fals si ja està configurada i el
  // que passa és que el servidor no respon. El bàner ha de dir QUÈ passa i
  // quedar-s'hi fins que es resolgui.
  const banner = document.getElementById('setupBanner');
  if (banner) {
    banner.style.display = 'block';
    _bannerEsError = true;
    const bt = banner.querySelector('.setup-banner-text');
    if (bt) {
      bt.innerHTML = '<strong>' + escapeHtml(titol) + ':</strong> ' + escapeHtml(missatge) +
        ' <a onclick="openConfig()">Obrir configuració →</a>';
    }
  }
}

/* ⚠ EL SERVIDOR CAIGUT AMB LA CACHE CALENTA.

   Trobat a l'auditoria del 6/9/2026. Si el servidor no responia però el
   navegador encara guardava les dades de l'últim cop, l'app les pintava i
   només ho deia amb el puntet de dalt a la dreta —que ningú no mira. La
   mestra passava una hora escrivint damunt d'unes dades de fa dos dies
   pensant que eren les d'ara.

   Ara ho diu la franja, i s'hi queda fins que torni. Aquesta franja NO parla
   de configurar res: la connexió ja està configurada, el que passa és que
   avui no arriba. */
function _avisDadesVelles(quin) {
  const banner = document.getElementById('setupBanner');
  if (!banner) return;
  const bt = banner.querySelector('.setup-banner-text');
  const text = quin === 'auth'
    ? "Ara mateix el servidor no et deixa entrar. El que veus és <strong>del darrer cop</strong> i el que escriguis no s'hi desarà."
    : quin === 'app'
    ? "Una part de l'app ha fallat en obrir-se (no és la connexió). El que veus pot ser <strong>del darrer cop</strong>. Ves a Configuració → Diagnòstic i envia'n una foto a en Pol."
    : "No s'arriba al servidor. El que veus és <strong>del darrer cop</strong>: pots consultar-ho, però el que escriguis quedarà esperant aquí fins que torni.";
  if (bt) bt.innerHTML = text + ' <a onclick="reintentaConnexio()">Torna-ho a provar →</a>';
  banner.style.display = 'block';
  _bannerEsError = true;
}

/* El botó de la franja: torna a demanar-ho tot, sense recarregar l'app.
   No fa servir cap acció nova del servidor a posta: així funciona igual amb
   el `Code.gs` d'abans i la mestra no es queda amb un botó que no va. */
async function reintentaConnexio() {
  updateSync('syncing', 'Provant…');
  if (typeof _pendentsProva === 'function') { try { await _pendentsProva(); } catch (e) {} }
  if (typeof loadAll === 'function') await loadAll();
}

/* ============================================================
   REFRESC AUTOMÀTIC EN SEGON PLA
   Manté totes les dades al dia sense entrar a cada pàgina.
   ============================================================ */
let _bgRefreshTimer = null;
let _bgRefreshing   = false;
// Bloqueig: quan l'usuari està editant, el refresc en segon pla s'espera
// per no sobreescriure el que està fent (evita pèrdua de dades i salts d'scroll).
let _editingLock    = false;
/* ESTÀ ESCRIVINT ARA MATEIX?

   Si ho està, el refresc de fons no ha de tocar res: substituir el que la
   mestra té a mitges pel que hi ha al full és perdre-li la feina.

   Fins ara només es miraven TRES overlays, i el forat gros no era cap
   overlay: era la pantalla del **Perfil**, que no n'és cap. Escrivies el
   nom, canviaves de pestanya i tornaves, i `_applyBootstrap` repintava el
   perfil amb el del servidor (auditoria 6/9/2026).

   Ara, a més dels overlays, es mira si el cursor és dins d'un camp de text
   o si hi ha cap overlay obert, sigui quin sigui. Així els que es facin
   demà tampoc no caldrà anar-los afegint d'un en un. */
function _isEditing() {
  // Qualsevol finestra d'edició oberta (no una llista tancada d'elles)
  if (document.querySelector('.modal-overlay.open, .panel-overlay.open, .drawer-overlay.open')) return true;
  const editSelectors = ['#personalOverlay.open', '#addObsOverlay.open', '#obsDrawerOverlay.open'];
  for (const sel of editSelectors) {
    if (document.querySelector(sel)) return true;
  }
  // El cursor dins d'un camp: està escrivint, encara que no sigui a cap modal
  const a = document.activeElement;
  if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' ||
            a.isContentEditable)) return true;
  // La pantalla del Perfil oberta: no és cap overlay i es repinta sencera
  const perfil = document.getElementById('page-perfil');
  if (perfil && !perfil.classList.contains('page-hidden')) return true;
  return _editingLock;
}

function _startBackgroundRefresh() {
  if (_bgRefreshTimer) return; // ja actiu
  // Refresc periòdic cada 3 minuts (prou per mantenir-ho al dia sense saturar)
  _bgRefreshTimer = setInterval(_backgroundRefresh, 180000);
  // Refresc quan la pestanya torna a ser visible (tornes a l'app)
  /* ⚠ CADA COP QUE ES TORNAVA A LA PESTANYA ES DEMANAVA TOT (13/11/2026).

     Una mestra que va i ve entre l'app, el ClickEdu i el Drive torna a la
     pestanya desenes de vegades en una hora, i cada tornada demanava tot el
     full al servidor: uns segons de feina de Google, la ratlla de dalt
     movent-se i la pantalla repintant-se, per unes dades que tenien dos
     segons. Si el que hi ha és de fa menys d'un minut, ja val. El que hagi
     quedat pendent de desar sí que es torna a provar de seguida: tornar a
     la pestanya sol voler dir tornar a tenir connexió. */
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    try { if (typeof _caselles !== 'undefined' && _caselles.length) _casellesEnvia(); } catch (e) {}
    try { if (typeof _pendentsTe === 'function' && _pendentsTe()) _pendentsProva(); } catch (e) {}
    if (_recentFullLoad()) return;
    _backgroundRefresh();
  });
}

/* Que ha de dir la ratlla de baix quan acaba un refresc de fons. Es aqui i no
   escampat perque el refresc de fons, l arrencada i la cua diguin totes tres
   el mateix. */
function _finalitzaRefresc(resposta) {
  const haFallat = !resposta || resposta.ok === false || resposta._networkError || resposta._authError;
  const pendents = (typeof _pendents !== 'undefined' && _pendents) ? _pendents.length : 0;
  if (haFallat) {
    /* La credencial de Google ha caducat amb l'app oberta. Es renova en
       silenci i NO es diu «sense connexió», que seria mentida i la faria
       mirar el wifi quan el wifi va bé. */
    /* Primer la de «no és teva» (veure l'arrencada: la porta `_loginError`
       també, i mirar-les a l'inrevés faria donar voltes). Aquí no es diu
       «Tornant a entrar…», que seria mentida: no s'hi tornarà. */
    if (resposta && resposta._loginAltri) {
      try { if (typeof loginNoEsTeva === 'function') loginNoEsTeva(); } catch (e) {}
      updateSync('error', 'Aquesta app no és teva');
      return;
    }
    if (resposta && resposta._loginError) {
      try { if (typeof loginCaducat === 'function') loginCaducat(); } catch (e) {}
      updateSync('error', 'Tornant a entrar…');
      if (pendents && typeof _pendentsEngegaRellotge === 'function') _pendentsEngegaRellotge();
      return;
    }
    updateSync('error', resposta && resposta._authError ? 'No autoritzat' : 'Sense connexió');
    if (typeof _avisDadesVelles === 'function' && students.length) {
      _avisDadesVelles(resposta && resposta._authError ? 'auth' : 'network');
    }
    if (pendents && typeof _pendentsEngegaRellotge === 'function') _pendentsEngegaRellotge();
    return;
  }
  if (pendents) {
    updateSync('error', pendents === 1 ? '1 canvi sense desar' : pendents + ' canvis sense desar');
    if (typeof _pendentsEngegaRellotge === 'function') _pendentsEngegaRellotge();
    if (typeof _pendentsProva === 'function') _pendentsProva();
    return;
  }
  updateSync('ok', 'Sincronitzat'); updateStatSync();
}

/* Torna a demanar el refresc que s'acaba de descartar per vell, quan ja no
   hi hagi res escrivint-se. Tres intents com a molt: si la mestra no para
   d'escriure, el que té a la pantalla ja és el més nou que hi ha, i el
   refresc de cada tres minuts ja hi tornarà. */
let _bgTornades = 0, _bgTornaTemps = null;
function _refrescTornaHi(esperes) {
  if (_bgTornaTemps) return;
  if (!esperes && _bgTornades >= 3) { _bgTornades = 0; return; }
  if (!esperes) _bgTornades++;
  _bgTornaTemps = setTimeout(() => {
    _bgTornaTemps = null;
    // Encara s'està desant: s'espera una mica més (mig minut com a molt).
    if (_escriptEnMarxa > 0 && (esperes || 0) < 20) { _refrescTornaHi((esperes || 0) + 1); return; }
    _backgroundRefresh();
  }, 1500);
}

/* La llista d'alumnes s'ha quedat sense aplicar perquè hi havia un quadre
   obert: quan es tanqui, es torna a demanar (es mira cada tres segons, un
   minut com a molt). */
let _alumnesEsperant = null;
function _alumnesQuanAcabi() {
  if (_alumnesEsperant) return;
  let voltes = 0;
  _alumnesEsperant = setInterval(() => {
    voltes++;
    if (voltes > 20) { clearInterval(_alumnesEsperant); _alumnesEsperant = null; return; }
    if (typeof _isEditing === 'function' && _isEditing()) return;
    clearInterval(_alumnesEsperant); _alumnesEsperant = null;
    _lastFullLoadTs = 0;
    _backgroundRefresh();
  }, 3000);
}

async function _backgroundRefresh() {
  if (!config.scriptUrl || _bgRefreshing || document.hidden) return;
  // No refresquis mentre l'usuari està editant (evita sobreescriure el seu treball)
  if (_isEditing()) return;
  _bgRefreshing = true;
  try {
    // Una sola crida consolidada (bootstrap): ho porta tot i respecta el grup de tutoria
    const weekIds = [getPlanWeekId(-1), getPlanWeekId(0), getPlanWeekId(1)];
    const _t0 = Date.now();
    const boot = await appsScriptGet({ action: 'bootstrap', weekIds: JSON.stringify(weekIds) }, false);
    /* La foto és d'abans d'una cosa que s'ha desat mentre viatjava: no es
       posa (trauria de la pantalla el que la mestra acaba de fer) i es torna
       a demanar d'aquí a un moment. Veure `_hiHaEscripturaDesDe`. */
    if (boot && boot.ok && _hiHaEscripturaDesDe(_t0)) {
      _bgRefreshing = false;
      _refrescTornaHi();
      return;
    }
    if (boot && boot.ok) {
      _bgTornades = 0;
      _applyBootstrap(boot);
      // Només es desa al cache si el bootstrap ha arribat de debò. Si falla,
      // `students` pot ser mitja classe (venim d'una assignatura desdoblada)
      // i desar-ho congelaria aquella llista per a la propera arrencada.
      _saveMainToCache();
    }

    // Repinta NOMÉS la pàgina visible
    _paintAllViews();
    /* ⚠ LA RATLLA DEIA «SINCRONITZAT» AMB LA FEINA SENSE DESAR.

       Trobat a la segona auditoria (8/9/2026). `_appsScriptGetFetch` NO llança
       mai —quan falla torna {ok:false,_networkError:true}—, o sigui que el
       try/catch d aquesta funcio no s executava i sempre s arribava aqui. Amb
       el servidor caigut i canvis a la cua, el puntet es posava VERD, i com
       que el verd tambe treu la franja d avis, l avis de «el que veus es del
       darrer cop» desapareixia amb el servidor igual de caigut.

       Ara el verd nomes es posa si la crida ha anat BE i no queda res a la
       cua. Si no, es diu el que hi ha. */
    _finalitzaRefresc(boot);
  } catch(e) {
    // Silenciós: ja ho reintentarà al pròxim cicle
  }
  _bgRefreshing = false;
}

/* ============================================================
   ALUMNES — PÀGINA LLISTA
   ============================================================ */
/* Per què no hi ha alumnes? No és el mateix no estar connectada que no tenir
   tutoria. Abans sempre deia "Connecta amb Google Sheets per veure els alumnes",
   fins i tot estant connectada: una especialista pensava que li fallava la
   connexió i anava a Configuració a buscar-hi un problema que no hi era. */
/* ⚠ «No hi ha cap alumne» i «no ho he pogut demanar» NO són el mateix.

   Trobat a l'auditoria del 6/9/2026: amb el servidor caigut i sense còpia
   local, la pantalla d'Alumnes deia «Encara no hi ha cap alumne a 2n C —
   quan els alumnes del teu grup siguin al full compartit, sortiran aquí
   sols». La mestra en treia la conclusió que la direcció no havia penjat la
   llista, i no era això: era que no s'havia pogut preguntar. */
let _ultimaFallidaAlumnes = null;   // el motiu de l'última càrrega que ha fallat

function _motiuSenseAlumnes() {
  if (!config.scriptUrl) {
    return { titol: 'Encara no estàs connectada',
             text: 'Ves a <strong>Configuració</strong> i enganxa la URL que et van donar.' };
  }
  if (_ultimaFallidaAlumnes) {
    return { titol: 'No he pogut demanar la llista',
             text: 'Això <strong>no vol dir que el grup estigui buit</strong>: vol dir que ara mateix no s\'ha pogut parlar amb el full. ' +
                   'Torna-ho a provar d\'aquí a una estona. Si segueix igual demà, digues-ho en Pol.<br><small>' +
                   escapeHtml(String(_ultimaFallidaAlumnes)) + '</small>' };
  }
  if (typeof esEspecialista === 'function' && esEspecialista()) {
    return { titol: 'Tria un grup',
             text: 'Al selector de dalt tria de quin dels teus grups vols veure els alumnes. Si no n\'hi surt cap, digues a <strong>El meu perfil</strong> a quins grups fas classe.' };
  }
  if (_rolDireccio()) {
    return _dirGrup()
      ? { titol: _dirGrup() + ' encara no té cap alumne',
          text: 'Aquest grup no té ningú al full compartit de l\'escola. Quan hi siguin, sortiran aquí sols.' }
      : { titol: 'Tria un grup',
          text: 'A dalt, tria el curs i la línia del grup que vols mirar. Pots entrar a qualsevol grup de primària.' };
  }
  const teTutoria = (typeof grupActual === 'function') && grupActual();
  if (!teTutoria) {
    /* ⚠ AIXÒ LI DEIA DE FER UNA COSA QUE NO PODIA FER.

       Trobat a l'auditoria del 6/9/2026: a una mestra acabada d'estrenar,
       aquí hi deia «tria l'assignatura al menú de l'esquerra», i al menú no
       hi havia cap assignatura —perquè encara no havia omplert el perfil. Es
       quedava clicant per un menú buit. Ara, si no en té cap, se li diu on
       s'omple; si en té, la instrucció d'abans sí que se pot seguir. */
    const _teAssigs = (typeof _perfilEntradesAmbGrup === 'function') &&
                      _perfilEntradesAmbGrup().length > 0;
    if (!_teAssigs) {
      return { titol: 'Encara no has dit què fas',
               text: 'Ves a <strong>El meu perfil</strong> i digues de quin grup ets tutor/a, o a quins cursos fas classe. ' +
                     'A partir d\'aquí l\'app ja sap quins alumnes t\'ha d\'ensenyar.' };
    }
    return { titol: 'No ets tutor/a de cap grup',
             text: 'Aquesta pantalla mostra els alumnes de la teva tutoria. Per veure els d\'un curs on fas classe, tria l\'assignatura al menú de l\'esquerra i clica <strong>Veure alumnes</strong>.' };
  }
  return { titol: 'Encara no hi ha cap alumne a ' + teTutoria,
           text: 'Quan els alumnes del teu grup siguin al full compartit, sortiran aquí sols.' };
}

function _pintaEstatBuitAlumnes(el) {
  if (!el) return;
  const m = _motiuSenseAlumnes();
  const p = el.querySelector('p');
  if (p) p.innerHTML = '<strong>' + m.titol + '</strong><br>' + m.text;
}

/* Quants alumnes hi ha i de quin gènere, sota els botons dels documents.
   ⚠ Els que no tenen gènere posat també es diuen: si no, els números no
   sumarien el total i qui ho miri es pensarà que l'app compta malament.
   És, a més, la manera de veure que en falta algun per triar. */
/* Un nom preparat per comparar-lo: sense accents, sense majuscules i sense
   els espais de mes. Aixi «julia serra» troba la «Júlia  Serra». */
/* Per buscar un nom: sense accents ni majúscules, i sense els signes que
   cada teclat escriu a la seva manera. El mòbil posa l'apòstrof corbat (’)
   i el nom del full porta el recte ('): «d’abadal» no trobava «d'Abadal».
   Tampoc «gal.la» ni «galla» trobaven «Gal·la» (14/11/2026). */
function _normCerca(t) {
  return String(t == null ? '' : t)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\u2019\u2018\u00b4'`·.\-]/g, '')
    .replace(/\s+/g, ' ').trim();
}

function _alumnesCompteText() {
  const total = students.length;
  if (!total) return '';
  const nens = students.filter(s => s.genere === 'm').length;
  const nenes = students.filter(s => s.genere === 'f').length;
  const sense = total - nens - nenes;
  let t = total + (total === 1 ? ' alumne' : ' alumnes') + ' · ' +
          nens + (nens === 1 ? ' nen' : ' nens') + ' i ' +
          nenes + (nenes === 1 ? ' nena' : ' nenes');
  if (sense) t += ' · ' + sense + (sense === 1 ? ' sense gènere' : ' sense gènere');
  return t;
}

function renderAlumnesList() {
  const container = document.getElementById('alumnesList');
  container.querySelectorAll('.alumne-card').forEach(el => el.remove());
  const empty = document.getElementById('alumnesEmpty');
  const compte = document.getElementById('alumnesCompte');
  if (compte) {
    compte.textContent = _alumnesCompteText();
    compte.style.display = students.length ? '' : 'none';
  }
  /* ⚠ A ALUMNES NO HI HAVIA CAP CERCA.

     Trobat a l auditoria del 6/9/2026: l unica que existia era dins del calaix
     «Gestionar alumnes», al qual ja no s hi arriba, i no entenia els accents
     («julia» no trobava la «Júlia»). Amb 25 targetes, buscar un nen concret
     volia dir passar-les totes amb l ull. Ara la cerca es aqui, i tant li fan
     els accents i les majuscules. */
  /* ⚠ EL FILTRE ES QUEDAVA ACTIU AMB EL QUADRE AMAGAT.

     Segona auditoria (8/9/2026). El quadre de cerca s'amaga quan la llista
     baixa de nou alumnes (al canviar de grup, per exemple), però el que hi
     havia escrit s'hi quedava i tres línies més avall es tornava a llegir:
     la mestra veia «Cap alumne amb «mar»» i cap quadre on esborrar-ho. Sense
     manera de sortir-ne si no era recarregant.

     Si s'amaga, es buida: un filtre que no es veu no pot manar. */
  const _cercaBox = document.getElementById('alumnesCercaBox');
  const _campCerca = document.getElementById('alumnesCerca');
  const _esVeu = students.length > 8;
  if (_cercaBox) _cercaBox.style.display = _esVeu ? '' : 'none';
  if (!_esVeu && _campCerca) _campCerca.value = '';
  const _q = _normCerca((_campCerca || {}).value || '');
  /* …i també sense espais: «o brien» ha de trobar «O'Brien». */
  const _qJunt = _q.replace(/ /g, '');
  const _llista = _q ? students.filter(s => {
    const n = _normCerca(s.nom);
    return n.indexOf(_q) !== -1 || n.replace(/ /g, '').indexOf(_qJunt) !== -1;
  }) : students;

  if (!students.length) { _pintaEstatBuitAlumnes(empty); empty.style.display = 'block'; return; }
  if (!_llista.length) {
    const p = empty.querySelector('p');
    if (p) p.innerHTML = '<strong>Cap alumne amb «' + escapeHtml(_q) + '»</strong><br>Prova amb una altra part del nom.';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  const _alFrag = document.createDocumentFragment();
  _llista.forEach(s => {
    const obs      = _obsDe(s.id);
    const obsCount = Object.values(obs).filter(v => v && v.trim()).length;
    const pd       = personal[s.id] || {};
    const hasMedic = pd.obs && pd.obs.trim();
    const hasEspec = pd.especific && pd.especific.trim();
    const hasAlert = hasMedic || hasEspec;
    const alertTip = [hasMedic ? '✚ ' + pd.obs : '', hasEspec ? '⚠ ' + pd.especific : ''].filter(Boolean).join('\n');
    const hasData  = pd.tutor1 || pd.correu1 || pd.tutor2 || pd.correu2 || pd.telefons || pd.obs || pd.especific;
    const hasPI    = pd.pi && pd.pi.trim();
    const hasAM    = pd.am && pd.am.trim();

    const card = document.createElement('div');
    card.className = 'alumne-card';
    card.innerHTML = `
      <div class="alumne-card-corner">
        ${hasPI ? '<span class="alumne-badge-pi" title="Pla Individualitzat: ' + escapeHtml(pd.pi.replace(/\|/g,', ')) + '">PI</span>' : ''}
        ${hasAM ? '<span class="alumne-badge-am" title="Adaptació Metodològica: ' + escapeHtml(pd.am.replace(/\|/g,', ')) + '">AM</span>' : ''}
        ${hasAlert ? '<span class="alumne-card-alert" title="' + escapeHtml(alertTip) + '">⚠</span>' : ''}
      </div>
      <div class="alumne-card-top" role="button" tabindex="0" aria-label="Obrir la fitxa de ${escapeHtml(nomAlumne(s))}" title="Obrir fitxa">
        <div class="student-avatar alumne-card-avatar">${getInitials(s.nom)}</div>
        <div class="alumne-card-nom">${escapeHtml(nomAlumne(s))}</div>
      </div>
      <div class="alumne-card-actions">
        <button class="alumne-card-btn ${hasData ? 'active' : ''}" aria-label="Dades personals de ${escapeHtml(nomAlumne(s))}" title="Dades personals">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        </button>
        <button class="alumne-card-btn ${obsCount ? 'active' : ''}" aria-label="Observacions de ${escapeHtml(nomAlumne(s))}" title="${obsCount ? obsCount + ' observacions' : 'Sense observacions'}" style="position:relative">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          ${obsCount ? '<span class="obs-badge" style="top:-4px;right:-4px">' + (obsCount > 9 ? '9+' : obsCount) + '</span>' : ''}
        </button>
      </div>`;

    const _dalt = card.querySelector('.alumne-card-top');
    _dalt.addEventListener('click', () => showFitxa(s.id));
    _dalt.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); showFitxa(s.id); } });
    card.querySelectorAll('.alumne-card-btn')[0].addEventListener('click', e => { e.stopPropagation(); openPersonalDrawer(s.id); });
    card.querySelectorAll('.alumne-card-btn')[1].addEventListener('click', e => { e.stopPropagation(); openObsDrawer(s.id); });

    /* El tercer botó: apuntar una entrevista amb la família sense haver
       d'obrir la fitxa. Només es pinta a qui tingui tutoria (veure
       js/entrevistes.js). */
    try { if (typeof afegeixBotoEntrevistes === 'function') afegeixBotoEntrevistes(card, s); } catch (e) {}

    /* I l'últim, el d'avisar la família d'una incidència. És una eina
       opcional i neix apagada: a qui no la tingui, aquí no hi passa res.
       Dins d'un `try` perquè un error pintant un botó no pugui deixar la
       llista d'alumnes a mitges.
       ⚠ Aquest va SEMPRE al final: els dos primers botons es lliguen per
       posició (`[0]` i `[1]`, aquí sobre) i els que s'afegeixen per codi han
       de quedar darrere. */
    try { if (window.Incidencies) Incidencies.afegeixBotoTargeta(card, s); } catch (e) {}

    _alFrag.appendChild(card);
  });
  container.appendChild(_alFrag);
}

/* ============================================================
   ALUMNES — DRAWER GESTIONAR (afegir/eliminar)
   ============================================================ */
function renderPanelStudents(list) {
  const container = document.getElementById('studentList');
  container.querySelectorAll('.student-item').forEach(el => el.remove());
  if (!list.length) { setEmptyState(config.scriptUrl ? 'Cap alumne. Afegeix-ne un!' : 'Configura la connexió'); return; }
  document.getElementById('emptyMsg').style.display = 'none';
  list.forEach((s, idx) => {
    const obs      = _obsDe(s.id);
    const obsCount = Object.values(obs).filter(v => v && v.trim()).length;
    const pd       = personal[s.id] || {};
    const hasData  = pd.tutor1 || pd.correu1 || pd.tutor2 || pd.correu2 || pd.telefons || pd.obs || pd.especific || pd.pi || pd.am;
    const div = document.createElement('div');
    div.className = 'student-item';
    const gen = s.genere === 'f' ? 'f' : 'm';
    div.innerHTML = `
      <span class="student-num">${idx + 1}</span>
      <div class="student-avatar">${getInitials(s.nom)}</div>
      <div class="student-info">
        <div class="student-name">${escapeHtml(nomAlumne(s))}</div>
        <div class="student-meta">${grupActual() ? escapeHtml(grupActual()) + ' · ' : ''}<button class="student-gen-btn" data-gen="${gen}" title="Canviar gènere">${gen === 'f' ? '♀ Femení' : '♂ Masculí'}</button></div>
      </div>
      <div class="student-actions">
        <button class="btn-personal ${hasData ? 'has-data' : ''}" title="Dades personals">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        </button>
        <button class="btn-obs" title="Observacions${obsCount ? ' (' + obsCount + ')' : ''}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          ${obsCount ? '<span class="obs-badge">' + (obsCount > 9 ? '9+' : obsCount) + '</span>' : ''}
        </button>
        <button class="action-btn danger" title="Eliminar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
        </button>
      </div>`;
    div.querySelector('.student-gen-btn').addEventListener('click', e => { e.stopPropagation(); toggleStudentGenere(s.id); });
    div.querySelector('.btn-personal').addEventListener('click', e => { e.stopPropagation(); openPersonalDrawer(s.id); });
    div.querySelector('.btn-obs').addEventListener('click', e => { e.stopPropagation(); openObsDrawer(s.id); });
    div.querySelector('.action-btn.danger').addEventListener('click', () => deleteStudent(s.id));
    container.appendChild(div);
  });
  const pcEl = document.getElementById('panelCount'); if (pcEl) pcEl.textContent = list.length + ' alumne' + (list.length!==1?'s':'') + _sufixGrup();
  const acEl = document.getElementById('alumnesCount'); if (acEl) acEl.textContent = '· ' + list.length + ' alumnes';
  document.getElementById('footerInfo').textContent = list.length + ' alumnes al full de càlcul';
}

/* ============================================================
   FITXA ALUMNE
   ============================================================ */
async function renderFitxa(studentId) {
  const s  = students.find(x => String(x.id) === String(studentId));
  if (!s) return;

  // El grup de la fitxa: abans l'HTML portava un grup escrit a pèl, o sigui
  // que a la fitxa de cada alumne hi sortia un grup que no era el seu.
  const _fm = document.getElementById('fitxaMeta');
  if (_fm) { const g = grupActual(); _fm.textContent = g ? g + ' · Primària' : 'Primària'; }

  // Carrega dades personals si no les tenim (normalment ja carregades per loadAll)
  if (!personal[studentId] && config.scriptUrl) {
    try {
      const s2 = students.find(x => String(x.id) === String(studentId));
      const rowId = s2 ? (s2.rowId !== undefined ? s2.rowId : studentId) : studentId;
      const r = await appsScriptGet({ action: 'getPersonal', studentId: rowId });
      if (r.ok) personal[studentId] = r.dades;
    } catch (_) {}
  }

  const pd  = personal[studentId] || {};
  const obs = _obsDe(studentId);

  // Àrea d'avisos (mèdic + PI/AM + específics)
  const alert = document.getElementById('fitxaAlert');
  const alertText = document.getElementById('fitxaAlertText');
  let avisos = [];
  if (pd.obs && pd.obs.trim()) {
    const linies = pd.obs.trim().split('\n').map(l => l.trim()).filter(l => l);
    avisos.push('<span class="fitxa-avis-tag fitxa-avis-medic">✚ Mèdic</span> ' + linies.map(l => escapeHtml(l)).join(' <span class="obs-sep">|</span> '));
  }
  if (pd.especific && pd.especific.trim()) {
    const linies = pd.especific.trim().split('\n').map(l => l.trim()).filter(l => l);
    avisos.push('<span class="fitxa-avis-tag fitxa-avis-espec">⚠ Específic</span> ' + linies.map(l => escapeHtml(l)).join(' <span class="obs-sep">|</span> '));
  }
  // Els trastorns tenen etiqueta pròpia: al document de l'escola són una
  // categoria a part, i barrejats amb els aspectes conductuals es perdien.
  if (pd.trastorns && pd.trastorns.trim()) {
    avisos.push('<span class="fitxa-avis-tag fitxa-avis-trast">◆ Trastorn</span> ' +
                escapeHtml(pd.trastorns.trim()));
  }
  if (pd.acollida && pd.acollida.trim()) {
    avisos.push('<span class="fitxa-avis-tag fitxa-avis-acoll">Aula d\'acollida</span> ' +
                escapeHtml(pd.acollida.trim()));
  }
  if (pd.pi && pd.pi.trim()) {
    avisos.push('<span class="fitxa-avis-tag fitxa-avis-pi">PI</span> Pla Individualitzat: ' + escapeHtml(pd.pi.replace(/\|/g, ', ')));
  }
  if (pd.am && pd.am.trim()) {
    avisos.push('<span class="fitxa-avis-tag fitxa-avis-am">AM</span> Adaptació Metodològica: ' + escapeHtml(pd.am.replace(/\|/g, ', ')));
  }
  if (pd.eap && pd.eap.trim()) {
    avisos.push('<span class="fitxa-avis-tag fitxa-avis-eap">EAP</span> Informe de l\'EAP: ' + escapeHtml(pd.eap.trim()));
  }
  // Els drets d'imatge no són cap avís pedagògic, però val més tenir-los a
  // la vista: és el que s'ha de mirar abans de penjar una foto.
  if (pd.drets && pd.drets.trim()) {
    avisos.push('<span class="fitxa-avis-tag fitxa-avis-drets">📷 Drets d\'imatge</span> ' +
                escapeHtml(pd.drets.trim()));
  }
  if (pd.emvic && pd.emvic.trim()) {
    avisos.push('<span class="fitxa-avis-tag fitxa-avis-emvic">EMVic</span> Hi va');
  }
  if (avisos.length) {
    alertText.innerHTML = avisos.join('<br>');
    alert.style.display = 'flex';
  } else { alert.style.display = 'none'; }

  // Dades personals
  const pBody = document.getElementById('fitxaPersonal');
  if (pd.tutor1 || pd.correu1 || pd.tutor2 || pd.correu2 || pd.telefons) {
    const _corr = (r, c) => c
      ? `<div class="fitxa-field"><div class="fitxa-field-label">${r}</div>` +
        `<div class="fitxa-field-val"><a href="mailto:${escapeHtml(c)}">${escapeHtml(c)}</a></div></div>` : '';
    const _txt = (r, v) => v
      ? `<div class="fitxa-field"><div class="fitxa-field-label">${r}</div>` +
        `<div class="fitxa-field-val">${escapeHtml(v)}</div></div>` : '';
    pBody.innerHTML = [
      _txt('Tutor/a 1', pd.tutor1),
      _corr('Correu', pd.correu1),
      _txt('Tutor/a 2', pd.tutor2),
      _corr('Correu', pd.correu2),
      /* Els telèfons van tots junts i sense dir de qui són: al full de la
         secretaria van repartits en set columnes que ni tan sols ho diuen. */
      _txt('Telèfons', pd.telefons),
    ].join('');
  } else {
    /* Ja no es poden afegir des d'aquí: surten del full de la secretaria. */
    pBody.innerHTML = '<p class="fitxa-empty-field">Encara no hi ha cap contacte al full de l\'escola.</p>';
  }

  /* Observacions agrupades per trimestre. Es pinten de seguida amb el que ja
     tenim, i el que s'ha apuntat corregint arriba a part: quan arriba, es
     repinten. Així la fitxa no s'espera mai (veure `_comentarisActivitats`). */
  const obsBody = document.getElementById('fitxaObservacions');
  if (obsBody) obsBody.setAttribute('data-alumne', String(studentId));
  _pintaObsFitxa(studentId, obs);
  carregaComentarisActivitats().then(() => {
    // Si mentrestant ha canviat d'alumne, no li pintem les d'un altre.
    const c = document.getElementById('fitxaObservacions');
    if (c && String(c.getAttribute('data-alumne')) === String(studentId)) _pintaObsFitxa(studentId, obs);
  }).catch(() => {});

  // Notes i activitats no entregades de la fitxa
  const notesBody = document.getElementById('fitxaNotes');
  loadFitxaNotes(studentId, notesBody);
  loadFitxaAssoliments(studentId, document.getElementById('fitxaAssoliments'));

  // Entrevistes amb la família. Es carreguen un cop per grup i es queden
  // en memòria, així passar de fitxa en fitxa no demana res al servidor.
  if (typeof carregaEntrevistes === 'function') {
    carregaEntrevistes().then(() => {
      // Si mentrestant ha canviat d'alumne, no li pintem les d'un altre.
      const c = document.getElementById('fitxaEntrevistes');
      if (c && String(c.getAttribute('data-alumne')) === String(studentId)) pintaEntrevistes(studentId);
    }).catch(() => {});
    const c0 = document.getElementById('fitxaEntrevistes');
    if (c0) c0.setAttribute('data-alumne', String(studentId));
    pintaEntrevistes(studentId);
  }

  /* Incidències comunicades a la família (eina opcional). No demana res al
     servidor: surt del perfil, que ja el tenim. A qui no la tingui encesa,
     amaga la targeta i prou. */
  try { if (window.Incidencies) Incidencies.pintaFitxa(studentId); } catch (e) {}
  _updateFitxaNav();
}

/* ============================================================
   LES OBSERVACIONS DE LA FITXA
   ------------------------------------------------------------
   Dues procedències, una sola llista:

   · Les escrites a l'apartat d'Observacions, una per assignatura
     i trimestre. Són les de sempre.
   · Les apuntades corregint, al comentari d'una casella de Notes.
     En Pol, 7/11/2026: «si en una activitat de mates he notat que
     gira al 6, vull que en les observacions d'aquell alumne
     surti». Aquestes porten el nom de l'activitat, perquè es vegi
     d'on surten i perquè es puguin anar a tocar allà: aquí només
     es miren (decidit amb en Pol el mateix dia).
   ============================================================ */
let _comentarisActivitats = null;   // [ {nom, trim, mat, assig, activitat, text} ]
let _comentarisDemanats   = null;   // la promesa, perquè dues fitxes seguides no en facin dues

/* ⚠ Es demana UN COP per sessió, no a l'arrencada: llegir les notes de
   cel·la de totes les pestanyes són dues crides per pestanya, i l'arrencada
   és el que més es nota. Aquí només costa el primer cop que s'obre una
   fitxa, i a partir de llavors passar de fitxa en fitxa no demana res. */
function carregaComentarisActivitats(forca) {
  if (!forca && _comentarisActivitats) return Promise.resolve(_comentarisActivitats);
  if (!forca && _comentarisDemanats) return _comentarisDemanats;
  if (!config.scriptUrl) { _comentarisActivitats = []; return Promise.resolve([]); }
  _comentarisDemanats = appsScriptGet({ action: 'getComentarisActivitats', _fons: true })
    .then(r => {
      const c = (r && r.ok) ? r.comentaris : null;
      _comentarisActivitats = Array.isArray(c) ? c : [];
      return _comentarisActivitats;
    })
    .catch(() => { _comentarisActivitats = []; return []; })
    .then(x => { _comentarisDemanats = null; return x; });
  return _comentarisDemanats;
}

/* Els d'un alumne. Es busquen pel NOM —el full de l'escola es reordena sol i
   anar per posició ja va costar car una vegada— i es normalitzen ELS DOS
   COSTATS aquí mateix: així no depèn que el servidor i el navegador
   normalitzin igual, que no ho fan. */
function _comentarisDe(studentId) {
  if (!Array.isArray(_comentarisActivitats) || !_comentarisActivitats.length) return [];
  const s = students.find(x => String(x.id) === String(studentId));
  if (!s || !s.nom) return [];
  /* El mateix normalitzador que fa servir el generador de comentaris
     (`_comentNetNom`): si fossin dos, un dia divergirien i un alumne
     deixaria de trobar-se en una de les dues pantalles. */
  const net = n => _comentNetNom(n);
  const k = net(s.nom);
  if (!k) return [];
  return _comentarisActivitats.filter(c => net(c.nom) === k);
}

function _pintaObsFitxa(studentId, obs) {
  const obsBody = document.getElementById('fitxaObservacions');
  if (!obsBody) return;

  const perTrim = { '1': [], '2': [], '3': [] };
  Object.entries(obs || {}).forEach(([key, text]) => {
    if (!text || !text.trim()) return;
    const [trim, ...matParts] = key.split('_');
    if (perTrim[trim]) perTrim[trim].push({ mat: matParts.join('_'), text });
  });
  _comentarisDe(studentId).forEach(c => {
    if (perTrim[String(c.trim)]) {
      perTrim[String(c.trim)].push({ mat: c.mat || '', text: c.text, activitat: c.activitat, assig: c.assig });
    }
  });

  const quantes = perTrim['1'].length + perTrim['2'].length + perTrim['3'].length;
  if (!quantes) {
    obsBody.innerHTML = '<p class="fitxa-empty-field">Sense observacions enregistrades.</p>';
    return;
  }

  obsBody.innerHTML = [1, 2, 3].map(t => {
    const grup = perTrim[String(t)];
    if (!grup.length) return '';
    return `<div class="fitxa-obs-trim">
      <div class="fitxa-obs-trim-label">${TRIM_LABELS[String(t)]}</div>
      ${grup.map(o => {
        const c = MATERIA_COLORS[o.mat] || MATERIA_COLORS.general;
        /* Sense clau d'assignatura (una de pròpia del perfil), el distintiu
           diu el nom de la pestanya: val més això que no pas «General». */
        const etiqueta = o.mat ? _matLabel(o.mat) : (o.assig || 'General');
        return `<div class="fitxa-obs-item">
          <span class="obs-materia-badge" style="background:${c.bg};color:${c.text};flex-shrink:0">${escapeHtml(etiqueta)}</span>
          <span class="fitxa-obs-text">${escapeHtml(o.text)}${
            o.activitat ? `<span class="fitxa-obs-font">de l'activitat «${escapeHtml(o.activitat)}»</span>` : ''
          }</span>
        </div>`;
      }).join('')}
    </div>`;
  }).join('');
}

/* ============================================================
   ALUMNES — CRUD
   ============================================================ */
// Cache del resum de notes (vàlid 2 min) per evitar recarregar en navegar entre fitxes
let _notesResumCache = null;
let _notesResumMats  = null; // llista [{key,nom}] d'assignatures amb pestanya de notes
let _notesResumTs    = 0;

// Precarrega el resum en segon pla (sense bloquejar). Crida després de l'arrencada.
async function _prefetchNotesResum() {
  if (!config.scriptUrl || (_notesResumCache && Date.now() - _notesResumTs < 120000)) return;
  try {
    const grup = (typeof _perfilTutorGrupKey === 'function') ? _perfilTutorGrupKey() : null;
    const r = await appsScriptGet({ action: 'getNotesResum', grup: grup || '' });
    if (r.ok) { _notesResumCache = r.resum; _notesResumMats = r.mats || null; _notesResumTs = Date.now(); }
  } catch(e) {}
}

// Troba la posició d'un alumne a la pestanya de notes pel NOM (rowNoms del backend),
// perquè l'ordre de files pot diferir del roster. -1 si no el troba.
function _fitxaPosPerNom(nom, rowNoms) {
  if (!nom || !Array.isArray(rowNoms)) return -1;
  const norm = (typeof _normNomSimple === 'function') ? _normNomSimple
    : (s => (s||'').toString().normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim());
  const target = norm(nom);
  for (let i = 0; i < rowNoms.length; i++) {
    if (rowNoms[i] && norm(rowNoms[i]) === target) return i;
  }
  return -1;
}

async function loadFitxaNotes(studentId, container) {
  container.innerHTML = '<p class="fitxa-empty-field">Carregant notes…</p>';
  if (!config.scriptUrl) {
    container.innerHTML = '<p class="fitxa-empty-field">Connecta amb Google Sheets per veure les notes.</p>';
    return;
  }

  const TRIMS = [1, 2, 3];
  const tutorGrup = (typeof _perfilTutorGrupKey === 'function') ? _perfilTutorGrupKey() : null;

  // Usa el resum cachejat (1 sola crida per tota la classe, no per alumne). El
  // resum es demana pel grup de tutoria: així llegeix les pestanyes reals
  // per-grup ("1T_Matemàtiques_4t B") i cobreix qualsevol assignatura del perfil.
  let resum, mats;
  if (_notesResumCache && Date.now() - _notesResumTs < 120000) {
    resum = _notesResumCache; mats = _notesResumMats;
  } else {
    try {
      const r = await appsScriptGet({ action: 'getNotesResum', grup: tutorGrup || '' });
      if (!r.ok) throw new Error(r.error);
      resum = r.resum; mats = r.mats || null;
      _notesResumCache = resum; _notesResumMats = mats; _notesResumTs = Date.now();
    } catch(e) {
      container.innerHTML = '<p class="fitxa-empty-field">Error carregant notes.</p>';
      return;
    }
  }

  const { MATS_SHOW, LBL, resultat } = _fitxaNotesDades(studentId, resum, mats, tutorGrup);

  // NE per trimestre actual
  const trimActual = getTrimestreProposat();
  const trimLabel  = getTrimLabel(trimActual);

  // NE del trimestre actual per assignatura
  const neTrimActual = {}; // { materia: count }
  MATS_SHOW.forEach(m => {
    neTrimActual[m] = resultat[m][trimActual]?.ne || 0;
  });
  const totalNETrim = Object.values(neTrimActual).reduce((a,b) => a+b, 0);

  const Q = n => {
    if (n === null) return '<span class="nota-badge pendent">—</span>';
    const isSus = n < 5;
    const qual  = n >= 9 ? 'AE' : n >= 7 ? 'AN' : n >= 5 ? 'AS' : 'NA';
    const bg    = isSus ? '#FFCDD2' : '#BBDEFB';
    const fc    = isSus ? '#991B1B' : '#1E40AF';
    return `<span class="nota-badge" style="background:${bg};color:${fc};font-weight:700">${n} <small style="font-weight:500">${qual}</small></span>`;
  };

  /* L'`id` només a la fitxa (hi ha proves que el busquen). La mateixa taula
     surt també a «Preparar l'entrevista», i allà un segon `#fitxaNotesAltres`
     faria que la resposta de les altres mestres es pintés al lloc que no toca.
     Per això el bloc es busca DINS del seu contenidor, per la classe. */
  const _idAltres = (container && container.id === 'fitxaNotes') ? ' id="fitxaNotesAltres"' : '';
  container.innerHTML = `
    ${totalNETrim > 0 ? `
    <div class="fitxa-ne-banner">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
      <div>
        <strong>${totalNETrim} activitat${totalNETrim!==1?'s':''} no entregada${totalNETrim!==1?'s':''}</strong> al ${trimLabel}
        <div class="fitxa-ne-detail">${MATS_SHOW.filter(m=>neTrimActual[m]>0).map(m=>`${LBL[m]}: ${neTrimActual[m]}`).join(' · ')}</div>
      </div>
    </div>` : ''}
    <table class="fitxa-notes-table">
      <thead><tr><th>Assignatura</th><th>1r Trim</th><th>2n Trim</th><th>3r Trim</th></tr></thead>
      <tbody>
        ${MATS_SHOW.map(k => `
          <tr>
            <td>${LBL[k]}</td>
            ${TRIMS.map(t => `<td>${Q(resultat[k][t]?.arrod ?? null)}</td>`).join('')}
          </tr>`).join('')}
      </tbody>
    </table>
    <div class="fitxa-notes-altres"${_idAltres} data-alumne="${studentId}"></div>`;

  /* Les assignatures que li fan ALTRES mestres. Cada mestra decideix si
     comparteix les seves notes; si no, aquí hi surt "Notes no compartides".
     Va a part i en segon pla, perquè les seves notes no s'endarrereixin
     esperant el full compartit.

     ⚠ QUI HO POT VEURE: el tutor del grup i la DIRECCIÓ.

     Era només del tutor, i la directora, obrint la fitxa d'un nen de 5è A,
     només hi veia les assignatures que ella fa (en Pol, 23/10/2026: «fes que
     direcció també ho vegi»). Una especialista NO: les fitxes, per a ella,
     són de només lectura i d'un grup que no és seu.

     El grup no pot ser el de tutoria, perquè a direcció no n'hi ha cap: és el
     grup del NEN que té obert. Ho resol `_obsGrupDeLAlumne`, que ja és qui ho
     decideix per a les observacions —un sol lloc, i no dos que puguin acabar
     dient grups diferents. */
  const _dirHoVeu = (typeof esDireccio === 'function') && esDireccio();
  const _grupFitxa = tutorGrup ||
    (_dirHoVeu && typeof _obsGrupDeLAlumne === 'function' ? _obsGrupDeLAlumne(studentId, null) : null);
  if (_grupFitxa && typeof carregaNotesCompartides === 'function') {
    const _rowId = (personal[studentId] && personal[studentId].rowId) || null;
    if (_rowId) {
      return carregaNotesCompartides(_grupFitxa).then(assigs => {
        const cont = container.querySelector('.fitxa-notes-altres');
        if (!cont) return;   // ha canviat de pantalla mentrestant
        // ⚠ CARRERA: passant fitxes de pressa, la resposta d'un alumne pot
        // arribar quan ja se n'està mirant un altre. Sense aquesta
        // comprovació li pintaríem les notes del primer: notes d'un altre
        // nen a la seva fitxa. El contenidor porta de qui és.
        if (String(cont.getAttribute('data-alumne')) !== String(studentId)) return;
        try { cont.innerHTML = pintaNotesAltresMestres(assigs, _rowId, MATS_SHOW); }
        catch (e) { /* que no peti la fitxa per això */ }
      }).catch(() => {});
    }
  }
}

/* De quines assignatures té nota aquest alumne i quines són, a partir del
   resum de tota la classe (`getNotesResum`). Ho fan servir la fitxa i
   «Preparar l'entrevista»: si cadascuna ho calculés a la seva manera, una
   diria una nota i l'altra una altra. */
function _fitxaNotesDades(studentId, resum, mats, tutorGrup) {
  const TRIMS = [1, 2, 3];
  // Assignatures a mostrar = les del perfil al grup de tutoria (etiqueta real),
  // més qualsevol pestanya de notes que no hi sigui (p. ex. Carpeta Viatgera).
  // La clau normalitzada coincideix amb la del backend, així es casen les dades.
  const _kn = s => (s||'').toString().normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  let _showList = (typeof _perfil !== 'undefined' && _perfil.classes && _perfil.classes[tutorGrup])
    ? _perfil.classes[tutorGrup].map(nom => ({ key: _kn(nom), nom }))
    : [];
  /* ⚠ «Musica__3ra» no és un nom d'assignatura.
     El nom surt de com es diu la pestanya de notes, i la clau de
     l'assignatura hi porta el grup enganxat. A un tutor no se li nota —el
     servidor li treu el sufix del grup—, però a direcció, que no té tutoria,
     el resum arriba amb la clau sencera i a la fitxa hi sortia «Musica__3ra»
     com a nom d'assignatura. */
  const _nomNet = n => {
    const base = String(n || '').split('__')[0].trim();
    const k = _kn(base);
    return (typeof MATERIES !== 'undefined' && MATERIES[k]) ? MATERIES[k] : (base || String(n || ''));
  };
  if (Array.isArray(mats)) {
    const _have = new Set(_showList.map(x => x.key));
    mats.forEach(m => { if (!_have.has(m.key)) { _showList.push({ key: m.key, nom: _nomNet(m.nom) }); _have.add(m.key); } });
  }
  if (!_showList.length) {
    _showList = (Array.isArray(mats) && mats.length) ? mats.slice()
      : Object.keys(resum || {}).map(k => ({ key: k, nom: _matLabel(k) }));
  }
  // La Carpeta Viatgera, només a qui la tingui encesa (veure `carpetaEncesa`).
  if (!carpetaEncesa()) _showList = _showList.filter(x => !esClauCarpeta(x.key));
  const MATS_SHOW = _showList.map(x => x.key);
  const LBL = {}; _showList.forEach(x => { LBL[x.key] = x.nom; });

  // Nom de l'alumne (per remapejar per nom, ja que l'ordre del full pot diferir del roster)
  const _stud = (typeof students !== 'undefined') ? students.find(s => String(s.id) === String(studentId)) : null;
  const _nomAl = _stud ? _stud.nom : null;

  // Extreu les dades d'aquest alumne del resum global
  const resultat = {};
  const neTotal  = {};
  MATS_SHOW.forEach(mat => {
    resultat[mat] = {};
    neTotal[mat]  = 0;
    TRIMS.forEach(trim => {
      const d = resum[mat] && resum[mat][trim];
      if (!d) { resultat[mat][trim] = null; return; }
      // Posició pel NOM (rowNoms); si no hi ha rowNoms o no casa, cau a studentId (compat.)
      let pos = studentId;
      if (_nomAl && Array.isArray(d.rowNoms)) {
        const idx = _fitxaPosPerNom(_nomAl, d.rowNoms);
        if (idx !== -1) pos = idx;
      }
      const arrod = d.notes[pos] ?? null;
      const ne    = d.ne[pos] || 0;
      resultat[mat][trim] = { arrod, ne };
      neTotal[mat] += ne;
    });
  });

  return { MATS_SHOW, LBL, resultat, neTotal };
}

function loadFitxaAssoliments(studentId, container) {
  const TRIMS = [1,2,3];
  const TRIM_NOM = ['1r T','2n T','3r T'];

  // Assignatures que faig al grup de tutoria (del perfil)
  const tutorGrup = (typeof _perfilTutorGrupKey === 'function') ? _perfilTutorGrupKey() : null;
  let assigs = [];
  if (tutorGrup && typeof _perfil !== 'undefined' && _perfil.classes && _perfil.classes[tutorGrup]) {
    assigs = _perfil.classes[tutorGrup].slice();
  }
  /* Abans, sense perfil, aqui hi havia una llista de reserva (Matematiques,
     Catala, Medi, Musica, Angles). A la fitxa d'un nen sortien cinc
     assignatures que la mestra potser no fa, totes a zero. Ara no s'inventa
     res: es diu on s'omple. */

  // Id estable de l'alumne (rowId)
  const st = students.find(x => String(x.id) === String(studentId));
  const rowId = (st && st.rowId !== undefined && st.rowId !== null && st.rowId !== '') ? st.rowId : studentId;
  const _norm = s => (s||'').toString().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const grupKey = tutorGrup ? _norm(tutorGrup).replace(/[^a-z0-9]/g,'') : '';

  // Calcula % per cada assignatura i trimestre (lectura directa localStorage)
  const rows = assigs.map(nomAssig => {
    const baseKey = _norm(nomAssig).replace(/[^a-z0-9]/g,'');
    const mat = grupKey ? (baseKey + '__' + grupKey) : baseKey;
    const pcts = TRIMS.map(trim => {
      const objRaw = localStorage.getItem(`assim_obj_${mat}_${trim}`);
      if (!objRaw) return null;
      const objectius = JSON.parse(objRaw);
      if (!objectius.length) return null;
      let punts = 0;
      const prefix = `assim_${mat}_${trim}_${rowId}_`;
      objectius.forEach(obj => {
        const v = localStorage.getItem(prefix + obj.id);
        if (v === null) return;
        /* Pot ser dels nous ("mba"…) o dels vells (true/"partial"): ho
           tradueix `_assimNivell`, i `_assimPes` diu quant compta. */
        try { punts += _assimPes(_assimNivell(JSON.parse(v))); } catch (e) { /* valor fet malbé: no compta */ }
      });
      return Math.round(punts / objectius.length * 100);
    });
    return { mat, nom: nomAssig, pcts };
  });

  // Comprova si hi ha alguna dada
  const tensDades = rows.some(r => r.pcts.some(p => p !== null));
  if (!rows.length) {
    container.innerHTML = '<p class="fitxa-empty-field">Per veure aquí els assoliments, primer digues quines assignatures fas a <strong>El meu perfil</strong>.</p>';
    return;
  }
  if (!tensDades) {
    container.innerHTML = '<p class="fitxa-empty-field">Sense objectius d\'assoliment definits.</p>';
    return;
  }

  const pctBadge = (pct) => {
    if (pct === null) return '<span style="color:var(--text-muted);font-size:12px">—</span>';
    const bg = pct >= 80 ? '#D1FAE5' : pct >= 50 ? '#FEF3C7' : '#FEE2E2';
    const fc = pct >= 80 ? '#065F46' : pct >= 50 ? '#92400E' : '#991B1B';
    return `<span style="background:${bg};color:${fc};padding:2px 8px;border-radius:10px;font-weight:700;font-size:12px">${pct}%</span>`;
  };

  container.innerHTML = `
    <table class="fitxa-notes-table">
      <thead><tr>
        <th>Assignatura</th>
        ${TRIM_NOM.map(t => `<th>${t}</th>`).join('')}
      </tr></thead>
      <tbody>
        ${rows.map(r => `<tr>
          <td>${escapeHtml(r.nom || _matLabel(r.mat))}</td>
          ${r.pcts.map(p => `<td style="text-align:center">${pctBadge(p)}</td>`).join('')}
        </tr>`).join('')}
      </tbody>
    </table>`;
}

function navFitxa(delta) {
  const idx = students.findIndex(s => s.id === currentFitxaStudentId);
  if (idx === -1) return;
  const next = idx + delta;
  if (next < 0 || next >= students.length) return;
  // showFitxa actualitza currentFitxaStudentId, nom, avatar i tot
  showFitxa(students[next].id);
}

function _updateFitxaNav() {
  const idx = students.findIndex(s => s.id === currentFitxaStudentId);
  const prev = document.getElementById('fitxaPrevBtn');
  const nxt  = document.getElementById('fitxaNextBtn');
  const pos  = document.getElementById('fitxaNavPos');
  if (prev) prev.disabled = idx <= 0;
  if (nxt)  nxt.disabled  = idx >= students.length - 1;
  if (pos)  pos.textContent = (idx + 1) + ' / ' + students.length;
}

function getInitials(nom) {
  const parts = nom.trim().split(' ');
  return parts.length >= 2 ? (parts[0][0] + parts[parts.length-1][0]).toUpperCase() : (nom[0]||'?').toUpperCase();
}
function toggleAddForm() {
  const f = document.getElementById('addForm');
  f.classList.toggle('open');
  if (f.classList.contains('open')) { document.getElementById('newStudentName').value=''; document.getElementById('newStudentName').focus(); }
}
function filterStudents() {
  const q = document.getElementById('searchInput').value.toLowerCase();
  renderPanelStudents(students.filter(s => s.nom.toLowerCase().includes(q)));
}
/* ⚠ AFEGIR UN ALUMNE A MÀ NO POT FER VEURE QUE FUNCIONA.

   Trobat a l'auditoria del 6/9/2026: l'alumne s'afegia a la llista, es
   pintava, es creava la seva fila al registre d'aula… i en recarregar havia
   desaparegut, perquè anava al full PERSONAL de la mestra i la llista de
   debò surt del full «Grups» de l'escola. A sobre, deixava una fila
   fantasma al full de registres.

   Quan els alumnes vénen del full compartit —que és el cas de qualsevol
   tutora, especialista o direcció— la llista la fa la secretaria i des
   d'aquí no s'hi pot afegir ningú. Val més dir-ho. */
async function addStudent() {
  const nom = document.getElementById('newStudentName').value.trim();
  if (!nom) { document.getElementById('newStudentName').focus(); return; }
  const _delFullCompartit = (typeof _grupDeTreball === 'function' && _grupDeTreball()) ||
                            (typeof _tutoriaGrup !== 'undefined' && _tutoriaGrup);
  if (_delFullCompartit) {
    showToast('Els alumnes de ' + _delFullCompartit + ' surten del full de l\'escola: des d\'aquí no se\'n pot afegir cap. ' +
              'Si n\'hi ha un de nou, digues-ho a secretaria i sortirà aquí sol.', 'error');
    return;
  }
  const generSel = document.querySelector('input[name="newStudentGenere"]:checked');
  const genere   = generSel ? generSel.value : 'm';
  students.push({ id: students.length, nom, genere });
  // Reset del formulari
  document.getElementById('newStudentName').value = '';
  document.querySelector('input[name="newStudentGenere"][value="m"]').checked = true;
  toggleAddForm();
  renderPanelStudents(students);
  updateHomeCounters();
  initComentaris();
  await saveStudents();
  if (!document.getElementById('page-alumnes').classList.contains('page-hidden')) renderAlumnesList();
  if (!document.getElementById('page-registres').classList.contains('page-hidden')) renderRegistre();
  if (!document.getElementById('page-observacions').classList.contains('page-hidden')) renderObsGrid();
}
async function toggleStudentGenere(id) {
  const s = students.find(x => x.id === id);
  if (!s) return;
  s.genere = s.genere === 'f' ? 'm' : 'f';
  // Actualitza també la còpia a _tutoriaAlumnes si hi és (perquè no es reverteixi)
  if (typeof _tutoriaAlumnes !== 'undefined' && _tutoriaAlumnes) {
    const ta = _tutoriaAlumnes.find(x => x.id === id);
    if (ta) ta.genere = s.genere;
  }
  renderPanelStudents(students);
  _saveMainToCache();

  if (!config.scriptUrl) return;
  try {
    // Determina el grup actual per desar al full "Grups"
    let grup = (typeof _tutoriaGrup !== 'undefined' && _tutoriaGrup) ? _tutoriaGrup : null;
    if (typeof _grupStudentsCarregat !== 'undefined' && _grupStudentsCarregat) {
      const g = _grupStudentsCarregat.split('|')[0]; if (g) grup = g;
    }
    const rowId = (personal[id] && personal[id].rowId) || s.rowId || id;
    if (grup) {
      const r = await appsScriptPost({ action: 'saveGrupGenere', grup, rowId, genere: s.genere });
      if (!r.ok) throw new Error(r.error);
    } else {
      await saveStudents();
    }
  } catch (e) { showToast('Error desant el gènere: ' + errorHuma(e), 'error'); }
}

/* ⚠ TREURE UN ALUMNE DESPLAÇAVA LES DADES DE TOTS ELS DE SOTA.

   Trobat a l'auditoria del 6/9/2026. Aquí es renumeraven els alumnes
   (`map((s,i) => ({...s, id:i}))`) però `personal{}` i `observacions{}`
   segueixen indexats pels ids VELLS. Resultat: després de treure el segon
   de la llista, la Clara portava l'observació d'en Bernat, en Dídac
   ensenyava l'avís mèdic de la Clara, i el que s'escrivia després anava a
   la fitxa d'un altre nen —al full compartit, a la vista del claustre.

   Ara els dos diccionaris es tornen a muntar amb els ids nous, alhora que
   la llista. */
async function deleteStudent(id, jaPreguntat) {
  /* ⚠ HI HAVIA DOS CAMINS PER TREURE UN ALUMNE I NOMÉS UN ESTAVA PROTEGIT.

     Trobat a l'auditoria del 11/9/2026. Des de la fitxa
     (`_esborraDesDelCalaix`) l'app es nega a treure ningú quan els alumnes
     surten del full de l'escola, i ho explica. Però l'escombraria de la
     llista «Gestionar alumnes» anava directa aquí: preguntava només
     «Eliminar aquest alumne?», el treia, renumerava tots els id i acabava
     dient «Canvis guardats». La llista li tornava a la següent
     sincronització —el full de l'escola mana—, però mentrestant li havia
     reescrit el seu full `Alumnes` amb una llista desquadrada.

     El guard ha de ser aquí, que és per on passen tots dos camins. */
  const _delFullCompartit = (typeof _grupDeTreball === 'function' && _grupDeTreball()) ||
                            (typeof _tutoriaGrup !== 'undefined' && _tutoriaGrup);
  if (_delFullCompartit) {
    showToast('Els alumnes de ' + _delFullCompartit + ' surten del full de l\'escola: des d\'aquí no se\'n pot treure cap. ' +
              'Si algú ja no és a la classe, digues-ho a secretaria i desapareixerà sol.', 'error');
    return;
  }
  if (!jaPreguntat && !confirm('Eliminar aquest alumne?')) return;
  const queden = students.filter(s => s.id !== id);
  const nouId = {};                       // id vell → id nou
  queden.forEach((s, i) => { nouId[s.id] = i; });

  const personalNou = {}, obsNou = {};
  Object.keys(personal || {}).forEach(vell => {
    const nou = nouId[vell];
    if (nou !== undefined) personalNou[nou] = personal[vell];
  });
  const amoNou = {};
  Object.keys(observacions || {}).forEach(vell => {
    const nou = nouId[vell];
    if (nou !== undefined) obsNou[nou] = observacions[vell];
  });
  Object.keys(_obsAmo || {}).forEach(vell => {
    const nou = nouId[vell];
    if (nou !== undefined) amoNou[nou] = _obsAmo[vell];
  });
  personal = personalNou;
  observacions = obsNou;
  _obsAmo = amoNou;

  students = queden.map((s, i) => ({ ...s, id: i }));
  renderPanelStudents(students);
  updateHomeCounters();
  await saveStudents();
  if (!document.getElementById('page-alumnes').classList.contains('page-hidden')) renderAlumnesList();
  if (!document.getElementById('page-observacions').classList.contains('page-hidden')) renderObsGrid();
}
/* `callat` = no facis sortir el toast. Serveix per a la fitxa de l'alumne,
   que ja diu ella mateixa que ha desat: dues confirmacions per a un canvi
   són soroll, i el toast tapa justament el rètol que ho diu. */
async function saveStudents(callat) {
  if (!config.scriptUrl) return;
  updateSync('syncing', 'Guardant…');
  try {
    const r = await appsScriptPost({ action: 'setAlumnes', alumnes: students });
    if (!r.ok) throw new Error(r.error);
    await appsScriptPost({ action: 'syncAlumnesARegistre', alumnes: students });
    updateSync('ok', 'Sincronitzat'); updateStatSync();
    if (!callat) showToast('Canvis guardats', 'success');
  } catch (e) { updateSync('error', 'Error'); showToast('Error: ' + errorHuma(e), 'error'); }
}
async function syncStudents() {
  document.getElementById('syncBtn').classList.add('spinning');
  await loadAll();
  document.getElementById('syncBtn').classList.remove('spinning');
}

/* ============================================================
   OBSERVACIONS — Grid
   ============================================================ */
function renderObsGrid() {
  const grid  = document.getElementById('obsStudentGrid');
  grid.querySelectorAll('.obs-student-card').forEach(el => el.remove());
  const empty = document.getElementById('obsEmpty');
  /* ⚠ DIRECCIÓ SENSE GRUP TRIAT VEIA ALUMNES QUE NO TOCAVEN.

     Trobat a l'auditoria del 6/9/2026: `students` es queda amb el que hagi
     carregat l'última pantalla (les notes d'una assignatura, per exemple).
     Sense grup triat, l'avís de dalt deia «Primer tria un grup» i just a sota
     hi sortien divuit nens d'un altre grup, amb les seves observacions. La
     direcció podia escriure-hi creient que eren del grup que mirava. */
  if (_dirSenseGrup()) {
    if (empty) {
      empty.innerHTML = '<p>Primer tria un grup ' + _dirOnTriarGrup() + '. ' +
        'Fins llavors no puc saber de quins nens em parles.</p>';
      empty.style.display = 'block';
    }
    return;
  }
  // Mateix motiu que a Alumnes: abans deia "Carrega els alumnes", que no és
  // cap instrucció (no hi ha res per clicar que els carregui).
  if (!students.length) { _pintaEstatBuitAlumnes(empty); empty.style.display='block'; return; }
  empty.style.display = 'none';
  students.forEach(s => {
    const obs   = _obsDe(s.id);
    const count = Object.values(obs).filter(v => v&&v.trim()).length;
    /* ⚠ Les apuntades corregint també compten. Si no, un nen que només en
       tingui d'aquestes es veu «Sense observacions» i ningú no hi entra:
       és el que li passava a en Pol el 7/11/2026 («continuo sense veure
       totes les observacions»), perquè només les havíem posat a la fitxa. */
    const nAct  = _comentarisDe(s.id).length;
    const card  = document.createElement('div');
    card.className = 'obs-student-card';
    card.innerHTML = `
      <div class="student-avatar">${getInitials(s.nom)}</div>
      <div class="obs-student-card-info">
        <div class="obs-student-card-name">${escapeHtml(nomAlumne(s))}</div>
        <div class="obs-student-card-count ${(count || nAct)?'has-obs':''}">
          ${_obsCompteText(count, nAct)}
        </div>
      </div>
      <svg style="width:16px;height:16px;color:var(--border-strong);flex-shrink:0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>`;
    /* Amb el teclat també: era un div sense res, i la fitxa d un alumne
       no s hi podia arribar (auditoria 6/9/2026). */
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-label', 'Observacions de ' + nomAlumne(s));
    card.addEventListener('click', () => openObsDrawer(s.id));
    card.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openObsDrawer(s.id); } });
    grid.appendChild(card);
  });
}

/* ============================================================
   OBSERVACIONS — Drawer
   ============================================================ */
/* El rètol del compte, a la targeta de cada nen i a dalt del calaix. Les
   escrites a mà i les apuntades corregint es compten per separat: són dues
   coses diferents i una no es pot esborrar des d'aquí. */
function _obsCompteText(assig, act) {
  const parts = [];
  if (assig) parts.push(assig + (assig !== 1 ? ' assignatures' : ' assignatura'));
  if (act)   parts.push(act + (act !== 1 ? ' apuntades corregint' : ' apuntada corregint'));
  return parts.length ? parts.join(' · ') : 'Sense observacions';
}

function renderObsDrawerContent(studentId) {
  const list  = document.getElementById('obsDrawerList');
  const empty = document.getElementById('obsDrawerEmpty');
  if (!list) return;
  list.querySelectorAll('.obs-entry,.obs-trim-label').forEach(el => el.remove());
  const obs      = _obsDe(studentId);
  const entrades = Object.entries(obs).filter(([,v]) => v&&v.trim());
  const comentaris = _comentarisDe(studentId);
  if (!entrades.length && !comentaris.length) { empty.style.display='block'; return; }
  empty.style.display = 'none';
  const perTrim = { '1':[], '2':[], '3':[] };
  entrades.forEach(([key, text]) => {
    const [trim, ...mp] = key.split('_'); const mat = mp.join('_');
    if (perTrim[trim]) perTrim[trim].push({ mat, text, key });
  });
  /* Les apuntades corregint, al seu trimestre i amb el nom de l'activitat.
     No porten els botons d'editar ni d'esborrar: es toquen a l'activitat
     d'on surten, que és on viuen de debò. */
  comentaris.forEach(c => {
    if (perTrim[String(c.trim)]) {
      perTrim[String(c.trim)].push({ mat: c.mat || '', text: c.text, activitat: c.activitat, assig: c.assig });
    }
  });
  [1,2,3].forEach(t => {
    const grup = perTrim[String(t)];
    if (!grup.length) return;
    const label = document.createElement('span');
    label.className = 'obs-trim-label'; label.textContent = TRIM_LABELS[String(t)];
    list.appendChild(label);
    grup.forEach(o => {
      const { mat, text, activitat } = o;
      const c = MATERIA_COLORS[mat]||MATERIA_COLORS.general;
      const etiqueta = mat ? _matLabel(mat) : (o.assig || 'General');
      const div = document.createElement('div');
      div.className = 'obs-entry' + (activitat ? ' obs-entry-activitat' : '');
      /* ⚠ Els botons es fan a banda i no amb una plantilla dins d'una altra:
         `comprova-controls.js` perd el fil amb les plantilles niades i acaba
         llegint els comentaris de més avall com si fossin codi. */
      const botons = activitat ? '' :
        '<button class="obs-entry-edit" aria-label="Editar aquesta observació" title="Editar" ' +
          'onclick="editObservacio(' + studentId + ',\'' + _idJs(mat) + '\',' + t + ')">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 1 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>' +
        '<button class="obs-entry-delete" aria-label="Esborrar aquesta observació" title="Esborrar" ' +
          'onclick="deleteObservacioMateria(' + studentId + ',\'' + _idJs(mat) + '\',' + t + ')">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg></button>';
      const dOn = activitat
        ? '<span class="fitxa-obs-font">' + escapeHtml('de l\'activitat «' + activitat + '»') + '</span>'
        : '';
      div.innerHTML =
        '<div class="obs-entry-header">' +
          '<span class="obs-materia-badge" style="background:' + c.bg + ';color:' + c.text + '">' + escapeHtml(etiqueta) + '</span>' +
          botons +
        '</div>' +
        '<div class="obs-entry-text">' + escapeHtml(text) + dOn + '</div>';
      list.appendChild(div);
    });
  });
  const meta = document.getElementById('obsDrawerMeta');
  if (meta) {
    meta.textContent = (entrades.length || comentaris.length)
      ? _obsCompteText(entrades.length, comentaris.length) + ' amb observacions'
      : 'Sense observacions';
  }
}

/* ============================================================
   OBSERVACIONS — Save / Edit / Delete
   ============================================================ */
/* ============================================================
   DE QUIN GRUP ÉS UNA OBSERVACIÓ
   ------------------------------------------------------------
   Una observació es desa dins del farcell del GRUP («obs_5è A#…»):
   si s'encerta el grup, es perd de vista, perquè qui la va a
   buscar demana el grup que està mirant i allà no hi ha res.

   ⚠ LA DIRECTORA HO VA REPORTAR TRES VEGADES (fins al 22/10/2026).

   Deia: afegeixo una observació des de la pestanya de l'alumne,
   trio l'assignatura, la desa i la veig; tanco l'app, la torno a
   obrir i no hi ha res —ni aquella ni cap altra d'aquell nen.
   I tenia raó les tres vegades. El grup es decidia a partir de
   L'ASSIGNATURA triada, i al desplegable les assignatures porten
   enganxat el grup on la mestra les fa («Música · 3r A»). Ella,
   que no és tutora de cap grup i mira els 18 de primària, triava
   una assignatura seva per a un nen de 5è A i l'apunt anava a
   parar al farcell de 3r A. Desat, sí, però on no el busca ningú.

   L'ordre d'ara diu el que havia de dir des del principi: **manda
   el grup del NEN**. L'assignatura només serveix si del nen no en
   sabem el grup (una especialista que encara no n'ha triat cap).

   Qui hi posa el grup del nen: `_aplicaTutoriaAlumnes` i
   `_refreshGrupStudents` (js/perfil.js) i `_entraA`, aquí sota.
   ============================================================ */
/* ============================================================
   LLEGIR LES OBSERVACIONS D'UNA LLISTA D'ALUMNES
   ------------------------------------------------------------
   ⚠ LA MEITAT QUE ES VA QUEDAR SENSE ARREGLAR (30/10/2026).

   El 22/10 es va arreglar DESAR: mana el grup del nen (aquí sobre).
   LLEGIR es va quedar com era: es demanava «el grup de la pantalla», un
   de sol. Mentre la pantalla fos una classe sencera no es notava, perquè
   el grup de la pantalla i el del nen són el mateix.

   Però a un GRUP PARTIT no ho són: els nens d'un desdoblament de 5è
   surten de 5è A, 5è B i 5è C, i les seves observacions són als farcells
   d'aquelles tres classes. Es demanava un farcell que es diu com el
   desdoblament i que no existeix —i, per si de cas, hi havia una guarda
   que ni ho intentava si el nom no era «curs + línia»—, o sigui que a la
   mestra d'aquell mig grup les observacions li sortien TOTES buides. No
   és que no n'hi hagués: és que ningú no les hi anava a buscar.

   En Pol, 30/10/2026: «les observacions les ha de poder veure qualsevol
   mestre que tingui aquell alumne».

   Per tant: no es demana el grup de la pantalla, es demanen ELS GRUPS
   DELS NENS QUE HI HA A LA PANTALLA, i es barregen.

   ⚠ I es casen per grup + fila, mai per fila sola. El `rowId` només és
   únic DINS d'una classe: amb dues classes barrejades, casar per fila
   enganxaria les observacions d'un nen de 5è A a un de 5è B.
   ============================================================ */
function _obsGrupsDelsAlumnes(grupFallback) {
  const esClasse = g => /^(1r|2n|3r|4t|5è|6è) [ABC]$/.test(g || '');
  const out = [];
  (typeof students !== 'undefined' ? students : []).forEach(st => {
    const g = (typeof personal !== 'undefined' && personal[st.id]) ? personal[st.id].grupOrigen : null;
    if (esClasse(g) && out.indexOf(g) === -1) out.push(g);
  });
  if (!out.length && esClasse(grupFallback)) out.push(grupFallback);
  return out;
}

/* Omple `observacions` amb les de tots aquests nens. Torna els grups que
   no s'han pogut llegir: qui crida ho ha de DIR, perquè una lectura
   fallada i un grup sense observacions es veuen igual a la pantalla i no
   són gens el mateix. */
let _obsCarregaId = 0;
let _obsCarregatDe = '';       // de quins nens són les observacions que hi ha ara
async function _carregaObsDelsAlumnes(grupFallback) {
  /* Cada càrrega amb el seu número: si mentrestant se n'ha demanat una altra
     (un altre grup), aquesta, quan arribi, ja no escriu res. Abans escrivia
     dins de les observacions del grup NOU fent servir els números d'alumne
     del grup VELL (auditoria del 13/11/2026). */
  const meu = ++_obsCarregaId;
  const grups = _obsGrupsDelsAlumnes(grupFallback);

  // Grup + fila → quin alumne de la pantalla és
  const dePerGrup = {};
  (typeof students !== 'undefined' ? students : []).forEach(st => {
    const p = (typeof personal !== 'undefined') ? personal[st.id] : null;
    if (!p || p.rowId === undefined) return;
    dePerGrup[(p.grupOrigen || grupFallback || '') + '#' + p.rowId] = st.id;
  });

  /* Si són els MATEIXOS nens que ja hi havia (la posada al dia de cada tres
     minuts, tornar a entrar a la pàgina), les observacions que es veuen es
     queden a la pantalla fins que arribin les noves: buidar-les abans feia
     un parpelleig de «sense observacions» a cada refresc. Si són uns altres
     nens, sí que es buiden d'entrada: millor res que les d'un altre grup. */
  const signatura = grups.join('|') + '§' + Object.keys(dePerGrup).sort().join(',');
  const elsMateixos = signatura === _obsCarregatDe;
  if (!elsMateixos) { observacions = {}; _obsAmo = {}; _obsCarregatDe = ''; }
  if (!grups.length) return [];

  const fallats = [];
  /* Mentre viatja la lectura es pot desar alguna cosa (una observació
     acabada d'apuntar): llavors la resposta és d'abans i la trauria de la
     pantalla. Es torna a demanar —dos cops com a molt— quan ja no s'estigui
     desant cap observació. Veure `_obsEscritDesDe`. */
  let respostes = [];
  for (let volta = 0; ; volta++) {
    const _t0 = Date.now();
    respostes = await Promise.all(grups.map(g =>
      appsScriptGet({ action: 'getGrupObs', grup: g })
        .then(r => ({ grup: g, r: r }))
        .catch(e => ({ grup: g, err: e }))
    ));
    if (meu !== _obsCarregaId) return [];     // ha arribat tard: ja en manen unes altres
    if (volta >= 2 || typeof _obsEscritDesDe !== 'function' || !_obsEscritDesDe(_t0)) break;
    for (let i = 0; i < 20 && _escriptObs.enMarxa > 0; i++) await new Promise(r => setTimeout(r, 500));
    if (meu !== _obsCarregaId) return [];
  }
  const noves = {};
  respostes.forEach(({ grup, r, err }) => {
    if (err || !r || r.ok === false) { fallats.push(grup); return; }
    if (!r.obs) return;
    Object.keys(r.obs).forEach(rowId => {
      const id = dePerGrup[grup + '#' + rowId];
      if (id !== undefined) noves[id] = r.obs[rowId];
    });
  });
  /* D'un grup que no s'ha pogut llegir es conserva el que ja es tenia: una
     lectura fallada no pot fer veure que aquells nens no tenen res. */
  if (fallats.length && elsMateixos) {
    Object.keys(dePerGrup).forEach(k => {
      const g = k.slice(0, k.lastIndexOf('#'));
      const id = dePerGrup[k];
      if (fallats.indexOf(g) !== -1 && observacions[id] !== undefined) noves[id] = observacions[id];
    });
  }
  observacions = noves;
  // De qui és cada número (veure `_obsDe`): de TOTS els nens, en tinguin o no.
  _obsAmo = {};
  Object.keys(dePerGrup).forEach(k => { _obsAmo[dePerGrup[k]] = k.slice(k.lastIndexOf('#') + 1); });
  _obsCarregatDe = fallats.length ? '' : signatura;
  return fallats;
}

function _obsGrupDeLAlumne(studentId, materia) {
  const delNen = personal[studentId] && personal[studentId].grupOrigen;
  if (delNen) return delNen;
  const deTreball = (typeof _grupDeTreball === 'function') ? _grupDeTreball() : null;
  if (deTreball) return deTreball;
  const deLAssignatura = (typeof _assigGrupMap !== 'undefined') ? _assigGrupMap[materia] : null;
  if (deLAssignatura) return deLAssignatura;
  return (typeof _perfilTutorGrupKey === 'function') ? _perfilTutorGrupKey() : null;
}

/* El rètol d'una assignatura d'una observació.

   ⚠ Les claus porten el grup darrere («musica__5ea») perquè una mestra que
   fa Música a tres línies les pugui distingir. Però el farcell d'un grup té
   les observacions de TOT el claustre, i del rètol d'una assignatura que la
   mestra que mira no fa, `MATERIES` no en sap res: a la pantalla hi sortia
   el nom per dins, «musica__5ea», com a etiqueta de l'observació d'una
   companya. Ara, si la clau sencera no es coneix, es prova la part del
   davant, que és la que tothom comparteix. */
function _matLabel(mat) {
  const k = String(mat || '');
  if (typeof MATERIES !== 'undefined' && MATERIES[k]) return MATERIES[k];
  if (typeof _assigNomMap !== 'undefined' && _assigNomMap[k]) return _assigNomMap[k];
  const base = k.split('__')[0];
  if (typeof MATERIES !== 'undefined' && MATERIES[base]) return MATERIES[base];
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : k;
}

async function saveObservacio() {
  return _unSolCop('saveObservacio', _saveObservacioFer, document.getElementById('saveObsBtn'));
}
async function _saveObservacioFer() {
  /* ⚠ AQUÍ NO HI POT HAVER CAP `parseInt`, I ÉS D'ON VENIA TOT.

     Cada alumne té un codi propi (`a7fq3mn2xk`), no un número de fila.
     `parseInt` d'un codi és `NaN`, i amb `NaN` no es trobava ni l'alumne
     (o sigui que el seu nom viatjava buit) ni el seu grup: l'observació
     anava a parar al camí de darrere, que demanava al full la fila `NaN`.
     La Imma, 18/10/2026: «La fila inicial de l'interval és massa petita».
     És el mateix que ja es va arreglar al registre i a les notes. */
  const studentId = String(document.getElementById('obsAlumne').value || '');
  const materia   = document.getElementById('obsMateria').value;
  /* Sense assignatura l'observació es desava amb una clau coixa («1_») i
     després sortia sense etiqueta. Val més dir-ho que desar-la a mig fer. */
  if (!materia) {
    showToast('Tria de quina assignatura és l\'observació', 'error');
    const _s = document.getElementById('obsMateria'); if (_s) _s.focus();
    return;
  }
  const trimestre = document.getElementById('obsTrimestre').value;
  const text      = document.getElementById('obsText').value.trim();
  if (!text) { showToast('Escriu què vols apuntar', 'error'); document.getElementById('obsText').focus(); return; }
  const key = trimestre+'_'+materia;
  _obsPrepara(studentId);     // que el que hi hagi en aquest número sigui d'AQUEST nen
  const cur = observacions[studentId][key]||'';
  const nouText = cur ? cur+' · '+text : text;
  observacions[studentId][key] = nouText;
  closeAddObsModal(true);
  refreshObsViews(studentId);
  if (config.scriptUrl) {
    try {
      // Les observacions es desen al full "Grups" compartit (les veu tot el claustre).
      // Necessitem el rowId de l'alumne i el grup de l'assignatura.
      // De quin grup és aquesta observació: veure `_obsGrupDeLAlumne`.
      const grup = _obsGrupDeLAlumne(studentId, materia);
      /* El nom del nen viatja amb l'observacio: al full la fila la mana el
         NOM, no el numero, perque el full es reordena sol (auditoria 6/9/2026). */
      const _nomAl = (students.find(x => String(x.id) === String(studentId)) || {}).nom || '';
      const rowId = (personal[studentId] && personal[studentId].rowId) || studentId;
      let r;
      if (grup) {
        // materia amb la clau (pot incloure grup) → desa el text acumulat
        /* `base` és el text del qual partia aquest navegador i `afegit` el
           tros nou: així, si mentrestant hi ha escrit una altra mestra, el
           servidor pot sumar-hi el nostre en comptes de trepitjar-li el seu
           (segona auditoria, 8/9/2026). */
        r = await appsScriptPost({ action:'saveGrupObs', grup, rowId, materia: key,
                                   text: nouText, base: cur, afegit: text, nomAlumne: _nomAl });
      } else {
        r = await appsScriptPost({ action:'saveObservacio', studentId, materia, trimestre, text, nomAlumne: _nomAl });
      }
      if (!r.ok) throw new Error(r.error);
      if (r.fusionat && r.text) {
        /* Una altra mestra hi havia escrit pel mig. No s'ha perdut res, però
           la mestra ha de saber que allà hi ha més text del que ella hi veia. */
        observacions[studentId][key] = r.text;
        refreshObsViews(studentId);
        showToast('Desada ✓ Mentre escrivies, algú altre hi havia apuntat una observació: hi són totes dues.', 'info');
      } else {
        showToast('Observació guardada','success');
      }
    } catch(e){
      /* ⚠ Si no s'ha desat, no pot quedar-se pintada com si sí (auditoria
         6/9/2026). La pantalla la seguia ensenyant, el comptador la comptava
         i el toast d'error marxava tot sol: la mestra tancava l'app convençuda
         que l'observació hi era. Es desfà i s'hi torna a posar el text al
         quadre perquè no hagi d'escriure-la una altra vegada. */
      if (cur) observacions[studentId][key] = cur;
      else delete observacions[studentId][key];
      refreshObsViews(studentId);
      showToast('NO s\'ha desat l\'observació: ' + errorHuma(e) + ' El text el tens aquí sota, torna-ho a provar.', 'error');
      try {
        openAddObsModal(studentId);
        document.getElementById('obsMateria').value = materia;
        document.getElementById('obsTrimestre').value = trimestre;
        document.getElementById('obsText').value = text;
      } catch (x) {}
    }
  }
}
function editObservacio(studentId, materia, trimestre) {
  const sel = document.getElementById('obsAlumne');
  sel.innerHTML = students.map(s=>`<option value="${s.id}" ${String(s.id)===String(studentId)?'selected':''}>${escapeHtml(nomAlumne(s))}</option>`).join('');
  document.getElementById('obsMateria').value   = materia;
  document.getElementById('obsTrimestre').value = String(trimestre);
  const key = trimestre+'_'+materia;
  document.getElementById('obsText').value = _obsDe(studentId)[key]||'';
  _obsTextOriginal = document.getElementById('obsText').value || '';
  const btn = document.getElementById('saveObsBtn');
  btn.textContent = 'Substituir';
  btn.onclick     = () => replaceObservacio(studentId, materia, trimestre);
  document.getElementById('addObsOverlay').classList.add('open');
  setTimeout(()=>{ const ta=document.getElementById('obsText'); ta.focus(); ta.setSelectionRange(ta.value.length,ta.value.length); },100);
}
async function replaceObservacio(studentId, materia, trimestre) {
  /* ⚠ EL BOTO ES QUEDAVA DIENT «SUBSTITUIR».

     Segona auditoria (8/9/2026). `_unSolCop` es guarda el text del boto al
     principi i el torna a posar al final, per treure-li el «Desant…». Pero la
     feina de dins ja crida `resetSaveObsBtn()` per deixar-lo com a «Guardar»,
     i llavors _unSolCop hi tornava a escriure «Substituir» a sobre. La
     seguent observacio nova s obria amb un boto que deia «Substituir».

     Es torna a deixar be quan tot ha acabat. */
  const r = await _unSolCop('replaceObservacio', () => _replaceObservacioFer(studentId, materia, trimestre), document.getElementById('saveObsBtn'));
  try { resetSaveObsBtn(); } catch (e) {}
  return r;
}
async function _replaceObservacioFer(studentId, materia, trimestre) {
  const text = document.getElementById('obsText').value.trim();
  if (!text) { showToast('Escriu què vols apuntar', 'error'); document.getElementById('obsText').focus(); return; }

  /* ⚠ ELS TRES DESPLEGABLES ES VEIEN ACTIUS I S'IGNORAVEN.

     Trobat a la segona auditoria (8/9/2026). En obrir una observació per
     editar-la, els desplegables d'alumne, assignatura i trimestre queden
     habilitats —convidant a canviar-los— però el botó quedava lligat als
     valors de quan s'havia obert. Qui volgués corregir una observació posada
     al nen equivocat i triés l'altre nen, l'escrivia UNA SEGONA VEGADA al
     mateix nen equivocat, esborrant el que hi tenia, i llegia «Observació
     actualitzada». Doble pèrdua, al full que llegeix tot el claustre.

     Ara mana el que hi ha triat ARA. I si això vol dir moure-la d'un nen (o
     d'una assignatura, o d'un trimestre) a un altre, es mou de debò: s'escriu
     a la destinació i s'esborra de l'origen. */
  const _selA = document.getElementById('obsAlumne');
  const _selM = document.getElementById('obsMateria');
  const _selT = document.getElementById('obsTrimestre');
  const origenId = studentId, origenMat = materia, origenTrim = trimestre;
  if (_selA && _selA.value !== '') {
    const _v = _selA.value;
    const _al = students.find(x => String(x.id) === String(_v));
    if (_al) studentId = _al.id;
  }
  if (_selM && _selM.value) materia = _selM.value;
  if (_selT && _selT.value) trimestre = _selT.value;

  const esMou = String(studentId) !== String(origenId) ||
                String(materia) !== String(origenMat) ||
                String(trimestre) !== String(origenTrim);
  const keyDesti = trimestre + '_' + materia;

  /* ⚠ MOURE UNA OBSERVACIÓ LA PODIA FER DESAPARÈIXER DELS DOS LLOCS (14/11/2026).

     Abans s'esborrava primer de l'origen i després s'escrivia a la
     destinació. Si entre les dues crides queia la connexió, ja no era a
     l'origen i encara no era a la destinació; el quadre es tornava a obrir
     amb el text, i si la mestra el tancava, l'observació s'havia perdut.
     Ara és a l'inrevés: primer s'escriu on ha d'anar i, NOMÉS si això ha
     anat bé, es treu d'on era. El pitjor que pot passar és que quedi als dos
     llocs, i es diu. */
  if (esMou) {
    const _nomDesti = (students.find(x => String(x.id) === String(studentId)) || {}).nom || 'aquest alumne';
    const jaHiHa = (_obsDe(studentId)[keyDesti] || '').trim();
    if (jaHiHa && !confirm('«' + _nomDesti + '» ja té una observació aquí:\n\n' + jaHiHa +
                           '\n\nVols substituir-la per la que estàs escrivint?')) return;
  }

  const key = keyDesti;
  _obsPrepara(studentId);
  /* El que hi havia abans de tocar-hi res: si el desat no arriba al full, s'hi
     torna a posar (segona auditoria, 8/9/2026 — veure el `catch` de sota). */
  const _abansDesti = observacions[studentId][key];
  const _textDAbans = _obsTextOriginal;       // el que hi havia al quadre en obrir-lo
  observacions[studentId][key] = text;
  resetSaveObsBtn(); closeAddObsModal(true); refreshObsViews(studentId);
  if (config.scriptUrl) {
    try {
      // De quin grup és aquesta observació: veure `_obsGrupDeLAlumne`.
      const grup = _obsGrupDeLAlumne(studentId, materia);
      /* El nom del nen viatja amb l'observacio: al full la fila la mana el
         NOM, no el numero, perque el full es reordena sol (auditoria 6/9/2026). */
      const _nomAl = (students.find(x => String(x.id) === String(studentId)) || {}).nom || '';
      const rowId = (personal[studentId] && personal[studentId].rowId) || studentId;
      let r;
      /* `vist` = el text que aquest navegador tenia al davant en començar a
         editar. Si al full ja n'hi ha un altre (una companya hi ha afegit una
         observació mentrestant), el servidor NO el trepitja: ho diu
         (`_conflicte`) i torna el que hi ha ara. Abans el retoc d'una
         s'enduia el que l'altra acabava d'escriure, i deia «actualitzada». */
      if (grup) r = await appsScriptPost({ action:'saveGrupObs', grup, rowId, materia: key, text, nomAlumne: _nomAl,
                                           vist: _abansDesti === undefined ? '' : _abansDesti });
      else r = await appsScriptPost({action:'saveObservacio',studentId,materia,trimestre:String(trimestre),text,replace:true,nomAlumne:_nomAl});
      if (r && r._conflicte) {
        observacions[studentId][key] = r.text || '';
        if (!observacions[studentId][key]) delete observacions[studentId][key];
        refreshObsViews(studentId);
        showToast('No ho he desat: mentre ho editaves, algú altre hi ha escrit. Et torno a obrir el quadre: ' +
                  'a dalt hi tens el que hi diu ara i a sota el que havies escrit tu. Deixa-ho com hagi de quedar i desa.', 'error');
        try {
          editObservacio(studentId, materia, trimestre);
          const _ta = document.getElementById('obsText');
          _ta.value = (r.text ? r.text + '\n\n' : '') + text;
        } catch (x) {}
        return;
      }
      if(!r.ok) throw new Error(r.error);
      if (esMou) {
        // Ara sí: ja és a la destinació, es treu de l'origen.
        const tret = await deleteObservacioMateria(origenId, origenMat, origenTrim, true);
        refreshObsViews(origenId);
        showToast(tret === false
          ? 'L\'observació ja és al lloc nou, però no s\'ha pogut treure d\'on era: ara és als dos llocs. Esborra la d\'abans quan puguis.'
          : 'Observació moguda', tret === false ? 'error' : 'success');
      } else {
        showToast('Observació actualitzada','success');
      }
    }
    catch(e){
      /* ⚠ SUBSTITUIR AMB EL SERVIDOR CAIGUT PERDIA EL TEXT ESCRIT.

         Trobat a la segona auditoria (8/9/2026). Aquí només hi havia un
         `showToast('Error: …')`: la pantalla es quedava ensenyant el text
         nou, al full compartit hi continuava el vell, i el que la mestra
         acabava d'escriure ja no era enlloc. Tancava l'app convençuda que
         estava desat.

         Ara es fa el mateix que ja fa el desat d'una observació NOVA: es
         desfà el canvi a la pantalla i se li torna a obrir la finestra amb
         el text, perquè no l'hagi de reescriure. */
      if (_abansDesti !== undefined) observacions[studentId][key] = _abansDesti;
      else delete observacions[studentId][key];
      refreshObsViews(studentId);
      showToast('NO s\'ha desat el canvi: ' + errorHuma(e) + ' El text el tens aquí sota, torna-ho a provar.', 'error');
      try {
        /* Es torna a obrir on era (l'origen), amb el que havia triat i
           escrit. I «el text d'abans» segueix sent el d'abans: si ara tanca
           el quadre, se li pregunta, perquè el que hi ha escrit NO s'ha desat. */
        editObservacio(origenId, origenMat, origenTrim);
        if (_selA) document.getElementById('obsAlumne').value = String(studentId);
        if (_selM) document.getElementById('obsMateria').value = materia;
        if (_selT) document.getElementById('obsTrimestre').value = trimestre;
        document.getElementById('obsText').value = text;
        _obsTextOriginal = _textDAbans;
      } catch (x) {}
    }
  }
}
/* ⚠ UN SOL COP, I SENSE QUE LA MESTRA HO NOTI.

   Fins a la v303 la columna «Observacions» de la pestanya de notes no
   l'omplia ningú (la Imma, 18/10/2026: «no apareixen al full de càlcul»).
   Ara s'hi copien en desar-les, però el que ja hi havia escrit no hi
   sortiria mai, i demanar-li a una mestra que reescrigui un trimestre
   d'apunts no és una resposta.

   Això ho passa al full un cop per grup i per aparell. NO toca res del
   que hi ha desat: només escriu al full, i només a les caselles que
   encara no ho diuen. Si falla, no es diu res i es tornarà a provar: no
   és res que la mestra hagi d'arreglar ni esperar.

   Va al final de la càrrega i sense `await`: la mestra no ha d'esperar-se
   a que això acabi per començar a treballar. */
const _OBS_REPAS = 'vedruna_obs_full_v304_';
function _obsRepassaFull() {
  if (!config.scriptUrl) return;
  const grup = (typeof _grupDeTreball === 'function' && _grupDeTreball()) ||
               (typeof _tutoriaGrup !== 'undefined' && _tutoriaGrup) || '';
  if (!grup) return;                       // sense grup, el full ja s'omplia
  let fet = null;
  try { fet = localStorage.getItem(_OBS_REPAS + grup); } catch (e) { return; }
  if (fet) return;

  const items = [];
  /* Si la llista que hi ha ara a la pantalla no és la d'aquestes
     observacions (s'està mirant una assignatura d'un altre grup), no es fa
     ara: s'enviaria el text d'un nen amb el nom d'un altre. Ja es farà a la
     propera càrrega, que no es dona per feta (veure `_obsDe`). */
  let _desquadrat = false;
  students.forEach(s => {
    if (!_obsSonDAquestNen(s.id)) { _desquadrat = true; return; }
    const obs = observacions[s.id];
    if (!obs || !s.nom) return;
    Object.keys(obs).forEach(clau => {
      const text = String(obs[clau] || '').trim();
      if (text) items.push({ nom: s.nom, clau, text });
    });
  });
  if (_desquadrat) return;
  /* Sense res a repassar, es dona per fet igualment: si no, es tornaria a
     mirar a cada càrrega per sempre. */
  if (!items.length) {
    try { localStorage.setItem(_OBS_REPAS + grup, '0'); } catch (e) {}
    return;
  }
  appsScriptPost({ action: 'obsAlFullLot', grup, items })
    .then(r => { if (r && r.ok) { try { localStorage.setItem(_OBS_REPAS + grup, '1'); } catch (e) {} } })
    .catch(() => {});
}

/* ⚠ TORNAR AL SEU GRUP LES OBSERVACIONS QUE N'HAVIEN SORTIT.

   Fins a la v313, qui no és tutora de cap grup podia desar una observació al
   farcell del grup de l'ASSIGNATURA triada en comptes del del nen: hi era,
   sencera, però al grup del nen no sortia (veure `_obsGrupDeLAlumne`). Això
   ho posa al seu lloc, un sol cop, en segon pla i sense dir res: el que ha
   de notar la mestra és que les seves observacions hi tornen a ser, no una
   feina de manteniment.

   Es passa a totes les apps, no només a la de direcció: una tutora que hagi
   triat una assignatura d'un altre grup hi pot haver caigut igual. Quan no
   hi ha res per moure no toca res, i passar-ho dues vegades no duplica res
   (ho garanteix `obsArreglaGrups` al Code.gs). */
const _OBS_GRUPS_FIX = 'vedruna_obs_grups_v313';
function _obsArreglaGrups() {
  if (!config.scriptUrl) return;
  let fet = null;
  try { fet = localStorage.getItem(_OBS_GRUPS_FIX); } catch (e) { return; }
  if (fet) return;
  appsScriptPost({ action: 'obsArreglaGrups' })
    .then(r => {
      if (!r || !r.ok) return;
      try { localStorage.setItem(_OBS_GRUPS_FIX, '1'); } catch (e) {}
      /* Si n'ha mogut alguna, el que hi ha a la pantalla és d'abans del
         trasllat: es torna a demanar el grup perquè surtin ara mateix i no
         l'endemà. */
      if (r.moguts && typeof _obsRecarregaGrup === 'function') _obsRecarregaGrup();
    })
    .catch(() => {});
}

/* Torna a demanar les observacions del grup que es té a la pantalla. */
async function _obsRecarregaGrup() {
  const grup = (typeof _obsGrupAlaPantalla === 'function') ? _obsGrupAlaPantalla() : null;
  if (!grup || !config.scriptUrl) return;
  const ro = await appsScriptGet({ action: 'getGrupObs', grup });
  if (!ro || !ro.ok || !ro.obs) return;
  const rowIdToId = {};
  students.forEach(st => {
    const rid = (personal[st.id] && personal[st.id].rowId) !== undefined
      ? personal[st.id].rowId : st.rowId;
    if (rid !== undefined && rid !== null && rid !== '') rowIdToId[String(rid)] = st.id;
  });
  Object.keys(ro.obs).forEach(rowId => {
    const id = rowIdToId[String(rowId)];
    if (id !== undefined) { observacions[id] = ro.obs[rowId]; _obsAmo[id] = String(rowId); }
  });
  if (typeof _paintAllViews === 'function') _paintAllViews();
}

/* `senseDemanar` = ja s'ha preguntat abans. Ho fa servir el moure d'una
   observació d'un nen a un altre: allà la pregunta ja s'ha fet i tornar-la a
   fer seria demanar dues vegades el mateix. */
async function deleteObservacioMateria(studentId, materia, trimestre, senseDemanar) {
  if (!senseDemanar &&
      !confirm('Esborrar les observacions de '+_matLabel(materia)+' ('+TRIM_LABELS[String(trimestre)]+') per aquest alumne?')) return;
  const key = trimestre+'_'+materia;
  /* El que hi havia: si l esborrat no arriba al full, s hi torna a posar
     (segona auditoria, 8/9/2026 — veure el `catch` de sota). */
  const _abans = _obsDe(studentId)[key];
  if (observacions[studentId] && _obsSonDAquestNen(studentId)) delete observacions[studentId][key];
  refreshObsViews(studentId);
  if (config.scriptUrl) {
    try {
      // De quin grup és aquesta observació: veure `_obsGrupDeLAlumne`.
      const grup = _obsGrupDeLAlumne(studentId, materia);
      const rowId = (personal[studentId] && personal[studentId].rowId) || studentId;
      /* El nom viatja també en ESBORRAR: al full la fila la mana el nom, no
         el número (segona auditoria, 8/9/2026). Sense això s'esborrava la
         casella del nen que ara ocupa aquella posició. */
      const _nomAl = (students.find(x => String(x.id) === String(studentId)) || {}).nom || '';
      let r;
      if (grup) r = await appsScriptPost({ action:'saveGrupObs', grup, rowId, materia: key, text: '', nomAlumne: _nomAl,
                                           vist: _abans === undefined ? '' : _abans });
      else r = await appsScriptPost({action:'deleteObservacio',studentId,materia,trimestre:String(trimestre),nomAlumne:_nomAl});
      /* Algú hi ha afegit text mentrestant (veure `vist` a `_replaceObservacioFer`):
         no s'esborra el que aquesta mestra no ha vist. Torna a sortir, amb el
         que hi diu ara. */
      if (r && r._conflicte) {
        if (!observacions[studentId]) observacions[studentId] = {};
        observacions[studentId][key] = r.text || _abans;
        refreshObsViews(studentId);
        showToast('No l\'he esborrada: mentre tant algú altre hi ha afegit text. Mira com ha quedat i, ' +
                  'si encara la vols esborrar, torna-ho a fer.', 'error');
        return false;
      }
      if (r && r.ok === false) throw new Error(r.error || 'no s\'ha pogut esborrar');
      return true;
    } catch(e){
      /* ⚠ S'ESBORRAVA DE LA PANTALLA I ES QUEDAVA AL FULL COMPARTIT.

         Segona auditoria (8/9/2026). Aquí només hi havia el toast: la mestra
         veia l'observació desapareguda, tancava l'app convençuda que estava
         feta, i al full que llegeix tot el claustre hi continuava. Ara, si no
         s'ha pogut esborrar, torna a sortir a la pantalla: el que es veu ha
         de ser el que hi ha. */
      if (_abans !== undefined) {
        if (!observacions[studentId]) observacions[studentId] = {};
        observacions[studentId][key] = _abans;
        refreshObsViews(studentId);
      }
      showToast('NO s\'ha esborrat: ' + errorHuma(e) +
                ' Segueix al full, i per això torna a sortir aquí.', 'error');
      return false;
    }
  }
}
/* ⚠ EL NÚMERO DE L'ALUMNE DE VEGADES ÉS UN NÚMERO I DE VEGADES UN TEXT (14/11/2026).

   Des que desar una observació llegeix l'alumne del desplegable (18/10), el
   codi arriba aquí com a TEXT («3»), i mitja app el comparava amb `===`
   contra el número 3. Dues coses es trencaven sense fer soroll:
     · en afegir una observació des del calaix o de la fitxa, deia «desada»
       però el calaix seguia dient «Sense observacions» fins que es tancava i
       es tornava a obrir (i qui no la veu la torna a escriure);
     · si el desat fallava, el quadre es tornava a obrir amb el text… i amb
       el PRIMER alumne de la llista triat: en reintentar, l'observació
       anava a un altre nen.
   Ara es compara sempre com a text. */
function refreshObsViews(studentId) {
  if (!document.getElementById('page-observacions').classList.contains('page-hidden')) renderObsGrid();
  if (currentObsStudentId !== null && String(currentObsStudentId) === String(studentId)) renderObsDrawerContent(currentObsStudentId);
  if (currentFitxaStudentId !== null && String(currentFitxaStudentId) === String(studentId) && !document.getElementById('page-fitxa').classList.contains('page-hidden')) renderFitxa(currentFitxaStudentId);
  if (!document.getElementById('page-alumnes').classList.contains('page-hidden')) renderAlumnesList();
}
function resetSaveObsBtn() {
  const btn = document.getElementById('saveObsBtn');
  btn.textContent = 'Guardar'; btn.onclick = saveObservacio;
}

/* ============================================================
   REGISTRES D'AULA
   ============================================================ */
function selectType(el) { document.querySelectorAll('.type-option').forEach(o=>o.classList.remove('selected')); el.classList.add('selected'); }
function selectTypeByValue(val) { document.querySelectorAll('.type-option').forEach(o=>o.classList.toggle('selected',o.dataset.type===val)); }
function getSelectedType() { return (document.querySelector('.type-option.selected')||{}).dataset?.type||'checkbox'; }

async function addRegistreItem() {
  const nom=document.getElementById('newItemName').value.trim(), tipus=getSelectedType();
  /* ⚠ «Crear ítem» amb el nom buit no feia res ni deia res: el botó semblava
     espatllat (auditoria 6/9/2026). */
  if (!nom){ showToast('Posa-li un nom a l\'ítem', 'error'); document.getElementById('newItemName').focus(); return; }
  /* ⚠ DIRECCIÓ SENSE GRUP TRIAT CREAVA UN REGISTRE ORFE.

     La direcció no és tutora de cap grup: fins que no en tria un, el registre
     no té pestanya on anar i la columna acabava en un full «Registres d'aula»
     sense amo, que després no trobava ningú. */
  if (_dirSenseGrup()) {
    showToast('Primer tria el grup ' + _dirOnTriarGrup().replace(/<[^>]+>/g, '') + ': sense grup no sé a quin registre va aquest ítem.', 'error');
    return;
  }
  /* Dos ítems amb el mateix nom a la mateixa taula no es poden distingir:
     dues columnes «Deures» i cap manera de saber quina és quina. */
  if (registreItems.some(i => (i.nom || '').trim().toLowerCase() === nom.toLowerCase())) {
    showToast('Ja hi ha una columna que es diu «' + nom + '». Posa-li un altre nom.', 'error');
    document.getElementById('newItemName').focus();
    return;
  }
  closeNewItemModal();
  const item={id:Date.now(),nom,tipus};
  registreItems.push(item); registreData[item.id]={};
  students.forEach(s=>{registreData[item.id][s.id]=tipus==='checkbox'?false:'';});
  renderRegistre();
  /* La columna nova es pinta la primera de totes, al costat dels noms. Si la
     taula estava escorreguda cap a la dreta, la mestra no la veuria: la
     tornem a l'esquerra perquè la tingui davant. */
  try { const _t = document.getElementById('registreTable'); if (_t) _t.scrollLeft = 0; } catch (e) {}
  if (config.scriptUrl) {
    /* A la cua, com les creus i com les columnes de notes (26/9/2026): la
       columna es queda a la pantalla i la petició es reintenta sola amb el
       mateix codi. El servidor no en pot fer dues, ni que hi arribi dos cops. */
    _casellesPosa('registreItem', { grup: _registreGrup() }, 'columna|' + item.id,
                  { item, alumnes: students.map(s => ({ id: s.id, nom: s.nom })) });
    showToast('Ítem «' + nom + '» creat', 'success');
  }
}

/* El servidor ha confirmat la columna del registre (i, si ja n'hi havia una
   amb aquest nom, en torna el codi bo: les creus hi van a parar). */
window._registreItemConfirmat = function (ctx, idVell, idNou) {
  if (!ctx || (ctx.grup || '') !== (_registreGrup() || '')) return;
  if (String(idVell) !== String(idNou)) {
    const it = registreItems.find(i => String(i.id) === String(idVell));
    if (it) it.id = idNou;
    if (registreData[idVell] !== undefined) { registreData[idNou] = registreData[idVell]; delete registreData[idVell]; }
  }
  try { renderRegistre(); } catch (e) {}
};
/* ⚠ El codi de la columna viatja ENTRE COMETES i, per tant, arriba com a text.
   Es va posar aixi el 8/9/2026: sense cometes, el dia que un codi deixi de ser
   un numero l atribut deixa de ser JavaScript valid i el boto no fa res —que es
   exactament el que li va passar als Assoliments. Aqui es compara amb String()
   perque funcioni amb els codis d abans (numeros) i amb els d ara. */
async function deleteRegistreItem(itemId) {
  const item=registreItems.find(i=>String(i.id)===String(itemId));
  if (!item||!confirm('Eliminar «'+item.nom+'»?')) return;
  itemId = item.id;   // el de debo, del tipus que sigui
  registreItems=registreItems.filter(i=>String(i.id)!==String(itemId)); delete registreData[itemId];
  // Les creus d'aquesta columna que encara viatjaven ja no tenen on anar.
  if (typeof _caselles !== 'undefined') { _caselles = _caselles.filter(x => !(x.tipus === 'registre' && String(x.canvi.itemId) === String(itemId))); _casellesGuarda(); }
  renderRegistre();
  // A la cua, com crear-la: la pantalla no s'espera i es reintenta sol.
  if (config.scriptUrl) {
    _casellesPosa('registreItemFora', { grup: _registreGrup() }, 'columnaFora|' + itemId, { itemId });
    showToast('Ítem eliminat', 'success');
  }
}
/* Lliga el que ve del full amb els alumnes PEL NOM, no per la posició.

   El full de registres i el full «Grups» de l'escola es reordenen per separat:
   la sincronització toca el segon cada quinze minuts. Mentre no s'han posat
   d'acord, la fila 2 del registre i el primer alumne de la llista poden ser
   nens diferents. És exactament el que ja fan les notes amb `rowNoms`. */
function _registreRemap(rr) {
  if (!rr || !rr.data) return rr;
  if (Array.isArray(rr.rowNoms) && rr.rowNoms.length && typeof _remapValorsPerNom === 'function') {
    try { rr.data = _remapValorsPerNom(rr.data, rr.rowNoms); } catch (e) {}
  }
  return rr;
}

/* La creu (o el text) es pinta a l'instant i s'apunta a la cua de caselles:
   surt cap al full en segon pla, agrupada amb les del costat. Abans cada
   creu era una crida pròpia i totes anaven en paral·lel fent cua al pany del
   servidor (QA de rendiment, 16/9/2026). Si no arriba, es queda apuntada i es
   torna a provar sola; i si el full diu que aquella columna ja no hi és, es
   desfà (_casellesFalla). */
async function updateRegistreCell(itemId,studentId,value) {
  if (!registreData[itemId]) registreData[itemId]={};
  registreData[itemId][studentId]=value;
  /* De qui és la creu. Sense això el servidor l'ha d'escriure a la fila que
     li digui el número, i el número canvia cada cop que algú reordena el full. */
  const _st = students.find(s => String(s.id) === String(studentId));
  const nomAlumne = _st ? _st.nom : '';
  if (!config.scriptUrl) return;
  // Dos nens que es diuen igual: quin dels dos (veure `_ocurrenciaDelNom`).
  const _oc = (typeof _ocurrenciaDelNom === 'function') ? _ocurrenciaDelNom(_st) : 0;
  const _canvi = { itemId, studentId, value, nomAlumne };
  if (_oc) _canvi.oc = _oc;
  _casellesPosa('registre', { grup: _registreGrup() }, itemId + '|' + (nomAlumne || studentId) + (_oc ? '#' + _oc : ''),
                _canvi);
}

/* El que hi ha apuntat i encara no ha arribat al full es pinta a sobre del
   que ve del servidor: si no, un refresc esborraria de la pantalla creus que
   la mestra acaba de marcar. */
function _registreAmbPendents() {
  if (typeof _casellesDe !== 'function' || typeof _registreGrup !== 'function') return;
  /* I les columnes que encara són a la cua (creades sense connexió): que no
     desapareguin de la taula en recarregar. Veure `_notesAmbPendents`. */
  try {
    _casellesDe('registreItem', { grup: _registreGrup() }).forEach(e => {
      const it = e.canvi && e.canvi.item;
      if (!it || registreItems.some(x => String(x.id) === String(it.id))) return;
      registreItems.push(it);
      if (!registreData[it.id]) registreData[it.id] = {};
    });
  } catch (e) {}
  _casellesDe('registre', { grup: _registreGrup() }).forEach(e => {
    const c = e.canvi;
    const _mateixNom = c.nomAlumne ? students.filter(s => s.nom === c.nomAlumne) : [];
    const st = _mateixNom[c.oc || 0] || _mateixNom[0] || null;
    const id = st ? st.id : c.studentId;
    if (!registreData[c.itemId]) registreData[c.itemId] = {};
    registreData[c.itemId][id] = c.value;
  });
}
/* El full diu que les columnes del registre s'han mogut mentre desava (algú
   n'ha afegida o esborrada una des d'un altre aparell). Es torna a llegir el
   registre en segon pla —sense vel ni pany— perquè la taula ensenyi les
   columnes tal com són ara. Les creus que encara no han arribat al full no es
   perden: `renderRegistre` les torna a pintar a sobre. */
let _registreRefrescant = false;
async function _registreRefrescaFons(grup) {
  if (_registreRefrescant) return;
  const meu = String(grup || '');
  if (typeof _registreGrup === 'function' && String(_registreGrup() || '') !== meu) return;
  _registreRefrescant = true;
  try {
    const brut = await appsScriptGet({ action: 'getRegistre', grup: meu });
    if (!brut || brut.ok === false) return;                 // ja es tornarà a provar
    if (typeof _registreGrup === 'function' && String(_registreGrup() || '') !== meu) return;
    const rr = _registreRemap(brut);
    if (rr && rr.items) registreItems = rr.items;
    if (rr && rr.data)  registreData  = rr.data;
    if (typeof renderRegistre === 'function') renderRegistre();
  } catch (e) {
    /* Si no s'ha pogut rellegir no es toca res: val més la taula d'abans que
       una de buida. Les creus segueixen a la cua i es tornaran a enviar. */
  } finally {
    _registreRefrescant = false;
  }
}

async function syncRegistre(){
  // A l'app dels especialistes el registre és el del grup triat, no el del
  // full personal: recarregar-ho tot el trepitjaria.
  if (typeof esEspecialista === 'function' && esEspecialista()) {
    if (typeof _grupStudentsCarregat !== 'undefined') _grupStudentsCarregat = null; // força rellegir
    await _rolCarregaGrupTreball(_entradaTreball, 'registres');
    return;
  }
  // A direcció amb grups al perfil, com una especialista: el del selector.
  if (_dirAmbSelector()) {
    if (typeof _grupStudentsCarregat !== 'undefined') _grupStudentsCarregat = null;
    await _rolCarregaGrupTreball(_entradaTreball, 'registres');
    return;
  }
  // A direcció, el registre és el del grup triat: recarrega'l sencer.
  if (_rolDireccio()) {
    if (_dirGrup()) await _dirCarregaGrup(_dirGrup());
    return;
  }
  await loadAll(); renderRegistre();
}

/* L'ORDRE DE LES COLUMNES: DE MÉS NOVA A MÉS VELLA.

   Al full, cada ítem nou s'escriu a la columna següent de la dreta, o sigui
   que `registreItems` arriba de la més vella a la més nova. A la pantalla
   això volia dir que l'ítem que acabaves de crear quedava a l'altra punta de
   la taula, sovint fora de la vista: l'havies de buscar amb la barra de
   desplaçament justament quan més el necessitaves.

   Aquí es giren NOMÉS PER PINTAR-LES. Al full es queden com estaven: si no,
   cada ítem nou obligaria a remenar les columnes del full de cada grup, i el
   que hi ha escrit no s'hi juga per una comoditat de pantalla.

   Es giren i prou, no s'ordenen pel codi de l'ítem: els ítems d'abans del
   8/9/2026 poden no tenir-ne cap de bo, i llavors anirien a parar on no toca.
   L'ordre del full, en canvi, sempre és l'ordre en què es van crear. */
function _registreColumnes() {
  return registreItems.slice().reverse();
}

function renderRegistre() {
  try { _registreAmbPendents(); } catch (e) {}
  const empty=document.getElementById('registreEmpty'), table=document.getElementById('registreTable');
  const tbody=document.getElementById('regTableBody'), thead=document.querySelector('.reg-table thead tr');
  while(thead.children.length>1) thead.removeChild(thead.lastChild);
  tbody.innerHTML='';
  /* Mateix motiu que a Observacions: sense grup triat, la direcció veia les
     files dels alumnes que hagués carregat una altra pantalla. */
  if (_dirSenseGrup()) {
    empty.innerHTML = '<p>Primer tria un grup ' + _dirOnTriarGrup() + '. ' +
      'Cada grup té el seu registre.</p>';
    empty.style.display='block'; table.style.display='none'; return;
  }
  /* ⚠ SENSE CONNEXIÓ LA CONVIDAVA A CREAR COLUMNES QUE NO ANIRIEN ENLLOC.
     Deia «Cap ítem de seguiment, clica Nou ítem per començar» igual que si el
     registre fos buit de debò. La mestra en creava, i no es desaven al full
     perquè no hi ha cap full on desar-los (6/10/2026). */
  if (!config.scriptUrl) {
    const _m = (typeof _motiuSenseAlumnes === 'function') ? _motiuSenseAlumnes() : null;
    empty.innerHTML = '<p><strong>' + ((_m && _m.titol) || 'Encara no estàs connectada') + '.</strong><br>' +
      ((_m && _m.text) || 'Ves a <strong>Configuració</strong> i enganxa la URL que et van donar.') +
      '<br>Fins llavors, el que escriguis aquí no es desaria enlloc.</p>';
    empty.style.display='block'; table.style.display='none'; return;
  }
  if (!registreItems.length){ empty.style.display='block'; table.style.display='none'; return; }
  empty.style.display='none'; table.style.display='block';
  const _cols = _registreColumnes();
  _cols.forEach(item=>{
    const th=document.createElement('th'); th.className='reg-th-item';
    th.innerHTML=`<div class="reg-th-inner"><span title="${escapeHtml(item.nom)}">${escapeHtml(item.nom)}</span><button class="reg-th-delete" aria-label="Eliminar ${escapeHtml(item.nom)}" title="Eliminar ${escapeHtml(item.nom)}" onclick="deleteRegistreItem('${_idJs(item.id)}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg></button></div>`;
    thead.appendChild(th);
  });
  const _regFrag = document.createDocumentFragment();
  students.forEach(s=>{
    const tr=document.createElement('tr');
    const tdN=document.createElement('td'); tdN.className='reg-td-name';
    tdN.innerHTML=`<div class="student-avatar" style="width:28px;height:28px;font-size:10px;flex-shrink:0">${getInitials(s.nom)}</div>${escapeHtml(nomAlumne(s))}`;
    tr.appendChild(tdN);
    _cols.forEach(item=>{
      const td=document.createElement('td'); td.className='reg-td-cell';
      const val=(registreData[item.id]||{})[s.id];
      if (item.tipus==='checkbox'){ const cb=document.createElement('input'); cb.type='checkbox'; cb.className='reg-checkbox'; cb.checked=val===true||val==='TRUE';
        /* Sense això un lector de pantalla deia «casella de verificació» i prou:
           ni de quin nen ni de quina cosa. Trobat al QA de l'11/9/2026. */
        cb.setAttribute('aria-label', item.nom + ' — ' + s.nom);
        cb.addEventListener('change',()=>updateRegistreCell(item.id,s.id,cb.checked)); td.appendChild(cb); }
      else {
        const inp=document.createElement('input'); inp.type='text'; inp.className='reg-text-input';
        inp.value=val||''; inp.placeholder='—';
        inp.setAttribute('aria-label', item.nom + ' — ' + s.nom);
        /* ⚠ El text s'esperava 800 ms abans de sortir cap al full, i si
           mentrestant la mestra canviava de grup o de pantalla —o
           recarregava— es perdia sense dir res (auditoria 6/9/2026).
           Ara, a més del retard, es desa en sortir de la casella; i el
           temporitzador queda apuntat perquè es pugui buidar de cop. */
        let t;
        const desa = () => { clearTimeout(t); t = null; _regPendents.delete(desa);
                             updateRegistreCell(item.id, s.id, inp.value); };
        inp.addEventListener('input', () => {
          clearTimeout(t);
          _regPendents.add(desa);
          t = setTimeout(desa, 800);
        });
        inp.addEventListener('blur', () => { if (t) desa(); });
        td.appendChild(inp);
      }
      tr.appendChild(td);
    });
    _regFrag.appendChild(tr);
  });
  tbody.appendChild(_regFrag);
}

/* ============================================================
   UI HELPERS
   ============================================================ */
function setEmptyState(msg) {
  const em=document.getElementById('emptyMsg');
  em.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg><span>${msg}</span>`;
  em.style.display='block';
  document.getElementById('studentList').querySelectorAll('.student-item').forEach(el=>el.remove());
}
/* El grup de qui fa servir l'app ARA. Abans hi havia un grup escrit a pèl a
   quatre llocs, i el veia tothom tant si era el seu com si no. Torna null si
   encara no se sap (mestra nova) o si no té tutoria (especialista): en aquest
   cas val més no dir cap grup que dir-ne un de fals. */
function grupActual() {
  if (typeof _tutoriaGrup !== 'undefined' && _tutoriaGrup) return _tutoriaGrup;
  if (typeof _perfilTutorGrupKey === 'function') { const g = _perfilTutorGrupKey(); if (g) return g; }
  return null;
}
// " · 4t B" quan se sap el grup, i res quan no.
function _sufixGrup() { const g = grupActual(); return g ? ' · ' + g : ''; }

/* El grup del qual ETS tutor/a, o null si no en tens (especialistes i
   direcció). NO és el mateix que `grupActual()`: a l'app de direcció, el grup
   que es veu a la pantalla és el que han triat ells, i no en són tutors.
   Confondre-ho amagava la casella de compartir notes amb el tutor, justament
   a qui més falta li fa que hi arribin. */
function grupTutoria() {
  if (_rolDireccio()) return null;
  if (typeof _perfilTutorGrupKey === 'function') { const g = _perfilTutorGrupKey(); if (g) return g; }
  if (typeof _tutoriaGrup !== 'undefined' && _tutoriaGrup) return _tutoriaGrup;
  return null;
}

function updateHomeCounters() {
  /* El número de «Possibles actualitzacions». ⚠ S'ha de pintar AQUÍ, en
     pintar l'inici: abans només es feia en tancar la llista, i per llavors
     ja valia zero —o sigui que el número no s'hauria vist mai i l'avís no
     hauria servit de res. */
  if (typeof _milloresPintaBotoInici === 'function') _milloresPintaBotoInici();
  // L'avís fort de sobre (la targeta vermella): el mateix moment i el mateix
  // motiu. Si no es pinta en pintar l'inici, no es veuria mai.
  if (typeof _avisIniciPinta === 'function') _avisIniciPinta();

  // Comptador a la pàgina d'alumnes
  const panelCount = document.getElementById('panelCount');
  if (panelCount) panelCount.textContent = students.length + ' alumne' + (students.length !== 1 ? 's' : '') + _sufixGrup();
  // Data al sidebar
  const dateEl = document.getElementById('sidebarDate');
  if (dateEl) {
    const avui = new Date();
    const dies = ['Diumenge','Dilluns','Dimarts','Dimecres','Dijous','Divendres','Dissabte'];
    const mesos = ['gener','febrer','març','abril','maig','juny','juliol','agost','setembre','octubre','novembre','desembre'];
    dateEl.textContent = dies[avui.getDay()] + ', ' + avui.getDate() + ' ' + dePreposicio(mesos[avui.getMonth()]) + ' de ' + avui.getFullYear();
  }
}
/* ⚠ LA FRANJA VERMELLA QUE NO SE N'ANAVA MAI.

   Trobat a l'auditoria del 6/9/2026. Quan queia la connexió, `_mostraErrorConnexio`
   posava la franja de dalt dient què passava —bé—, però ningú no la treia
   quan tornava. La primera càrrega sí que la treu (aquí sota, a l'arrencada),
   però si la connexió tornava pel refresc de fons o en buidar la cua de
   canvis pendents, la franja es quedava dient «Sense connexió» amb l'app
   sincronitzant perfectament. La mestra la llegia i no s'atrevia a escriure
   res.

   Ara la franja d'error i el puntet van junts: quan el puntet es posa verd,
   la franja se'n va sola, vingui d'on vingui la sincronització. */
let _bannerEsError = false;
function _bannerErrorFora() {
  if (!_bannerEsError) return;
  const b = document.getElementById('setupBanner');
  if (b) b.style.display = 'none';
  _bannerEsError = false;
}
function updateSync(state,text) {
  document.getElementById('syncDot').className='sync-dot '+state;
  document.getElementById('syncText').textContent=text;
  if (state === 'ok') _bannerErrorFora();
}

/* ============================================================
   LES FINESTRES, AMB EL TECLAT
   ------------------------------------------------------------
   Trobat a l'auditoria del 6/9/2026: cap de les trenta finestres de l'app
   no es tancava amb Escape, cap no es quedava el focus a dins —de 45
   tabulacions, més de trenta se n'anaven a la pàgina de darrere, que ni es
   veu— i en tancar-la el focus no tornava on era. Una mestra que treballi
   amb el teclat (o amb un lector de pantalla) es perdia a la primera.

   Això NO es va lloc per lloc: hi ha 102 punts que obren i tanquen
   finestres, i anar-hi un per un vol dir oblidar-se'n una i que les que es
   facin demà tornin a néixer sense. Es mira quan una finestra s'obre —el
   navegador ho diu— i s'hi posa el que li falta:

     · role="dialog" i aria-modal, perquè els lectors ho diguin;
     · el focus se'n va a dins, i es queda a dins mentre sigui oberta;
     · Escape la tanca (prement el seu propi botó de tancar, perquè faci la
       neteja que ja feia);
     · en tancar-se, el focus torna exactament on era.
   ============================================================ */
const _SEL_FINESTRES = '.modal-overlay, .panel-overlay';
const _SEL_FOCUS = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), ' +
                   'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
/* ⚠ On era el focus ABANS d'obrir la finestra.

   No es pot mirar en el moment d'obrir-la: quan el navegador ens avisa que
   s'ha obert, l'app ja ha mogut el focus a un camp de dins, i llavors
   «tornar-lo on era» seria tornar-lo a la finestra que acabem de tancar.
   Per això s'apunta contínuament l'últim lloc de FORA on ha estat. */
let _finestraFocusAbans = null;
function _finestraRecordaFocus(e) {
  const t = e.target;
  if (!t || !t.closest) return;
  if (t.closest('.modal-overlay, .panel-overlay, .sidebar-overlay')) return;
  _finestraFocusAbans = t;
}

function _finestraOberta() {
  const totes = document.querySelectorAll(_SEL_FINESTRES + ', .sidebar-overlay');
  let ultima = null;
  totes.forEach(el => { if (el.classList.contains('open')) ultima = el; });
  return ultima;
}

function _finestraFocusables(cont) {
  return [...cont.querySelectorAll(_SEL_FOCUS)].filter(el => {
    if (el.disabled || el.hidden) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
}

function _finestraSObre(el) {
  if (el.dataset._a11y === 'fet') return;
  el.dataset._a11y = 'fet';
  if (!el.getAttribute('role')) el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  /* ⚠ Les 29 finestres s'anunciaven totes igual: «diàleg», i prou.
     El títol hi és, però com a `div`, o sigui que el lector no el lliga amb
     la finestra. Auditoria de l'11/9/2026: se li dona un id si no en té i
     s'hi apunta amb `aria-labelledby`, i així cadascuna diu com es diu. */
  if (!el.getAttribute('aria-labelledby') && !el.getAttribute('aria-label')) {
    const t = el.querySelector('.modal-header-title, .panel-header-title, .panel-title');
    if (t) {
      if (!t.id) t.id = 'ttl-' + (el.id || Math.random().toString(36).slice(2, 8));
      el.setAttribute('aria-labelledby', t.id);
    }
  }
}

function _finestraEntraFocus(el) {
  const f = _finestraFocusables(el);
  const primer = f.find(x => !x.classList.contains('modal-close') && !x.classList.contains('panel-close')) || f[0];
  if (primer) { try { primer.focus(); } catch (e) {} }
  else { el.setAttribute('tabindex', '-1'); try { el.focus(); } catch (e) {} }
}

function _finestraTanca(el) {
  /* Es prem el SEU botó de tancar: així es fa la neteja que ja feia l'app
     (buidar el que hi hagi, tornar l'scroll del cos, oblidar l'alumne…). */
  const btn = el.querySelector('.modal-close, .panel-close, [data-tanca]');
  if (btn) { btn.click(); return true; }
  const fons = el.getAttribute('onclick');
  if (fons && /tanca|close/i.test(fons)) { el.click(); return true; }
  el.classList.remove('open');
  document.body.style.overflow = '';
  return true;
}

function _finestraVigila() {
  if (typeof MutationObserver !== 'function') return;
  const obs = new MutationObserver(muts => {
    muts.forEach(m => {
      const el = m.target;
      if (!el.classList || !el.matches || !el.matches(_SEL_FINESTRES)) return;
      const oberta = el.classList.contains('open');
      const eraOberta = el.dataset._oberta === '1';
      if (oberta && !eraOberta) {
        el.dataset._oberta = '1';
        _finestraSObre(el);
        setTimeout(() => { if (el.classList.contains('open')) _finestraEntraFocus(el); }, 30);
      } else if (!oberta && eraOberta) {
        el.dataset._oberta = '0';
        const tornar = _finestraFocusAbans;
        _finestraFocusAbans = null;
        if (tornar && document.contains(tornar)) { try { tornar.focus(); } catch (e) {} }
      }
    });
  });
  const _vigila = el => obs.observe(el, { attributes: true, attributeFilter: ['class'] });
  document.querySelectorAll(_SEL_FINESTRES).forEach(_vigila);

  /* ⚠ LES FINESTRES QUE ES FAN DES DEL CODI NO ES VIGILAVEN.

     Aquí només s'hi apuntaven les que ja són a l'index.html. Les que es
     creen després —l'editor d'objectius, les tres de les rúbriques
     d'avaluació, les de Convocar reunions, el comentari d'una nota…— no
     rebien mai `role="dialog"`, ni el rètol, ni el focus en obrir-se, ni el
     retorn del focus en tancar-se. Són catorze. L'Escape i la trampa del
     tabulador sí que hi funcionaven (aquells miren el DOM cada vegada).

     Ara es vigila també el que s'afegeix al body, i s'hi apunten soles.
     Trobat a l'auditoria d'accessibilitat del 29/9/2026. */
  const obsNoves = new MutationObserver(muts => {
    muts.forEach(m => {
      (m.addedNodes || []).forEach(n => {
        if (!n || n.nodeType !== 1) return;
        if (n.matches && n.matches(_SEL_FINESTRES)) _vigila(n);
        if (n.querySelectorAll) n.querySelectorAll(_SEL_FINESTRES).forEach(_vigila);
      });
    });
  });
  obsNoves.observe(document.body, { childList: true, subtree: true });
}

/* ============================================================
   LES GRAELLES, AMB EL TECLAT
   ------------------------------------------------------------
   Trobat a l'auditoria del 6/9/2026: 179 controls no s'hi podia arribar amb
   el teclat. Tot l'Horari (41), tot el Planning setmanal (81), tot el
   Calendari (35) i les targetes d'Inici (9) són `div` i `td` amb un
   `onclick`: es cliquen amb el ratolí i prou. Amb el teclat, aquelles tres
   pantalles senceres no es poden fer servir.

   Es fa aquí i no a cada plantilla per dues raons: n'hi ha desenes i es
   pinten des de JS a cada canvi de setmana o de mes —anar-hi una per una és
   oblidar-se'n— i, sobretot, perquè les que s'escriguin demà també ho
   tinguin sense haver-hi de pensar.

   El que s'hi posa és el que el navegador ja dona a un botó: s'hi pot
   arribar amb el tabulador, es diu que és un botó, i Enter o Espai el
   premen. El clic de ratolí segueix igual. */
const _NO_CAL_TECLAT = new Set(['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA', 'LABEL', 'SUMMARY']);

function _teclatCella(el) {
  if (!el || !el.tagName || _NO_CAL_TECLAT.has(el.tagName)) return;
  if (el.hasAttribute('tabindex')) return;
  /* Els fons de les finestres també porten `onclick` (per tancar-les clicant
     fora) i NO són botons: fer-los focusables seria posar una parada
     absurda al mig del recorregut. */
  if (el.classList.contains('modal-overlay') || el.classList.contains('panel-overlay') ||
      el.classList.contains('sidebar-overlay')) return;
  el.setAttribute('tabindex', '0');
  if (!el.getAttribute('role')) el.setAttribute('role', 'button');
}

function _teclatRepassa(arrel) {
  const dins = arrel || document;
  if (dins.querySelectorAll) dins.querySelectorAll('[onclick]').forEach(_teclatCella);
  if (dins.nodeType === 1 && dins.hasAttribute && dins.hasAttribute('onclick')) _teclatCella(dins);
}

function _teclatVigila() {
  _teclatRepassa(document);
  if (typeof MutationObserver !== 'function') return;
  let pendent = false;
  const obs = new MutationObserver(muts => {
    if (pendent) return;
    pendent = true;
    const fer = () => {
      pendent = false;
      muts.forEach(m => m.addedNodes && m.addedNodes.forEach(n => { if (n.nodeType === 1) _teclatRepassa(n); }));
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(fer); else setTimeout(fer, 0);
  });
  obs.observe(document.body, { childList: true, subtree: true });
}

/* Enter i Espai premen el que és clicable però no és un botó de debò. */
function _teclatPrem(e) {
  if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
  const el = document.activeElement;
  if (!el || _NO_CAL_TECLAT.has(el.tagName)) return;
  if (el.getAttribute('role') !== 'button' || !el.hasAttribute('onclick')) return;
  e.preventDefault();
  el.click();
}

function _finestraTeclat(e) {
  /* ⚠ DUES COSES QUE NO ES TANCAVEN AMB ESCAPE.

     Trobat a l auditoria del 6/9/2026: el menu del mobil i les dues
     finestres de Millores no son `.modal-overlay`, i per tant es quedaven
     fora d aquest gestor. Amb el teclat no hi havia manera de sortir-ne. */
  if (e.key === 'Escape') {
    const menu = document.querySelector('.sidebar.open, #sidebar.open');
    if (menu) { e.preventDefault(); if (typeof closeSidebar === 'function') closeSidebar(); return; }
  }
  const el = _finestraOberta();
  if (!el) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    _finestraTanca(el);
    return;
  }
  if (e.key !== 'Tab') return;
  const f = _finestraFocusables(el);
  if (!f.length) return;
  const primer = f[0], ultim = f[f.length - 1];
  const on = document.activeElement;
  if (!el.contains(on)) { e.preventDefault(); primer.focus(); return; }
  if (e.shiftKey && on === primer) { e.preventDefault(); ultim.focus(); }
  else if (!e.shiftKey && on === ultim) { e.preventDefault(); primer.focus(); }
}

/* ============================================================
   EL QUE ENCARA NO S'HA DESAT
   ------------------------------------------------------------
   Trobat a l'auditoria del 6/9/2026, i era el problema més estès de tots:
   hi havia ONZE llocs que desaven així —

       appsScriptPost({...}).catch(() => {});

   — o sigui que si el servidor no hi era, o responia malament, l'error
   queia en un pou. La mestra veia el planning escrit, la ratlla verda de
   «Sincronitzat», i no hi havia res al full. I encara pitjor: quan tornava
   la connexió, el refresc de fons li portava el que SÍ que hi havia al
   servidor i li esborrava de la pantalla el que havia escrit. Sense un
   avís. Passava al planning, a l'horari, al calendari, a les tasques, als
   post-its, als assoliments, a l'actitud i als seients.

   Això ho canvia per tres coses:

     1. Si no s'ha pogut desar, es guarda a una cua (al navegador, o sigui
        que sobreviu a tancar l'app) i es torna a provar tot sol: quan torna
        la connexió, quan es desa qualsevol altra cosa, i cada dos minuts.
     2. Mentre hi hagi res a la cua, la ratlla de baix ho diu clarament. No
        pot dir «Sincronitzat» amb feina pendent.
     3. El refresc de fons NO trepitja el que està pendent de desar: seria
        substituir el que ha escrit la mestra pel que encara no li ha
        arribat al full.

   Una entrada per «cosa» (l'acció més la seva clau): del planning d'una
   setmana el que val és l'últim estat, no els vint intents.
   ============================================================ */
const _PENDENTS_CLAU = 'vedruna_pendents';
let _pendents = [];
let _pendentsTimer = null;

function _pendentClau(body) {
  const a = (body && body.action) || '?';
  /* `rowId` i `studentId` hi entren perquè la fitxa de dos nens diferents no
     es trepitgi a la cua: sense això, desar la fitxa d'un alumne sense
     connexió i tot seguit la d'un altre deixava només l'última, i el primer
     es perdia sense dir res (auditoria 6/9/2026). */
  /* ⚠ Els seients tenen TRES desats diferents amb la mateixa acció i el
     mateix grup: els marcadors, el plànol amb l'historial, i el plànol amb
     els marcadors. Amb la clau només per acció+grup, sense connexió l'un
     esborrava l'altre de la cua i aquell canvi no arribava mai al full
     (auditoria del 29/9/2026). El que els distingeix és què porten. */
  const _mena = (body && body.action === 'saveSeients')
    ? (body.layout !== undefined ? 'L' : '') + (body.markers !== undefined ? 'M' : '') +
      (body.history !== undefined ? 'H' : '')
    : null;
  const extra = [body && body.weekId, body && body.year, body && body.materia,
                 body && body.trimestre, body && body.grup, _mena,
                 body && body.rowId, body && body.studentId]
                 .filter(x => x !== undefined && x !== null).join('|');
  return extra ? a + '·' + extra : a;
}
function _pendentsCarrega() {
  try { _pendents = JSON.parse(localStorage.getItem(_PENDENTS_CLAU) || '[]') || []; }
  catch (e) { _pendents = []; }
  try { _envolRecupera(); } catch (e) {}
  _pendentsPinta();
  /* ⚠ EL QUE HAVIA QUEDAT PENDENT D AHIR NO PUJAVA MAI.

     Trobat a la segona auditoria (8/9/2026): el rellotge de reintent nomes
     s engegava dins del `catch` de `_desaAlFull`, o sigui dins de la sessio
     on havia fallat. Qui escrivia amb el servidor caigut i tancava l app, l
     endemà obria una sessio NOVA: la cua encara hi era, pero el rellotge no
     s engegava i el canvi es quedava al navegador per sempre. */
  if (_pendents.length) {
    _pendentsEngegaRellotge();
    setTimeout(() => { try { _pendentsProva(); } catch (e) {} }, 3000);
  }
}
function _pendentsGuarda() {
  try { localStorage.setItem(_PENDENTS_CLAU, JSON.stringify(_pendents)); } catch (e) {}
  _pendentsPinta();
}
/* Hi ha res pendent d'aquesta acció? El refresc de fons ho fa servir per
   no trepitjar el que la mestra ha escrit i encara no ha pogut pujar. */
function _pendentsTe(accio) {
  if (!_pendents.length) return false;
  if (!accio) return true;
  return _pendents.some(p => p.body && p.body.action === accio);
}
function _pendentsPinta() {
  if (!_pendents.length) return;
  try {
    updateSync('error', _pendents.length === 1 ? '1 canvi sense desar' : _pendents.length + ' canvis sense desar');
  } catch (e) {}
}

/* Desa al full. Si no pot, s'ho apunta i ho tornarà a provar sol. */
/* ⚠ TANCAR L'APP UN SEGON DESPRÉS DE «GUARDAR» PERDIA EL CANVI (14/11/2026).

   Un desat només entrava a la cua de pendents DESPRÉS de fallar. Però mentre
   viatja (un segon i mig, o més) no és enlloc més que a la memòria: si en
   aquell moment es recarregava o es tancava la pestanya —o, al mòbil, es
   passava a una altra app i el sistema la matava—, el canvi no arribava al
   full, la cua era buida i el rètol deia «Sincronitzat». En tornar a obrir,
   el full manava i allò havia desaparegut. Passava al planning i a les
   tasques, entre d'altres.

   Ara tot desat s'apunta al navegador ABANS de sortir (`vedruna_envol`) i
   se'n treu quan el servidor contesta. Si l'app es tanca pel mig, el proper
   cop que s'obre el troba i el torna a enviar. No es pot fer dues vegades:
   viatja amb el mateix codi d'operació i el servidor el reconeix. */
const _ENVOL_CLAU = 'vedruna_envol';
function _envolLlegeix() {
  try { return JSON.parse(localStorage.getItem(_ENVOL_CLAU) || '{}') || {}; } catch (e) { return {}; }
}
function _envolPosa(clau, body) {
  try {
    const e = _envolLlegeix();
    e[clau] = { body: body, ts: Date.now() };
    localStorage.setItem(_ENVOL_CLAU, JSON.stringify(e));
  } catch (x) {}
}
function _envolTreu(clau, body) {
  try {
    const e = _envolLlegeix();
    if (!e[clau]) return;
    // Només si és AQUEST enviament: mentrestant en pot haver sortit un de més nou.
    if (body && e[clau].body && e[clau].body.opId && body.opId && e[clau].body.opId !== body.opId) return;
    delete e[clau];
    if (Object.keys(e).length) localStorage.setItem(_ENVOL_CLAU, JSON.stringify(e));
    else localStorage.removeItem(_ENVOL_CLAU);
  } catch (x) {}
}
/* En arrencar: el que es va quedar a mig camí passa a la cua de pendents. */
function _envolRecupera() {
  const e = _envolLlegeix();
  const claus = Object.keys(e);
  if (!claus.length) return;
  claus.forEach(clau => {
    if (!e[clau] || !e[clau].body) return;
    if (_pendents.some(p => p.clau === clau)) return;          // ja n'hi ha un de més nou esperant
    _pendents.push({ clau: clau, body: e[clau].body, ts: e[clau].ts || Date.now() });
  });
  try { localStorage.removeItem(_ENVOL_CLAU); } catch (x) {}
  _pendentsGuarda();
}

async function _desaAlFull(body, opcions) {
  opcions = opcions || {};
  if (!config.scriptUrl) return { ok: false, _senseConnexio: true };
  const clau = _pendentClau(body);
  try { _posaOpId(body); } catch (e) {}
  _envolPosa(clau, body);
  try {
    const r = await appsScriptPost(body);
    if (r && r.ok === false) throw new Error(r.error || 'el servidor no ho ha pogut desar');
    _envolTreu(clau, body);
    const hiEra = _pendents.length;
    _pendents = _pendents.filter(p => p.clau !== clau);
    if (_pendents.length !== hiEra) _pendentsGuarda();
    if (!_pendents.length && !opcions.callat) { updateSync('ok', 'Sincronitzat'); updateStatSync(); }
    _pendentsProva();          // aprofita que la xarxa va per buidar la cua
    return r;
  } catch (e) {
    _pendents = _pendents.filter(p => p.clau !== clau);
    _pendents.push({ clau, body, ts: Date.now() });
    _pendentsGuarda();
    _envolTreu(clau, body);
    if (!opcions.callat) {
      showToast('Això encara no s\'ha desat al full. Ho tornaré a provar sol quan torni la connexió.', 'error');
    }
    _pendentsEngegaRellotge();
    return { ok: false, error: (e && e.message) || 'no s\'ha pogut desar', _pendent: true };
  }
}

/* Torna a provar el que hi ha a la cua, d'un en un i sense fer soroll. */
let _pendentsProvant = false;
async function _pendentsProva() {
  if (_pendentsProvant || !_pendents.length || !config.scriptUrl) return;
  _pendentsProvant = true;
  let _desatsDeDebo = 0;
  try {
    const cua = _pendents.slice();
    for (const p of cua) {
      try {
        const r = await appsScriptPost(p.body);
        /* ⚠ UNA COSA QUE EL SERVIDOR NO SABRÀ FER MAI TAPAVA LA CUA SENCERA.

           Trobat a l'auditoria del 6/9/2026. Si a la cua hi queia una acció
           que aquell servidor no coneix —perquè encara no s'hi ha enganxat
           el Code.gs nou—, aquí es feia `break` i totes les que venien
           darrere es quedaven esperant per sempre. La mestra veia «3 canvis
           sense desar» amb la connexió perfecta i no hi havia manera de
           desencallar-ho.

           Una acció desconeguda no s'arregla esperant: es treu de la cua i
           s'avisa. La resta de fallades (xarxa, permisos) sí que hi tornen. */
        if (r && r.ok === false && /acci[oó] desconeguda/i.test(String(r.error || ''))) {
          _pendents = _pendents.filter(x => x.clau !== p.clau);
          _pendentsGuarda();
          showToast('Hi havia un canvi que aquest servidor encara no sap desar. ' +
                    'Digues a en Pol que actualitzi el servidor.', 'error');
          continue;
        }
        /* ⚠ I EL MATEIX AMB QUALSEVOL ALTRA NEGATIVA DEL SERVIDOR
           (auditoria del 27/9/2026).

           L'arranjament de sobre només desencallava «acció desconeguda».
           Però el servidor en té moltes més de definitives: «Alumne no
           trobat», «Matèria desconeguda», «Pestanya no trobada»… Aquestes
           no s'arreglen esperant, i com que la cua va EN ORDRE, aquella
           entrada tapava totes les de darrere: planning, tasques,
           calendari, seients, post-its, fitxa… «1 canvi sense desar» per
           sempre amb la connexió perfecta. I encara pitjor: el refresc de
           fons no trepitja el que hi ha pendent, o sigui que aquelles
           pantalles també deixaven de REBRE del full.

           Si el servidor contesta i diu que no —això no és un problema de
           xarxa—, es treu de la cua, es diu QUÈ ha dit ell (el seu missatge
           és en català i sol dir què s'ha de fer) i la resta continua. */
        /* …tret que sigui una fallada passatgera de Google: llavors es deixa
           a la cua i s'hi torna més tard (veure `_esFalladaPassatgera`). */
        /* ⚠ I AMB LA SESSIÓ CADUCADA ES LLENÇAVA TOT EL QUE ESPERAVA (14/11/2026).
           L'endemà d'haver treballat sense connexió, la credencial de Google
           ja ha caducat: la cua es provava sense credencial, la resposta era
           «cal entrar amb el compte de l'escola», i això es prenia per un «no»
           definitiu: es treia de la cua —el planning, les tasques, la fitxa…—
           i al final deia «Ja s'ha desat tot» sense haver desat res. La cua de
           les caselles ja ho feia bé (`_esTornaraAProvar`); aquesta, no. */
        if (typeof _esTornaraAProvar === 'function' && _esTornaraAProvar(r)) break;
        if (r && r.ok !== false) _excepcionsSeguides = 0;
        if (r && r.ok === false) {
          _pendents = _pendents.filter(x => x.clau !== p.clau);
          _pendentsGuarda();
          showToast('Un canvi no s\'ha pogut desar i no s\'arreglarà sol: ' +
                    (r.error || 'el servidor l\'ha rebutjat') +
                    ' (la resta de canvis sí que s\'han desat).', 'error');
          continue;
        }
        _pendents = _pendents.filter(x => x.clau !== p.clau);
        _pendentsGuarda();
        _desatsDeDebo++;
      } catch (e) { break; }
    }
    if (!_pendents.length) {
      updateSync('ok', 'Sincronitzat'); updateStatSync();
      // Només si de debò n'ha pujat algun: si tots s'han hagut de llençar, no és veritat.
      if (_desatsDeDebo) showToast('Ja s\'ha desat tot el que havia quedat pendent ✓', 'success');
      if (_pendentsTimer) { clearInterval(_pendentsTimer); _pendentsTimer = null; }
    }
  } finally { _pendentsProvant = false; }
}
function _pendentsEngegaRellotge() {
  if (_pendentsTimer) return;
  _pendentsTimer = setInterval(() => { if (!document.hidden) _pendentsProva(); }, 120000);
}

/* ============================================================
   LES CASELLES ES DESEN SOLES: AGRUPADES, SENSE VEL I SENSE PERDRE'N CAP
   ------------------------------------------------------------
   En Pol, 16/9/2026: «ara que tenim la capa amb el cartell de carregant...
   fa que tot el procés d'introduir notes, obrir coses... sigui molt lent...
   de tant en tant em surt l'error de que està trigant massa o errors
   guardant... ha de ser una app molt fluida».

   Tres coses feien mal alhora:

     1. UNA crida per casella. Qualsevol crida al servidor costa ~1,6 s abans
        de fer res (mesurat al seu servidor): 25 notes, més d'un minut.
     2. EL VEL. Escrius un 7 i cliques la casella del nen següent: el clic i
        el desat queien dins dels 400 ms que el vel entén com «la mestra
        espera», i la pantalla es tapava fins que el servidor contestava.
     3. SI FALLAVA, ES PERDIA. La nota fallada només deia «Error guardant» i
        el primer refresc la treia de la pantalla. Les creus del registre
        anaven en paral·lel, totes fent cua al pany del servidor.

   Ara cada casella que es toca s'apunta aquí (i al navegador, o sigui que
   sobreviu a tancar l'app). Mig segon després de l'última, surten TOTES les
   del mateix full en UNA crida (`desaCaselles`), en segon pla: la ratlla de
   dalt es mou, però no hi ha vel. Si no arriba, es queden apuntades i es
   torna a provar sol, cada cop amb més espai; i mentrestant el refresc de
   les notes no les trepitja, perquè el que es pinta sempre porta el que hi
   ha apuntat a sobre.

   Amb un servidor que encara no sap `desaCaselles` (la biblioteca d'abans),
   es desen una a una com sempre: no es trenca res si la biblioteca s'enganxa
   més tard.
   ============================================================ */
const _CASELLES_CLAU = 'vedruna_caselles';
const _CASELLES_ESPERA = 600;        // ms des de l'última casella fins a enviar
const _CASELLES_PER_CRIDA = 60;
const _CASELLES_REINTENTS = [2000, 5000, 15000, 30000, 60000];
let _caselles = [];
let _casellesTemps = null;
let _casellesEnviant = null;         // la promesa de l'enviament en marxa
let _casellesFallades = 0;
let _casellesAvisat = false;
let _casellesServidorVell = false;
let _casellesSeq = 0;

function _casellesGuarda() {
  try { localStorage.setItem(_CASELLES_CLAU, JSON.stringify(_caselles)); } catch (e) {}
}
function _casellesCarrega() {
  try { _caselles = JSON.parse(localStorage.getItem(_CASELLES_CLAU) || '[]') || []; }
  catch (e) { _caselles = []; }
  if (_caselles.length) { _casellesPinta(); _casellesProgrameu(1500); }
}
function _casellesCtxClau(tipus, ctx) { return tipus + '|' + JSON.stringify(ctx); }

/* Apunta una casella. `clauCasella` diu quina és (ítem + alumne): si ja n'hi
   havia una d'apuntada, la nova la substitueix —el que val és l'últim valor. */
function _casellesPosa(tipus, ctx, clauCasella, canvi) {
  const lot = _casellesCtxClau(tipus, ctx);
  const clau = lot + '|' + clauCasella;
  const entrada = { clau, lot, tipus, ctx, canvi, v: (++_casellesSeq) + '.' + Date.now() };
  const i = _caselles.findIndex(x => x.clau === clau);
  if (i >= 0) _caselles[i] = entrada; else _caselles.push(entrada);
  _casellesGuarda();
  _casellesPinta();
  _casellesProgrameu(_CASELLES_ESPERA);
}

/* Les apuntades d'un full concret, per pintar-les a sobre del que arriba. */
function _casellesDe(tipus, ctx) {
  const lot = _casellesCtxClau(tipus, ctx);
  return _caselles.filter(x => x.lot === lot);
}
function _casellesHiHa() { return _caselles.length > 0 || !!_casellesEnviant; }

function _casellesPinta() {
  try {
    if (_caselles.length) {
      if (_casellesFallades >= 2) {
        updateSync('error', _caselles.length === 1 ? '1 canvi sense desar' : _caselles.length + ' canvis sense desar');
      } else {
        updateSync('syncing', 'Desant…');
      }
    } else if (typeof _pendents !== 'undefined' && _pendents.length) {
      _pendentsPinta();
    } else {
      updateSync('ok', 'Sincronitzat'); updateStatSync();
    }
  } catch (e) {}
}

function _casellesProgrameu(ms) {
  if (_casellesTemps) clearTimeout(_casellesTemps);
  _casellesTemps = setTimeout(() => { _casellesTemps = null; _casellesEnvia(); }, ms);
}

/* Envia ara el que hi hagi. Si ja n'hi ha un en marxa, s'hi afegeix al final. */
function _casellesEnvia() {
  if (_casellesEnviant) return _casellesEnviant;
  if (!_caselles.length || !config.scriptUrl) return Promise.resolve();
  if (_casellesTemps) { clearTimeout(_casellesTemps); _casellesTemps = null; }
  _casellesEnviant = (async () => {
    let totBe = true;
    try {
      while (_caselles.length) {
        /* ⚠ L'ORDRE MANA (26/9/2026). Abans s'agafaven totes les caselles del
           mateix full, saltant per damunt del que hi hagués pel mig. Ara que
           per aquí hi passa també CREAR una columna, l'ordre és sagrat: una
           nota d'una columna que encara no existeix al full no es pot enviar
           abans que la columna. Per això només s'agrupa el tros del davant. */
        const cap = _caselles[0];
        let tros;
        if (cap.tipus === 'notes' || cap.tipus === 'registre') {
          tros = [];
          for (const e of _caselles) {
            if (e.lot !== cap.lot || tros.length >= _CASELLES_PER_CRIDA) break;
            tros.push(e);
          }
        } else {
          tros = [cap];                    // crear o esborrar una columna va sola
        }
        const r = await _casellesEnviaTros(tros);
        if (r === 'xarxa') { totBe = false; break; }
      }
    } finally {
      _casellesEnviant = null;
    }
    if (totBe) {
      _casellesFallades = 0;
      if (_casellesAvisat) {
        _casellesAvisat = false;
        showToast('Ja s\'ha desat tot el que estava pendent ✓', 'success');
      }
    } else {
      _casellesFallades++;
      const ms = _CASELLES_REINTENTS[Math.min(_casellesFallades - 1, _CASELLES_REINTENTS.length - 1)];
      if (_casellesFallades === 2 && !_casellesAvisat) {
        _casellesAvisat = true;
        showToast('Els canvis encara no han arribat al full. Queden guardats en aquest aparell ' +
                  'i els torno a enviar sol; no has de tornar-los a escriure.', 'error');
      }
      _casellesProgrameu(ms);
    }
    _casellesPinta();
  })();
  return _casellesEnviant;
}

/* Treu de la cua les entrades enviades, però NOMÉS si no s'han tornat a
   tocar mentre viatjaven: si la mestra ha canviat el 7 per un 8 a mig
   enviament, el 8 s'ha de quedar per al viatge següent. */
function _casellesTreu(enviades) {
  const v = new Map(enviades.map(e => [e.clau, e.v]));
  _caselles = _caselles.filter(x => !(v.has(x.clau) && v.get(x.clau) === x.v));
  _casellesGuarda();
}

/* ⚠ UN «NO» QUE ES POT ARREGLAR SOL NO POT ESBORRAR LA FEINA DE LA CUA.

   La cua guarda el que la mestra ha fet i encara no ha arribat al full (una
   creu marcada amb mala cobertura, una nota acabada d'entrar). Quan el
   servidor contesta que no, s'ha de decidir: ho tornem a provar, o ho donem
   per impossible i ho traiem? Si es treu, allò s'ha perdut per sempre.

   Hi ha dos «no» que NO són impossibles, i els dos s'arreglen sols:
     · `_authError` — el token encara no hi era o s'acabava de canviar;
     · `_loginError` — la credencial de Google ha caducat mentre l'app era
       oberta. L'app en demana una de nova en silenci i el següent intent
       passa.

   ⚠ El segon es va trobar JUST ABANS d'encendre el login (15/10/2026) i és
   per poc: `_loginError` ve amb `ok:false`, o sigui que queia al calaix de
   «el full no hi és» i la cua s'esborrava. Una mestra que passés notes amb
   l'app oberta de feia una hora les hauria perdudes totes, amb un avís que
   li deia de refrescar la pàgina. */
/* ⚠ UNA FALLADA PASSATGERA DE GOOGLE NO ÉS UN «NO» (auditoria del 14/11/2026).

   El servidor contesta `ok:false` en dos casos que no tenen res a veure:
   quan diu que no de debò («Pestanya no trobada», «Alumne no trobat») i quan
   alguna cosa ha petat —gairebé sempre Google mateix: «Service Spreadsheets
   timed out», «Lock timeout»…—. La cua els tractava igual: es treia allò de
   la cua, sortia un avís de vuit segons i les notes (fins a seixanta d'un
   cop) es quedaven pintades a la pantalla sense haver arribat mai al full.

   Ara el segon cas es torna a provar com si fos un tall de xarxa. Es coneix
   per la marca `_excepcio` del servidor nou i, amb un servidor d'abans, pel
   text de l'error. Per si mai fos un error que es repeteix sempre igual, al
   sisè intent seguit es deixa de provar i es diu (com abans). */
let _excepcionsSeguides = 0;
function _esFalladaPassatgera(r) {
  if (!r || r.ok !== false) return false;
  const txt = String(r.error || '');
  const passatger = r._excepcio === true ||
    /timed out|time-?out|temps d.espera|Service (Spreadsheets|Documents|Drive|invoked)|too many|try again|Lock|simult|Internal error|We.re sorry|Exception/i.test(txt);
  if (!passatger) return false;
  _excepcionsSeguides++;
  return _excepcionsSeguides <= 5;
}

function _esTornaraAProvar(r) {
  if (!r) return false;
  if (_esFalladaPassatgera(r)) return true;
  if (r.ok !== false) _excepcionsSeguides = 0;
  if (r._authError) return true;             // l'avís de clau ja surt sol
  /* El servidor diu que aquesta app no és de qui hi ha entrat. Demanar-li
     la credencial un altre cop no arreglaria res —tornaria a ser la
     mateixa, i és bona—: es diu i s'acaba aquí. El que hi hagi a la cua
     no es llença, es queda apuntat, i no se'n torna a enviar cap: des
     d'ara les peticions es queden esperant (veure `loginEspera()`). */
  if (r._loginAltri) {
    try { if (typeof loginNoEsTeva === 'function') loginNoEsTeva(); } catch (e) {}
    return true;
  }
  if (r._loginError) {
    /* Es demana una credencial nova de seguida: si no, el reintent tornaria
       a trobar-se el mateix i la cua no s'acabaria de buidar mai. */
    try { if (typeof loginCaducat === 'function') loginCaducat(); } catch (e) {}
    return true;
  }
  return false;
}

async function _casellesEnviaTros(tros) {
  const primer = tros[0];
  if (primer.tipus !== 'notes' && primer.tipus !== 'registre') return _casellesEnviaColumna(primer);
  const canvis = tros.map(e => e.canvi);
  let r;
  if (!_casellesServidorVell) {
    try {
      r = await appsScriptPost(Object.assign({ action: 'desaCaselles', tipus: primer.tipus, canvis }, primer.ctx));
    } catch (e) { return 'xarxa'; }
    if (r && r.ok === false && /acci[oó] desconeguda/i.test(String(r.error || ''))) {
      _casellesServidorVell = true;
    }
  }
  if (_casellesServidorVell) return _casellesUnaAUna(tros);

  if (!r || r._networkError) return 'xarxa';
  if (_esTornaraAProvar(r)) return 'xarxa';
  /* El servidor ha vist que algú ha mogut una columna mentre desava i no ha
     donat les notes per bones. No es perden: es queden apuntades i es tornen a
     enviar de seguida, quan el mapa de columnes ja serà el bo (27/9/2026). */
  if (r._columnesMogudes) {
    if (primer.tipus === 'registre') {
      try { _registreRefrescaFons(primer.ctx && primer.ctx.grup); } catch (e) {}
    } else if (typeof _loadNotesBackground === 'function') {
      try { _loadNotesBackground(); } catch (e) {}
    }
    return 'xarxa';
  }
  if (r.ok === false) {
    // El full sencer no hi és: cap d'aquestes caselles es podrà desar mai.
    _casellesTreu(tros);
    showToast('No s\'han pogut desar ' + tros.length + (tros.length === 1 ? ' canvi' : ' canvis') +
              ': ' + (r.error || 'el full no hi és') + '. Refresca la pàgina.', 'error');
    /* I la pantalla no pot seguir ensenyant-les com si hi fossin: es torna a
       llegir el full, i el que no s'ha desat deixa de veure's (14/11/2026:
       es quedaven pintades fins que es tornava a entrar a la pàgina). */
    try {
      if (primer.tipus === 'registre') _registreRefrescaFons(primer.ctx && primer.ctx.grup);
      else if (typeof _cacheDel === 'function' && typeof notesContext !== 'undefined' && notesContext &&
               notesContext.materia === primer.ctx.materia) { _cacheDel(); _loadNotesBackground(); }
    } catch (e) {}
    return 'fet';
  }
  const res = Array.isArray(r.resultats) ? r.resultats : [];
  tros.forEach((e, i) => { const x = res[i]; if (x && x.ok === false) _casellesFalla(e, x); });
  _casellesTreu(tros);
  _casellesDesat(primer.tipus);
  return 'fet';
}

/* Amb la biblioteca d'abans: les mateixes accions de sempre, una a una. */
async function _casellesUnaAUna(tros) {
  for (const e of tros) {
    const c = e.canvi, x = e.ctx;
    let r;
    try {
      if (e.tipus === 'notes') {
        if (c.ne === true || c.ne === false) {
          r = await appsScriptPost({ action: 'setNoEntregat', materia: x.materia, trimestre: x.trimestre, grup: x.grup,
                                     itemId: c.itemId, studentId: c.studentId, nom: c.nom, valor: c.ne });
        }
        if (c.ne !== true && !(c.ne === false && (c.punts === '' || c.punts === undefined)) && (!r || r.ok !== false)) {
          r = await appsScriptPost({ action: 'updateNota', materia: x.materia, trimestre: x.trimestre, grup: x.grup,
                                     itemId: c.itemId, studentId: c.studentId, nom: c.nom, punts: c.punts });
        }
      } else {
        r = await appsScriptPost({ action: 'updateRegistreCell', itemId: c.itemId, studentId: c.studentId,
                                   value: c.value, grup: x.grup, nomAlumne: c.nomAlumne });
      }
    } catch (err) { return 'xarxa'; }
    if (!r || r._networkError || _esTornaraAProvar(r)) return 'xarxa';
    if (r.ok === false) _casellesFalla(e, r);
    _casellesTreu([e]);
  }
  _casellesDesat(tros[0].tipus);
  return 'fet';
}

/* ⚠ CREAR UNA COLUMNA TAMBÉ VA PER AQUÍ (en Pol, 26/9/2026).

   «Generava un ítem nou i tardava molt… em tornava a sortir l'error, no se'm
   creava bé, refrescava i no em sortia, o em sortia duplicat perquè hi havia
   clicat masses vegades.»

   Crear una columna esperava el servidor amb la pantalla bloquejada i, si
   trigava massa, es donava per fallada i es treia de la taula —encara que al
   full SÍ que s'hagués creat. Ara la columna surt a la pantalla a l'instant i
   la petició va a la cua, com les notes: es reintenta sola amb el MATEIX codi,
   i el servidor, si ja la té, no en fa cap altra (`_notaColumnaQueJaHiEs_`).

   Si al full ja hi havia una columna amb aquest nom d'un intent perdut, el
   servidor en torna el codi bo i aquí s'hi apunten les notes: així les notes
   no es reparteixen mai més entre dues columnes bessones. */
async function _casellesEnviaColumna(e) {
  const c = e.canvi, x = e.ctx;
  let r;
  try {
    if (e.tipus === 'notesItem') {
      r = await appsScriptPost({ action: 'addNotaItem', materia: x.materia, trimestre: x.trimestre,
                                 grup: x.grup, item: c.item, alumnes: c.alumnes || [] });
    } else if (e.tipus === 'notesItemFora') {
      r = await appsScriptPost({ action: 'deleteNotaItem', materia: x.materia, trimestre: x.trimestre,
                                 grup: x.grup, itemId: c.itemId });
    } else if (e.tipus === 'registreItem') {
      r = await appsScriptPost({ action: 'addRegistreItem', item: c.item, alumnes: c.alumnes || [], grup: x.grup });
    } else {
      r = await appsScriptPost({ action: 'deleteRegistreItem', itemId: c.itemId, grup: x.grup });
    }
  } catch (err) { return 'xarxa'; }
  if (!r || r._networkError || _esTornaraAProvar(r)) return 'xarxa';
  if (r.ok === false) {
    _casellesTreu([e]);
    showToast('No s\'ha pogut crear la columna «' + ((c.item && c.item.nom) || '') + '»: ' +
              (r.error || 'el servidor no l\'ha acceptada') + '.', 'error');
    return 'fet';
  }
  _casellesTreu([e]);
  const idVell = c.item ? c.item.id : c.itemId;
  const idNou = (r.itemId !== undefined && r.itemId !== null) ? r.itemId : idVell;
  if (e.tipus === 'notesItem' || e.tipus === 'registreItem') {
    if (String(idNou) !== String(idVell)) _casellesRemapaItem(e.tipus, x, idVell, idNou);
    const avisa = e.tipus === 'notesItem' ? window._notesItemConfirmat : window._registreItemConfirmat;
    if (typeof avisa === 'function') { try { avisa(x, idVell, idNou); } catch (err) {} }
  }
  return 'fet';
}

/* El full ja tenia aquesta columna amb un altre codi: les notes que encara
   són a la cua han d'anar a la columna de debò. */
function _casellesRemapaItem(tipus, ctx, idVell, idNou) {
  const lotCaselles = _casellesCtxClau(tipus === 'notesItem' ? 'notes' : 'registre', ctx);
  _caselles.forEach(x => {
    if (x.lot !== lotCaselles) return;
    if (String(x.canvi.itemId) === String(idVell)) x.canvi.itemId = idNou;
  });
  _casellesGuarda();
}

/* Una casella que el servidor ha dit que NO pot desar (no és cap fallada de
   xarxa: repetir-la no l'arreglaria). Es diu, i es desfà el que es veia. */
function _casellesFalla(e, x) {
  if (e.tipus === 'registre') {
    showToast(x.error || 'No s\'ha pogut desar aquesta casella', 'error');
    if (x._foraDeLloc && typeof registreItems !== 'undefined') {
      registreItems = registreItems.filter(i => String(i.id) !== String(e.canvi.itemId));
      delete registreData[e.canvi.itemId];
      try { renderRegistre(); } catch (err) {}
    }
    return;
  }
  showToast('La nota de ' + (e.canvi.nom || 'un alumne') + ' no s\'ha pogut desar: ' +
            (x.error || 'el servidor no l\'ha acceptada') + '.', 'error');
}

function _casellesDesat(tipus) {
  if (tipus === 'notes' && typeof publicaNotesSiCal === 'function') {
    try { publicaNotesSiCal(); } catch (e) {}
  }
}

/* El «ja torno a tenir xarxa» del navegador. Va protegit perquè les eines de
   comprovació carreguen l'app dins d'un navegador de mentida que no sempre
   porta addEventListener, i una excepció aquí impediria carregar tot el
   fitxer. */
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('online', () => { _pendentsProva(); if (_caselles.length) _casellesEnvia(); });

  /* ⚠ LA RODA DEL RATOLÍ CANVIAVA LES NOTES, I LES DESAVA.

     Trobat a la segona auditoria (8/9/2026). Passar notes es fa així: cliques
     la casella, escrius el 8, i fas rodar la roda per arribar a l'alumne
     següent. Si el punter encara era damunt de la casella que acabaves de
     tocar, el navegador —perquè és un `input type=number`— li canviava el
     valor (8 → 7,5), l'app ho prenia per una edició de la mestra i ho desava
     al full. La mestra no ho veia: estava mirant més avall.

     Es posa aquí i no a cada casella perquè el problema és de TOTS els camps
     de número (les notes, l'actitud, la puntuació màxima d'un ítem): un dia
     se n'afegirà un altre i ja quedarà protegit.

     El gest no es bloqueja: es treu el focus de la casella i la pàgina baixa
     com sempre. Les fletxes amunt/avall sí que continuen servint, que és on
     s'esperen. */
  window.addEventListener('wheel', (e) => {
    const el = document.activeElement;
    if (!el || el.type !== 'number' || el !== e.target) return;
    el.blur();
  }, { passive: true, capture: true });
}
function updateStatSync() {
  const now  = new Date();
  const hora = now.getHours() + ':' + String(now.getMinutes()).padStart(2,'0');
  const el   = document.getElementById('syncHora');
  if (el) { el.textContent = '· ' + hora; el.style.display = 'inline'; }
}

/* ⚠ L ENLLAC QUE ESCRIU LA MESTRA VA DINS D UN ATRIBUT HTML.

   Trobat a l auditoria del 6/9/2026: s hi encastava tal qual
   s'hi encastava tal qual dins de l'atribut href, o sigui que amb unes
   cometes s'hi podien afegir atributs a l'etiqueta —un onmouseover, per
   exemple— i executar-los. I, a més, un «javascript:…» com a enllaç també
   s'executa en clicar-lo.

   Això torna un enllaç buit si no és http o https, i escapa el que quedi. */
function _enllacSegur(u) {
  if (u === undefined || u === null) return '';
  let net = String(u).trim();
  if (!net) return '';
  /* ⚠ UN ENLLAÇ ESCRIT SENSE «https://» OBRIA L'APP EN UNA ALTRA PESTANYA
     (14/11/2026). «www.youtube.com/watch?v=…» —que és com l'escriu tothom—
     es desava tal qual, es pintava com a enllaç i, com que aquí es tornava
     buit, en clicar-hi s'obria l'app mateixa. Ara, si té pinta d'adreça, se
     li posa el «https://» al davant. Els altres «esquemes» (javascript:,
     data:…) segueixen fora. */
  if (!/^https?:\/\//i.test(net)) {
    if (/^(javascript|data|vbscript|file|blob|about):/i.test(net)) return '';
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([\/?#].*)?$/i.test(net)) net = 'https://' + net;
    else return '';
  }
  return escapeHtml(net);
}

/* DOS NENS AMB EL MATEIX NOM.
   Trobat a l'auditoria del 6/9/2026: si al grup hi ha dues «Julia Serra»,
   totes les llistes i tots els desplegables les pinten igual i la mestra no
   te manera de saber a quina esta escrivint. Ara, NOMES quan un nom es
   repeteix, se li posa al costat el seu numero: «Julia Serra (1)» i «Julia
   Serra (2)». Surt de l'ordre de la llista, que es el mateix a tot arreu,
   o sigui que cadascuna porta sempre el mateix numero. */
function nomAlumne(s) {
  if (!s) return '';
  const nom = String(s.nom || '');
  const clau = nom.trim().toLowerCase();
  if (!clau) return nom;
  const iguals = (students || []).filter(x => String(x.nom || '').trim().toLowerCase() === clau);
  if (iguals.length < 2) return nom;
  const n = iguals.findIndex(x => x.id === s.id) + 1;
  return n ? nom + ' (' + n + ')' : nom;
}
/* ⚠ «15 DE OCTUBRE».

   Trobat a l'auditoria del 6/9/2026: les dates es muntaven sempre amb «de»,
   i en català davant de vocal és «d'». Sortia «15 de octubre», «2 de abril»,
   «11 de agost» a les entrevistes, a les reunions i a l'esmorzar. Ho llegeixen
   les famílies. */
function dePreposicio(mes) {
  const m = String(mes || '').trim();
  return /^[aeiouàèéíòóúAEIOU]/.test(m) ? "d'" + m : 'de ' + m;
}
function escapeHtml(str) { return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

/* ⚠ ELS CODIS QUE S'ENGANXEN DINS D'UN onclick.

   Trobat a l'auditoria del 6/9/2026. Arreu de l'app hi ha botons fets així:

       onclick="postitEsborrar('${_idJs(p.id)}')"

   Els codis que fa l'app són números i van bé. Però n'hi ha que vénen de
   fora —els del Google Tasks, els del Google Calendar, els que algú ha
   escrit al full— i n'hi ha prou amb un apòstrof a dins perquè el botó
   deixi de fer res: el navegador tanca la cadena on no toca i el handler
   queda trencat. La mestra clica i no passa res, que és el pitjor que pot
   fer un botó.

   `_idJs` deixa el codi en condicions per anar dins d'una cadena amb
   apòstrofs que, alhora, viu dins d'un atribut HTML amb cometes. */
function _idJs(v) {
  return String(v == null ? '' : v)
    .split(String.fromCharCode(92)).join(String.fromCharCode(92, 92))
    .split(String.fromCharCode(39)).join(String.fromCharCode(92, 39))
    .split('"').join('&quot;')
    .split('<').join('&lt;')
    .split('>').join('&gt;')
    .split('\n').join('')
    .split('\r').join('');
}

/* ============================================================
   ELS ERRORS, EN CATALÀ I AMB SENTIT
   ------------------------------------------------------------
   Trobat a l'auditoria del 6/9/2026, i sortia per tot arreu: al registre,
   a les tasques, al calendari, a les millores. La mestra veia
   coses com «Failed to fetch», «Unexpected token '<'» o «HTTP 500», que no
   li diuen ni què ha passat ni què ha de fer.

   El pitjor és el segon: «Unexpected token '<'» vol dir que Google ha
   respost una pàgina HTML en comptes de dades, i això passa quan et vol
   tornar a identificar. Deia «mira la teva connexió a internet», que és
   justament la pista equivocada.

   Es tradueix en un sol lloc, i tot el que ensenya errors hi passa. */
/* Treu el punt final d'una frase per poder-n'hi enganxar una altra darrere.
   `errorHuma()` ja torna la frase acabada en punt, i a la Coordinació i al
   Registre de docents s'hi afegia « . Prova de…»: sortien dos punts seguits
   (segona auditoria, 8/9/2026). */
function senseElPuntFinal(t) {
  return String(t || '').trim().replace(/[.…]+$/, '');
}

function errorHuma(e) {
  const t = String((e && e.message) || e || '').trim();
  if (!t) return 'No ha anat bé, i no sé dir per què. Torna-ho a provar.';
  /* Quan Google contesta amb la pàgina d'identificar-se en comptes de les
     dades, la resposta comença per «<» i el navegador diu «Unexpected
     token <». AIXÒ sí que vol dir tornar-se a identificar. */
  if (/Unexpected token\s*'?<|<!DOCTYPE/i.test(t)) {
    return 'Google demana que et tornis a identificar. Obre qualsevol pàgina de Google ' +
           '(el Gmail o el Drive), entra-hi amb el teu compte de l\'escola i torna a provar-ho aquí.';
  }
  /* ⚠ I això NO (auditoria del 27/9/2026): un «SyntaxError … JSON» que ve
     del SERVIDOR vol dir que hi ha una dada desada al full que no es pot
     llegir, i abans se li deia que es tornés a identificar. Es podia passar
     el dia identificant-se sense arreglar-ho mai, i el problema de debò no
     se li anomenava enlloc. */
  if (/SyntaxError|is not valid JSON/i.test(t)) {
    return 'Hi ha una dada desada al full que no es pot llegir, i per això això no ha anat bé. ' +
           'No és cosa teva ni de la teva sessió: digues-ho en Pol i ell ho mirarà al full.';
  }
  if (/Failed to fetch|NetworkError|ERR_INTERNET|ERR_NETWORK|Load failed/i.test(t)) {
    return 'No he pogut arribar al full. Sol ser la connexió: mira que tinguis internet i torna-ho a provar.';
  }
  if (/aborted|AbortError|timeout/i.test(t)) {
    return 'El full ha trigat massa a respondre. Torna-ho a provar d\'aquí a un moment.';
  }
  if (/HTTP 5\d\d/i.test(t)) {
    return 'El full no respon bé ara mateix (error del servidor de Google). Torna-ho a provar d\'aquí a una estona.';
  }
  if (/HTTP 40[13]|No autoritzat/i.test(t)) {
    return 'La clau de seguretat no coincideix amb la del servidor. Això no ho pots arreglar tu: digues-ho en Pol.';
  }
  return t;   // ja és un missatge nostre, en català
}

/* ============================================================
   UN CLIC ÉS UN CLIC
   ------------------------------------------------------------
   Trobat a l'auditoria del 6/9/2026: clicar tres vegades «Guardar» desava
   l'observació tres vegades enganxada; «Enviar-li» enviava dos correus a en
   Pol; l'avís de l'esmorzar, un correu per clic.

   L'`opId` del transport només atura els REINTENTS automàtics: un segon
   clic de la mestra és una operació nova i legítima des de fora. Això atura
   el segon clic mentre el primer encara treballa, i deixa el botó fet una
   pena perquè es vegi que hi està.
   ============================================================ */
const _enMarxa = new Set();
async function _unSolCop(nom, feina, btn) {
  if (_enMarxa.has(nom)) return;
  _enMarxa.add(nom);
  const _txt = btn ? btn.textContent : null;
  if (btn) { btn.disabled = true; btn.textContent = 'Un moment…'; }
  try { return await feina(); }
  finally {
    _enMarxa.delete(nom);
    if (btn) { btn.disabled = false; if (_txt !== null) btn.textContent = _txt; }
  }
}

let toastTimer;
function showToast(msg,type='info') {
  const icons={success:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg>`,error:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6"/></svg>`,info:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>`};
  const t=document.getElementById('toast');
  /* ⚠ El text del rètol s'escapa SEMPRE (auditoria 6/9/2026). Aquí hi arriba
     el nom d'un ítem que ha escrit la mestra i, sobretot, el text d'error que
     torna el servidor: n'hi havia prou de dir-li a una activitat
     `<img onerror=…>` perquè s'executés. Hi aboquen 42 punts de l'app, o
     sigui que el lloc on s'ha d'arreglar és aquest, no cadascun d'ells. */
  t.innerHTML=icons[type]+'<span>'+escapeHtml(msg)+'</span>';
  /* Un error s'ha d'interrompre la lectura; un «desat» pot esperar torn.
     Amb `role` fix, el lector no distingia l'un de l'altre. */
  t.setAttribute('role', type === 'error' ? 'alert' : 'status');
  t.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
  t.className='toast show'+(type==='success'?' success':type==='error'?' error':'');
  // Els errors solen tenir instruccions: es mostren més estona per poder-los llegir
  const durada = (type === 'error' && msg.length > 60) ? 8000 : 3500;
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove('show'), durada);
}

/* ============================================================
   INIT
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  _pendentsCarrega();     // el que va quedar sense desar l altre dia
  _casellesCarrega();     // les notes i les creus que no havien arribat al full
  document.addEventListener('focusin', _finestraRecordaFocus, true);
  _finestraVigila();      // Escape, focus a dins i focus que torna, a totes les finestres
  _teclatVigila();        // que a les graelles s hi pugui arribar amb el tabulador
  document.addEventListener('keydown', _finestraTeclat, true);
  document.addEventListener('keydown', _teclatPrem);
  _rolAplicaInterficie(); // subtítol del logo i apartats segons el rol de l'app
  // Les eines que només té qui les ha demanades (js/personal.js, que es
  // carrega l'últim de tots i per tant ja hi és quan s'arriba aquí).
  try { if (typeof RubAvalUI !== 'undefined') RubAvalUI.aplicaInterficie(); } catch (e) {}
  try { if (typeof Aules !== 'undefined') Aules.aplicaInterficie(); } catch (e) {}
  try { if (typeof Llibreta !== 'undefined') Llibreta.aplicaInterficie(); } catch (e) {}
  try { if (typeof Temporitzador !== 'undefined') Temporitzador.aplicaInterficie(); } catch (e) {}
  try { if (typeof Analisi !== 'undefined') Analisi.aplicaInterficie(); } catch (e) {}
  try { if (typeof PreparaEntrevistes !== 'undefined') PreparaEntrevistes.aplicaInterficie(); } catch (e) {}
  updateHomeCounters(); // inicialitza data sidebar
  // Mostra el nom del perfil al menú des del cache local (immediat)
  try {
    const pc = localStorage.getItem('vedruna_perfil');
    if (pc) { _perfil = JSON.parse(pc); if (typeof _perfilUpdateNav === 'function') _perfilUpdateNav(); }
  } catch(e) {}
  // Sempre, també amb el perfil BUIT (mestra nova): si no, l'apartat
  // "Assignatures" del menú es quedava mut, sense ni dir què s'hi ha de fer.
  try { if (typeof perfilRenderAllSelectors === 'function') perfilRenderAllSelectors(); } catch(e) {}
  document.getElementById('newStudentName').addEventListener('keydown',e=>{if(e.key==='Enter') addStudent();});
  document.getElementById('newItemName').addEventListener('keydown',   e=>{if(e.key==='Enter') addRegistreItem();});
  document.getElementById('obsText').addEventListener('keydown',       e=>{if(e.key==='Enter'&&e.ctrlKey) saveObservacio();});
  // Marca Inici com actiu per defecte
  document.querySelector('.nav-item')?.classList.add('active');
  _initHistoryNav(); // gestió del botó "enrere" del mòbil
  /* ⚠ SEMPRE, també sense connexió configurada. El loadAll() ja sap què fer
     quan encara no n'hi ha (ho diu i para), i és ell qui treu el rètol
     d'arrencada. Amb la condició aquí a fora, una app acabada d'instal·lar es
     quedava per sempre amb el rètol granat tapant-ho tot: la mestra no podia
     ni arribar a Configuració per connectar-la, i no hi havia cap sortida.
     Trobat al QA del 10/9/2026 obrint l'app com la veu una mestra el primer
     dia. Veure eines/comprova-arrencada.js. */
  /* ⚠ LA POSADA EN MARXA TAMBÉ S'HA DE FER QUAN L'ADREÇA VE DEL FITXER.

     Abans de la v279 l'adreça s'enganxava SEMPRE a mà, i la posada en marxa
     (crear les pestanyes de grup que faltin, protegir i ajustar) penjava
     d'aquell «Connectar». Ara, en una app acabada de crear, l'adreça ja ve de
     `js/config.local.js` i aquell botó no es clica mai: sense això, el full
     d'una mestra nova es quedaria sense pestanyes i ningú no se n'adonaria.

     No es repeteix: porta la seva pròpia marca a l'aparell i només crea el
     que no hi és. Si falla, calla i ja ho tornarà a provar. */
  /* ⚠ PRIMER SABER QUI ÉS, I DESPRÉS DEMANAR LES DADES.

     A les apps amb el login encès, `loginArrenca()` mira si aquest aparell ja
     hi va entrar. Gairebé sempre sí, i llavors no ensenya res i això triga un
     instant. El primer cop (o si la mestra ha sortit del seu compte de
     Google) ensenya el botó i, quan entra, ja crida `loadAll()` ell mateix.

     A les apps SENSE login encès torna de seguida i tot va com sempre: aquest
     camí no canvia res per a ningú més. I si no hi ha xarxa tampoc no tanca
     cap porta, perquè el que ja hi ha guardat s'ha de poder llegir. */
  const _arrenca = () => {
    if (config.scriptUrl) { _autoSetupInicial().catch(() => {}); }
    loadAll();
  };
  if (typeof loginArrenca === 'function' && typeof loginCal === 'function' && loginCal()) {
    loginArrenca().then(ok => { if (ok) _arrenca(); else _arrencadaFora(true); })
                  .catch(() => _arrenca());
  } else {
    _arrenca();
  }
});

/* ============================================================
   ROL DE L'APP (tutor / especialista)
   ------------------------------------------------------------
   El rol el fixa js/rol.js i no canvia mai dins d'una còpia de
   l'app. Aquí només s'hi adapta la interfície: el subtítol de sota
   el logo, els apartats que no hi són i el selector de grup que
   necessiten les especialistes (elles entren a molts grups i cada
   pantalla ha de saber de quin parlem).
   ============================================================ */

// Assignatura+grup amb què treballen ARA Observacions i Registres d'aula
// (especialistes). _entradaTreball és la clau de l'entrada del perfil
// ("musica__3ra") i _clauRegistre el nom llegible que va al full ("3r A · Música").
let _entradaTreball = null;
let _clauRegistre = null;

/* True si aquesta còpia de l'app és la de direcció.

   ⚠ Es pregunta amb `typeof` perquè `js/rol.js` no se sincronitza mai: a les
   apps que ja estan repartides aquell fitxer és el vell i `esDireccio` no hi
   és. Sense la comprovació, l'app d'una mestra petaria al primer clic. */
function _rolDireccio() {
  return (typeof esDireccio === 'function') && esDireccio();
}

function _rolAplicaInterficie() {
  const esp = (typeof esEspecialista === 'function') && esEspecialista();
  const titol = document.getElementById('sidebarBrandTitle');
  if (titol && typeof rolSubtitol === 'function') titol.textContent = rolSubtitol();
  /* Els rètols que no volen dir el mateix segons qui obri l'app ("Tutoria"
     a Tasques, per exemple): els posa `rol.js`, que és on viu el rol. */
  if (typeof rolPosaEtiquetes === 'function') { try { rolPosaEtiquetes(); } catch (e) {} }
  if (_rolDireccio()) {
    // Direcció ho veu tot, com un tutor. L'única diferència és que el grup
    // no és fix: el trien a Alumnes i els segueix per tota l'app. I hi tenen
    // un apartat més, el claustre de primària.
    const nd = document.getElementById('navDocents');
    if (nd) nd.style.display = '';
    _dirAplicaTextos();
    return;
  }
  if (!esp) return;
  ['navAlumnes', 'navSeients', 'homeAccioAlumnes'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
  // Recupera l'última assignatura amb què treballava
  try { _entradaTreball = localStorage.getItem('grup_treball') || null; } catch(e) {}
}

// Pinta el selector de grup d'Observacions o de Registres d'aula.
function _rolRenderGrupPicker(pagina) {
  /* ⚠ A DIRECCIÓ NO LI SORTIA EL SELECTOR (28/9/2026).

     Això només s'obria a les especialistes, i la direcció es quedava amb el
     grup que hagués triat a Alumnes: no podia fer un registre de Medi de 4t
     i un altre de Matemàtiques de 6è, que és exactament el que fa. En Pol,
     instal·lant-la a la directora: «a registres d'aula has de poder triar
     entre tots els teus grups».

     Qui no té tutoria treballa amb VARIS grups: el selector és per a tots
     dos rols. Si encara no ha dit a quins grups fa classe, es continua
     comportant com abans (el grup d'Alumnes, a direcció). */
  const _sense = (typeof senseTutoria === 'function') ? senseTutoria()
               : ((typeof esEspecialista === 'function' && esEspecialista()) ||
                  (typeof esDireccio === 'function' && esDireccio()));
  if (!_sense) return;
  /* A direcció, mentre no hagi dit a quins grups fa classe, el selector no
     s'ensenya: ja té el grup que tria a Alumnes i dos selectors alhora
     despistarien. En tenir-ne, mana el seu perfil.
     ⚠ Es mira a CADA pintada, no un sol cop: el perfil arriba del full una
     mica més tard que la pantalla (per això `perfilRenderAllSelectors` torna
     a cridar aquesta funció quan arriba). */
  const _entradesAra = (typeof _perfilEntradesAmbGrup === 'function') ? _perfilEntradesAmbGrup() : [];
  if (!_entradesAra.length && typeof esDireccio === 'function' && esDireccio()) {
    const _p = document.getElementById(pagina === 'observacions' ? 'obsGrupPicker' : 'regGrupPicker');
    if (_p) _p.style.display = 'none';
    return;
  }
  const esObs  = pagina === 'observacions';
  const picker = document.getElementById(esObs ? 'obsGrupPicker' : 'regGrupPicker');
  const sel    = document.getElementById(esObs ? 'obsGrupSel'    : 'regGrupSel');
  const hint   = document.getElementById(esObs ? 'obsGrupHint'   : 'regGrupHint');
  if (!picker || !sel) return;
  picker.style.display = '';
  const entrades = (typeof _perfilEntradesAmbGrup === 'function') ? _perfilEntradesAmbGrup() : [];
  if (!entrades.length) {
    sel.innerHTML = '<option value="">—</option>';
    if (hint) hint.innerHTML = 'Encara no has dit a quins grups fas classe. Ves a <strong>El meu perfil</strong>.';
    return;
  }
  if (!_entradaTreball || !entrades.some(e => e.key === _entradaTreball)) _entradaTreball = entrades[0].key;
  sel.innerHTML = entrades.map(e =>
    `<option value="${e.key}"${e.key === _entradaTreball ? ' selected' : ''}>${escapeHtml(e.label)}</option>`
  ).join('');
  if (hint) hint.textContent = '';
  _rolCarregaGrupTreball(_entradaTreball, pagina);
}

// La clau del registre d'aula d'una entrada. Cada assignatura a cada grup té
// el seu registre, perquè la llista d'alumnes pot ser diferent: si l'Anglès
// de 3r A és desdoblat, la mestra només hi té mig grup.
function _clauEntrada(e) {
  if (!e) return '';
  if (e.altres) {
    const g = (typeof _desdobGrupActual === 'function') ? _desdobGrupActual(e.curs, e.nom) : null;
    return (e.curs + (g ? ' ' + g : '') + ' · ' + e.nom).trim();
  }
  return (e.grup + ' · ' + e.nom).trim();
}

/* Carrega els alumnes de l'assignatura+grup triats, i les observacions
   compartides si som a Observacions.

   Els alumnes els porta el MATEIX camí que la pàgina de notes
   (_ensureGrupStudents / _loadDesdobStudents), i per això **el desdoblament
   s'hi aplica**: si la mestra només té mig grup d'Anglès a 3r A, aquí veu
   aquell mig grup, no la classe sencera. */
/* ⚠ DOS GRUPS TRIATS DE PRESSA ES BARREJAVEN (auditoria del 13/11/2026).

   Aquesta funció fa tres o quatre viatges al servidor, un darrere l'altre,
   i no mirava mai si mentrestant la mestra ja havia triat un altre grup.
   Reproduït amb el servidor lent a l'app d'una especialista: triar «Música ·
   3r A» i, abans que arribi, «Música · 2n A» → el desplegable deia 2n A, els
   nens eren els de 2n A, i les COLUMNES i el registre on s'escrivia eren els
   de 3r A. Una creu marcada allà anava al registre de l'altre grup.

   És el mateix remei que ja té `_dirCarregaGrup`: cada càrrega porta el seu
   número, i després de cada espera es mira si encara és l'última. */
let _rolCarregaId = 0;

async function _rolCarregaGrupTreball(clau, pagina) {
  if (!clau || !config.scriptUrl) return;
  const meu = ++_rolCarregaId;
  const encaraMana = () => meu === _rolCarregaId;
  const esObs  = pagina === 'observacions';
  const esAlum = pagina === 'alumnes';
  const hint  = document.getElementById(esAlum ? 'dirGrupEstat' : esObs ? 'obsGrupHint' : 'regGrupHint');
  const entrades = (typeof _perfilEntradesAmbGrup === 'function') ? _perfilEntradesAmbGrup() : [];
  const e = entrades.find(x => x.key === clau);
  if (!e) return;
  if (hint) hint.textContent = 'Carregant alumnes…';

  try {
    /* Si aquella assignatura va per desdoblament, els alumnes NO són la
       classe sencera sinó els del seu grup de desdoblament. Des que el
       desdoblament es tria a la mateixa targeta dels grups (28/9/2026),
       això també pot passar amb una entrada de `classes`, no només amb les
       d'un altre curs: sense aquesta comprovació li sortiria tota la classe
       i hi passaria llista a nens que no té. */
    const _curs = e.curs || String(e.grup || '').split(' ')[0];
    /* ⚠ Primer s'ha de SABER si en té. En arrencar l'app el cache de
       desdoblaments és buit, i preguntar-li sense haver-lo carregat contesta
       sempre que no: li sortia la classe sencera a una assignatura
       desdoblada (vist provant-ho, 28/9/2026). */
    if (!e.altres && typeof _desdobCarregaGrups === 'function') {
      try { await _desdobCarregaGrups(_curs, e.nom); } catch (err) {}
    }
    const _teDesdob = !e.altres && typeof _desdobOpcions === 'function' &&
                      _desdobOpcions(_curs, e.nom).desdob;
    // El Tallers de la tutoria és rotatori encara que no hi hagi grups fets.
    if (e.altres || e.rotatori || _teDesdob) {
      if (typeof _loadDesdobStudents === 'function') await _loadDesdobStudents(_curs, e.nom);
    } else if (typeof _ensureGrupStudents === 'function') {
      await _ensureGrupStudents(e.grup, e.key);
    }
  } catch(err) {
    if (!encaraMana()) return;
    if (hint) hint.textContent = 'No s\'han pogut carregar els alumnes: ' + err.message;
    return;
  }
  if (!encaraMana()) return;     // ja n'han triat un altre

  if (!students.length) {
    if (hint) hint.textContent = 'Aquest grup encara no té alumnes al full compartit.';
    return;
  }
  // Deixa constància de quin grup són, perquè les observacions vagin a la
  // pestanya que toca del full compartit.
  const grupReal = e.altres ? ((typeof _desdobGrupActual === 'function') ? _desdobGrupActual(e.curs, e.nom) : null) : e.grup;
  students.forEach(st => {
    if (personal[st.id] && !personal[st.id].grupOrigen && grupReal) personal[st.id].grupOrigen = grupReal;
  });
  _clauRegistre = _clauEntrada(e);
  if (hint) hint.textContent = students.length + ' alumnes';

  /* ============================================================
     ALUMNES, amb un grup PARTIT
     ------------------------------------------------------------
     A la pàgina d'Alumnes, la direcció tria entre els 18 grups de
     primària. Hi falten, justament, els grups partits: la directora que fa
     mig grup de Català de 5è no el trobava enlloc (en Pol, 29/10/2026).

     No es passa per `_dirCarregaGrup`: aquell demana la classe sencera pel
     seu nom i un grup partit no en té, de nom al full de classes. Es passa
     per aquí, que és el camí que ja fan servir Registres i Observacions i
     que sap carregar mig grup.

     ⚠ I no es toca `_direccioGrup`: el grup de treball dels 18 segueix sent
     el que fos. Si es canviés, els caches i els avisos de mitja app
     passarien a dir-se com un grup que no és cap classe. */
  if (esAlum) {
    const fallats = await _carregaObsDelsAlumnes(grupReal);
    if (!encaraMana()) return;
    if (fallats.length) {
      showToast('No s’han pogut llegir les observacions de ' + fallats.join(', ') +
                '. El que veus no vol dir que estigui buit: torna-ho a provar.', 'error');
    }
    if (hint) {
      hint.textContent = (e.label || e.nom) + ' · ' + students.length +
                         ' alumne' + (students.length !== 1 ? 's' : '');
    }
    if (typeof renderAlumnesList === 'function') renderAlumnesList();
    return;
  }

  if (esObs) {
    /* Observacions compartides (les veu tot el claustre). Es demanen pels
       grups DELS NENS, no pel grup de la pantalla: en un grup partit els
       nens surten de dues o tres classes i les seves observacions són als
       farcells d'aquelles. Veure `_carregaObsDelsAlumnes`. */
    let _obsFallats = [];
    try {
      _obsFallats = await _carregaObsDelsAlumnes(grupReal);
    } catch (err) {
      _obsFallats = ['?'];
    }
    if (!encaraMana()) return;
    /* Una lectura fallada i un grup sense observacions es veuen igual a la
       pantalla: si no es digués, la mestra es pensaria que no n'hi ha cap
       quan potser n'hi ha un curs sencer escrites per tot el claustre. */
    if (_obsFallats.length) {
      showToast('No s’han pogut llegir les observacions' +
                (_obsFallats[0] !== '?' ? ' de ' + _obsFallats.join(', ') : '') +
                '. El que veus no vol dir que estigui buit: torna-ho a provar.', 'error');
    }
    if (typeof _perfilRenderObsSelector === 'function') _perfilRenderObsSelector();
    // Deixa triada l'assignatura del selector: és de la que acaba de triar
    const selMat = document.getElementById('obsMateria');
    if (selMat && selMat.querySelector('option[value="' + e.key + '"]')) selMat.value = e.key;
    renderObsGrid();
  } else {
    // Registres d'aula: cada assignatura de cada grup té la seva pestanya
    try {
      const _rrBrut = await appsScriptGet({ action: 'getRegistre', grup: _clauRegistre });
      if (!encaraMana()) return;
      /* ⚠ `appsScriptGet` NO llança mai: quan el servidor falla torna
         `{ ok:false }` (js/app.js, «return { ok:false, … _networkError }»).
         Sense aquesta línia, el catch de sota —que és l'avís que es va
         escriure el 6/9/2026— no s'executava MAI, i la pantalla deia «Cap
         ítem de seguiment» amb el full ple de columnes. Reproduït al
         navegador el 27/9/2026 amb el servidor tornant error 500: la mestra
         es posaria a crear columnes que ja hi són, al full de tota l'escola. */
      if (!_rrBrut || _rrBrut.ok === false) {
        throw new Error((_rrBrut && _rrBrut.error) || 'el servidor no ha contestat');
      }
      const rr = _registreRemap(_rrBrut);
      registreItems = (rr.ok && rr.items) ? rr.items : [];
      registreData  = (rr.ok && rr.data)  ? rr.data  : {};
    } catch(err) {
      /* ⚠ UNA LECTURA QUE FALLA NO POT FER VEURE QUE NO HI HA RES.

         Trobat a l'auditoria del 6/9/2026: si no s'arribava al full, aqui es
         buidava la taula i es pintava com si aquell grup no tingues cap
         registre. La mestra el donava per buit i es posava a crear columnes
         que ja existien. Ara es diu que no s'ha pogut llegir. */
      registreItems = []; registreData = {};
      const _h = document.getElementById('regGrupHint');
      if (_h) _h.textContent = 'No s’han pogut llegir els registres: ' +
        (typeof errorHuma === 'function' ? errorHuma(err) : (err && err.message) || '') +
        ' El que veus no vol dir que estigui buit.';
      showToast('No s’han pogut llegir els registres d’aquest grup. Torna-ho a provar.', 'error');
    }
    renderRegistre();
  }
}

function canviaGrupObservacions(clau) {
  _entradaTreball = clau;
  try { localStorage.setItem('grup_treball', clau); } catch(e) {}
  _rolCarregaGrupTreball(clau, 'observacions');
}

function canviaGrupRegistre(clau) {
  _entradaTreball = clau;
  try { localStorage.setItem('grup_treball', clau); } catch(e) {}
  _rolCarregaGrupTreball(clau, 'registres');
}

/* Què s'envia al backend als registres d'aula.
   · Tutors: res. Es manté la pestanya "Registres d'aula" de sempre.
   · Especialistes: l'assignatura i el grup ("3r A · Anglès").
   · Direcció: el grup triat ("4t B"). Cada grup té la seva pestanya, o les
     creus d'un grup acabarien a les files d'un altre. */
function _registreGrup() {
  if (typeof esEspecialista === 'function' && esEspecialista()) return _clauRegistre || '';
  if (_rolDireccio()) {
    if (_dirAmbSelector()) return _clauRegistre || '';
    return (typeof _direccioGrup !== 'undefined' && _direccioGrup) ? _direccioGrup : '';
  }
  return '';
}

/* ⚠ «TRIA UN GRUP» AMB EL GRUP JA TRIAT (la Imma, 7/10/2026).

   Des del 28/9, la direcció que ha dit al perfil a quins grups fa classe
   tria el grup de Registres i d'Observacions amb el selector de dalt de la
   mateixa pàgina, com una especialista. Però aquestes pàgines encara
   miraven el grup de la pàgina ALUMNES: si allà no n'havia triat cap, en
   crear un ítem li deia que primer triés el grup —que ja tenia triat a
   dalt—, i si n'hi havia un, l'ítem anava al registre d'aquell, no al del
   selector.

   Ara: amb grups al perfil, mana el selector; sense, el grup d'Alumnes,
   com abans. */
function _dirAmbSelector() {
  return _rolDireccio() && typeof _perfilEntradesAmbGrup === 'function' &&
         _perfilEntradesAmbGrup().length > 0;
}

// True si som a direcció i encara no hi ha cap grup on treballar.
function _dirSenseGrup() {
  if (!_rolDireccio()) return false;
  return _dirAmbSelector() ? !_clauRegistre : !_dirGrup();
}

// On s'ha de triar el grup, per dir-ho a l'avís.
function _dirOnTriarGrup() {
  return _dirAmbSelector() ? 'al selector de dalt' : 'a <strong>Alumnes</strong>';
}

/* ============================================================
   DIRECCIÓ — el grup de treball
   ------------------------------------------------------------
   Direcció té els mateixos permisos que un tutor, però no ho és de
   cap grup: a Alumnes hi trien de quin dels 18 grups de primària
   volen veure (i modificar) les fitxes. El grup que trien els
   segueix per tota l'app: observacions, registres d'aula i
   distribució de l'aula.

   Per què serveix: si el tutor d'un grup no fa servir l'app, aquell
   grup es queda sense correus, PI, AM ni observacions. Des d'aquí
   els hi poden posar ells, i veure què hi va escrivint la resta.
   ============================================================ */

let _dirCursObert = null;   // curs desplegat al selector (pot no ser el carregat)
let _dirCarregaId  = 0;     // per no deixar que una resposta lenta pinti un grup vell

// Textos que donen per fet que tens tutoria i a direcció no encaixen.
function _dirAplicaTextos() {
  const d = document.getElementById('alumnesHeroDesc');
  if (d) d.textContent = 'Tria un grup i tindràs la fitxa de cada alumne: dades de la família, PI, AM i observacions. Les pots modificar, com ho faria el seu tutor.';
  _dirRenderGrupPicker();
}

// El grup triat, o null si encara no n'hi ha cap.
function _dirGrup() {
  return (typeof _direccioGrup !== 'undefined' && _direccioGrup) ? _direccioGrup : null;
}

/* Un avís d'una línia que diu de quin grup és el que hi ha a la pantalla.
   Als tutors no hi surt: només en tenen un i ja ho saben. A direcció n'hi ha
   18, i sense dir-ho no hi ha manera de saber a qui estàs posant les creus. */
function _dirAvisGrup(idElement, amb, sense) {
  const el = document.getElementById(idElement);
  if (!el) return;
  if (!_rolDireccio()) { el.style.display = 'none'; return; }
  const g = _dirGrup();
  el.style.display = '';
  el.className = 'dir-avis-grup' + (g ? '' : ' is-buit');
  el.textContent = g ? amb.replace('{grup}', g) : sense;
}

/* A Registres i Observacions, amb el selector de dalt ja es veu de quin grup
   és: l'avís sobra, i parlaria del grup d'Alumnes, que allà no mana. (Al
   plànol de l'aula sí: aquell sempre és el grup d'Alumnes.) */
function _dirAmagaAvisSiSelector(id) {
  if (!_dirAmbSelector()) return false;
  const el = document.getElementById(id);
  if (el) el.style.display = 'none';
  return true;
}

function _dirAvisRegistres() {
  if (_dirAmagaAvisSiSelector('regGrupAvis')) return;
  _dirAvisGrup('regGrupAvis',
    'Aquest és el registre de {grup}. Cada grup té el seu.',
    'Primer tria un grup a Alumnes: el registre i els alumnes són els d\'aquell grup.');
}
function _dirAvisObservacions() {
  if (_dirAmagaAvisSiSelector('obsGrupAvis')) return;
  _dirAvisGrup('obsGrupAvis',
    'Observacions de {grup}. Les veu tot el claustre.',
    'Primer tria un grup a Alumnes: hi veuràs els seus alumnes i les seves observacions.');
}

function _dirEstat(text, tipus) {
  const el = document.getElementById('dirGrupEstat');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'dir-grup-estat' + (tipus ? ' is-' + tipus : '');
}

// Pinta el selector: una fila de cursos i, del curs obert, les tres línies.
function _dirRenderGrupPicker() {
  if (!_rolDireccio()) return;
  const box = document.getElementById('dirGrupPicker');
  const files = document.getElementById('dirGrupFiles');
  if (!box || !files) return;
  box.style.display = '';

  const grup = _dirGrup();
  if (!_dirCursObert) _dirCursObert = grup ? grup.split(' ')[0] : null;

  const cursos = (typeof PERFIL_CURSOS !== 'undefined') ? PERFIL_CURSOS : ['1r','2n','3r','4t','5è','6è'];
  const linies = (typeof PERFIL_LINIES !== 'undefined') ? PERFIL_LINIES : ['A','B','C'];

  const cursosHtml = cursos.map(c =>
    `<button type="button" class="dir-grup-btn${_dirCursObert === c ? ' active' : ''}" aria-pressed="${_dirCursObert === c}" onclick="dirObreCurs('${_idJs(c)}')">${escapeHtml(c)}</button>`
  ).join('');

  let liniesHtml = '';
  if (_dirCursObert) {
    liniesHtml = `<div class="dir-grup-linies" role="group" aria-labelledby="dirGrupLinLabel">
      <span class="dir-grup-lin-label" id="dirGrupLinLabel">Línia:</span>
      ${linies.map(l => {
        const g = _dirCursObert + ' ' + l;
        return `<button type="button" class="dir-linia-btn${grup === g ? ' active' : ''}" aria-pressed="${grup === g}" onclick="dirTriaGrup('${_idJs(g)}')">${escapeHtml(g)}</button>`;
      }).join('')}
    </div>`;
  }
  /* I els seus grups PARTITS, que no són cap de les 18 caselles de dalt:
     un desdoblament no és una línia de classe i abans no hi havia manera
     d'arribar-hi des d'aquí. */
  let partitsHtml = '';
  const _partits = (typeof _perfilEntradesAmbGrup === 'function' ? _perfilEntradesAmbGrup() : [])
    .filter(x => x.altres || (typeof _desdobOpcions === 'function' &&
                              _desdobOpcions(x.curs || String(x.grup || '').split(' ')[0], x.nom).desdob));
  if (_partits.length) {
    partitsHtml = `<div class="dir-grup-linies" role="group" aria-labelledby="dirGrupPartitsLabel">
      <span class="dir-grup-lin-label" id="dirGrupPartitsLabel">Els teus grups partits:</span>
      ${_partits.map(x => `<button type="button" class="dir-linia-btn${_dirEntradaOberta === x.key ? ' active' : ''}" aria-pressed="${_dirEntradaOberta === x.key}" onclick="dirTriaPartit('${_idJs(x.key)}')">${escapeHtml(x.label || x.nom)}</button>`).join('')}
    </div>`;
  }

  files.innerHTML = `<div class="dir-grup-cursos" role="group" aria-label="Curs">${cursosHtml}</div>${liniesHtml}${partitsHtml}`;
  const estat = document.getElementById('dirGrupEstat');
  if (!grup) _dirEstat('Tria un curs i una línia per començar.');
  else if (estat && !estat.textContent.trim()) {
    _dirEstat(students.length
      ? (grup + ' · ' + students.length + ' alumne' + (students.length !== 1 ? 's' : ''))
      : (grup + ' · carregant…'));
  }
}

function dirObreCurs(curs) {
  _dirCursObert = curs;
  _dirRenderGrupPicker();
}

function dirTriaGrup(grup) {
  if (!grup) return;
  _dirEntradaOberta = null;
  _dirCarregaGrup(grup);
}

/* Quin grup partit té obert a Alumnes, si n'hi té cap. És a part de
   `_direccioGrup` a posta: aquell és un dels 18 i el fan servir mitja app. */
let _dirEntradaOberta = null;

async function dirTriaPartit(clau) {
  if (!clau) return;
  _dirEntradaOberta = clau;
  _dirRenderGrupPicker();
  await _rolCarregaGrupTreball(clau, 'alumnes');
}

/* Carrega TOT el que depèn del grup: alumnes, observacions compartides,
   registre d'aula i distribució de l'aula. Es fa en un sol lloc perquè no hi
   pugui haver mai mitja pantalla parlant d'un grup i mitja d'un altre. */
/* ⚠ EL GRUP NOMÉS ÉS «EL GRUP» QUAN LA LLISTA HA ARRIBAT DE DEBÒ.

   Trobat a l'auditoria del 6/9/2026: aquí es desava el grup nou ABANS de
   demanar-ne els alumnes. Si la petició fallava, l'app deia per tot arreu
   que era a 1r C —l'avís de Registres, el títol, el selector— i les files
   que ensenyava seguien sent les de 6è A. Crear un ítem allà generava el
   full «Registres 1r C» amb els nens de 6è A a dins.

   Ara el grup no passa a ser l'oficial fins que la llista hi és. Si falla,
   es queda on era i es diu què ha passat. */
async function _dirCarregaGrup(grup) {
  if (!grup || !_rolDireccio()) return;
  const meu = ++_dirCarregaId;
  const _grupAbans = _direccioGrup;

  _dirCursObert = grup.split(' ')[0];
  _dirRenderGrupPicker();

  if (!config.scriptUrl) {
    _dirEstat('Encara no estàs connectat: ves a Configuració i enganxa la URL.', 'error');
    return;
  }
  _dirEstat('Carregant ' + grup + '…');

  /* Les TRES peticions alhora, no una darrere l'altra.
     Abans s'encadenaven —alumnes, després observacions, després registre— i
     com que cada crida al servidor de Google són uns segons, canviar de grup
     eren tres esperes seguides. No depenen l'una de l'altra per demanar-se
     (només per aplicar-se), o sigui que van juntes i s'espera la més lenta.
     Amb el vel a sobre, perquè aquesta és una espera que la mestra mira. */
  const [rAlum, rObs, rReg] = await esperaVisual(Promise.all([
    appsScriptGet({ action: 'getGrupAlumnes', grup: grup }),
    appsScriptGet({ action: 'getGrupObs',     grup: grup }),
    appsScriptGet({ action: 'getRegistre',    grup: grup })
  ]), 'Carregant els alumnes de ' + grup + '…');

  // 1) Alumnes del full "Grups" compartit
  let alumnes = [];
  try {
    const r = rAlum;
    if (r && r.ok) alumnes = r.alumnes || [];
    else throw new Error((r && r.error) || 'resposta buida');
  } catch (e) {
    if (meu !== _dirCarregaId) return;
    /* El grup no ha arribat: ens quedem al que hi havia, i es diu. Si es
       canviés igualment, la pantalla diria «1r C» amb els nens de 6è A. */
    _dirRenderGrupPicker();
    _dirEstat('No s\'han pogut carregar els alumnes de ' + grup + ': ' + errorHuma(e) +
              '. Segueixes a ' + (_grupAbans || 'cap grup') + '. Torna a clicar el grup; si continua, mira la connexió a Configuració.', 'error');
    return;
  }
  if (meu !== _dirCarregaId) return;   // ja n'han triat un altre

  /* Buida SEMPRE el grup anterior, també quan el nou no té ningú al full.
     Si no, canviaves de grup, el nou sortia buit i a la pantalla hi quedaven
     els alumnes de l'altre: hi hauries pogut escriure dades a qui no toca. */
  _tutoriaAlumnes = [];
  students = []; personal = {}; observacions = {};
  _obsAmo = {};
  _obsCarregatDe = '';     // el que hi hagués d'un altre camí ja no val
  /* Ha arribat: ARA sí que aquest és el grup on som. */
  _direccioGrup = grup;
  _tutoriaGrup = grup;
  try { localStorage.setItem('direccio_grup', grup); } catch(e) {}
  _dirRenderGrupPicker();

  if (alumnes.length) {
    if (typeof _aplicaTutoriaAlumnes === 'function') _aplicaTutoriaAlumnes(alumnes, true, true);
    try { localStorage.setItem('tutoriacache_' + grup, JSON.stringify({ alumnes: alumnes, ts: Date.now(), v: (window.versioApp && window.versioApp.actual) || '' })); } catch(e) {}
  } else {
    _grupStudentsCarregat = grup + '|';
    if (typeof _llistaDAssignatura !== 'undefined') _llistaDAssignatura = null;
  }

  // 2) Observacions compartides del grup (les que hi va escrivint tothom)
  try {
    const ro = rObs;                       // ja demanada a dalt, alhora
    if (meu !== _dirCarregaId) return;
    /* Les observacions s'acaben de buidar tres línies més amunt, o sigui que
       una lectura fallada aquí ensenyaria tot el grup «Sense observacions».
       A direcció això és pitjor que enlloc: mira grups que no són seus i no
       té manera de saber si aquell grup no en té o si no s'han pogut llegir. */
    if (!ro || ro.ok === false) {
      throw new Error((ro && ro.error) || 'el servidor no ha contestat');
    }
    if (ro && ro.ok && ro.obs) {
      const rowIdToId = {};
      students.forEach(st => {
        const rid = personal[st.id] && personal[st.id].rowId;
        if (rid !== undefined) { rowIdToId[String(rid)] = st.id; _obsAmo[st.id] = String(rid); }
      });
      Object.keys(ro.obs).forEach(rowId => {
        const id = rowIdToId[String(rowId)];
        if (id !== undefined) observacions[id] = ro.obs[rowId];
      });
    }
  } catch(e) {
    showToast('No s’han pogut llegir les observacions de ' + grup +
              '. El que veus no vol dir que estigui buit.', 'error');
  }

  // 3) Registre d'aula d'aquest grup (pestanya pròpia, "Registres 4t B")
  try {
    if (!rReg || rReg.ok === false) {
      throw new Error((rReg && rReg.error) || 'el servidor no ha contestat');
    }
    const rr = _registreRemap(rReg);       // ja demanada a dalt, alhora
    if (meu !== _dirCarregaId) return;
    registreItems = (rr && rr.ok && rr.items) ? rr.items : [];
    registreData  = (rr && rr.ok && rr.data)  ? rr.data  : {};
  } catch(e) {
    registreItems = []; registreData = {};
    showToast('No s’han pogut llegir els registres de ' + grup +
              '. El que veus no vol dir que estigui buit: no hi creïs columnes.', 'error');
  }

  if (meu !== _dirCarregaId) return;
  _clauRegistre = grup;
  if (typeof _seientsCanviaGrup === 'function') _seientsCanviaGrup(grup);
  _dirAvisRegistres(); _dirAvisObservacions();
  if (typeof _saveMainToCache === 'function') _saveMainToCache();
  if (typeof _paintAllViews === 'function') _paintAllViews();
  _dirEstat(alumnes.length
    ? (grup + ' · ' + alumnes.length + ' alumne' + (alumnes.length !== 1 ? 's' : ''))
    : (grup + ' encara no té cap alumne al full compartit.'), alumnes.length ? 'ok' : 'avis');
}

/* ============================================================
   PLANNING SETMANAL
   Estructura de dades per cel·la (localStorage):
   key: plan_{any}_{setmana}_{dia}_{franja}
   val: JSON { tipus, assig, sub, alerta, link, event, eventSub }
   Notes setmana:
   key: plan_notes_{any}_{setmana}
   val: text multilínia
   ============================================================ */

// Franges horàries (de la plantilla)
const PLAN_FRANGES = [
  { id: 'f1', hora: '08:50 – 09:45' },
  { id: 'f2', hora: '09:45 – 10:40' },
  { id: 'f3', hora: '10:40 – 11:10' },
  { id: 'f4', hora: '11:10 – 12:00' },
  { id: 'f5', hora: '12:00 – 12:50' },
  { id: 'f6', hora: '12:50 – 14:50' },
  { id: 'f7', hora: '14:50 – 15:50' },
  { id: 'f8', hora: '15:50 – 16:50' },
];
const PLAN_DIES = [
  { id: 'dl', nom: 'Dilluns' },
  { id: 'dm', nom: 'Dimarts' },
  { id: 'dc', nom: 'Dimecres' },
  { id: 'dj', nom: 'Dijous' },
  { id: 'dv', nom: 'Divendres' },
];

let _planWeekOffset = 0;
let _planEditKey    = null; // clau de la cel·la que s'està editant
let _planDuradaN    = 2;    // franges personalitzades

/* --- Claus i dades --- */
function getPlanWeekId(offset) {
  const d = new Date();
  d.setDate(d.getDate() + (offset || 0) * 7);
  const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  tmp.setUTCDate(tmp.getUTCDate() + 4 - (tmp.getUTCDay() || 7));
  const ys = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const wn = Math.ceil((((tmp - ys) / 86400000) + 1) / 7);
  return tmp.getUTCFullYear() + '_S' + String(wn).padStart(2, '0');
}

function getPlanWeekLabel(offset) {
  const d = new Date();
  d.setDate(d.getDate() + (offset || 0) * 7);
  const day = d.getDay() || 7;
  const dl = new Date(d); dl.setDate(d.getDate() - day + 1);
  const dv = new Date(dl); dv.setDate(dl.getDate() + 4);
  const fmt = dt => dt.toLocaleDateString('ca-ES', { day: 'numeric', month: 'long' });
  return fmt(dl) + ' – ' + fmt(dv);
}

/* ⚠ ES LECTIU, AQUEST DIA?

   Fins ara aixo nomes existia dins de la funcio que pinta el planning. Ara
   tambe ho necessita l horari, per no omplir les setmanes de Nadal i de
   Setmana Santa amb assignatures que ningu no fara (auditoria 6/9/2026). */
const PLAN_NO_LECTIU = ['festiu', 'vacances', 'local', 'lliure'];
function esDiaNoLectiu(ds) {
  if (!ds) return false;
  const evs = (typeof allEventsForDate === 'function') ? allEventsForDate(ds) : [];
  return evs.some(e => PLAN_NO_LECTIU.indexOf(e.catId) !== -1 &&
                       !/tarda no lectiva|inici de classes/i.test(e.titol || ''));
}

function getPlanMondayDate(offset) {
  const d = new Date();
  d.setDate(d.getDate() + (offset || 0) * 7);
  const day = d.getDay() || 7;
  d.setDate(d.getDate() - day + 1);
  return d;
}

function planCellKey(diaId, franjaId) {
  return 'plan_' + getPlanWeekId(_planWeekOffset) + '_' + diaId + '_' + franjaId;
}
function planCellLoad(diaId, franjaId) {
  const v = localStorage.getItem(planCellKey(diaId, franjaId));
  return v ? JSON.parse(v) : null;
}
function planWeekNotesKey() { return 'plan_notes_' + getPlanWeekId(_planWeekOffset); }

/* --- Events del calendari dins del planning --- */
// Parseja l'hora d'inici d'una franja ('08:50 – 09:45' → minuts des de mitjanit)
function _franjaInici(franja) {
  const m = (franja.hora || '').match(/(\d{1,2}):(\d{2})/);
  return m ? parseInt(m[1]) * 60 + parseInt(m[2]) : null;
}
function _franjaFi(franja) {
  const m = [...(franja.hora || '').matchAll(/(\d{1,2}):(\d{2})/g)];
  const last = m[m.length - 1];
  return last ? parseInt(last[1]) * 60 + parseInt(last[2]) : null;
}
// Retorna els events del calendari que cauen en un dia+franja determinats
// Cache d'events del planning per a UN render (s'invalida a l'inici de renderPlanning).
// Evita reparsejar l'array anual d'events a cada cel·la (40×) i per dia (5×).
let _planEvsMemo = null;
function _planLoadEvs(y) {
  if (!_planEvsMemo) _planEvsMemo = {};
  if (_planEvsMemo[y] === undefined) {
    try { _planEvsMemo[y] = JSON.parse(localStorage.getItem('cal2_events_' + y) || '[]'); }
    catch(e) { _planEvsMemo[y] = []; }
  }
  return _planEvsMemo[y];
}
function _planLoadGcal() {
  if (!_planEvsMemo) _planEvsMemo = {};
  if (_planEvsMemo._gcal === undefined) {
    let g = [];
    try { _hydrateGCalCache(); Object.values(_cal2GCalCache || {}).forEach(arr => { g = g.concat(arr || []); }); } catch(e) {}
    _planEvsMemo._gcal = g;
  }
  return _planEvsMemo._gcal;
}

function planCalEvents(diaId, franja) {
  const diaIdx = PLAN_DIES.findIndex(d => d.id === diaId);
  if (diaIdx < 0) return [];
  const dataDia = new Date(getPlanMondayDate(_planWeekOffset));
  dataDia.setDate(dataDia.getDate() + diaIdx);
  const y  = dataDia.getFullYear();
  const ds = `${y}-${String(dataDia.getMonth()+1).padStart(2,'0')}-${String(dataDia.getDate()).padStart(2,'0')}`;

  const ini = _franjaInici(franja), fi = _franjaFi(franja);
  const esPrimera = franja.id === PLAN_FRANGES[0].id;
  const esUltima  = franja.id === PLAN_FRANGES[PLAN_FRANGES.length - 1].id;
  const horariIni = _franjaInici(PLAN_FRANGES[0]);
  const horariFi  = _franjaFi(PLAN_FRANGES[PLAN_FRANGES.length - 1]);

  /* ⚠ LES COLONIES NOMES SORTIEN EL PRIMER DIA AL PLANNING.

     Trobat a la segona auditoria (8/9/2026). Aqui es comparava «ev.data !==
     ds» a pel. Una sortida de tres dies es veia be al calendari i a la
     franja de setmana de la portada, pero al planning nomes hi era el
     dilluns: dimarts i dimecres deien que era una setmana normal. El propi
     codi ja avisava mes avall que aixo s ha de preguntar SEMPRE amb
     `_evTocaDia()`; l arranjament de la data final no havia arribat aqui.

     I l any anterior tambe: unes colonies del 30 de desembre es desen a
     l any que COMENCEN, o sigui que al planning del 4 de gener no hi
     sortien. `allEventsForDate` ja ho feia; el planning, no. */
  const locals = _planLoadEvs(y).concat(_planLoadEvs(y - 1));
  const gcal = _planLoadGcal();
  const evs = gcal.length ? locals.concat(gcal) : locals;

  return evs.filter(ev => {
    if (!_evTocaDia(ev, ds)) return false;
    // Sense hora → es mostra a la primera franja del dia
    if (!ev.hora) return esPrimera;
    /* L'hora és text lliure, i la gent l'escriu com la diu: «15h», «9.30»,
       «a les 15», «9,30h». Només s'entenia «15:00», i tota la resta anava a
       parar a la PRIMERA hora del matí (14/11/2026). */
    const m = String(ev.hora).match(/(\d{1,2})(?:\s*[:.,hH]\s*(\d{2}))?/);
    if (!m || parseInt(m[1]) > 23) return esPrimera;
    const min = parseInt(m[1]) * 60 + (m[2] ? parseInt(m[2]) : 0);
    // Dins d'aquesta franja
    if (ini !== null && fi !== null && min >= ini && min < fi) return true;
    // Fora de l'horari escolar → a la primera (si és abans) o última franja (si és després)
    if (min < horariIni && esPrimera) return true;
    if (min >= horariFi && esUltima) return true;
    return false;
  });
}

/* ============================================================
   ELS TROSSOS D'UN MATEIX EVENT EXTRA
   ------------------------------------------------------------
   En Pol, 17/10/2026, amb unes colònies de dos dies a la pantalla: «fes
   que les caselles quedin unides amb l'escrit un sol cop, i no repetit a
   cada una. fa mal d'ulls». Tenia tota la raó: vuit caselles dient
   «SORTIDA / Colònies» una sota l'altra no diuen vuit coses, en diuen una.

   Això troba els trams seguits que són EL MATEIX event extra (sortida,
   especial o festa amb el mateix rètol) i diu quantes files ha d'ocupar
   cada tram. La unió es fa amb un `rowspan`, com ja es feia amb els dies
   de festa i amb les tardes no lectives.

   Torna { f1: 3, f2: 0, f3: 0, … }: un número més gran que 1 vol dir
   «aquí comença un tram de tantes files», i un 0 vol dir «aquesta ja la
   tapa la de dalt». El que no hi surt es pinta com sempre. */
function _planEsExtra(d) {
  return !!d && (d.tipus === 'sortida' || d.tipus === 'especial' || d.tipus === 'festa');
}
function _planMateixExtra(a, b) {
  return _planEsExtra(b) && b.tipus === a.tipus &&
         (b.event || '') === (a.event || '') &&
         (b.eventSub || '') === (a.eventSub || '');
}
function _planTrossos(diaId, cal) {
  const out = {};
  /* ⚠ Els dies de festa i les tardes no lectives JA es pinten amb el seu
     propi `rowspan` més avall. Si d'aquí en sortís un altre que els
     trepitgés, la fila quedaria amb una casella de més i la taula es
     desmuntaria. Per això el dia de festa no es mira, i a la tarda no
     lectiva els trams s'aturen abans de les hores de tarda. */
  if (cal && cal.festa) return out;
  const franges = (cal && cal.tarda)
    ? PLAN_FRANGES.filter(f => f.id !== 'f7' && f.id !== 'f8')
    : PLAN_FRANGES;
  let i = 0;
  while (i < franges.length) {
    const d = planCellLoad(diaId, franges[i].id);
    if (!_planEsExtra(d)) { i++; continue; }
    let j = i + 1;
    while (j < franges.length && _planMateixExtra(d, planCellLoad(diaId, franges[j].id))) j++;
    if (j - i > 1) {
      out[franges[i].id] = j - i;
      for (let k = i + 1; k < j; k++) out[franges[k].id] = 0;
    }
    i = j;
  }
  return out;
}

/* --- Render --- */
// Classifica un dia del planning segons el calendari escolar:
//  { festa } → dia sencer no lectiu (festiu/vacances/local/lliure)
//  { tarda } → dia amb la tarda no lectiva (p. ex. Mercat del Ram, últim dia)
function _planDiaCal(diaId) {
  const diaIdx = PLAN_DIES.findIndex(d => d.id === diaId);
  if (diaIdx < 0) return { festa: null, tarda: null };
  const dataDia = new Date(getPlanMondayDate(_planWeekOffset));
  dataDia.setDate(dataDia.getDate() + diaIdx);
  const y = dataDia.getFullYear();
  const ds = `${y}-${String(dataDia.getMonth()+1).padStart(2,'0')}-${String(dataDia.getDate()).padStart(2,'0')}`;
  const evs = (typeof _planLoadEvs === "function") ? _planLoadEvs(y).concat(_planLoadEvs(y - 1)) : [];
  // Tots els dies d'escola són catId 'festiu' (gris); acceptem també les catIds
  // antigues per compatibilitat. Distingim pel títol: "tarda no lectiva" → només
  // tarda; "inici de classes" → dia normal (no buida res).
  const NO_LECTIU = ['festiu', 'vacances', 'local', 'lliure'];
  const esNoLectiu = e => NO_LECTIU.indexOf(e.catId) !== -1 && !/tarda no lectiva|inici de classes/i.test(e.titol || '');
  const festa = evs.find(e => _evTocaDia(e, ds) && esNoLectiu(e)) || null;
  const tarda = festa ? null : (evs.find(e => e.data === ds && /tarda no lectiva/i.test(e.titol || '')) || null);
  return { festa, tarda };
}

/* El subtext del planning pot tenir més d'una línia (29/9/2026). A la
   portada, però, el resum del dia ha de ser d'una sola: s'ajunten amb un
   punt volat en comptes d'estirar la fila. */
function _planSubUnaLinia(txt) {
  return String(txt || '').split(/\n+/).map(x => x.trim()).filter(Boolean).join(' · ');
}

function renderPlanning() {
  const titleEl = document.getElementById('planWeekTitle');
  if (!titleEl) return; // element no present (pàgina no carregada)
  titleEl.textContent = getPlanWeekLabel(_planWeekOffset);
  _planEvsMemo = null; // invalida el cache d'events: es reparsejarà 1 cop en aquest render

  // Notes setmana
  const notes = localStorage.getItem(planWeekNotesKey()) || '';
  const notesEl = document.getElementById('planWeekNotes');
  if (notes.trim()) {
    notesEl.style.display = 'block';
    const noteLines = notes.trim().split('\n').map(n => n.trim()).filter(n => n);
    notesEl.innerHTML = noteLines.map((n, i) =>
      `<span class="plan-week-note-tag">⚠ ${escapeHtml(n)}<button class="plan-note-del" onclick="deleteWeekNote(${i})" title="Esborrar">×</button></span>`
    ).join('');
  } else {
    notesEl.style.display = 'none';
    notesEl.innerHTML = '';
  }

  // Dates de cada dia
  const dl = getPlanMondayDate(_planWeekOffset);
  const today = new Date();
  const toStr = d => d.toLocaleDateString('ca-ES', { day: 'numeric', month: 'short' });

  const festes = {}, tardes = {}, trossos = {}; // diaId → event (o null) / trams units
  let html = '<thead><tr><th class="plan-th-hora"></th>';
  PLAN_DIES.forEach((dia, i) => {
    const dateD = new Date(dl); dateD.setDate(dl.getDate() + i);
    const isToday = dateD.toDateString() === today.toDateString();
    const _dayNotes = planDayNoteLoad(dia.id);
    const _diaId = dia.id;
    const cal = _planDiaCal(dia.id);
    festes[dia.id] = cal.festa;
    tardes[dia.id] = cal.tarda;
    trossos[dia.id] = _planTrossos(dia.id, cal);
    // Aniversaris automàtics d'aquest dia (alumnes del grup de tutoria)
    let _aniv = [];
    if (typeof aniversarisDelDia === 'function') _aniv = aniversarisDelDia(dateD);
    html += `<th class="plan-th-dia${isToday ? ' plan-th-today' : ''}">
      <div class="plan-th-dia-top">${dia.nom}<span class="plan-th-date">${toStr(dateD)}</span>
        <button class="plan-day-add-note" onclick="event.stopPropagation();openPlanNoteDay('${_idJs(_diaId)}')" title="Afegir nota del dia">+</button>
      </div>
      ${_aniv.map(nom => `<div class="plan-day-aniversari" title="Aniversari"><span>🎂 Aniversari ${escapeHtml(nom.split(' ')[0])}</span></div>`).join('')}
      ${_dayNotes.map((n, i) => `<div class="plan-day-note-text"><span>${escapeHtml(n)}</span><button class="plan-note-del" onclick="event.stopPropagation();deleteDayNoteItem('${_idJs(_diaId)}',${i})" title="Esborrar">×</button></div>`).join('')}
    </th>`;
  });
  html += '</tr></thead><tbody>';

  PLAN_FRANGES.forEach((franja, fi) => {
    const isPati = franja.id === 'f3' || franja.id === 'f6';
    html += `<tr class="${isPati ? 'plan-row-pati' : 'plan-row'}">`;
    html += `<td class="plan-td-hora">${franja.hora}</td>`;

    PLAN_DIES.forEach(dia => {
      // Dia sencer no lectiu: UNA sola cel·la unida per tot el dia, amb el nom centrat.
      if (festes[dia.id]) {
        if (fi === 0) {
          /* ⚠ EL QUE LA MESTRA HI HAVIA ESCRIT DESAPAREIXIA I NO S'HI PODIA
             TORNAR.

             Segona auditoria (8/9/2026). La cel·la de festa es pinta amb un
             rowspan que tapa tota la columna, i aquí es descartava la resta
             sense mirar si a sota hi havia res. Si la mestra havia planificat
             un dia i DESPRÉS aquell dia es marcava de festa —cosa que passa:
             una vaga, un pont que es decideix tard—, la seva feina es quedava
             al full però no es veia enlloc ni s'hi podia arribar.

             Ara, si a sota hi ha res, es diu quant i com recuperar-ho. */
          let _teFeina = 0;
          PLAN_FRANGES.forEach(f2 => {
            const d2 = planCellLoad(dia.id, f2.id);
            if (d2 && (d2.assig || d2.event || d2.alerta || d2.coment)) _teFeina++;
          });
          const _avis = _teFeina
            ? `<div class="plan-festa-sota">Hi tenies ${_teFeina} ${_teFeina === 1 ? 'hora planificada' : 'hores planificades'}. ` +
              `No s'ha perdut: treu la festa del calendari i tornaran a sortir.</div>`
            : '';
          html += `<td class="plan-td-festa" rowspan="${PLAN_FRANGES.length}"><div class="plan-festa-tag">🎉 ${escapeHtml(festes[dia.id].titol)}</div>${_avis}</td>`;
        }
        return; // fi>0: ja cobert pel rowspan
      }
      // Tarda no lectiva: hores de tarda (f7 i f8) buides i grises, unides.
      if (tardes[dia.id] && (franja.id === 'f7' || franja.id === 'f8')) {
        if (franja.id === 'f7') html += `<td class="plan-td-festa" rowspan="2"><div class="plan-festa-tag plan-festa-tag-sm">Tarda no lectiva</div></td>`;
        return; // f8: cobert pel rowspan
      }
      // Casella tapada per un tram unit que comença més amunt.
      const _span = trossos[dia.id][franja.id];
      if (_span === 0) return;

      const data = planCellLoad(dia.id, franja.id);
      const key  = planCellKey(dia.id, franja.id);
      /* ⚠ D'un tram unit, els events del calendari de les franges de sota
         no es veurien enlloc: aquí es recullen tots els del tram, sense
         repetir-ne cap. */
      let calEvs = planCalEvents(dia.id, franja);
      if (_span > 1) {
        const vistos = {};
        calEvs = [];
        for (let k = fi; k < fi + _span && k < PLAN_FRANGES.length; k++) {
          planCalEvents(dia.id, PLAN_FRANGES[k]).forEach(ev => {
            const clau = (ev.hora || '') + '|' + (ev.titol || '');
            if (vistos[clau]) return;
            vistos[clau] = true;
            calEvs.push(ev);
          });
        }
      }
      html += renderPlanCell(data, key, isPati, calEvs, _span);
    });
    html += '</tr>';
  });
  html += '</tbody>';
  document.getElementById('planTable').innerHTML = html;
}

function renderPlanCell(data, key, isPati, calEvs, span) {
  /* Un tram de més d'una hora es pinta en UNA casella que les ocupa totes,
     amb el rètol escrit un sol cop. Clicar-la obre la primera hora del
     tram, que és la que s'hi ha pintat. */
  const _span = (span > 1) ? ' rowspan="' + span + '"' : '';
  const _unit = (span > 1) ? ' plan-cell-unit' : '';
  // Bloc d'events del calendari (alerta visual, no editable des d'aquí)
  let calHtml = '';
  if (calEvs && calEvs.length) {
    calHtml = calEvs.map(ev => {
      const hora = ev.hora ? `<span class="plan-cell-cal-hora">${escapeHtml(ev.hora)}</span> ` : '';
      const tip  = (ev.titol || '') + (ev.desc ? ' — ' + ev.desc : '');
      return `<div class="plan-cell-cal-event" title="${escapeHtml(tip)}" onclick="event.stopPropagation();showPage('calendari')">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="11" height="11"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
        ${hora}${escapeHtml(ev.titol || 'Event')}
      </div>`;
    }).join('');
  }

  if (!data) {
    const cls = isPati ? 'plan-cell plan-cell-pati' : 'plan-cell plan-cell-empty';
    return `<td class="${cls}" onclick="openPlanCell('${_idJs(key)}')">
      ${calHtml}
      <div class="plan-cell-coment-dot" onclick="event.stopPropagation();openPlanCellComent('${_idJs(key)}')" title="Afegir comentari de sessió">
        <svg viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
      </div>
    </td>`;
  }

  if (data.tipus === 'festa') {
    return `<td class="plan-cell plan-cell-festa${_unit}"${_span} onclick="openPlanCell('${_idJs(key)}')">
      ${calHtml}
      <div class="plan-cell-event-name">${escapeHtml(data.event || 'FESTA')}</div>
      ${data.eventSub ? `<div class="plan-cell-event-sub">${escapeHtml(data.eventSub)}</div>` : ''}
    </td>`;
  }
  if (data.tipus === 'especial') {
    return `<td class="plan-cell plan-cell-especial${_unit}"${_span} onclick="openPlanCell('${_idJs(key)}')">
      ${calHtml}
      <div class="plan-cell-mena">Especial</div>
      <div class="plan-cell-event-name">${escapeHtml(data.event || '')}</div>
      ${data.eventSub ? `<div class="plan-cell-event-sub">${escapeHtml(data.eventSub)}</div>` : ''}
    </td>`;
  }
  if (data.tipus === 'sortida') {
    return `<td class="plan-cell plan-cell-sortida${_unit}"${_span} onclick="openPlanCell('${_idJs(key)}')">
      ${calHtml}
      <div class="plan-cell-mena">Sortida</div>
      <div class="plan-cell-event-name">${escapeHtml(data.event || '')}</div>
      ${data.eventSub ? `<div class="plan-cell-event-sub">${escapeHtml(data.eventSub)}</div>` : ''}
    </td>`;
  }

  // Normal
  let inner = '';
  inner += calHtml;
  if (data.alerta) inner += `<div class="plan-cell-alerta">⚠ ${escapeHtml(data.alerta)}</div>`;
  if (data.assig)  inner += `<div class="plan-cell-assig">${escapeHtml(data.assig)}</div>`;
  if (data.sub)    inner += `<div class="plan-cell-sub">${escapeHtml(data.sub)}</div>`;
  const _enll = _planEnllacos(data);
  if (_enll.length) {
    /* ⚠ L'`<a>` en UNA sola línia, amb l'adreça i el handler junts.

       Aturar la propagació i prou és el patró del botó mort del 2/9/2026, i
       `comprova-controls.js` el busca: només el perdona si veu un `href` a la
       MATEIXA línia, que és el que distingeix un enllaç de debò d'un control
       buit. Partint la línia en dues, l'eina marcava aquest enllaç com a mort
       (i tenia raó de queixar-se: no podia saber-ho). */
    inner += '<div class="plan-cell-links">' + _enll.map((l, i) =>
      `<a class="plan-cell-link" href="${_enllacSegur(l.url)}" target="_blank" rel="noopener" title="${escapeHtml(l.url)}" onclick="event.stopPropagation()">📄 ${escapeHtml(_planEnllacNom(l, i, _enll.length))}</a>`
    ).join('') + '</div>';
  }
  const comentClass = data.coment ? 'plan-cell-coment-dot has-coment' : 'plan-cell-coment-dot';
  const comentColor  = data.coment ? '#7A1E2E' : '#9CA3AF';
  inner += `<div class="${comentClass}" onclick="event.stopPropagation();openPlanCellComent('${_idJs(key)}')" title="${data.coment ? escapeHtml(data.coment) : 'Afegir comentari de sessió'}">
    <svg viewBox="0 0 24 24" fill="${data.coment ? '#FBEAED' : 'none'}" stroke="${comentColor}" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
  </div>`;

  // Si algun text de la cel·la conté "permanència", es pinta de granat clar
  const _txt = ((data.assig || '') + ' ' + (data.sub || '') + ' ' + (data.event || '')).toLowerCase();
  const esPermanencia = _txt.includes('permanència') || _txt.includes('permanencia');

  let cls = isPati ? 'plan-cell plan-cell-pati' : 'plan-cell';
  if (esPermanencia) cls += ' plan-cell-permanencia';
  return `<td class="${cls}" onclick="openPlanCell('${_idJs(key)}')">${inner}</td>`;
}

/* --- Modal cel·la --- */
/* ============================================================
   ELS ENLLAÇOS D'UNA CASELLA DEL PLANNING
   ------------------------------------------------------------
   En Pol, 23/10/2026: «que s'hi puguin posar més d'un enllaç».
   Abans n'hi cabia UN (el camp `link`): qui volia tenir a mà la
   programació i, a més, el document de la sessió o un vídeo,
   n'havia de triar un i l'altre el buscava cada vegada.

   ⚠ LES CASELLES QUE JA HI SÓN NO ES TOQUEN. Les d'abans porten
   l'enllaç al camp `link` i n'hi ha un curs sencer escrites, al
   navegador i al full de cada mestra. Això les llegeix igual:
   `link` és, simplement, el primer de la llista. I en desar es
   continua escrivint —amb el primer enllaç— perquè una còpia
   antiga de l'app (una mestra que encara no s'hagi actualitzat)
   segueixi ensenyant-ne un en comptes de cap.
   ============================================================ */
function _planEnllacos(data) {
  const fora = [];
  const vist = {};
  const posa = (url, nom) => {
    const u = String(url || '').trim();
    if (!u || vist[u]) return;
    vist[u] = true;
    fora.push({ url: u, nom: String(nom || '').trim() });
  };
  if (data && Array.isArray(data.links)) data.links.forEach(l => posa(l && l.url, l && l.nom));
  if (data) posa(data.link, '');       // la casella d'abans, amb un sol enllaç
  return fora;
}

/* El rètol del xip. Si la mestra li ha posat nom, el seu; si no, «Programació»
   quan n'hi ha un de sol (és el que deia abans) i numerats quan n'hi ha més,
   perquè dos xips iguals no diuen quin és quin. */
function _planEnllacNom(l, i, quants) {
  if (l.nom) return l.nom;
  return quants > 1 ? 'Enllaç ' + (i + 1) : 'Programació';
}

/* Pinta EXACTAMENT les files que se li donen; si no n'hi ha cap, una de
   buida, perquè una casella nova es pugui omplir sense clicar res.

   ⚠ Abans hi afegia sempre una fila buida al final, i això feia que el botó
   «Afegir un enllaç» no fes res de visible quan ja hi havia la buida: s'hi
   clicava i la pantalla es quedava igual. Un control que es pinta i no fa res
   és pitjor que no tenir-lo. Ho va enxampar `comprova-plan-enllacos.js`
   prement-lo de debò, que és per això que el banc el prem. */
function _planLinksPinta(llista) {
  const cont = document.getElementById('planCellLinks');
  if (!cont) return;
  const files = (llista && llista.length) ? llista.slice() : [{ url: '', nom: '' }];
  cont.innerHTML = files.map(l => `
    <div class="plan-link-fila">
      <input class="modal-input plan-link-nom" type="text" value="${escapeHtml(l.nom || '')}"
             placeholder="Nom (ex: Programació)" aria-label="Nom de l'enllaç">
      <input class="modal-input plan-link-url" type="url" value="${escapeHtml(l.url || '')}"
             placeholder="https://drive.google.com/…" aria-label="Adreça de l'enllaç">
      <button class="rub-obj-del" type="button" onclick="planLinkTreu(this)"
              title="Treure aquest enllaç" aria-label="Treure aquest enllaç">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
      </button>
    </div>`).join('');
}

function planLinkAfegeix() {
  /* Les files TAL COM ESTAN, també les mig escrites: si aquí es filtressin
     les buides, clicar «Afegir» s'enduria el que la mestra tingués a mitges. */
  _planLinksPinta(_planLinksFiles().concat([{ url: '', nom: '' }]));
  /* El focus a l'adreça de la fila nova: si no, la mestra clica «Afegir», no
     veu que el cursor no hi és i escriu a l'aire. */
  const files = document.querySelectorAll('#planCellLinks .plan-link-url');
  const ultim = files[files.length - 1];
  if (ultim) ultim.focus();
}

function planLinkTreu(btn) {
  const fila = btn && btn.closest ? btn.closest('.plan-link-fila') : null;
  if (!fila) return;
  fila.remove();
  /* Si no en queda cap, es deixa una fila buida: un quadre sense cap casella
     no deixaria tornar-hi a posar res sense clicar «Afegir». */
  if (!document.querySelectorAll('#planCellLinks .plan-link-fila').length) _planLinksPinta([]);
}

/* El que hi ha ARA a les files, tal com està (per repintar sense perdre res). */
function _planLinksFiles() {
  const fora = [];
  document.querySelectorAll('#planCellLinks .plan-link-fila').forEach(fila => {
    fora.push({
      url: String((fila.querySelector('.plan-link-url') || {}).value || '').trim(),
      nom: String((fila.querySelector('.plan-link-nom') || {}).value || '').trim(),
    });
  });
  return fora;
}

/* I el que de debò es desa: sense les buides i sense repetits. */
function _planLinksLlegeix() {
  const fora = [];
  const vist = {};
  _planLinksFiles().forEach(l => {
    if (!l.url || vist[l.url]) return;
    vist[l.url] = true;
    fora.push({ url: l.url, nom: l.nom });
  });
  return fora;
}

function openPlanCellComent(key) {
  _planEditKey = key;
  const data = JSON.parse(localStorage.getItem(key) || 'null') || {};
  const parts = key.split('_');
  const diaId    = parts[parts.length-2];
  const franjaId = parts[parts.length-1];
  const dia    = PLAN_DIES.find(d => d.id === diaId);
  const franja = PLAN_FRANGES.find(f => f.id === franjaId);
  document.getElementById('planComentTitle').textContent = (dia ? dia.nom : '') + ' · ' + (franja ? franja.hora : '');
  document.getElementById('planComentText').value = data.coment || '';
  document.getElementById('planComentOverlay').classList.add('open');
  setTimeout(() => document.getElementById('planComentText').focus(), 100);
}

function savePlanComent() {
  const data   = JSON.parse(localStorage.getItem(_planEditKey) || 'null') || {};
  const coment = document.getElementById('planComentText').value.trim();
  if (coment) data.coment = coment;
  else delete data.coment;
  // Guarda (si no té res més, esborra del tot)
  const hasDades = data.tipus || data.assig || data.event || data.alerta || data.coment;
  if (hasDades) localStorage.setItem(_planEditKey, JSON.stringify(data));
  else localStorage.removeItem(_planEditKey);
  document.getElementById('planComentOverlay').classList.remove('open');
  renderPlanning();
  syncPlanningWeek();
}

function closePlanComent() { document.getElementById('planComentOverlay').classList.remove('open'); }

function openPlanCell(key) {
  _planEditKey = key;
  const data   = JSON.parse(localStorage.getItem(key) || 'null');
  const parts  = key.split('_'); // plan_YYYY_S##_dia_franja
  const diaId  = parts[parts.length - 2];
  const franjaId = parts[parts.length - 1];
  const dia    = PLAN_DIES.find(d => d.id === diaId);
  const franja = PLAN_FRANGES.find(f => f.id === franjaId);

  document.getElementById('planCellTitle').textContent = (dia ? dia.nom : '') + ' · ' + (franja ? franja.hora : '');
  document.getElementById('planCellSub').textContent   = getPlanWeekId(_planWeekOffset).replace('_', ' ');

  const tipus = data?.tipus || 'normal';
  document.querySelectorAll('input[name="planCellType"]').forEach(r => r.checked = r.value === tipus);
  updatePlanCellType(tipus);

  /* ⚠ UNA CASELLA NOVA SORTIA AMB EL TEXT DE L'ÚLTIMA SORTIDA.

     Trobat a la segona auditoria (8/9/2026). Aquí es reomplien els camps
     d'event NOMÉS quan la casella ja era especial; si era buida (tipus
     «normal») els quadres es quedaven amb el que hi havia de l'última
     casella especial que s'hagués obert. Marcar un dia qualsevol com a
     «Festa» sense escriure-hi res hi enganxava «SORTIDA AL MUSEU», i anava
     al full tal qual.

     Ara es reomplen SEMPRE els sis camps amb el que digui aquesta casella:
     el que hi ha a la finestra ha de ser el que hi ha a la casella, sempre. */
  document.getElementById('planCellAssig').value    = data?.assig    || '';
  document.getElementById('planCellSub2').value     = data?.sub      || '';
  document.getElementById('planCellAlerta').value   = data?.alerta   || '';
  _planLinksPinta(_planEnllacos(data));
  document.getElementById('planCellEvent').value    = data?.event    || '';
  document.getElementById('planCellEventSub').value = data?.eventSub || '';
  document.getElementById('planCellComent').value = data?.coment || '';
  // Reinicia selector de durada (només per a especials)
  _resetPlanDurada();
  document.getElementById('planCellOverlay').classList.add('open');
  /* El focus va al primer camp que de debo es VEU: si la casella es una
     sortida o una festa, els camps normals estan amagats i el focus se n anava
     a un camp invisible (segona auditoria, 8/9/2026): amb teclat, el cursor
     desapareixia i el primer tabulador tornava a començar de dalt. */
  setTimeout(() => {
    const quin = (tipus === 'normal') ? 'planCellAssig' : 'planCellEvent';
    const el = document.getElementById(quin);
    if (el) el.focus();
  }, 100);
}

function updatePlanCellType(val) {
  document.getElementById('planNormalFields').style.display  = val === 'normal' ? 'block' : 'none';
  document.getElementById('planSpecialFields').style.display = val !== 'normal' ? 'block' : 'none';
}

function _resetPlanDurada() {
  _planDuradaN = 2;
  document.getElementById('planDuradaN').textContent = _planDuradaN;
  document.querySelector('input[name="planCellDurada"][value="1"]').checked = true;
  document.getElementById('planDuradaCustom').style.display = 'none';
}

function updatePlanDurada(val) {
  document.getElementById('planDuradaCustom').style.display = val === 'custom' ? 'block' : 'none';
}

function changePlanDuradaN(delta) {
  const max = PLAN_FRANGES.length;
  // Quantes franges queden a partir de l'actual (inclosa)?
  const parts    = (_planEditKey || '').split('_');
  const franjaId = parts[parts.length - 1];
  const idx      = PLAN_FRANGES.findIndex(f => f.id === franjaId);
  const maxLeft  = idx >= 0 ? PLAN_FRANGES.length - idx : max;
  _planDuradaN   = Math.min(Math.max(2, _planDuradaN + delta), maxLeft);
  document.getElementById('planDuradaN').textContent = _planDuradaN;
}

// Retorna les claus de les franges a omplir (a partir de la cel·la actual)
function _getPlanKeysForDurada() {
  const parts    = (_planEditKey || '').split('_');
  const prefix   = parts.slice(0, -1).join('_'); // tot menys la franja
  const diaId    = parts[parts.length - 2];
  const franjaId = parts[parts.length - 1];
  const idxF     = PLAN_FRANGES.findIndex(f => f.id === franjaId);
  if (idxF < 0) return [_planEditKey];

  const durada = document.querySelector('input[name="planCellDurada"]:checked')?.value || '1';
  let n;
  if (durada === 'dia')    n = PLAN_FRANGES.length - idxF; // fins al final del dia
  else if (durada === 'custom') n = _planDuradaN;
  else n = 1;

  return PLAN_FRANGES.slice(idxF, idxF + n).map(f => {
    const base = _planEditKey.replace(/_[^_]+$/, ''); // plan_YYYY_S##_dia
    return base + '_' + f.id;
  });
}

function closePlanCell() { document.getElementById('planCellOverlay').classList.remove('open'); }

function savePlanCell() {
  const tipus = document.querySelector('input[name="planCellType"]:checked').value;
  let data;
  const coment = document.getElementById('planCellComent').value.trim();
  if (tipus === 'normal') {
    data = {
      tipus,
      assig:  document.getElementById('planCellAssig').value.trim(),
      sub:    document.getElementById('planCellSub2').value.trim(),
      alerta: document.getElementById('planCellAlerta').value.trim(),
      coment,
    };
    /* Els enllaços, i el primer també al camp d'abans: veure `_planEnllacos`. */
    data.links = _planLinksLlegeix();
    data.link  = data.links.length ? data.links[0].url : '';
    /* ⚠ EL SUBTÍTOL I L'ENLLAÇ QUE ES PERDIEN.

       Trobat a l'auditoria del 6/9/2026. Aquí es mirava si hi havia
       assignatura, alerta o comentari; si no, s'esborrava la casella. Però
       el subtítol i l'enllaç a la programació NO es miraven: qui posava
       només l'enllaç del document de la sessió (sense escriure-hi
       l'assignatura, que ja se sap pel seu horari) clicava Desar i la
       casella es quedava buida, sense dir res. */
    const teAlguna = data.assig || data.alerta || data.coment || data.sub || data.links.length;
    if (!teAlguna) { localStorage.removeItem(_planEditKey); }
    else localStorage.setItem(_planEditKey, JSON.stringify(data));
  } else {
    data = {
      tipus,
      event:    document.getElementById('planCellEvent').value.trim(),
      eventSub: document.getElementById('planCellEventSub').value.trim(),
      coment,
    };
    // Aplica a totes les franges de la durada seleccionada
    const keys = _getPlanKeysForDurada();
    keys.forEach(k => {
      if (!data.event && !data.coment) localStorage.removeItem(k);
      else localStorage.setItem(k, JSON.stringify(data));
    });
  }
  closePlanCell();
  renderPlanning();
  syncPlanningWeek();
  _rescheduleIfNeeded();
}

function clearPlanCell() {
  const data = JSON.parse(localStorage.getItem(_planEditKey) || 'null');
  if (data && data.tipus && data.tipus !== 'normal' && data.event) {
    // Esborra totes les franges del dia que tinguin el mateix event
    const base = _planEditKey.replace(/_[^_]+$/, ''); // plan_YYYY_S##_dia
    PLAN_FRANGES.forEach(f => {
      const k = base + '_' + f.id;
      const d = JSON.parse(localStorage.getItem(k) || 'null');
      if (d && d.event === data.event && d.tipus === data.tipus) localStorage.removeItem(k);
    });
  } else {
    localStorage.removeItem(_planEditKey);
  }
  closePlanCell();
  renderPlanning();
  syncPlanningWeek();
}

function deleteWeekNote(idx) {
  const key   = planWeekNotesKey();
  const lines = (localStorage.getItem(key) || '').trim().split('\n').map(n => n.trim()).filter(n => n);
  lines.splice(idx, 1);
  if (lines.length) localStorage.setItem(key, lines.join('\n'));
  else localStorage.removeItem(key);
  renderPlanning();
  syncPlanningWeek();
}

// deleteDayNote eliminat, usar deleteDayNoteItem

/* --- Notes del dia --- */
let _planNoteDaySelected = 'dl';

function planDayNoteKey(diaId) {
  return 'plan_daynote_' + getPlanWeekId(_planWeekOffset) + '_' + diaId;
}
function _planNotesLlegeix(v) {
  if (!v) return [];
  try { const p = JSON.parse(v); return Array.isArray(p) ? p : (p ? [p] : []); }
  catch(e) { return v ? [v] : []; } // compatibilitat text pla antic
}
function planDayNoteLoad(diaId) {
  return _planNotesLlegeix(localStorage.getItem(planDayNoteKey(diaId)));
}
/* Les notes d'un dia d'UNA SETMANA CONCRETA.

   ⚠ `planDayNoteLoad` mira la setmana que s'està veient al planning
   (`_planWeekOffset`), que no té per què ser aquesta: si la mestra havia
   deixat el planning mirant la setmana que ve, la portada li ensenyaria les
   notes d'aquella. La portada sempre vol les d'aquesta setmana, i per això
   demana l'`offset` i no se'l deixa endevinar. */
function planDayNotesDeSetmana(diaId, offset) {
  return _planNotesLlegeix(localStorage.getItem('plan_daynote_' + getPlanWeekId(offset || 0) + '_' + diaId));
}
function planDayNoteSave(diaId, arr) {
  if (!arr.length) localStorage.removeItem(planDayNoteKey(diaId));
  else localStorage.setItem(planDayNoteKey(diaId), JSON.stringify(arr));
}

function openPlanNoteDay(diaId) {
  const dow = new Date().getDay();
  const dies = ['','dl','dm','dc','dj','dv'];
  _planNoteDaySelected = diaId || ((dow >= 1 && dow <= 5) ? dies[dow] : 'dl');
  document.querySelectorAll('#planNoteDaySelector .trim-sel-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.dia === _planNoteDaySelected);
  });
  document.getElementById('planNoteDayText').value = '';
  document.getElementById('planNoteDayOverlay').classList.add('open');
  setTimeout(() => document.getElementById('planNoteDayText').focus(), 100);
}

function selectPlanNoteDay(diaId, btn) {
  _planNoteDaySelected = diaId;
  document.querySelectorAll('#planNoteDaySelector .trim-sel-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('planNoteDayText').value = '';
}

function savePlanNoteDay() {
  const text = document.getElementById('planNoteDayText').value.trim();
  /* Un boto que no fa res i no diu res sembla espatllat (segona auditoria,
     8/9/2026): abans aixo era un `return` mut. */
  if (!text) {
    showToast('Escriu la nota abans de desar-la.', 'error');
    const _t = document.getElementById('planNoteDayText'); if (_t) _t.focus();
    return;
  }
  const arr = planDayNoteLoad(_planNoteDaySelected);
  arr.push(text);
  planDayNoteSave(_planNoteDaySelected, arr);
  document.getElementById('planNoteDayText').value = '';
  closePlanNoteDay();
  renderPlanning();
  syncPlanningWeek();
  _rescheduleIfNeeded();
}

function deleteDayNoteItem(diaId, idx) {
  const arr = planDayNoteLoad(diaId);
  arr.splice(idx, 1);
  planDayNoteSave(diaId, arr);
  renderPlanning();
  syncPlanningWeek();
}

function clearPlanNoteDay() {
  planDayNoteSave(_planNoteDaySelected, []);
  document.getElementById('planNoteDayText').value = '';
  closePlanNoteDay();
  renderPlanning();
  syncPlanningWeek();
}

function closePlanNoteDay() { document.getElementById('planNoteDayOverlay').classList.remove('open'); }

/* --- Notes setmana --- */
function openPlanNoteWeek() {
  document.getElementById('planNoteText').value = localStorage.getItem(planWeekNotesKey()) || '';
  document.getElementById('planNoteOverlay').classList.add('open');
  setTimeout(() => document.getElementById('planNoteText').focus(), 100);
}
function closePlanNoteWeek() { document.getElementById('planNoteOverlay').classList.remove('open'); }
function savePlanNoteWeek() {
  const txt = document.getElementById('planNoteText').value.trim();
  if (txt) localStorage.setItem(planWeekNotesKey(), txt);
  else     localStorage.removeItem(planWeekNotesKey());
  closePlanNoteWeek();
  renderPlanning();
  syncPlanningWeek();
}

/* En anar a una setmana: si el navegador ja en té alguna cosa, es pinta de
   seguida i es demana al darrere (i es repinta si ha canviat); si no en té
   res, s'espera. Abans, una setmana que «ja es tenia» no es tornava a
   demanar mai (veure «El planning entre dos aparells»). */
async function _planVesASetmana() {
  const desp = _planWeekOffset;
  const wKey = getPlanWeekId(desp);
  const hasLocal = Array.from({length: localStorage.length}, (_, i) => localStorage.key(i)).some(k => k && k.startsWith('plan_' + wKey + '_'));
  if (!hasLocal) { await loadPlanningWeekFromSheets(wKey); renderPlanning(); return; }
  renderPlanning();
  _planRefrescaVisible();
}
/* Torna a demanar la setmana que es veu i, si ha canviat, la torna a pintar
   (sense tancar res que la mestra tingui obert). */
function _planRefrescaVisible() {
  if (!config.scriptUrl) return;
  const desp = _planWeekOffset, wKey = getPlanWeekId(desp);
  loadPlanningWeekFromSheets(wKey).then(canviat => {
    const obert = document.querySelector('#planCellOverlay.open, #planNoteOverlay.open, #planNoteDayOverlay.open, #planComentOverlay.open');
    if (canviat && _planWeekOffset === desp && _currentPage === 'planning' && !obert) renderPlanning();
  }).catch(() => {});
}
async function planningPrevWeek() { _planWeekOffset--; await _planVesASetmana(); }
async function planningNextWeek() { _planWeekOffset++; await _planVesASetmana(); }
/* «Avui» també torna a demanar la setmana: si no, després d'aplicar l'horari
   —que treu la còpia d'aquí perquè es llegeixi fresca— es veia buida fins que
   es tornava a obrir l'app. */
function planningThisWeek()  { _planWeekOffset = 0; return _planVesASetmana(); }


/* ============================================================
   CALENDARI MENSUAL
   Categories configurables per l'usuari (localStorage: cal2_cats)
   Events (localStorage: cal2_events_{YYYY})
   Per agendar (localStorage: cal2_agendar)
   ============================================================ */

let _cal2Year      = new Date().getFullYear();
let _cal2Month     = new Date().getMonth();
let _cal2EditEventId = null;
let _cal2GCalEvents  = [];   // events carregats de Google Calendar
let _cal2GCalLoading = false;
let _cal2GCalCache     = {};  // cache de GCal per mes (clau "year-month")
let _cal2GCalCacheMeta = {};  // timestamp de l'última càrrega per mes
let _cal2NavToken      = 0;   // token per ignorar respostes de mesos antics

/* ⚠ UN EVENT POT DURAR MÉS D'UN DIA.

   Tot el que pregunti «aquest event cau en aquest dia?» ho ha de fer AQUÍ, i
   no comparant `e.data === dia`: si cadascú ho fes a la seva manera, les
   colònies sortirien al calendari i no al planning (o al revés), que és
   pitjor que no tenir-les. `dataFi` és opcional; sense ella, un sol dia. */
function _evTocaDia(e, dateStr) {
  if (!e || !e.data || !dateStr) return false;
  const fi = e.dataFi && e.dataFi >= e.data ? e.dataFi : e.data;
  return dateStr >= e.data && dateStr <= fi;
}
/* Un event que travessa el canvi de mes o d'any també toca aquest mes.

   ⚠ I UN EVENT AMB LA DATA MAL POSADA HA DE PASSAR IGUALMENT.

   Segona auditoria (8/9/2026): en posar aquest filtre nou (per als events de
   diversos dies) van tornar a desaparèixer els events amb una data que no
   s'entén —una data buida, un «31/02/2026»—, i ara també de la llista del
   mes, que era justament on el 6/9 s'havien fet sortir marcats perquè la
   mestra els pogués arreglar. Un event que l'app no sap col·locar no pot
   desaparèixer: llavors la mestra el té apuntat i no el troba enlloc. */
function _evTocaMes(e, year, month) {
  if (!e) return false;
  if (!e.data || isNaN(new Date(e.data).getTime())) return true;   // que es vegi i s'arregli
  const ini = String(year) + '-' + String(month + 1).padStart(2, '0') + '-01';
  const fiM = new Date(year, month + 1, 0);
  const fi  = String(year) + '-' + String(month + 1).padStart(2, '0') + '-' + String(fiM.getDate()).padStart(2, '0');
  const eFi = e.dataFi && e.dataFi >= e.data ? e.dataFi : e.data;
  return e.data <= fi && eFi >= ini;
}

// Retorna TOTS els events (locals app + Google Calendar) d'una data 'YYYY-MM-DD'
function allEventsForDate(dateStr) {
  if (!dateStr) return [];
  _hydrateGCalCache();
  const year = parseInt(dateStr.split('-')[0]);
  /* També l'any anterior: unes colònies del 30 de desembre al 2 de gener es
     guarden a l'any que comencen, i el 2 de gener no les trobaria. */
  const carrega = y => (typeof cal2LoadEvents === 'function' ? cal2LoadEvents(y) : []);
  const locals = [...carrega(year - 1), ...carrega(year)]
    .filter(e => _evTocaDia(e, dateStr));
  let gcal = [];
  Object.values(_cal2GCalCache || {}).forEach(arr => {
    (arr || []).forEach(e => { if (_evTocaDia(e, dateStr)) gcal.push(e); });
  });
  return [...locals, ...gcal];
}

// Carrega el cache de GCal persistit a localStorage cap a memòria (una sola vegada)
let _gcalHydrated = false;
function _hydrateGCalCache() {
  if (_gcalHydrated) return;
  _gcalHydrated = true;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('gcal_')) {
        const key = k.slice(5); // "year-month"
        if (!_cal2GCalCache[key]) _cal2GCalCache[key] = JSON.parse(localStorage.getItem(k) || '[]');
      }
    }
  } catch(e) {}
}

const MESOS_CA = ['Gener','Febrer','Març','Abril','Maig','Juny',
  'Juliol','Agost','Setembre','Octubre','Novembre','Desembre'];

/* Categories per defecte (només per a qui encara no en té cap).
   Abans eren tres línies d'un curs concret, i una mestra d'un altre curs
   obria el calendari i es trobava categories que no eren seves. Ara són
   neutres i les pot reanomenar des de ⚙ Categories.
   Cap id pot ser una de les que el calendari escolar es reserva
   ('festiu','vacances','local','lliure','escola'): les esborraria. */
const CAL2_CATS_DEFAULT = [
  { id:'sortides',   nom:'Sortides',   color:'#22C55E' },
  { id:'reunions',   nom:'Reunions',   color:'#3B82F6' },
  { id:'activitats', nom:'Activitats', color:'#F97316' },
  { id:'conjunt',    nom:'Conjunt',    color:'#8B5CF6' },
];

function cal2LoadCats() {
  const s = localStorage.getItem('cal2_cats');
  const cats = s ? JSON.parse(s) : JSON.parse(JSON.stringify(CAL2_CATS_DEFAULT));
  /* El gris vell es va sembrar al navegador de cada mestra i no marxaria sol
     canviant nomes la constant: es canvia aqui, en llegir-lo. Si algu l ha
     triat expressament un altre color, no es toca. */
  (cats || []).forEach(c => { if (c && c.color === '#9AA0A6') c.color = '#6B7280'; });
  return cats;
}
function cal2SaveCats(cats)         { localStorage.setItem('cal2_cats', JSON.stringify(cats)); _calSaveCatsToSheets(); }
function cal2CatById(id) {
  return cal2LoadCats().find(c => c.id === id) || { color: '#6B7280', nom: 'Sense categoria' };
}

// Quants events fan servir una categoria (de tots els anys desats)
function _cal2QuantsEvents(catId) {
  var total = 0;
  try {
    Array.from({ length: localStorage.length }, function (_, i) { return localStorage.key(i); }).filter(function (k) { return k.indexOf('cal2_events_') === 0; })
      .forEach(function (k) {
        var evs = [];
        try { evs = JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) {}
        (evs || []).forEach(function (e) { if (e && e.catId === catId) total++; });
      });
  } catch (e) {}
  return total;
}

/* Events */
function cal2LoadEvents(year) { return JSON.parse(localStorage.getItem('cal2_events_' + year) || '[]'); }
function cal2SaveEvents(year, evs)  { localStorage.setItem('cal2_events_' + year, JSON.stringify(evs)); _calSaveToSheets(year); }

/* ── CALENDARI ESCOLAR (Vedruna Escorial Vic) — sembra automàtica ──
   Es "sembra" un sol cop per mestre (flag a localStorage). Així una còpia
   nova de l'app ja porta els festius i vacances. Idempotent: no duplica.
   Per actualitzar el curs vinent: canvia les dades i puja CAL_ESCOLA_SEED_VER. */
const CAL_ESCOLA_SEED_VER = 'escola-2026-27-v2';
// Un sol color (gris) per a tots els dies d'escola: el nom ja diu què és.
/* ⚠ EL GRIS DELS FESTIUS NO ES LLEGIA.

   Segona auditoria (8/9/2026): #9AA0A6 dona 2,64:1, molt per sota del 4,5:1
   que demana la norma. Els festius del calendari i del planning —justament el
   que es mira d una ullada per saber si es fa classe— gairebe no es podien
   llegir. Aquest gris arriba a 4,6:1 sobre el fons de l app i segueix essent
   discret: el que es volia era que no cridés l atencio, no que no es veies. */
const CAL_ESCOLA_CATS = [
  { id:'festiu', nom:'Festiu', color:'#6B7280' },
];
const CAL_ESCOLA_EVENTS = {
  '2026': [
    ['2026-09-08','Inici de classes','escola'],
    ['2026-09-11','Diada de Catalunya','festiu'],
    ['2026-10-12','Festa Nacional (Hispanitat)','festiu'],
    ['2026-11-02','Lliure disposició','lliure'],
    ['2026-12-07','Lliure disposició','lliure'],
    ['2026-12-08','La Immaculada','festiu'],
    ['2026-12-22','Vacances de Nadal','vacances'],
    ['2026-12-23','Vacances de Nadal','vacances'],
    ['2026-12-24','Vacances de Nadal','vacances'],
    ['2026-12-25','Nadal','festiu'],
    ['2026-12-26','Sant Esteve','festiu'],
    ['2026-12-28','Vacances de Nadal','vacances'],
    ['2026-12-29','Vacances de Nadal','vacances'],
    ['2026-12-30','Vacances de Nadal','vacances'],
    ['2026-12-31','Vacances de Nadal','vacances'],
  ],
  '2027': [
    ['2027-01-01',"Cap d'Any",'festiu'],
    ['2027-01-04','Vacances de Nadal','vacances'],
    ['2027-01-05','Vacances de Nadal','vacances'],
    ['2027-01-06','Reis','festiu'],
    ['2027-02-08','Lliure disposició','lliure'],
    ['2027-03-19','Tarda no lectiva (Mercat del Ram)','escola'],
    ['2027-03-22','Vacances de Setmana Santa','vacances'],
    ['2027-03-23','Vacances de Setmana Santa','vacances'],
    ['2027-03-24','Vacances de Setmana Santa','vacances'],
    ['2027-03-25','Vacances de Setmana Santa','vacances'],
    ['2027-03-26','Divendres Sant','festiu'],
    ['2027-03-29','Dilluns de Pasqua','festiu'],
    ['2027-04-30','Lliure disposició','lliure'],
    ['2027-05-01','Festa del Treball','festiu'],
    ['2027-05-14','Lliure disposició','lliure'],
    ['2027-05-17','Festa Local','local'],
    ['2027-06-21','Últim dia (tarda no lectiva)','escola'],
    ['2027-06-24','Sant Joan','festiu'],
    ['2027-07-05','Festa Local (Festa Major de Vic)','local'],
  ],
};
function _calSeedEscola() {
  try {
    if (localStorage.getItem('cal_escola_seed') === CAL_ESCOLA_SEED_VER) return; // ja fet
    const SCHOOL = ['festiu','vacances','local','lliure','escola']; // catIds (nou + versions antigues)
    // Una sola categoria grisa "Festiu"; treu les de colors de versions anteriors.
    //
    // IMPORTANT: si el mestre ja té la categoria "festiu", es RESPECTA tal com
    // la tingui (nom i color). Abans se substituïa per la de fàbrica, o sigui
    // que en pujar el calendari d'un curs nou tothom perdia la seva.
    const totes  = cal2LoadCats();
    const propia = totes.find(c => c.id === 'festiu');
    const cats   = totes.filter(c => SCHOOL.indexOf(c.id) === -1);
    if (propia) cats.push(propia);                        // la seva, intacta
    else CAL_ESCOLA_CATS.forEach(nc => cats.push(nc));    // encara no en tenia
    cal2SaveCats(cats);
    Object.keys(CAL_ESCOLA_EVENTS).forEach(any => {
      const evs = cal2LoadEvents(any);
      // Recolora els events d'escola ja existents cap a 'festiu' (gris)
      evs.forEach(e => { if (SCHOOL.indexOf(e.catId) !== -1) e.catId = 'festiu'; });
      // Afegeix els que falten (per data+títol → respecta el que ja hi hagi)
      CAL_ESCOLA_EVENTS[any].forEach((t, i) => {
        const data = t[0], titol = t[1];
        if (!evs.find(e => e.data === data && e.titol === titol)) {
          evs.push({ id:'esc_'+data+'_'+i, titol, data, hora:'', catId:'festiu', desc:'', link:'' });
        }
      });
      cal2SaveEvents(any, evs);
    });
    localStorage.setItem('cal_escola_seed', CAL_ESCOLA_SEED_VER);
  } catch(e) { /* silenciós */ }
}

/* Agendar */
function cal2LoadAgendar() { return JSON.parse(localStorage.getItem('cal2_agendar') || '[]'); }
function cal2SaveAgendar(a) {
  localStorage.setItem('cal2_agendar', JSON.stringify(a));
  _ajustosDesa();   // que no es quedi només en aquest navegador
}

/* ⚠ EL QUE NOMÉS VIVIA EN AQUEST NAVEGADOR.

   Trobat a l'auditoria del 6/9/2026. Dues coses que escriu la mestra no
   sortien mai del navegador: els enllaços que es posa ella a la portada (el
   seu ClassDojo, la seva Coordinació) i la llista de «per agendar» del
   calendari. Amb un ordinador nou, o esborrant les dades del navegador, se
   li perdien sense avisar —i no hi havia manera de recuperar-les, perquè no
   eren enlloc més.

   Ara van al full amb tota la resta i tornen soles a qualsevol ordinador. */
function _ajustosPlega() {
  const llegeix = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  return {
    enllacos: llegeix('enllacos_propis') || {},
    agendar:  llegeix('cal2_agendar') || [],
    /* Les categories de tasques també són seves: van amb els ajustos i
       així la segueixen a qualsevol ordinador (28/9/2026). */
    tasquesCats: llegeix(TQ_CATS_CLAU) || [],
  };
}
function _ajustosDesa() {
  if (!config.scriptUrl) return;
  _desaAlFull({ action: 'saveAjustosPropis', data: _ajustosPlega() }, { callat: true });
}
/* ⚠ «PER AGENDAR», LES CATEGORIES DE TASQUES I ELS ENLLAÇOS PROPIS NO
   TORNAVEN MAI DEL FULL (auditoria del 14/11/2026).

   Es desaven bé, però la crida d'arrencada no els portava (al servidor hi
   faltava una línia) i aquí no es demanaven per cap altre camí. En un altre
   aparell, o després de netejar el navegador, no hi eren; i el primer canvi
   fet des d'allà els esborrava del full.

   Ara tornen (amb el servidor nou, dins l'arrencada; amb el d'abans, es
   demanen a part un cop). Dues regles perquè ningú no hi perdi res:
     · la PRIMERA vegada que un aparell rep els del full, es sumen als que
       ja tenia (podien ser seus i no haver pujat mai) i es puja la suma;
     · a partir de llavors mana el full, també quan una llista és buida
       (abans una llista buida s'ignorava: treure l'últim element no
       arribava mai als altres aparells). */
function _ajustosAplica(a) {
  if (!a) return;
  try {
    const primer = !localStorage.getItem('ajustos_vistos');
    const llegeix = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
    let sumat = false;
    const suma = (delFull, dAqui) => {
      const out = (delFull || []).slice();
      const hiSon = new Set(out.map(x => JSON.stringify(x)));
      (dAqui || []).forEach(x => { const k = JSON.stringify(x); if (!hiSon.has(k)) { out.push(x); hiSon.add(k); sumat = true; } });
      return out;
    };
    if (a.enllacos && typeof a.enllacos === 'object') {
      const dAqui = llegeix('enllacos_propis') || {};
      const nous = primer ? Object.assign({}, dAqui, a.enllacos) : a.enllacos;
      if (primer && Object.keys(dAqui).some(k => !(k in a.enllacos))) sumat = true;
      if (Object.keys(nous).length || !primer) localStorage.setItem('enllacos_propis', JSON.stringify(nous));
      if (window.rubriques && typeof window.rubriques.pintaEnllacos === 'function') window.rubriques.pintaEnllacos();
    }
    if (Array.isArray(a.agendar)) {
      localStorage.setItem('cal2_agendar', JSON.stringify(primer ? suma(a.agendar, llegeix('cal2_agendar')) : a.agendar));
    }
    if (Array.isArray(a.tasquesCats)) {
      localStorage.setItem(TQ_CATS_CLAU, JSON.stringify(primer ? suma(a.tasquesCats, llegeix(TQ_CATS_CLAU)) : a.tasquesCats));
      if (typeof tqRenderFiltres === 'function') tqRenderFiltres();
    }
    localStorage.setItem('ajustos_vistos', '1');
    if (sumat && typeof _ajustosDesa === 'function') _ajustosDesa();
  } catch (e) {}
}
/* Amb un servidor d'abans, l'arrencada no porta els ajustos: es demanen a
   part, un cop per sessió. */
let _ajustosDemanats = false;
function _ajustosDemanaSiCal(boot) {
  if (_ajustosDemanats || !config.scriptUrl) return;
  if (boot && Object.prototype.hasOwnProperty.call(boot, 'ajustos')) return;     // ja han vingut
  _ajustosDemanats = true;
  appsScriptGet({ action: 'loadAjustosPropis' }).then(r => {
    const a = r && r.ok ? (r.data || r.ajustos || null) : null;
    if (a && !_pendentsTe('saveAjustosPropis')) {
      _ajustosAplica(a);
      try { if (_currentPage === 'calendari') renderCalendari(); } catch (e) {}
    } else if (r && r.ok && !a) {
      try { localStorage.setItem('ajustos_vistos', '1'); } catch (e) {}
    }
  }).catch(() => { _ajustosDemanats = false; });
}

/* --- Render --- */
function renderCalendari() {
  _hydrateGCalCache();
  // Diu si el que es faci aquí anirà al Google Calendar o es quedarà a l'app.
  if (window.gwrite && gwrite.pintaCalendari) { try { gwrite.pintaCalendari(); } catch (e) {} }
  const year = _cal2Year, month = _cal2Month;
  const titleEl = document.getElementById('cal2MonthTitle');
  if (!titleEl) return;
  titleEl.textContent = MESOS_CA[month] + ' ' + year;
  document.getElementById('cal2RightTitle').textContent = 'Events de ' + MESOS_CA[month];

  // Events locals d'aquest mes
  const localEvents = [...cal2LoadEvents(year - 1), ...cal2LoadEvents(year)]
    .filter(e => _evTocaMes(e, year, month))
    .sort((a,b) => a.data.localeCompare(b.data));

  // GCal d'aquest mes (del cache per mes, si ja el tenim)
  const gcalKey = year + '-' + month;
  const gcalCached = _cal2GCalCache[gcalKey] || [];
  const allEvents = _mergeEvents(localEvents, gcalCached);

  _renderCal2Legend();
  _renderCal2Grid(year, month, allEvents);
  _renderCal2EventList(allEvents);
  _renderCal2Agendar();
  _pintaCal2Dia();
  _loadGCalEvents(year, month);
}

function _renderCal2Legend() {
  const cats = cal2LoadCats();
  document.getElementById('cal2Legend').innerHTML = cats.map(c =>
    `<span class="cal2-legend-dot" style="background:${c.color}"></span>${escapeHtml(c.nom)}`
  ).join('');
}

// Cache de GCal per mes (clau "year-month") i token de navegació

async function _loadGCalEvents(year, month) {
  if (!config.scriptUrl) return;
  const gcalKey = year + '-' + month;
  // Si ja tenim aquest mes en cache i és recent (< 2 min), no recarreguis
  const cached = _cal2GCalCacheMeta[gcalKey];
  if (cached && Date.now() - cached < 120000) return;

  try {
    // El mes ja es veu amb el que hi ha al navegador: el Google arriba al darrere, sense vel.
    const r = await appsScriptGet({ action: 'getGCalEvents', year, month: month + 1, _fons: true });
    if (r.ok && r.events) {
      // Treu els events que hem escrit NOSALTRES al Google: si no, es veurien
      // dos cops (el de l'app i el mateix tornant de Google).
      try { if (window.gwrite) r.events = window.gwrite.filtraPropis(r.events); } catch (e) {}
      // SEMPRE desa al cache (encara que l'usuari ja no miri aquest mes)
      _cal2GCalCache[gcalKey]     = r.events;
      _cal2GCalCacheMeta[gcalKey] = Date.now();
      try { localStorage.setItem('gcal_' + gcalKey, JSON.stringify(r.events)); } catch(e) {}
      // Re-renderitza la graella NOMÉS si encara estem veient aquest mes
      if (_cal2Year === year && _cal2Month === month) {
        /* ⚠ LES COLÒNIES QUE DESAPAREIXIEN DEL MES (14/11/2026). Aquí es
           tornaven a buscar els events del mes mirant només el DIA D'INICI, i
           `renderCalendari` mira si el TOQUEN: una sortida del 30 de novembre
           al 2 de desembre es pintava al desembre i, un segon després —quan
           contestava el Google Calendar—, se n'anava. Ara és la mateixa
           expressió als dos llocs. */
        const localEvents = [...cal2LoadEvents(year - 1), ...cal2LoadEvents(year)]
          .filter(e => _evTocaMes(e, year, month))
          .sort((a,b) => a.data.localeCompare(b.data));
        const allEvents = _mergeEvents(localEvents, r.events);
        _renderCal2Grid(year, month, allEvents);
        _renderCal2EventList(allEvents);
      }
      // El Google arriba tard: si la finestra d'un dia d'aquest mes és oberta, que hi surti.
      _pintaCal2Dia();
    } else {
      /* ⚠ L'AVÍS QUE ES VA POSAR ERA CODI MORT.

         Trobat a la segona auditoria (8/9/2026). L'avís del 6/9 es va posar
         al `catch`, però `appsScriptGet` NO llança mai: quan alguna cosa va
         malament retorna {ok:false, error:…}. O sigui que la branca d'error
         no s'hi arribava amb cap dels cinc modes d'avaria, i la mestra
         seguia veient el mes amb només les cites que havia posat a l'app,
         convençuda que no en tenia cap més al Google.

         Ara es mira el que de debò passa: `!r.ok`. */
      _gcalAvisaError(r && r.error);
    }
  } catch(e) {
    // Per si un dia sí que llança (un JSON impossible de llegir, per exemple)
    _gcalAvisaError(e && e.message);
  }
}
/* L'avís, un sol cop per sessió: si el Google no va, no va tot el dia, i
   repetir-ho a cada mes que es mira només faria nosa. */
function _gcalAvisaError(motiu) {
  if (_gcalAvisat) return;
  _gcalAvisat = true;
  showToast('No he pogut llegir el teu Google Calendar: ' + errorHuma(motiu || 'no ha respost') +
            ' El que veus són només les cites que has posat aquí.', 'error');
}
let _gcalAvisat = false;

function _mergeEvents(local, gcal) {
  // Combina locals + GCal, ordenats per data
  return [...local, ...gcal].sort((a,b) => (a.data + (a.hora||'')).localeCompare(b.data + (b.hora||'')));
}

function _updateGCalIndicator(count) { /* silenced */ }

function _renderCal2Grid(year, month, events) {
  const grid    = document.getElementById('cal2Grid');
  if (!grid) return;
  const today   = new Date();
  const first   = new Date(year, month, 1);
  const daysInM = new Date(year, month+1, 0).getDate();
  const startCol = (first.getDay() + 6) % 7;

  /* Els events que toquen aquest mes, encara que comencin al mes d'abans:
     unes colonies del 30 al 2 han de sortir tots quatre dies. */
  const monthEvents = events.filter(e => _evTocaMes(e, year, month));

  const byDay = {};
  const _ds = d => year + '-' + String(month + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  const _diesM = new Date(year, month + 1, 0).getDate();
  monthEvents.forEach(e => {
    for (let d = 1; d <= _diesM; d++) {
      if (!_evTocaDia(e, _ds(d))) continue;
      if (!byDay[d]) byDay[d] = [];
      byDay[d].push(e);
    }
  });

  let html = '';
  for (let i=0; i<startCol; i++) html += '<div class="cal2-cell cal2-cell-empty"></div>';

  for (let day=1; day<=daysInM; day++) {
    const isToday   = today.getFullYear()===year && today.getMonth()===month && today.getDate()===day;
    const isWeekend = ((startCol+day-1)%7) >= 5;
    const evs       = byDay[day] || [];
    html += `<div class="cal2-cell${isToday?' cal2-cell-today':''}${isWeekend?' cal2-cell-weekend':''}" onclick="obreCal2Dia(${year},${month+1},${day})">
      <div class="cal2-cell-num">${day}</div>`;
    evs.slice(0,3).forEach(e => {
      const cat      = e.fromGCal ? { color: e.calColor||'#4285F4' } : cal2CatById(e.catId);
      const dotClick = e.fromGCal ? '' : `onclick="event.stopPropagation();openCal2EventEdit('${_idJs(e.id)}')"`;
      html += `<div class="cal2-event-dot${e.fromGCal?' cal2-dot-gcal':''}" style="background:${cat.color}" title="${escapeHtml(e.titol)}" ${dotClick}>${escapeHtml(e.titol)}</div>`;
    });
    if (evs.length > 3) html += `<div class="cal2-event-more">+${evs.length-3} més</div>`;
    html += '</div>';
  }
  const total = startCol + daysInM;
  for (let i=total%7; i!==0 && i<7; i++) html += '<div class="cal2-cell cal2-cell-empty"></div>';
  grid.innerHTML = html;
}

function _renderCal2EventList(events) {
  const list = document.getElementById('cal2EventList');
  /* ⚠ Els events amb una data que no es pot llegir («31/02», un text) no
     sortien a la graella pero SI a la llista del mes: la mestra el veia
     apuntat i no el trobava enlloc del calendari (auditoria 6/9/2026). Ara
     surten marcats, perque els pugui arreglar. */
  events = (events || []).map(e => {
    const d = new Date(e.data);
    return (!e.data || isNaN(d.getTime())) ? Object.assign({}, e, { _dataDolenta: true }) : e;
  });
  if (!events.length) { list.innerHTML='<p class="fitxa-empty-field" style="padding:12px">Cap event aquest mes.</p>'; return; }
  list.innerHTML = events.map(e => _cal2EvItemHtml(e)).join('');
}

/* Una línia de la llista d'events: la del mes (a la dreta del calendari) i
   la de la finestra d'un dia (`obreCal2Dia`). La mateixa a tots dos llocs, perquè
   un event es vegi i s'obri igual el miris des d'on el miris. */
function _cal2EvItemHtml(e) {
  const cat = cal2CatById(e.catId);
  const dat = new Date(e.data);
  let diaStr = e._dataDolenta
    ? ('⚠ Data que no s’entén: ' + (e.data || 'buida') + ' — obre l’event i posa-li el dia')
    : dat.toLocaleDateString('ca-ES', { day:'numeric', month:'long' });
  // Un event de mes d'un dia ho ha de dir: "del 3 al 5 de maig"
  if (e.dataFi && e.dataFi > e.data) {
    const df = new Date(e.dataFi);
    const mateixAny = df.getFullYear() === dat.getFullYear();
    const mateixMes = df.getMonth() === dat.getMonth() && mateixAny;
    /* L'any hi va sempre que el tram en travessi un: sense això, un «Fins
       al dia» amb l'any mal teclejat es llegia igual que un de bo (segona
       auditoria, 8/9/2026). */
    const fmt = { day:'numeric', month:'long' };
    if (!mateixAny) fmt.year = 'numeric';
    diaStr = 'del ' + (mateixMes ? dat.getDate() : dat.toLocaleDateString('ca-ES', fmt)) +
             ' al ' + df.toLocaleDateString('ca-ES', fmt);
  }
  const isGCal   = !!e.fromGCal;
  const barColor = isGCal ? (e.calColor || '#4285F4') : cat.color;
  const titColor = isGCal ? (e.calColor || '#4285F4') : cat.color;
  const catLabel = isGCal ? (e.calNom || 'Google Calendar') : cat.nom;
  const onClick  = isGCal ? '' : `onclick="openCal2EventEdit('${_idJs(e.id)}')"`;
  return `<div class="cal2-ev-item${isGCal?' cal2-ev-gcal':''}" ${onClick} style="${isGCal?'':'cursor:pointer'}">
    <div class="cal2-ev-item-bar" style="background:${barColor}"></div>
    <div class="cal2-ev-item-body">
      <div class="cal2-ev-item-titol" style="color:${titColor}">${escapeHtml(e.titol)}${isGCal?'<svg class="cal2-gcal-icon" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><path fill="#4285F4" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#34A853" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#EA4335" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>':''}</div>
      <div class="cal2-ev-item-meta">${diaStr}${e.hora?' · '+escapeHtml(e.hora):''} · <strong>${escapeHtml(catLabel)}</strong></div>
      ${e.desc?`<div class="cal2-ev-item-desc">${escapeHtml(e.desc)}</div>`:''}
      ${e.link?`<a class="cal2-ev-item-link" href="${_enllacSegur(e.link)}" target="_blank" onclick="event.stopPropagation()">🔗 Enllaç</a>`:''}
    </div>
  </div>`;
}

function _renderCal2Agendar() {
  const items = cal2LoadAgendar();
  const list  = document.getElementById('cal2AgendarList');
  if (!items.length) { list.innerHTML=''; return; }
  list.innerHTML = items.map((item,i) =>
    `<div class="cal2-agendar-item">
      <span class="cal2-agendar-bullet">•</span>
      <div class="cal2-agendar-body">
        <strong>${escapeHtml(item.titol)}</strong>
        ${item.desc?` · <span style="font-style:italic;color:var(--text-muted)">${escapeHtml(item.desc)}</span>`:''}
      </div>
      <button class="cal2-agendar-del" onclick="deleteCal2Agendar(${i})" title="Eliminar">×</button>
    </div>`
  ).join('');
}

/* Navegació */
function cal2PrevMonth() { _cal2Month--; if(_cal2Month<0){_cal2Month=11;_cal2Year--;} renderCalendari(); }
function cal2NextMonth() { _cal2Month++; if(_cal2Month>11){_cal2Month=0;_cal2Year++;} renderCalendari(); }
function cal2Today()     { _cal2Year=new Date().getFullYear(); _cal2Month=new Date().getMonth(); renderCalendari(); }

/* --- Modal event --- */
function _fillCal2Select() {
  const sel = document.getElementById('cal2EvGrup');
  const cur = sel.value;
  sel.innerHTML = cal2LoadCats().map(c =>
    `<option value="${c.id}"${c.id===cur?' selected':''}>${escapeHtml(c.nom)}</option>`
  ).join('');
}

function openCal2EventForDay(year, month, day) {
  const dateStr = year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
  openCal2Event(null, dateStr);
}
function openCal2EventEdit(id) { openCal2Event(id); }

/* ============================================================
   EL QUE HI HA APUNTAT UN DIA (en Pol, 30/11/2026)
   ------------------------------------------------------------
   «Necessito que en el calendari mensual quan cliquis un dia, se t'obri un
   popup amb tots els esdeveniments apuntats en aquell dia i a sota un botó
   per afegir-ne un de nou.»

   Abans, clicar un dia obria directament «Nou event», i a la casella només
   hi caben tres events («+2 més»): els altres no es podien veure des de la
   graella. Ara clicar el dia obre aquesta finestra amb TOTS els d'aquell dia
   —els de l'app i els del Google Calendar, i els de més d'un dia que el
   toquen—, i a sota «+ Afegir un event», amb el dia ja posat.

   Clicar l'etiqueta d'un event a la graella encara l'obre directament.

   La finestra va abans de la de l'event a l'index.html: si des d'aquí se'n
   obre un, queda per sobre, i en desar-lo o tancar-lo es torna aquí, amb la
   llista ja posada al dia (`renderCalendari` la repinta).
   ============================================================ */
let _cal2DiaObert = null;            // 'AAAA-MM-DD' del dia que s'està mirant, o null

function _cal2DiaStr(year, month, day) {
  return year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
}

/* Tots els events que toquen aquell dia: els de l'app (també els que van
   començar l'any d'abans: unes colònies de cap d'any) i els del Google, que
   ja són a la memòria del mes. */
function _cal2EventsDelDia(ds) {
  const y = parseInt(ds.slice(0, 4), 10), m = parseInt(ds.slice(5, 7), 10) - 1;
  const locals = [...cal2LoadEvents(y - 1), ...cal2LoadEvents(y)].filter(e => _evTocaDia(e, ds));
  const google = (_cal2GCalCache[y + '-' + m] || []).filter(e => _evTocaDia(e, ds));
  return _mergeEvents(locals, google);
}

function obreCal2Dia(year, month, day) {
  _cal2DiaObert = _cal2DiaStr(year, month, day);
  _pintaCal2Dia();
  document.getElementById('cal2DiaOverlay').classList.add('open');
}

function closeCal2Dia() {
  _cal2DiaObert = null;
  document.getElementById('cal2DiaOverlay').classList.remove('open');
}

function cal2DiaAfegeix() {
  if (!_cal2DiaObert) return;
  openCal2Event(null, _cal2DiaObert);
}

function _pintaCal2Dia() {
  const ds = _cal2DiaObert;
  if (!ds) return;
  const titol = document.getElementById('cal2DiaTitol');
  const sub   = document.getElementById('cal2DiaSub');
  const llista = document.getElementById('cal2DiaLlista');
  if (!titol || !llista) return;
  const dt = new Date(ds + 'T12:00:00');
  const nom = dt.toLocaleDateString('ca-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  titol.textContent = nom.charAt(0).toUpperCase() + nom.slice(1);
  let evs = [];
  try { evs = _cal2EventsDelDia(ds); } catch (e) { evs = []; }
  if (sub) sub.textContent = !evs.length ? 'Res apuntat' : (evs.length === 1 ? '1 event' : evs.length + ' events');
  llista.innerHTML = evs.length
    ? evs.map(e => _cal2EvItemHtml(e)).join('')
    : '<p class="fitxa-empty-field" style="padding:8px 0">No hi ha res apuntat aquest dia.</p>';
}

function openCal2Event(id, prefillDate) {
  _cal2EditEventId = id || null;
  document.getElementById('cal2EventModalTitle').textContent = id ? 'Editar event' : 'Nou event';
  document.getElementById('cal2EvDelBtn').style.display = id ? 'inline-flex' : 'none';
  _fillCal2Select();
  if (id) {
    /* Es busquen cinc anys, no tres: un event mogut lluny (o unes colonies de
       cap d any) es podia quedar fora de la finestra i no es trobava. */
    const ev = [_cal2Year-2,_cal2Year-1,_cal2Year,_cal2Year+1,_cal2Year+2]
      .flatMap(y=>cal2LoadEvents(y)).find(e=>e.id===id);
    /* ⚠ SI NO ES TROBAVA, EL FORMULARI ES QUEDAVA AMB L EVENT ANTERIOR.

       Trobat a l auditoria del 6/9/2026: `if (ev)` i prou. Amb un event que
       no hi era, la finestra s obria amb el titol i la data de l ultim que
       s hagues editat, pero amb l id del que no existeix: desant-lo, se n
       creava un de nou amb les dades d un altre. */
    if (!ev) {
      showToast('Aquest event ja no hi és. Potser l’has esborrat en un altre dispositiu.', 'error');
      renderCalendari();
      return;
    }
    if (ev) {
      document.getElementById('cal2EvTitol').value = ev.titol||'';
      document.getElementById('cal2EvData').value  = ev.data||'';
      { const _df=document.getElementById('cal2EvDataFi'); if(_df) _df.value = ev.dataFi||''; }
      document.getElementById('cal2EvHora').value  = ev.hora||'';
      { const _hf=document.getElementById('cal2EvHoraFi'); if(_hf) _hf.value = ev.horaFi||''; }
      document.getElementById('cal2EvGrup').value  = ev.catId||'';
      document.getElementById('cal2EvDesc').value  = ev.desc||'';
      document.getElementById('cal2EvLink').value  = ev.link||'';
    }
  } else {
    document.getElementById('cal2EvTitol').value = '';
    document.getElementById('cal2EvData').value  = prefillDate||(_cal2Year+'-'+String(_cal2Month+1).padStart(2,'0')+'-01');
    { const _df=document.getElementById('cal2EvDataFi'); if(_df) _df.value = ''; }
    document.getElementById('cal2EvHora').value  = '';
    { const _hf=document.getElementById('cal2EvHoraFi'); if(_hf) _hf.value = ''; }
    document.getElementById('cal2EvDesc').value  = '';
    document.getElementById('cal2EvLink').value  = '';
  }
  document.getElementById('cal2EventOverlay').classList.add('open');
  setTimeout(()=>document.getElementById('cal2EvTitol').focus(),100);
}

function closeCal2Event() { document.getElementById('cal2EventOverlay').classList.remove('open'); }

function saveCal2Event() {
  const titol = document.getElementById('cal2EvTitol').value.trim();
  /* Abans no feia res i no deia res: el botó semblava espatllat. */
  if (!titol) { showToast('Posa-li un títol a la cita', 'error'); document.getElementById('cal2EvTitol').focus(); return; }
  const data  = document.getElementById('cal2EvData').value; if(!data){showToast('Cal posar una data','error');return;}
  const year  = parseInt(data.split('-')[0]);
  const evs   = cal2LoadEvents(year);
  /* ⚠ L'hora final s'omplia en editar l'event, però no es llegia mai en
     desar-lo: el camp existia i no servia de res (auditoria 6/9/2026). */
  const _hf = document.getElementById('cal2EvHoraFi');
  /* ⚠ LES COLÒNIES QUE NO CABIEN AL CALENDARI.

     Trobat a l'auditoria del 6/9/2026: un event només podia ser d'un dia. Les
     colònies, una sortida de dos dies o una setmana cultural s'havien de posar
     dia per dia, i llavors ni el planning ni els avisos les entenien com una
     sola cosa. Ara hi ha un «Fins al dia» opcional: si s'omple, l'event surt
     tots els dies del tram. */
  const _dfEl = document.getElementById('cal2EvDataFi');
  let dataFi = _dfEl ? String(_dfEl.value || '').trim() : '';
  if (dataFi && dataFi < data) {
    showToast('El dia final no pot ser abans del dia d\'inici.', 'error');
    if (_dfEl) _dfEl.focus();
    return;
  }
  /* ⚠ UN ANY MAL TECLEJAT PINTAVA MIG CALENDARI DE COLÒNIES.

     Segona auditoria (8/9/2026). No hi havia cap límit de durada: escriure
     2027 on tocava 2026 al «Fins al dia» omplia TOTS els mesos que hi ha pel
     mig, i des del calendari no es veia què havia passat perquè el text del
     tram no diu mai l'any. Es demana confirmació a partir de 31 dies —una
     setmana cultural o unes colònies no hi arriben mai, i unes vacances
     llargues sí que es poden confirmar. */
  /* Un any de tres xifres o de cinc es sempre una badada de teclat, i l event
     se n anava a un racó del calendari on no es tornava a trobar mai (segona
     auditoria, 8/9/2026). */
  const _any = parseInt(String(data).split('-')[0], 10);
  if (!(_any >= 2000 && _any <= 2100)) {
    showToast('L\'any «' + _any + '» no sembla bo. Repassa la data: si el deso així, ' +
              'l\'event anirà a parar a un racó del calendari on no el trobaràs.', 'error');
    const _d = document.getElementById('cal2EvData'); if (_d) _d.focus();
    return;
  }
  if (dataFi) {
    const _dies = Math.round((new Date(dataFi) - new Date(data)) / 86400000);
    if (_dies > 31) {
      const _f = d => new Date(d).toLocaleDateString('ca-ES',
        { day:'numeric', month:'long', year:'numeric' });
      if (!confirm('Aquest event duraria ' + _dies + ' dies: del ' + _f(data) + ' al ' +
                   _f(dataFi) + '.\n\nSegur que el «Fins al dia» és aquest? ' +
                   'Sovint és un any mal teclejat.\n\nVols desar-lo igualment?')) {
        if (_dfEl) _dfEl.focus();
        return;
      }
    }
  }
  if (dataFi === data) dataFi = '';        // un sol dia: no cal guardar-ho
  const obj   = { titol, data, dataFi, hora:document.getElementById('cal2EvHora').value.trim(), horaFi:(_hf ? _hf.value.trim() : ''), catId:document.getElementById('cal2EvGrup').value, desc:document.getElementById('cal2EvDesc').value.trim(), link:document.getElementById('cal2EvLink').value.trim() };
  if (_cal2EditEventId) {
    /* ⚠ CANVIAR UN EVENT D'ANY EL DUPLICAVA.
       Els events es guarden per any. En moure'l del 15/9/2026 al 10/5/2027
       s'afegia al 2027 i el del 2026 es quedava on era: el mateix event
       sortia dos cops al calendari. Ara es treu de tots els anys que el
       puguin tenir abans de desar-lo al que li toca. */
    [year-1, year, year+1, _cal2Year-1, _cal2Year, _cal2Year+1].forEach(y => {
      if (y === year) return;
      const altres = cal2LoadEvents(y);
      const nets = altres.filter(e => e.id !== _cal2EditEventId);
      if (nets.length !== altres.length) cal2SaveEvents(y, nets);
    });
    const idx = evs.findIndex(e=>e.id===_cal2EditEventId);
    if (idx!==-1) evs[idx]={...evs[idx],...obj};
    else evs.push({id:_cal2EditEventId,...obj});
  } else { evs.push({id:Date.now().toString(),...obj}); }
  cal2SaveEvents(year,evs); closeCal2Event(); renderCalendari();
  renderPlanning(); // refresca el planning perquè l'event hi aparegui de seguida
}

function deleteCal2Event() {
  if(!_cal2EditEventId||!confirm('Eliminar aquest event?'))return;
  /* ⚠ DEIA QUE L'HAVIA ESBORRAT I NO L'ESBORRAVA.

     Segona auditoria (8/9/2026). Aquí es netejaven tres anys (±1) i, en
     canvi, `openCal2Event` en busca cinc (±2) a posta —perquè un event pot
     ser lluny del mes que s'està mirant. Amb un event trobat a dos anys de
     distància, l'app el treia de la pantalla, deia que estava fet, i en
     refrescar hi tornava a ser. Les dues finestres han de ser la mateixa. */
  [_cal2Year-2,_cal2Year-1,_cal2Year,_cal2Year+1,_cal2Year+2].forEach(y=>{ cal2SaveEvents(y,cal2LoadEvents(y).filter(e=>e.id!==_cal2EditEventId)); });
  closeCal2Event(); renderCalendari();
  renderPlanning(); // refresca el planning perquè l'event hi desaparegui
}

/* --- Modal agendar --- */
function openCal2Agendar()  { document.getElementById('cal2AgTitol').value=''; document.getElementById('cal2AgDesc').value=''; document.getElementById('cal2AgendarOverlay').classList.add('open'); setTimeout(()=>document.getElementById('cal2AgTitol').focus(),100); }
function closeCal2Agendar() { document.getElementById('cal2AgendarOverlay').classList.remove('open'); }
function saveCal2Agendar()  {
  const titol=document.getElementById('cal2AgTitol').value.trim();
  if(!titol){ showToast('Posa-li un títol', 'error'); document.getElementById('cal2AgTitol').focus(); return; }
  const items=cal2LoadAgendar(); items.push({id:Date.now().toString(),titol,desc:document.getElementById('cal2AgDesc').value.trim()});
  cal2SaveAgendar(items); closeCal2Agendar(); _renderCal2Agendar();
}
function deleteCal2Agendar(i) { const a=cal2LoadAgendar(); a.splice(i,1); cal2SaveAgendar(a); _renderCal2Agendar(); }

/* --- Modal categories --- */
function openCal2Categories() {
  _renderCal2CatList();
  document.getElementById('cal2CatNom').value='';
  document.getElementById('cal2CatColor').value='#8B5CF6';
  document.getElementById('cal2CatOverlay').classList.add('open');
}
function closeCal2Categories() {
  document.getElementById('cal2CatOverlay').classList.remove('open');
  renderCalendari();
}
function _renderCal2CatList() {
  const cats = cal2LoadCats();
  document.getElementById('cal2CatList').innerHTML = cats.map((c, i) => {
    const usats = _cal2QuantsEvents(c.id);
    return `<div class="cal2-cat-fila">
      <input type="color" class="cal2-cat-color" value="${c.color}"
             title="Canviar el color"
             onchange="updateCal2Cat(${i}, 'color', this.value)">
      <input type="text" class="modal-input cal2-cat-nom" value="${escapeHtml(c.nom)}"
             placeholder="Nom de la categoria"
             onchange="updateCal2Cat(${i}, 'nom', this.value)">
      <span class="cal2-cat-us" title="Events que la fan servir">${usats || ''}</span>
      ${cats.length > 1
        ? `<button class="cal2-agendar-del" onclick="deleteCal2Cat(${i})" title="Eliminar">×</button>`
        : '<span class="cal2-cat-us"></span>'}
    </div>`;
  }).join('');
}

// Canviar el nom o el color d'una entrada de la llegenda
function updateCal2Cat(i, camp, valor) {
  const cats = cal2LoadCats();
  if (!cats[i]) return;
  if (camp === 'nom') {
    const net = (valor || '').trim();
    if (!net) { _renderCal2CatList(); return; }   // no deixem noms buits
    cats[i].nom = net;
  } else {
    cats[i].color = valor;
  }
  cal2SaveCats(cats);
  _renderCal2CatList();
  try { renderCalendari(); } catch (e) {}
}
function addCal2Category() {
  const nom = document.getElementById('cal2CatNom').value.trim();
  if(!nom){ showToast('Posa-li un nom a la categoria', 'error'); document.getElementById('cal2CatNom').focus(); return; }
  const color = document.getElementById('cal2CatColor').value;
  const cats = cal2LoadCats();
  cats.push({ id: Date.now().toString(), nom, color });
  cal2SaveCats(cats); _renderCal2CatList();
  document.getElementById('cal2CatNom').value='';
}
function deleteCal2Cat(i) {
  const cats = cal2LoadCats();
  if (cats.length <= 1) return;
  const cat = cats[i];
  if (!cat) return;
  // Els events no s'esborren, pero es quedarien sense color ni nom: val mes
  // dir-ho abans que trobar-s'ho despres.
  const usats = _cal2QuantsEvents(cat.id);
  if (usats > 0) {
    const msg = 'Hi ha ' + usats + ' event' + (usats > 1 ? 's' : '') + ' amb la categoria "' + cat.nom + '".\n\n' +
      'Si l\'esborres, aquests events NO es perden, però es quedaran sense categoria (en gris).\n\n' +
      'Vols eliminar-la igualment?';
    if (!confirm(msg)) return;
  }
  cats.splice(i, 1);
  cal2SaveCats(cats);
  _renderCal2CatList();
  try { renderCalendari(); } catch (e) {}
}

/* ============================================================
   TASQUES
   localStorage: tasques → [ { id, titol, desc, cat, data, feta, ts } ]
   Google Tasks: via Apps Script (getGoogleTasks)
   ============================================================ */

/* ⚠ LES CATEGORIES DE TASQUES ERAN LES D'EN POL, PER A TOTHOM.

   En Pol, 28/9/2026, en instal·lar l'app a l'Aida i a la Laura: «a les
   tasques els hi surten les meves categories (tutor, comunicació…). Això no
   pot ser». Estaven escrites a mà aquí i a l'index.html, o sigui que cada
   mestra heretava les seves: una especialista veia «Tutoria», que no en té.

   Ara cada mestra té les SEVES: comença sense cap i se'n fa les que vulgui.
   Van amb els altres ajustos propis (`saveAjustosPropis`), o sigui que la
   segueixen de navegador en navegador i NO calia cap acció nova al servidor.

   Les que ja estan en ús a les seves tasques hi surten encara que no les
   hagi declarat: així a qui ja en tenia (en Pol) no li desapareix res. */
const TQ_CATS_CLAU = 'tq_cats';
const TQ_COLORS = [
  { color: '#8B5CF6', bg: '#EDE9FE' }, { color: '#3B82F6', bg: '#DBEAFE' },
  { color: '#059669', bg: '#D1FAE5' }, { color: '#D97706', bg: '#FEF3C7' },
  { color: '#DB2777', bg: '#FCE7F3' }, { color: '#0369A1', bg: '#E0F2FE' },
  { color: '#B91C1C', bg: '#FEE2E2' }, { color: '#6B7280', bg: '#F3F4F6' },
];
/* El color surt del nom: la mateixa categoria té sempre el mateix color,
   encara que en canviï l'ordre o se n'esborri una del mig. */
function _tqColor(clau) {
  let h = 0;
  for (let i = 0; i < clau.length; i++) h = ((h * 31) + clau.charCodeAt(i)) | 0;
  return TQ_COLORS[Math.abs(h) % TQ_COLORS.length];
}
function _tqClau(nom) {
  return String(nom || '').trim().toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
function tqCatsLlegeix() {
  let seves = [];
  try { seves = JSON.parse(localStorage.getItem(TQ_CATS_CLAU) || '[]'); } catch (e) { seves = []; }
  if (!Array.isArray(seves)) seves = [];
  return seves.filter(c => c && c.clau && c.nom);
}
function tqCatsDesa(llista) {
  try { localStorage.setItem(TQ_CATS_CLAU, JSON.stringify(llista)); } catch (e) {}
  if (typeof _ajustosDesa === 'function') _ajustosDesa();
}
/* Les tres d'abans, perquè a qui ja les tenia no se li vegin escrites a
   mitges («Comunicacio» sense accent). Només són un rètol: si les vol
   canviar o treure, ho fa com amb qualsevol altra. */
const TQ_NOMS_VELLS = { tutoria: 'Tutoria', comunicacio: 'Comunicació', altres: 'Altres' };

/* Les seves + les que ja estiguin en ús a alguna tasca. */
function tqCatsTotes() {
  const out = tqCatsLlegeix().slice();
  const teEs = c => out.some(x => x.clau === c);
  let items = [];
  try { items = tqLoad(); } catch (e) { items = []; }
  items.forEach(t => {
    const c = String(t.cat || '').trim();
    if (c && !teEs(c)) {
      out.push({ clau: c, nom: TQ_NOMS_VELLS[c] || (c.charAt(0).toUpperCase() + c.slice(1).replace(/-/g, ' ')),
                 heretada: true });
    }
  });
  return out;
}
/* Compatible amb el codi que feia `TQ_CATS[t.cat]`: ara es calcula. */
const TQ_CATS = new Proxy({}, {
  get(_, clau) {
    if (typeof clau !== 'string') return undefined;
    const c = tqCatsTotes().find(x => x.clau === clau);
    if (!c) return undefined;
    return Object.assign({ nom: c.nom }, _tqColor(c.clau));
  },
  has(_, clau) { return tqCatsTotes().some(x => x.clau === clau); },
});

let _tqFilter     = 'all';
let _tqEditId     = null;

/* ⚠ Llegir el que hi ha al navegador no pot fer caure la pantalla.

   Trobat a l'auditoria del 6/9/2026: amb la clau `tasques` malmesa —i les
   claus no porten prefix, o sigui que hi pot escriure una altra app del
   mateix domini— aquest `JSON.parse` llançava, i com que d'aquí en pengen
   la pantalla de Tasques i els recordatoris d'Inici, clicar «Tasques» al
   menú deixava de fer res i tornava a sortir el «Pas 1: configura la
   connexió», com si la mestra no estigués connectada.

   Ara, si el que hi ha no s'entén, es fa servir una llista buida (i el que
   hi hagués es guarda a part per si algun dia s'ha de mirar). */
function tqLoad() {
  const cru = localStorage.getItem('tasques');
  if (!cru) return [];
  try {
    const v = JSON.parse(cru);
    /* ⚠ UNA ENTRADA NUL·LA DEIXAVA LA PANTALLA DE TASQUES EN BLANC.

       Segona auditoria (8/9/2026): amb un `null` dins de la llista, el
       primer `t.feta` de `_renderTqList` llançava i la pàgina es quedava
       buida, sense cap tasca i sense dir res. Un `null` s hi pot colar per
       una sincronitzacio a mig fer o per una copia vella; el que no pot
       passar es que se n endugui la pantalla sencera. */
    return Array.isArray(v) ? v.filter(t => t && typeof t === 'object') : [];
  } catch (e) {
    try { localStorage.setItem('tasques_malmes', cru); } catch (x) {}
    return [];
  }
}
function tqSave(items) {
  /* Si el navegador és ple, `setItem` llança. Abans es perdia aquí i la
     tasca no arribava ni al navegador ni al full, sense dir res. */
  try { localStorage.setItem('tasques', JSON.stringify(items)); }
  catch (e) {
    showToast('No hi cap res més en aquest navegador. La tasca no s\'ha desat aquí, però provaré de desar-la al full.', 'error');
  }
  _tqSaveToSheets();
  _rescheduleIfNeeded();
}

/* --- Render --- */
function renderTasques() {
  tqRenderFiltres();      // les categories són de cada mestra: es pinten aquí
  _renderTqList();
  loadGoogleTasks();
  updateTasquesBadge();
}

function _renderTqList() {
  const all  = [...tqLoad(), ...(_gtaskVirtuals||[])];
  let items;
  if (_tqFilter === 'fetes')   items = all.filter(t => t.feta && !t.fromGoogle);
  else if (_tqFilter === 'all') items = all.filter(t => !t.feta);
  else items = all.filter(t => !t.feta && t.cat === _tqFilter);

  // Ordena: primer les que tenen data límit (les més properes primer), després les sense
  items.sort((a,b) => {
    if (a.data && b.data) return a.data.localeCompare(b.data);
    if (a.data) return -1;
    if (b.data) return 1;
    return b.ts - a.ts;
  });

  const list  = document.getElementById('tasquesList');
  const fetes = all.filter(t => t.feta && !t.fromGoogle).length;
  const pend  = all.filter(t => !t.feta).length;

  // Comptadors als botons de filtre
  document.querySelectorAll('.tq-filter').forEach(btn => {
    const cat = btn.dataset.cat;
    let count;
    if (cat === 'all')   count = pend;
    else if (cat === 'fetes') count = fetes;
    else count = all.filter(t => !t.feta && t.cat === cat).length;
    btn.dataset.count = count;
    const badge = count > 0 ? ` <span class="tq-badge">${count}</span>` : '';
    btn.innerHTML = (cat==='fetes'?'✓ Fetes':btn.textContent.replace(/\s*\d+$/,'').trim()) + badge;
  });

  // Botó netejar llista (només a "fetes" i si n'hi ha)
  const netejaBtnEl = document.getElementById('tqNeteja');
  if (netejaBtnEl) netejaBtnEl.style.display = (_tqFilter === 'fetes' && fetes > 0) ? 'inline-flex' : 'none';

  if (!items.length) {
    list.innerHTML = `<div class="tasques-empty">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" width="40" height="40"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
      <p>${_tqFilter === 'fetes' ? 'Cap tasca completada.' : 'Cap tasca pendent. Bon treball!'}</p>
    </div>`;
    return;
  }

  list.innerHTML = items.map(t => {
    const cat     = TQ_CATS[t.cat] || { nom: "", color: "#6B7280", bg: "#F3F4F6" };
    const today   = new Date().toISOString().split('T')[0];
    const vencuda = t.data && t.data < today && !t.feta;
    const avui    = t.data === today && !t.feta;
    /* ⚠ LES DATES SENSE ANY.
       Una tasca del 2027 es veia igual que una d'aquest curs: «3 de maig», i
       prou. Ara, quan NO es d'aquest any, hi va l'any (auditoria 6/9/2026). */
    let dataStr = '';
    if (t.data) {
      const _d = new Date(t.data);
      if (!isNaN(_d.getTime())) {
        const _mateixAny = _d.getFullYear() === new Date().getFullYear();
        dataStr = _d.toLocaleDateString('ca-ES',
          _mateixAny ? { day:'numeric', month:'long' } : { day:'numeric', month:'long', year:'numeric' });
      }
    }
    const isGoogle  = !!t.fromGoogle;
    const itemClick = isGoogle ? '' : `onclick="openTasca('${_idJs(t.id)}')"`;
    // Les de Google ara també es poden marcar: es marquen al Google Tasks.
    const checkClick = isGoogle ? `toggleGTask('${t.id}')` : `toggleTasca('${t.id}')`;
    return `<div class="tq-item${t.feta?' tq-item-feta':''}${vencuda?' tq-item-vencuda':''}${isGoogle?' tq-item-google':''}" ${itemClick}>
      <button class="tq-check${t.feta?' tq-check-done':''}" onclick="event.stopPropagation();${checkClick}" title="${t.feta?'Desfer':'Marcar com a feta'}">
        ${(isGoogle && !t.feta)?`<svg class="gtq-gicon-sm" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><path fill="#4285F4" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#34A853" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#EA4335" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`:(t.feta?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6L9 17l-5-5"/></svg>':'')}
      </button>
      <div class="tq-item-body">
        <div class="tq-item-titol">${escapeHtml(t.titol == null || t.titol === '' ? '(sense títol)' : t.titol)}</div>
        ${(t.desc != null && t.desc !== '')?`<div class="tq-item-desc">${escapeHtml(t.desc)}</div>`:''}
        <div class="tq-item-meta">
          ${cat.nom?`<span class="tq-cat-pill" style="background:${cat.bg};color:${cat.color}">${escapeHtml(cat.nom)}</span>`:""}
          ${t.data?`<span class="tq-data${vencuda?' tq-data-vencuda':''}${avui?' tq-data-avui':''}">${vencuda?'⚠ ':''}${avui?'⏰ ':''}${dataStr}</span>`:''}
        </div>
      </div>
    </div>`;
  }).join('');
}

function netejarTasquesFetes() {
  if (!confirm('Eliminar totes les tasques completades?')) return;
  tqSave(tqLoad().filter(t => !t.feta));
  _renderTqList();
}

function filterTasques(cat, btn) {
  _tqFilter = cat;
  document.querySelectorAll('.tq-filter').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  _renderTqList();
}

/* ─── Les categories de tasques de cada mestra ────────────────────────────
   Els filtres i les opcions del quadre es pinten des d'aquí: abans eren
   escrites a mà a l'index.html i totes les mestres heretaven les d'en Pol. */
function tqRenderFiltres() {
  const cont = document.getElementById('tasquesFilters');
  if (!cont) return;
  const cats = tqCatsTotes();
  /* Si el filtre que hi havia triat ja no existeix, es torna a «Totes»: si
     no, la llista es veuria buida sense que se sàpiga per què. */
  if (_tqFilter !== 'all' && _tqFilter !== 'fetes' && !cats.some(c => c.clau === _tqFilter)) _tqFilter = 'all';
  const botons = [`<button class="tq-filter${_tqFilter === 'all' ? ' active' : ''}" data-cat="all" onclick="filterTasques('all',this)">Totes</button>`];
  cats.forEach(c => {
    botons.push(`<button class="tq-filter${_tqFilter === c.clau ? ' active' : ''}" data-cat="${escapeHtml(c.clau)}" ` +
                `onclick="filterTasques('${escapeHtml(c.clau).replace(/'/g, "\\'")}',this)">${escapeHtml(c.nom)}</button>`);
  });
  botons.push(`<button class="tq-filter tq-filter-fetes${_tqFilter === 'fetes' ? ' active' : ''}" data-cat="fetes" onclick="filterTasques('fetes',this)">✓ Fetes</button>`);
  botons.push(`<button class="tq-filter" onclick="obreCatsTasques()" title="Les teves categories">⚙</button>`);
  cont.innerHTML = botons.join('');
}

function tqRenderRadios(triada) {
  const cont = document.getElementById('tascaCatBtns');
  if (!cont) return;
  const cats = tqCatsTotes();
  const tria = triada === undefined ? '' : String(triada || '');
  const opcions = [`<label class="tq-cat-opt"><input type="radio" name="tascaCat" value=""` +
                   `${(!tria || !cats.some(c => c.clau === tria)) ? ' checked' : ''} aria-label="Categoria"> Sense categoria</label>`];
  cats.forEach(c => {
    opcions.push(`<label class="tq-cat-opt"><input type="radio" name="tascaCat" value="${escapeHtml(c.clau)}"` +
                 `${tria === c.clau ? ' checked' : ''}> ${escapeHtml(c.nom)}</label>`);
  });
  cont.innerHTML = opcions.join('');
}

function obreCatsTasques() {
  _tqRenderCatList();
  document.getElementById('tqCatsOverlay').classList.add('open');
  setTimeout(() => { const n = document.getElementById('tqCatNova'); if (n) n.focus(); }, 100);
}
function tancaCatsTasques() {
  document.getElementById('tqCatsOverlay').classList.remove('open');
  tqRenderFiltres();
  tqRenderRadios(document.querySelector('input[name="tascaCat"]:checked')?.value || '');
  _renderTqList();
}

function _tqQuantesTasques(clau) {
  let items = [];
  try { items = tqLoad(); } catch (e) { items = []; }
  return items.filter(t => String(t.cat || '') === clau).length;
}

function _tqRenderCatList() {
  const cont = document.getElementById('tqCatList');
  if (!cont) return;
  const cats = tqCatsTotes();
  if (!cats.length) {
    cont.innerHTML = '<p class="modal-nota">Encara no en tens cap. Les tasques es poden fer igualment: ' +
                     'la categoria és opcional i només serveix per filtrar-les.</p>';
    return;
  }
  cont.innerHTML = cats.map((c, i) => {
    const n = _tqQuantesTasques(c.clau);
    const col = _tqColor(c.clau);
    return `<div class="cal2-cat-fila">
      <span class="tq-cat-pill" style="background:${col.bg};color:${col.color};min-width:14px">&nbsp;</span>
      <input type="text" class="modal-input cal2-cat-nom" value="${escapeHtml(c.nom)}" maxlength="24"
             aria-label="Nom de la categoria" onchange="reanomenaCatTasca(${i}, this.value)">
      <span class="cal2-cat-us" title="Tasques que la fan servir">${n || ''}</span>
      <button class="cal2-agendar-del" onclick="esborraCatTasca(${i})" title="Treure-la" aria-label="Treure la categoria ${escapeHtml(c.nom)}">×</button>
    </div>`;
  }).join('');
}

function afegeixCatTasca() {
  const camp = document.getElementById('tqCatNova');
  const nom = (camp.value || '').trim();
  if (!nom) { camp.focus(); return; }
  const clau = _tqClau(nom);
  if (!clau) { showToast('Aquest nom no es pot fer servir. Prova amb lletres i números.', 'error'); return; }
  if (tqCatsTotes().some(c => c.clau === clau)) { showToast('Ja en tens una que es diu així.', 'error'); camp.select(); return; }
  const seves = tqCatsLlegeix();
  seves.push({ clau: clau, nom: nom });
  tqCatsDesa(seves);
  camp.value = '';
  _tqRenderCatList(); tqRenderFiltres();
  camp.focus();
}

function reanomenaCatTasca(i, nom) {
  const totes = tqCatsTotes();
  const c = totes[i];
  if (!c) return;
  nom = (nom || '').trim();
  if (!nom) { _tqRenderCatList(); return; }
  const seves = tqCatsLlegeix();
  const j = seves.findIndex(x => x.clau === c.clau);
  /* Les heretades (les que només són a alguna tasca) es declaren en tocar-les:
     així deixen de dependre que hi hagi cap tasca que les faci servir. */
  if (j >= 0) seves[j].nom = nom; else seves.push({ clau: c.clau, nom: nom });
  tqCatsDesa(seves);
  _tqRenderCatList(); tqRenderFiltres();
}

function esborraCatTasca(i) {
  const totes = tqCatsTotes();
  const c = totes[i];
  if (!c) return;
  const n = _tqQuantesTasques(c.clau);
  if (n && !confirm('Hi ha ' + n + ' tasca' + (n > 1 ? 'ques' : '') + ' amb la categoria «' + c.nom + '».\n\n' +
                    'Si la treus, aquesta' + (n > 1 ? 'es tasques es queden' : ' tasca es queda') +
                    ' sense categoria. No se n\'esborra cap.\n\nVols treure-la?')) return;
  tqCatsDesa(tqCatsLlegeix().filter(x => x.clau !== c.clau));
  /* I les tasques que la feien servir es queden sense categoria, si no
     tornaria a sortir com a «heretada» i no hi hauria manera de treure-la. */
  if (n) {
    const items = tqLoad();
    items.forEach(t => { if (String(t.cat || '') === c.clau) t.cat = ''; });
    tqSave(items);
  }
  _tqRenderCatList(); tqRenderFiltres(); _renderTqList();
}

function toggleTasca(id) {
  const items = tqLoad();
  const t     = items.find(i => i.id === id);
  if (!t) return;
  t.feta = !t.feta;
  t.fetaTs = t.feta ? Date.now() : null;
  tqSave(items);
  _renderTqList();
}

/* --- Modal --- */
function openTasca(id) {
  _tqEditId = id;
  document.getElementById('tascaModalTitle').textContent = id ? 'Editar tasca' : 'Nova tasca';
  document.getElementById('tascaDelBtn').style.display   = id ? 'inline-flex' : 'none';
  if (id) {
    const t = tqLoad().find(i => i.id === id);
    if (t) {
      document.getElementById('tascaTitol').value = t.titol || '';
      document.getElementById('tascaDesc').value  = t.desc  || '';
      document.getElementById('tascaData').value  = t.data  || '';
      tqRenderRadios(t.cat || '');
    }
  } else {
    document.getElementById('tascaTitol').value = '';
    document.getElementById('tascaDesc').value  = '';
    document.getElementById('tascaData').value  = '';
    /* Sense categoria per defecte: abans hi venia «Tutoria» marcada, que no
       vol dir res per a una especialista ni per a direcció. */
    tqRenderRadios('');
  }
  document.getElementById('tascaOverlay').classList.add('open');
  setTimeout(() => document.getElementById('tascaTitol').focus(), 100);
}

function closeTasca() { document.getElementById('tascaOverlay').classList.remove('open'); }

function saveTasca() {
  const titol = document.getElementById('tascaTitol').value.trim();
  if (!titol) { showToast('Posa-li un títol a la tasca', 'error'); document.getElementById('tascaTitol').focus(); return; }
  const cat   = document.querySelector('input[name="tascaCat"]:checked')?.value || '';
  const items = tqLoad();
  if (_tqEditId) {
    const t = items.find(i => i.id === _tqEditId);
    if (t) { t.titol=titol; t.desc=document.getElementById('tascaDesc').value.trim(); t.cat=cat; t.data=document.getElementById('tascaData').value; }
  } else {
    items.unshift({ id: Date.now().toString(), titol, desc: document.getElementById('tascaDesc').value.trim(), cat, data: document.getElementById('tascaData').value, feta: false, ts: Date.now() });
  }
  tqSave(items); closeTasca(); _renderTqList();
}

function deleteTasca() {
  if (!_tqEditId || !confirm('Eliminar aquesta tasca?')) return;
  tqSave(tqLoad().filter(i => i.id !== _tqEditId));
  closeTasca(); _renderTqList();
}

/* --- Google Tasks --- */
// Càrrega silenciosa (arrencada): actualitza _gtaskVirtuals i la bombolla sense tocar la UI
async function loadGoogleTasksSilent() {
  if (!config.scriptUrl) return;
  try {
    const r = await appsScriptGet({ action: 'getGoogleTasks', _fons: true });
    if (r.ok && r.tasks) {
      _integrateGTasksInList(r.tasks);
      updateTasquesBadge();
    }
  } catch(e) { /* silenci, no és crític */ }
}

/* ⚠ UN AVIS VERD QUE NINGU NO HAVIA DEMANAT.

   Segona auditoria (8/9/2026). El guard era `if (btn) showToast(...)`, pensat
   per distingir «ha clicat Sincronitzar» de «s ha carregat sola». Pero el boto
   #gtasquesRefreshBtn EXISTEIX al DOM —esta amagat amb display:none des que es
   va treure el panell lateral—, o sigui que `btn` sempre era cert i cada cop
   que s obrien Tasques saltava un «Tasques del Google al dia» que ningu no
   havia demanat. Un avis que surt sol i sempre deixa de voler dir res.

   Ara ho diu qui la crida: `loadGoogleTasks(true)` quan ho ha demanat una
   persona. La carrega automatica es muda. */
async function loadGoogleTasks(hoHaDemanat) {
  if (!config.scriptUrl) return;
  const btn = document.getElementById('gtasquesRefreshBtn');
  if (btn) btn.textContent = '↺ Carregant…';
  try {
    // Si s'obre sola en entrar a Tasques, la llista ja hi és: sense vel.
    const r = await appsScriptGet({ action: 'getGoogleTasks', _fons: !hoHaDemanat });
    if (r && r.ok && r.tasks) {
      _renderGoogleTasks(r.tasks);
      if (hoHaDemanat) showToast('Tasques del Google al dia', 'success');
    } else {
      /* AQUEST AVIS NO EL VEIA NINGU.
         Trobat a l'auditoria del 6/9/2026: anava a #gtasquesList, que es un
         panell que ja no es pinta ("Panel lateral ocult", aqui sota). La
         mestra clicava Sincronitzar, no passava res i no en sabia el motiu.
         Ara ho diu el toast, que si que es veu. */
      const _e = (r && r.error) || '';
      showToast("No s'han pogut carregar les tasques del Google" + (_e ? ': ' + _e : '.'), 'error');
    }
  } catch(e) {
    showToast(typeof errorHuma === 'function' ? errorHuma(e)
      : ('Error de connexió amb el Google Tasks: ' + e.message), 'error');
  }
  if (btn) btn.textContent = '↺ Sincronitzar';
}

// Mapatge nom de llista → categoria de l'app
const GTASK_CAT_MAP = {
  'tutoria':     'tutoria',
  'comunicació': 'comunicacio',
  'comunicacio': 'comunicacio',
  'altres':      'altres',
};
function gtaskCat(llistaNom) {
  return GTASK_CAT_MAP[(llistaNom||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase()] || 'altres';
}

// Icona Google Tasks (G de colors)
const GCAL_ICON_SVG = `<svg class="gtq-gicon" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
  <path fill="#4285F4" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
  <path fill="#34A853" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
  <path fill="#EA4335" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
</svg>`;

function _renderGoogleTasks(tasks) {
  const list = document.getElementById('gtasquesList');
  if (!tasks.length) { list.innerHTML = '<p class="fitxa-empty-field" style="padding:12px;font-size:12px">Cap tasca pendent a Google Tasks.</p>'; return; }

  // Agrupa per categoria mapada
  const byCat = { tutoria: [], comunicacio: [], altres: [] };
  tasks.forEach(t => { const c = gtaskCat(t.llista); (byCat[c] = byCat[c]||[]).push(t); });

  // Integra a la llista principal (afegeix com a tasques virtuals)
  _integrateGTasksInList(tasks);
  updateTasquesBadge(); // actualitza la bombolla amb les Google Tasks incloses

  // Panel lateral ocult — les tasques ja es mostren a la llista principal
}

// Integra les tasques de Google a la llista principal com a items virtuals
let _gtaskVirtuals = [];
function _integrateGTasksInList(tasks) {
  /* ⚠ Les que hi hem escrit NOSALTRES no s'han de tornar a ensenyar: sortien
     dues vegades —la de l'app i la còpia que torna del Google Tasks—, la
     bombolla comptava el doble i marcar-ne una no marcava l'altra. Per als
     events del calendari això ja es feia; per a les tasques faltava
     (auditoria 6/9/2026). */
  if (window.gwrite && typeof window.gwrite.filtraTasquesPropies === 'function') {
    try { tasks = window.gwrite.filtraTasquesPropies(tasks); } catch (e) {}
  }
  _gtaskVirtuals = tasks.map(t => ({
    id: 'gtask_' + t.id,
    titol: t.titol,
    desc: t.notes || '',
    cat: gtaskCat(t.llista),
    data: t.data || '',
    feta: false,
    fromGoogle: true,
    gId: t.id,                    // l'id de debò al Google Tasks
    gLlista: t.llistaId || '',    // i de quina llista és
    ts: 0,
  }));
  _renderTqList();
}

/* Marcar com a feta una tasca que ve del Google Tasks.
   Abans el botó de la caseta d'aquestes tasques no feia res: es pintava
   com a clicable i amb el rètol "Marcar com a feta", i no passava res.
   Ara es marca de debò al Google Tasks, que és on viu. */
async function toggleGTask(id) {
  const t = (_gtaskVirtuals || []).find(x => x.id === id);
  if (!t) return;
  if (!config.scriptUrl) { showToast('Primer configura la connexió', 'error'); return; }

  const nou = !t.feta;
  t.feta = nou;            // es pinta de seguida: la mestra veu que ha passat alguna cosa
  _renderTqList();
  updateTasquesBadge();

  let r = null;
  try {
    r = await appsScriptPost({
      action: 'completaGoogleTask', taskId: t.gId, llistaId: t.gLlista, fet: nou
    });
  } catch (e) {
    /* Sense aquest try, si queia la connexió la tasca es quedava pintada com
       a feta per sempre i al Google no ho estava. */
    t.feta = !nou;
    _renderTqList();
    updateTasquesBadge();
    showToast(typeof errorHuma === "function" ? errorHuma(e) : ("No s'ha pogut marcar: " + e.message), "error");
    return;
  }

  if (r && r.ok) {
    showToast(nou
      ? "Feta ✓ Marcada al teu Google Tasks. Si t'has equivocat, desfés-ho des del Google Tasks."
      : 'Tornada a pendent', 'success');
  } else {
    t.feta = !nou;         // no ha anat: es desfà, no la deixem mentint
    _renderTqList();
    updateTasquesBadge();
    const msg = (r && r.error) || 'No s\'ha pogut marcar';
    showToast(/no s'ha trobat|not found/i.test(msg)
      ? 'Aquesta tasca ja no és al teu Google Tasks. Torna a entrar a Tasques i la llista es posarà al dia.'
      : 'No s\'ha pogut marcar al Google Tasks: ' + msg, 'error');
  }
}

/* ============================================================
   GENERADOR DE GRUPS
   ============================================================ */

let _grupsNum        = 3;   // alumnes per grup
let _grupsCondicions = [];  // [ [nomA, nomB] ]  → no poden anar junts

/* ⚠ DUES MANERES DE DIR-HO, I NOMÉS UNA ALHORA.

   En Pol, 30/10/2026: «cal que em permeti fer els grups triant si vull
   fer-ho per nombre de grups o per nombre de membres per grup… si vull fer
   5 grups, o si vull fer grups de 4 persones. Evidentment ha de ser una
   cosa o l'altra».

   Fins ara només hi havia «alumnes per grup». Per a una activitat on el que
   manda és quants grups (cinc racons, cinc caixes de castanyes) calia
   dividir de cap i encertar-ho, i amb 23 alumnes no surt rodó.

   · `_grupsMode` val 'mida' (alumnes per grup, el d'abans) o 'quants'
     (nombre de grups). El ± toca el número del mode que estigui triat.
   · `_grupsNum` continua volent dir SEMPRE «alumnes per grup»: és el que
     fan servir el generador i les proves, i no s'ha canviat de sentit.
     En mode 'quants' no es fa servir per repartir. */
let _grupsMode   = 'mida';
let _grupsQuants = 4;       // quants grups vol, en mode 'quants'

/* ⚠ ELS QUE AVUI NO HI SÓN. Són ÍNDEXS d'`_grupsAlumnes`, com les
   condicions, i no es filtra mai la llista.

   Sembla més senzill passar al generador una llista ja filtrada, i és
   justament el que no es pot fer: les condicions (`_grupsCondicions`), el
   que torna el generador i els noms que es pinten (`_mostrarGrups`) són
   TOTS índexs dins d'`_grupsAlumnes`. Filtrant la llista, tots es
   desplacen: la condició «l'Aina amb en Bruno no» passaria a parlar d'uns
   altres dos nens i el resultat ensenyaria noms canviats, sense que res
   petés. Per això el que es fa és SALTAR aquests índexs allà on es
   reparteix, i tota la resta es queda igual.

   No es desa enlloc a posta: és qui falta avui, no una configuració. Es
   buida en canviar d'assignatura o de grup, com les condicions. */
let _grupsFora = new Set();

/* Els índexs dels que SÍ que entren al repartiment. */
function _grupsIndexosPresents() {
  const al = (_grupsAlumnes && _grupsAlumnes.length) ? _grupsAlumnes : students;
  const fora = [];
  al.forEach((s, i) => { if (!_grupsFora.has(i)) fora.push(i); });
  return fora;
}
function _grupsQuantsPresents() { return _grupsIndexosPresents().length; }

const GRUPS_COLORS = [
  { bg:'#DBEAFE', border:'#93C5FD', text:'#1E40AF' },
  { bg:'#D1FAE5', border:'#6EE7B7', text:'#065F46' },
  { bg:'#FEF3C7', border:'#FCD34D', text:'#92400E' },
  { bg:'#FCE7F3', border:'#F9A8D4', text:'#9D174D' },
  { bg:'#EDE9FE', border:'#C4B5FD', text:'#5B21B6' },
  { bg:'#FEE2E2', border:'#FCA5A5', text:'#991B1B' },
  { bg:'#F0FDF4', border:'#86EFAC', text:'#14532D' },
  { bg:'#FFF7ED', border:'#FED7AA', text:'#9A3412' },
];

function initGrups() {
  // Els grups heterogenis es reparteixen per nota real: assegura que el resum
  // de notes esta carregat abans que el mestre premi "Generar grups".
  if (typeof _prefetchNotesResum === "function") { try { _prefetchNotesResum(); } catch (e) {} }
  _grupsNum = 3;
  _grupsMode = 'mida';
  _grupsQuants = 4;
  _grupsCondicions = [];
  _grupsFora.clear();
  _grupsPoblarSelector();
  _grupsAplicaMode();
  _renderGrupsCondicions();
  _renderGrupsFora();
  _updateGrupsHint();
  document.getElementById('grupsResultat').innerHTML = `<div class="tasques-empty">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" width="40" height="40"><circle cx="9" cy="7" r="3"/><path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2"/><circle cx="17" cy="7" r="3"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/></svg>
    <p>Configura els paràmetres i clica <strong>Generar grups</strong></p>
  </div>`;
}

// Alumnes que fa servir l'eina de grups (per defecte, els de tutoria)
let _grupsAlumnes = [];
// Tipus de grups: 'homo' (aleatori) o 'hetero' (equilibrat per nivell)
let _grupsTipus = 'homo';

function grupsSetTipus(tipus, btn) {
  _grupsTipus = tipus;
  document.querySelectorAll('.grups-tipus-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  // La pista de sota diu com quedaran els grups, i cada mode els fa diferent.
  if (typeof _updateGrupsHint === 'function') _updateGrupsHint();
}

/* ⚠ UNA TUTORA HA DE PODER TRIAR LA SEVA CLASSE, NO UNA ASSIGNATURA.

   En Pol, 30/10/2026: «en el generador de grups necessito que les tutores
   també puguin triar el grup que tutoritzen, als seus alumnes, i no una
   assignatura».

   Fins ara el selector només tenia assignatures: les del perfil. L'opció de
   la tutoria sencera només sortia a qui NO hagués omplert el perfil, o sigui
   que una tutora que l'hagués omplert —totes— es quedava sense poder fer
   grups amb la seva classe i havia de triar una assignatura qualsevol per
   arribar-hi. Ara la tutoria és la PRIMERA opció i la que surt triada: una
   tutora, quan fa grups, els fa amb els seus. */
const GRUPS_TUTORIA = '__tutoria__';

/* El rètol de l'opció: amb el grup si el sabem («La meva tutoria · 2n B»). */
function _grupsEtiquetaTutoria() {
  const g = (typeof _perfilTutorGrupKey === 'function') ? _perfilTutorGrupKey() : null;
  return g ? ('La meva tutoria · ' + g) : 'La meva tutoria';
}

/* Qui té tutoria i alumnes a la pantalla. Una especialista i la direcció no
   en tenen: oferir-los-ho seria ensenyar-los un grup que no és seu. */
function _grupsPotTriarTutoria() {
  const sense = (typeof senseTutoria === 'function') && senseTutoria();
  return !sense && Array.isArray(students) && students.length > 0;
}

// Pobla el selector amb la tutoria (si en té) i les meves assignatures
function _grupsPoblarSelector() {
  const sel = document.getElementById('grupsAssigSelector');
  if (!sel) return;
  const entrades = (typeof _perfilEntradesAmbGrup === 'function') ? _perfilEntradesAmbGrup() : [];
  const tut = _grupsPotTriarTutoria();

  if (!entrades.length && !tut) {
    sel.innerHTML = '<option value="">—</option>';
    const h = document.getElementById('grupsAssigHint');
    if (h) h.innerHTML = 'Encara no has dit a quins grups fas classe. Ves a <strong>El meu perfil</strong>.';
    _grupsAlumnes = [];
    return;
  }

  const opcions = [];
  if (tut) {
    opcions.push(`<option value="${GRUPS_TUTORIA}" selected>${escapeHtml(_grupsEtiquetaTutoria())}</option>`);
  }
  entrades.forEach((e, i) => {
    opcions.push(`<option value="${e.key}"${(!tut && i === 0) ? ' selected' : ''}>${escapeHtml(e.label)}</option>`);
  });
  sel.innerHTML = opcions.join('');
  // Carrega el que hagi quedat triat (la tutoria, o la primera assignatura)
  grupsCanviaAssig();
}

// Quan es canvia d'assignatura: carrega els alumnes d'aquell grup (amb desdoblament)
async function grupsCanviaAssig() {
  const sel = document.getElementById('grupsAssigSelector');
  const hint = document.getElementById('grupsAssigHint');
  if (!sel) return;
  const matKey = sel.value;

  // Assignatura de desdoblament rotatori: carrega el grup actual (barrejant classes)
  const dd = (typeof _assigDesdobMap !== 'undefined') ? _assigDesdobMap[matKey] : null;
  if (dd) {
    if (typeof _renderDesdobControl === 'function') _renderDesdobControl('grupsDesdobBar', dd, () => grupsCanviaAssig());
    if (hint) hint.textContent = 'Carregant alumnes…';
    let alumnes = [];
    try {
      if (typeof _desdobCarregaGrups === 'function') await _desdobCarregaGrups(dd.curs, dd.assig);
      const o = (typeof _desdobOpcions === 'function') ? _desdobOpcions(dd.curs, dd.assig) : { desdob:true };
      const g = (typeof _desdobGrupActual === 'function') ? _desdobGrupActual(dd.curs, dd.assig) : null;
      if (g && o.desdob) {
        const r = await appsScriptGet({ action:'getDesdobGrup', curs:dd.curs, assignatura:dd.assig, grup:g });
        alumnes = (r && r.ok && r.alumnes) ? r.alumnes : [];
      } else if (g) {
        const r = await appsScriptGet({ action:'getGrupAlumnes', grup:g });
        alumnes = (r && r.ok && r.alumnes) ? r.alumnes : [];
      }
    } catch(e) {}
    _grupsAlumnes = alumnes.length ? alumnes : students.slice();
    if (hint) hint.textContent = `${_grupsAlumnes.length} alumnes`;
    _grupsCondicions = [];
    _grupsFora.clear();          // la llista és nova: tothom hi torna a ser
    _renderGrupsCondicions();
    _renderGrupsFora();
    _updateGrupsHint();
    return;
  }
  const _gb = document.getElementById('grupsDesdobBar'); if (_gb) _gb.innerHTML = '';

  const grup = (typeof _assigGrupMap !== 'undefined') ? _assigGrupMap[matKey] : null;
  const nomBase = (typeof _assigNomMap !== 'undefined') ? _assigNomMap[matKey] : null;

  if (!grup) {
    /* La tutoria (o res triat): els alumnes que ja hi ha a la pantalla, que
       són els del seu grup. No cal demanar-los al servidor. */
    _grupsAlumnes = students.slice();
    const gTut = (matKey === GRUPS_TUTORIA && typeof _perfilTutorGrupKey === 'function')
      ? _perfilTutorGrupKey() : null;
    if (hint) hint.textContent = `${_grupsAlumnes.length} alumnes${gTut ? ' de ' + gTut : ''}`;
    _grupsCondicions = [];
    _grupsFora.clear();          // la llista és nova: tothom hi torna a ser
    _renderGrupsCondicions();
    _renderGrupsFora();
    _updateGrupsHint();
    return;
  }

  if (hint) hint.textContent = 'Carregant alumnes…';
  // Carrega els alumnes del grup amb desdoblament SENSE tocar l'estat global
  if (typeof _carregaAlumnesGrupNet === 'function') {
    const alumnes = await _carregaAlumnesGrupNet(grup, nomBase || matKey);
    _grupsAlumnes = alumnes.length ? alumnes : students.slice();
  } else {
    _grupsAlumnes = students.slice();
  }
  if (hint) hint.textContent = `${_grupsAlumnes.length} alumnes${grup ? ' a ' + grup : ''}`;
  _grupsCondicions = []; // reinicia condicions en canviar d'assignatura
  _grupsFora.clear();          // i tothom hi torna a ser
  _renderGrupsCondicions();
  _renderGrupsFora();
  _updateGrupsHint();
}

/* Quants grups sortiran, digui-ho com ho digui. És l'única manera de dir-ho
   en un sol lloc: tota la resta (la pista, el repartiment) en surt. */
function _grupsNGrups(total) {
  if (!total) return 0;
  if (_grupsMode === 'quants') return Math.max(1, Math.min(total, _grupsQuants));
  return Math.ceil(total / Math.max(1, Math.min(total, _grupsNum)));
}

/* El número que es veu i que mouen el − i el +: el del mode triat. */
function _grupsValor() { return _grupsMode === 'quants' ? _grupsQuants : _grupsNum; }

function grupsSetMode(mode, btn) {
  _grupsMode = (mode === 'quants') ? 'quants' : 'mida';
  document.querySelectorAll('.grups-mode-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  /* ⚠ En canviar de mode, el número d'ARRIBADA es posa al que donaria el
     mateix repartiment que hi havia. Si tenia «grups de 4» amb 23 alumnes
     (6 grups) i passa a nombre de grups, hi ha de trobar 6, no un 4 que ara
     voldria dir una altra cosa: si no, el repartiment li canviaria sol pel
     fet de mirar-s'ho de l'altra manera. */
  const total = _grupsQuantsPresents();
  if (total) {
    if (_grupsMode === 'quants') _grupsQuants = Math.max(1, Math.min(total, Math.ceil(total / Math.max(1, _grupsNum))));
    else _grupsNum = Math.max(1, Math.min(total, Math.ceil(total / Math.max(1, _grupsQuants))));
  }
  _grupsAplicaMode();
  _updateGrupsHint();
}

/* Els rètols del ± i del número. Un «+» que digui «un alumne més per grup»
   quan el que fa és afegir un grup enganya qui faci servir un lector. */
function _grupsAplicaMode() {
  const quants = (_grupsMode === 'quants');
  const lab = document.getElementById('grupsNumLabel');
  if (lab) lab.textContent = quants ? 'Nombre de grups' : 'Alumnes per grup';
  const menys = document.getElementById('grupsNumMenys');
  const mes   = document.getElementById('grupsNumMes');
  if (menys) menys.setAttribute('aria-label', quants ? 'Un grup menys' : 'Un alumne menys per grup');
  if (mes)   mes.setAttribute('aria-label',   quants ? 'Un grup més'   : 'Un alumne més per grup');
  const val = document.getElementById('grupsNumVal');
  if (val) val.textContent = _grupsValor();
  document.querySelectorAll('.grups-mode-btn').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-mode') === _grupsMode);
  });
}

function grupsChangeNum(delta) {
  const total = _grupsQuantsPresents() || 20;
  if (_grupsMode === 'quants') {
    /* Com a màxim un grup per alumne: més grups que nens voldria dir grups
       buits, i «7 grups» amb 5 nens no es pot complir. */
    _grupsQuants = Math.max(2, Math.min(total, _grupsQuants + delta));
  } else {
    _grupsNum = Math.max(2, Math.min(total, _grupsNum + delta));
  }
  document.getElementById('grupsNumVal').textContent = _grupsValor();
  _updateGrupsHint();
}

function _updateGrupsHint() {
  /* Els que hi són avui, no tota la classe: si no, la pista prometria grups
     que després no sortirien (veure `_grupsFora`). */
  const total = _grupsQuantsPresents();
  if (!total) { document.getElementById('grupsHint').textContent = 'Carrega els alumnes primer'; return; }
  /* ⚠ «0 DE 12 I 1 DE 8».

     Segona auditoria (8/9/2026): en canviar a una assignatura d'una classe
     més petita, `_grupsNum` es quedava amb el número d'abans (12) i el
     compte sortia amb un grup de zero. La mida d'un grup no pot ser més gran
     que la classe: s'acota aquí, que és per on passa tothom. I en mode
     «nombre de grups», tampoc no n'hi pot haver més que alumnes. */
  if (_grupsNum > total) _grupsNum = total;
  if (_grupsQuants > total) _grupsQuants = total;
  const nGrups  = _grupsNGrups(total);
  let hint = `${total} alumne${total!==1?'s':''} → ${nGrups} grup${nGrups!==1?'s':''}`;
  /* ⚠ LA PISTA NO DEIA EL QUE PASSAVA DE DEBÒ.

     Trobat a l'auditoria del 6/9/2026: sempre deia «(N−1 de 3 i 1 de 2)»,
     que és el que fa el mode HOMOGENI —talla la llista en trossos. En
     heterogenis els alumnes es reparteixen en serpentina entre els grups i
     queden equilibrats: «12 de 3» quan en sobren, no «3 de 3 i 1 de 2». La
     mestra comptava els grups i no li quadraven amb el que deia la pista.

     Demanant un NOMBRE de grups passa el mateix que en heterogenis: es
     reparteixen entre tots i queden de `base` o de `base+1`, perquè el que
     ha demanat són cinc grups i cinc han de sortir. */
  const base = Math.floor(total / nGrups);
  const repartit = (_grupsTipus === 'hetero' || _grupsMode === 'quants');
  if (repartit) {
    if (total % nGrups === 0) hint += ` de ${base}`;
    else hint += ` de ${base} o ${base + 1}`;
    if (_grupsTipus === 'hetero') hint += ' (repartits per nivell)';
  } else {
    const sobren = total % _grupsNum;
    if (sobren > 0) hint += ` (${nGrups-1} de ${_grupsNum} i 1 de ${sobren})`;
    else hint += ` de ${_grupsNum}`;
  }
  document.getElementById('grupsHint').textContent = hint;
}

function afegirCondicio() {
  /* ⚠ Aixo mirava `students`, que a una especialista o a la direccio es buit
     fins que no obren un altre apartat: el generador tenia la seva llista
     carregada, es veien els divuit noms, i el boto no feia res (auditoria
     6/9/2026). Ara mira la llista que el generador fa servir de debo. */
  const _al = (_grupsAlumnes && _grupsAlumnes.length) ? _grupsAlumnes : students;
  if (!_al.length) { showToast('Encara no hi ha alumnes: tria l’assignatura a dalt.', 'error'); return; }
  _grupsCondicions.push([null, null]);
  _renderGrupsCondicions();
}

/* QUI HI ÉS AVUI.

   Un nom apagat no entra al repartiment i no compta per als números. En Pol,
   29/10/2026: «he de poder triar si algun nen no hi és perquè no el compti».

   Es clica el nom i prou: res de caselles ni de desplegables, que amb
   vint-i-cinc nens serien vint-i-cinc clics per a res. I el comptador diu
   sempre quants en queden, perquè es vegi d'un cop d'ull si te'n deixes cap. */
function _renderGrupsFora() {
  const wrap = document.getElementById('grupsFora');
  if (!wrap) return;
  const al = (_grupsAlumnes && _grupsAlumnes.length) ? _grupsAlumnes : students;
  if (!al.length) { wrap.innerHTML = ''; return; }

  /* Dos noms iguals es numeren, igual que a les condicions: si no, no se sap
     quina de les dues Júlies s'està traient. */
  const rep = {}; al.forEach(s => { const k = String(s.nom || '').trim().toLowerCase(); rep[k] = (rep[k] || 0) + 1; });
  const num = {};
  const noms = al.map(s => {
    const k = String(s.nom || '').trim().toLowerCase();
    if (k && rep[k] > 1) { num[k] = (num[k] || 0) + 1; return s.nom + ' (' + num[k] + ')'; }
    return s.nom || '';
  });

  wrap.innerHTML = al.map((s, i) => {
    const fora = _grupsFora.has(i);
    return `<button type="button" class="grups-qui-btn${fora ? ' fora' : ''}" ` +
      `onclick="grupsToggleFora(${i})" aria-pressed="${fora ? 'false' : 'true'}" ` +
      `title="${fora ? 'Avui no hi és — clica per tornar-l\'hi a posar' : 'Hi és — clica per treure\'l del repartiment'}">` +
      escapeHtml(noms[i]) + '</button>';
  }).join('');

  const diu = document.getElementById('grupsForaHint');
  if (diu) {
    const n = _grupsQuantsPresents();
    diu.textContent = _grupsFora.size
      ? `${n} de ${al.length} — ${_grupsFora.size} fora del repartiment`
      : `Hi són tots (${al.length})`;
  }
}

function grupsToggleFora(i) {
  if (_grupsFora.has(i)) _grupsFora.delete(i); else _grupsFora.add(i);
  _renderGrupsFora();
  /* La mida del grup pot haver quedat més gran que els que queden: la pista
     ho acota (veure `_updateGrupsHint`), i així no promet grups impossibles. */
  _updateGrupsHint();
  document.getElementById('grupsNumVal').textContent = _grupsValor();
}

function _renderGrupsCondicions() {
  const wrap = document.getElementById('grupsCondicions');
  if (!_grupsCondicions.length) { wrap.innerHTML = ''; return; }

  const _al = (_grupsAlumnes && _grupsAlumnes.length) ? _grupsAlumnes : students;
  /* Si al grup hi ha dos noms iguals, se'ls numera: si no, la mestra no pot
     saber quina de les dues Julies esta triant. */
  const _rep = {}; _al.forEach(s => { const k = String(s.nom||'').trim().toLowerCase(); _rep[k] = (_rep[k]||0)+1; });
  const _num = {};
  const opts = _al.map((s,i) => {
    const k = String(s.nom||'').trim().toLowerCase();
    let n = s.nom;
    if (k && _rep[k] > 1) { _num[k] = (_num[k]||0)+1; n = s.nom + ' (' + _num[k] + ')'; }
    return `<option value="${i}">${escapeHtml(n)}</option>`;
  }).join('');

  wrap.innerHTML = _grupsCondicions.map((cond, ci) => `
    <div class="grups-cond-row">
      <select class="modal-input grups-cond-sel" onchange="updateCondicio(${ci},0,this.value)">
        <option value="">— Alumne A —</option>${opts}
      </select>
      <span class="grups-cond-sep">≠</span>
      <select class="modal-input grups-cond-sel" onchange="updateCondicio(${ci},1,this.value)">
        <option value="">— Alumne B —</option>${opts}
      </select>
      <button class="cal2-agendar-del" onclick="eliminarCondicio(${ci})">×</button>
    </div>`
  ).join('');

  // Restaura valors seleccionats
  _grupsCondicions.forEach((cond, ci) => {
    const sels = wrap.querySelectorAll('.grups-cond-row')[ci]?.querySelectorAll('select');
    if (sels) {
      if (cond[0] !== null) sels[0].value = cond[0];
      if (cond[1] !== null) sels[1].value = cond[1];
    }
  });
}

function updateCondicio(ci, pos, val) {
  const nou = val === '' ? null : parseInt(val);
  /* ⚠ «Aina ≠ Aina» era una condicio impossible: el generador s hi barallava
     500 vegades i acabava dient que no s havien pogut complir les condicions,
     sense dir mai quina era el problema (auditoria 6/9/2026). */
  const altre = _grupsCondicions[ci][pos === 0 ? 1 : 0];
  if (nou !== null && altre !== null && nou === altre) {
    showToast('Has triat el mateix alumne als dos costats. Tria’n un altre.', 'error');
    _renderGrupsCondicions();
    return;
  }
  _grupsCondicions[ci][pos] = nou;
}

function eliminarCondicio(ci) {
  _grupsCondicions.splice(ci, 1);
  _renderGrupsCondicions();
}

/* --- Algoritme de generació --- */
function generarGrups() {
  const alumnes = (_grupsAlumnes && _grupsAlumnes.length) ? _grupsAlumnes : students;
  if (!alumnes.length) { showToast('No hi ha alumnes carregats', 'error'); return; }
  /* Els que avui hi són. Sempre són ÍNDEXS d'`alumnes`: veure `_grupsFora`. */
  const presents = _grupsIndexosPresents();
  if (!presents.length) {
    showToast('Els has tret tots de la llista: no queda ningú per repartir.', 'error');
    return;
  }
  /* ⚠ Amb «Alumnes per grup» a 0 o negatiu, `_formarGrups` no avancava mai i
     la pagina es quedava penjada entre 15 i 22 segons abans de petar. Des dels
     botons no s hi arriba, pero des de qualsevol altra crida si (auditoria
     6/9/2026). */
  if (_grupsMode === 'quants') {
    const _vol = parseInt(_grupsQuants, 10);
    if (!Number.isFinite(_vol) || _vol < 1) {
      showToast('El nombre de grups ha de ser com a mínim 1.', 'error');
      return;
    }
    _grupsQuants = Math.min(_vol, presents.length);
  } else {
    const _perGrup = parseInt(_grupsNum, 10);
    if (!Number.isFinite(_perGrup) || _perGrup < 1) {
      showToast('Els alumnes per grup han de ser com a mínim 1.', 'error');
      return;
    }
    _grupsNum = Math.min(_perGrup, presents.length);
  }
  /* Quants grups han de sortir: en mode 'quants' és el que ha demanat; en
     mode 'mida', els que surten de la mida. Un sol lloc per decidir-ho. */
  const _nG = _grupsNGrups(presents.length);

  let grups = null;

  if (_grupsTipus === 'hetero') {
    /* ⚠ EL BOTÓ ↺ REGENERAR TORNAVA SEMPRE ELS MATEIXOS GRUPS.

       Segona auditoria (8/9/2026). Aquí es cridava sense `aleatoritzar`, i
       la barreja només s'activava als 200 reintents… que només corren si
       alguna condició falla. Sense condicions no falla mai, o sigui que el
       resultat era sempre idèntic: la mestra clicava ↺ i no passava res,
       amb la sensació que el botó estava espatllat.

       Amb `true` continua equilibrant per nivell i PI/AM exactament igual:
       l'únic que canvia és per quin nen comença dins de cada nivell, que és
       justament el que ha de canviar quan es demana una repartició nova. */
    grups = _generarHeterogenis(alumnes, true, presents, _nG);
    // Intenta respectar les condicions reordenant si cal
    if (!_compleixCondicions(grups)) {
      // Un parell d'intents més barrejant l'ordre de repartiment
      for (let intent = 0; intent < 200; intent++) {
        const candidat = _generarHeterogenis(alumnes, true, presents, _nG);
        if (_compleixCondicions(candidat)) { grups = candidat; break; }
      }
      if (!_compleixCondicions(grups)) showToast('Grups equilibrats, però no s\'han pogut complir totes les condicions', 'error');
    }
  } else {
    /* Homogeni: aleatori. Demanant un NOMBRE de grups es reparteix entre
       tots (veure `_formarNGrups`); demanant una MIDA es talla per mida,
       com sempre. */
    const fes = () => (_grupsMode === 'quants')
      ? _formarNGrups(_barrejar(presents.slice()), _nG)
      : _formarGrups(_barrejar(presents.slice()), _grupsNum);
    const MAX_INTENTS = 500;
    for (let intent = 0; intent < MAX_INTENTS; intent++) {
      const candidat = fes();
      if (_compleixCondicions(candidat)) { grups = candidat; break; }
    }
    if (!grups) {
      grups = fes();
      showToast('No s\'han pogut complir totes les condicions', 'error');
    }
  }

  _mostrarGrups(grups);
}

// Genera grups HETEROGENIS: cada grup té una barreja equilibrada de nivells.
// Reparteix PI (1/grup), AM (1/grup) i la resta ordenats per nota en serpentina.
/* `presents` són els índexs d'`alumnes` que entren al repartiment. La llista
   NO es filtra (veure `_grupsFora`): el que torna aquesta funció són índexs
   d'`alumnes`, i són els mateixos que fan servir les condicions i els noms
   que es pinten. Sense `presents` es reparteixen tots, com sempre. */
function _generarHeterogenis(alumnes, aleatoritzar, presents, nGrupsVol) {
  const hiEs = presents ? new Set(presents) : null;
  const quants = hiEs ? hiEs.size : alumnes.length;
  /* `nGrupsVol` és els grups que s'han demanat (mode «nombre de grups»). Sense
     ell, els que surten de la mida: és com es cridava abans i hi ha proves
     que ho fan així. */
  const nGrups = (nGrupsVol && nGrupsVol > 0)
    ? Math.max(1, Math.min(quants, Math.floor(nGrupsVol)))
    : Math.ceil(quants / _grupsNum);
  const grups = Array.from({ length: nGrups }, () => []);

  // Classifica els alumnes per índex
  const ambPI = [], ambAM = [], resta = [];
  alumnes.forEach((s, i) => {
    if (hiEs && !hiEs.has(i)) return;        // avui no hi és
    /* ⚠ Si l alumne porta el seu PI/AM (ve del full «Grups» d un altre grup),
       mana el SEU.  és de la classe que hi ha carregada, i
       repartint un altre grup hi posava el PI i l AM dels teus alumnes
       (auditoria 6/9/2026). */
    const pd = personal[s.id] || {};
    const tePI = (s.pi !== undefined) ? String(s.pi || '').trim() : String(pd.pi || '').trim();
    const teAM = (s.am !== undefined) ? String(s.am || '').trim() : String(pd.am || '').trim();
    if (tePI) ambPI.push(i);
    else if (teAM) ambAM.push(i);
    else resta.push(i);
  });

  // La resta, ordenats per nota mitjana de l'assignatura (de més alta a més baixa)
  const notaDe = (idx) => _grupsNotaAlumne(alumnes[idx]);
  resta.sort((a, b) => {
    const na = notaDe(a), nb = notaDe(b);
    if (na === null && nb === null) return 0;
    if (na === null) return 1;   // sense nota, al final
    if (nb === null) return -1;
    return nb - na;              // de més alta a més baixa
  });

  /* ⚠ AQUÍ ELS 200 REINTENTS NO SERVIEN DE RES.

     Quan una condició («l'Estel i en Marçal no poden anar junts») no es
     complia, es tornava a generar fins a 200 vegades. Però l'única cosa que
     es barrejava eren els vectors de PI i d'AM, que són dos o tres alumnes:
     el gruix de la classe (`resta`) quedava ordenat exactament igual per
     nota, i els 200 intents donaven els MATEIXOS grups. Resultat: en mode
     heterogeni la condició no es complia mai (8 de 8 a l'auditoria del
     6/9/2026), mentre que en homogeni sí.

     Ara també es barreja `resta`, però NOMÉS entre alumnes que van igual de
     bé: així cada intent és de debò diferent i els grups segueixen quedant
     equilibrats per nivell, que és el que la mestra demana quan tria
     «heterogenis». I es comença per una columna a l'atzar, que canvia com
     cau la serpentina. */
  if (aleatoritzar) {
    _barrejar(ambPI); _barrejar(ambAM);
    let i = 0;
    while (i < resta.length) {
      const nota = notaDe(resta[i]);
      let j = i + 1;
      while (j < resta.length && notaDe(resta[j]) === nota) j++;
      if (j - i > 1) {
        const tros = _barrejar(resta.slice(i, j));
        for (let k = i; k < j; k++) resta[k] = tros[k - i];
      }
      i = j;
    }
  }

  // Reparteix PI: un a cada grup, rotant
  let g = 0;
  ambPI.forEach(idx => { grups[g % nGrups].push(idx); g++; });
  // Reparteix AM: continua la rotació perquè no s'acumulin al mateix grup
  ambAM.forEach(idx => { grups[g % nGrups].push(idx); g++; });

  // Reparteix la resta en SERPENTINA (0,1,2,2,1,0,0,1,2…) perquè els nivells
  // quedin equilibrats: cada grup rep alternativament dels forts i dels fluixos
  /* La columna on comença la serpentina també canvia a cada intent: si no,
     dos intents amb la mateixa nota tornarien a caure igual. */
  /* ⚠ ELS GRUPS SORTIEN DESIGUALS: 4, 4, 4, 2, 2, 2 EN COMPTES DE SIS DE TRES
     (14/11/2026). La serpentina començava en una columna a l'atzar, i la
     primera passada (a mitges) donava un nen de més a les columnes de la
     dreta; l'última passada, que tornava a començar pel mateix cantó, els
     en donava un altre. Quatre de cada cinc vegades els grups es duien dos
     nens de diferència, mentre a la pantalla hi deia «6 grups de 3».

     Ara cada nen va SEMPRE a un dels grups que en té menys: les mides no es
     poden separar més d'un. Entre els que van empatats es tria en
     serpentina (una passada cap a la dreta, la següent cap a l'esquerra),
     que és el que reparteix els nivells; i el punt de sortida segueix
     canviant a cada intent, que és el que fa que «Regenerar» doni grups
     diferents. */
  const sortida = aleatoritzar ? Math.floor(Math.random() * nGrups) : (g % nGrups);
  const ordreBase = Array.from({ length: nGrups }, (_, i) => (i + sortida) % nGrups);
  let passada = 0, donats = 0;
  resta.forEach(idx => {
    const minim = Math.min.apply(null, grups.map(x => x.length));
    const ordre = (passada % 2 === 0) ? ordreBase : ordreBase.slice().reverse();
    const tria = ordre.find(c => grups[c].length === minim);
    grups[tria].push(idx);
    donats++;
    if (donats >= nGrups) { donats = 0; passada++; }
  });

  return grups;
}

// Nota mitjana d'un alumne per a l'assignatura seleccionada al generador
// (usa el cache de notes; retorna null si no en té)
/* ============================================================
   NOTA REAL D'UN ALUMNE EN UNA ASSIGNATURA
   ------------------------------------------------------------
   Font unica per a tot allo que necessita saber com va un alumne:
   el generador de grups (nivells) i el generador de comentaris.

   Prioritza el RESUM DEL FULL (fiable, hi son totes les assignatures i
   trimestres) i nomes cau al cache local si el resum encara no hi es.
   Abans nomes es mirava el cache local: si el mestre no havia obert les
   notes d'aquella assignatura, no hi havia nivell i no es deia enlloc.
   ============================================================ */
/* ⚠ LA NOTA NO ARRIBAVA MAI AL GENERADOR DE COMENTARIS (14/11/2026).
   El generador hi passa la clau del perfil («catala__2nb», «musica__3ra»),
   però les notes es guarden amb la clau de la pàgina de notes («catala» i el
   grup a part). No coincidien mai, la funció tornava «cap nota» i el
   comentari s'escrivia sense saber si el nen anava bé o malament. A més,
   feia la mitjana dels tres trimestres en comptes del que s'està comentant.
   Ara es busquen totes les maneres en què aquella assignatura es pot dir, i
   amb `trim` es mira només aquell trimestre. */
function _notaClausDe(matKey) {
  const claus = [{ mat: matKey, grup: null }];
  try {
    const e = (typeof _perfilEntradesAmbGrup === 'function')
      ? _perfilEntradesAmbGrup().find(x => x.key === matKey) : null;
    if (e && typeof _navMateriaKey === 'function') {
      const nav = _navMateriaKey(e);
      const dd = (typeof _assigDesdobMap !== 'undefined') ? _assigDesdobMap[nav] : null;
      claus.unshift({ mat: nav, grup: dd ? (dd.grupFix || null) : (e.grup || null) });
    }
  } catch (e) {}
  const base = String(matKey).split('__')[0];
  if (base !== matKey) claus.push({ mat: base, grup: null });
  return claus;
}
function notaAlumneMateria(nomAlumne, matKey, trim) {
  if (!nomAlumne || !matKey) return null;
  const _trims = (trim === undefined || trim === null) ? [1, 2, 3] : [parseInt(trim, 10)];
  const _claus = _notaClausDe(matKey);
  var _pos = (typeof _fitxaPosPerNom === 'function')
    ? _fitxaPosPerNom
    : function (nom, rowNoms) {
        var nm = function (x) { return (x || '').toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); };
        for (var i = 0; i < (rowNoms || []).length; i++) if (nm(rowNoms[i]) === nm(nom)) return i;
        return -1;
      };

  // 1) Resum del full: mitjana dels trimestres que tinguin nota
  try {
    var _clauResum = null;
    if (typeof _notesResumCache !== 'undefined' && _notesResumCache) {
      _claus.forEach(function (c) { if (!_clauResum && _notesResumCache[c.mat]) _clauResum = c.mat; });
    }
    if (_clauResum) {
      var per = _notesResumCache[_clauResum], vals = [];
      _trims.forEach(function (t) {
        var d = per[t];
        if (!d || !Array.isArray(d.rowNoms)) return;
        var idx = _pos(nomAlumne, d.rowNoms);
        if (idx === -1) return;
        var v = d.notes ? d.notes[idx] : null;
        if (v !== null && v !== undefined && !isNaN(parseFloat(v))) vals.push(parseFloat(v));
      });
      if (vals.length) return vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
    }
  } catch (e) {}

  // 2) Cache local de notes (mitjana ponderada dels items, per trimestre)
  try {
    var _norm = function (x) { return (x || '').toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); };
    var mitjanes = [];
    _trims.forEach(function (trim) {
      var raw = null;
      _claus.forEach(function (c) {
        if (raw) return;
        raw = localStorage.getItem('notescache_' + c.mat + '_' + trim + (c.grup ? '_' + c.grup : '')) ||
              localStorage.getItem('notescache_' + c.mat + '_' + trim);
      });
      if (!raw) return;
      var c = JSON.parse(raw);
      if (!c || !c.items || !c.rowNoms) return;
      var pos = null;
      c.rowNoms.forEach(function (nm, i) { if (_norm(nm) === _norm(nomAlumne)) pos = i; });
      if (pos === null) return;
      var sumaPond = 0, sumaPes = 0;
      (c.items || []).forEach(function (it) {
        if (it.id === 'actitud_ref') return;
        var v = c.valors && c.valors[it.id] ? c.valors[it.id][pos] : '';
        if (v === '' || v === null || v === undefined) return;
        var nota10 = parseFloat(v) / (it.maxPunts || 10) * 10;
        var pes = it.pes || 1;
        if (!isNaN(nota10)) { sumaPond += nota10 * pes; sumaPes += pes; }
      });
      if (sumaPes > 0) mitjanes.push(sumaPond / sumaPes);
    });
    if (mitjanes.length) return mitjanes.reduce(function (a, b) { return a + b; }, 0) / mitjanes.length;
  } catch (e) {}

  return null;
}

// Qualificacio en paraules a partir de la nota (mateixos talls que les notes)
function qualificacioText(nota) {
  if (nota === null || nota === undefined || isNaN(nota)) return null;
  if (nota >= 9) return 'Assoliment excel·lent';
  if (nota >= 7) return 'Assoliment notable';
  if (nota >= 5) return 'Assoliment satisfactori';
  return 'No assoliment';
}

/* Les assignatures que la tutora fa AL SEU grup. Amb la tutoria triada no hi
   ha una assignatura sola, i el nivell d'un alumne surt de la mitjana
   d'aquestes: és el que una tutora entén per «com va». */
function _grupsClausTutoria() {
  try {
    const tutorKey = (typeof _perfilTutorGrupKey === 'function') ? _perfilTutorGrupKey() : null;
    if (!tutorKey) return [];
    const entrades = (typeof _perfilEntradesAmbGrup === 'function') ? _perfilEntradesAmbGrup() : [];
    return entrades.filter(e => e.grup === tutorKey).map(e => e.key);
  } catch (e) { return []; }
}

function _grupsNotaAlumne(alumne) {
  try {
    var sel = document.getElementById('grupsAssigSelector');
    var matKey = sel ? sel.value : '';
    if (!matKey || !alumne) return null;
    if (matKey === GRUPS_TUTORIA) {
      /* ⚠ Sense assignatura no vol dir sense nivell. Es fa la mitjana de les
         assignatures que fa al seu grup; si cap no té notes, torna null i els
         grups surten a l'atzar, igual que abans. */
      var vals = _grupsClausTutoria()
        .map(function (k) { return notaAlumneMateria(alumne.nom, k); })
        .filter(function (n) { return n !== null && n !== undefined && !isNaN(n); });
      if (!vals.length) return null;
      return vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
    }
    return notaAlumneMateria(alumne.nom, matKey);
  } catch (e) { return null; }
}

function _barrejar(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function _formarGrups(indexos, mida) {
  const grups = [];
  for (let i = 0; i < indexos.length; i += mida) {
    grups.push(indexos.slice(i, i + mida));
  }
  return grups;
}

/* ⚠ DEMANANT N GRUPS NO ES POT TALLAR PER MIDA.

   La temptació és calcular la mida (`ceil(total/n)`) i fer servir
   `_formarGrups`. No surt: amb 12 alumnes i 5 grups, ceil(12/5) = 3 i els
   talls donen QUATRE grups de 3. Ella n'ha demanat cinc i n'hi sortirien
   quatre, sense que res petés.

   Per tant es reparteix: `base` alumnes a cada grup i un més als primers
   `resta`. Amb 12 i 5 → 3, 3, 2, 2, 2. */
function _formarNGrups(indexos, n) {
  const quants = Math.max(1, Math.min(indexos.length, Math.floor(n) || 1));
  const base = Math.floor(indexos.length / quants);
  const resta = indexos.length % quants;
  const grups = [];
  let i = 0;
  for (let g = 0; g < quants; g++) {
    const mida = base + (g < resta ? 1 : 0);
    grups.push(indexos.slice(i, i + mida));
    i += mida;
  }
  return grups;
}

function _compleixCondicions(grups) {
  for (const cond of _grupsCondicions) {
    const [a, b] = cond;
    if (a === null || b === null) continue;
    for (const grup of grups) {
      if (grup.includes(a) && grup.includes(b)) return false;
    }
  }
  return true;
}

function _mostrarGrups(grups) {
  const wrap  = document.getElementById('grupsResultat');
  /* ⚠ El comptador deia sempre els alumnes de la TUTORIA, repartissis el grup
     que repartissis: «3 grups · 12 alumnes» amb 8 noms a la pantalla, i «4
     grups · 0 alumnes» a una especialista amb 12 nens repartits. Ara diu els
     que hi ha de debò al resultat (auditoria 6/9/2026). */
  const total = grups.reduce((n, g) => n + g.length, 0);
  const nG    = grups.length;

  // Diu si els grups s han pogut equilibrar per nota de debo. Si no hi ha
  // notes, val mes dir-ho que deixar creure que estan repartits per nivell.
  let _avis = "";
  if (_grupsTipus === "hetero") {
    const _llista = (_grupsAlumnes && _grupsAlumnes.length) ? _grupsAlumnes : students;
    const _ambNota = _llista.filter(a => _grupsNotaAlumne(a) !== null).length;
    /* ⚠ Amb la tutoria triada no hi ha cap assignatura: dir-li «notes
       d'aquesta assignatura» la faria buscar una assignatura que no ha triat.
       El nivell surt de la mitjana de les que fa al seu grup. */
    const _esTut = (() => {
      const s = document.getElementById('grupsAssigSelector');
      return !!(s && s.value === GRUPS_TUTORIA);
    })();
    const _dOn = _esTut ? 'de les teves assignatures' : "d'aquesta assignatura";
    if (_ambNota === 0) {
      _avis = `<div class="grups-avis grups-avis-warn">Encara no hi ha notes ${_dOn}, o sigui que els grups estan fets a l'atzar (tenint en compte PI i AM). Posa-hi notes i torna a generar-los per equilibrar-los per nivell.</div>`;
    } else if (_ambNota < _llista.length) {
      _avis = `<div class="grups-avis">Equilibrats per nota de ${_ambNota} de ${_llista.length} alumnes. Els altres encara no en tenen i s han repartit igualment.</div>`;
    } else {
      _avis = `<div class="grups-avis grups-avis-ok">Equilibrats per la nota mitjana ${_esTut ? 'de les teves assignatures, ' : ''}dels ${_ambNota} alumnes.</div>`;
    }
  }
  let html = `<div class="grups-result-header">
    <span>${nG} grup${nG!==1?'s':''} · ${total} alumne${total!==1?'s':''}</span>
    <button class="btn btn-ghost btn-sm" onclick="generarGrups()">↺ Regenerar</button>
  </div>${_avis}<div class="grups-cards">`;

  grups.forEach((grup, gi) => {
    const col = GRUPS_COLORS[gi % GRUPS_COLORS.length];
    html += `<div class="grups-card" style="background:${col.bg};border-color:${col.border}">
      <div class="grups-card-num" style="color:${col.text}">Grup ${gi + 1}</div>
      <ul class="grups-card-list">
        ${grup.map(si => `<li style="color:${col.text}">${escapeHtml(((_grupsAlumnes && _grupsAlumnes.length) ? _grupsAlumnes : students)[si]?.nom || '')}</li>`).join('')}
      </ul>
      <div class="grups-card-count" style="color:${col.text}">${grup.length} alumne${grup.length!==1?'s':''}</div>
    </div>`;
  });

  html += '</div>';
  wrap.innerHTML = html;
}

/* ============================================================
   PÀGINA D'INICI — renderHome
   Llegeix: planning (localStorage), calendari (localStorage),
            tasques (localStorage), horari (hardcoded fins config)
   ============================================================ */

// Colors per assignatura (han de coincidir amb el planning)
const HOME_ASSIG_COLORS = {
  'català':        { bg:'#EDE9FE', color:'#5B21B6' },
  'matemàtiques':  { bg:'#DBEAFE', color:'#1E40AF' },
  'medi':          { bg:'#D1FAE5', color:'#065F46' },
  'medi natural':  { bg:'#D1FAE5', color:'#065F46' },
  'música':        { bg:'#FEF3C7', color:'#92400E' },
  "anglès":        { bg:'#FCE7F3', color:'#9D174D' },
  'anglès 2n':     { bg:'#FCE7F3', color:'#9D174D' },
  'anglès 1r':     { bg:'#FCE7F3', color:'#9D174D' },
  'tutoria':       { bg:'#FEE2E2', color:'#991B1B' },
  'permanència':   { bg:'#F3F4F6', color:'#6B7280' },
  'pati':          { bg:'#F3F4F6', color:'#9CA3AF' },
  'pacbal':        { bg:'#FFF7ED', color:'#9A3412' },
  'tallers':       { bg:'#E0F2FE', color:'#0369A1' },
  'festa':         { bg:'#E5E7EB', color:'#374151' },
};

function _assigColor(nom) {
  const key = (nom||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  for (const k of Object.keys(HOME_ASSIG_COLORS)) {
    const kn = k.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    if (key.includes(kn)) return HOME_ASSIG_COLORS[k];
  }
  return { bg:'#F3F4F6', color:'#6B7280' };
}

function updateTasquesBadge() {
  const badge = document.getElementById('homeTasquesBadge');
  if (!badge) return;
  // Inclou tant les tasques pròpies com les de Google Tasks
  const propies  = (tqLoad ? tqLoad() : JSON.parse(localStorage.getItem('tasques') || '[]')).filter(t => !t.feta).length;
  const google   = (typeof _gtaskVirtuals !== 'undefined' ? _gtaskVirtuals : []).filter(t => !t.feta).length;
  const pendents = propies + google;
  if (pendents > 0) {
    badge.textContent = pendents > 99 ? '99+' : pendents;
    badge.style.display = 'flex';
  } else {
    badge.style.display = 'none';
  }
}

function renderHome() {
  if (typeof _perfilUpdateGreeting === 'function') _perfilUpdateGreeting();
  _renderHomeAvui();
  _renderHomeRecordatoris();
  _renderHomeSetmana();
  try { _reuAvisPinta(); } catch (e) {}
  updateTasquesBadge();
}

/* ============================================================
   RESERVES DE REUNIONS: L'AVÍS DE L'INICI
   ------------------------------------------------------------
   ⚠ En Pol, 14/11/2026: «em reserven hores de reunió i no rebo ni correus
   ni res… si no entro a dins de l'eina no ho veig». Ara el servidor li
   envia un correu a cada reserva (veure `_reuAvisaMestra_` al Code.gs), i a
   l'app, en obrir-la, a l'Inici hi surten les reserves que encara no ha
   vist, amb un avís a sobre. «Entesos» o obrir l'eina les dona per vistes.
   La primera vegada surten totes les que encara han de venir: és just el
   que ell s'havia perdut.
   ============================================================ */
const _REU_VISTES = 'reu_reserves_vistes', _REU_AVISADES = 'reu_reserves_avisades', _REU_CACHE = 'reu_properes';
let _reuProperes = null;
function _reuClau(x) { return x.calId + '|' + x.slotId + '|' + (x.reservat || ''); }
function _reuLlegeix(k) { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function _reuAvui() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function _reuEncaraVenen() {
  const llista = _reuProperes || _reuLlegeix(_REU_CACHE);
  const avui = _reuAvui();
  return llista.filter(x => x && x.data && x.data >= avui);
}
function _reuNoves() {
  const vistes = new Set(_reuLlegeix(_REU_VISTES));
  return _reuEncaraVenen().filter(x => !vistes.has(_reuClau(x)));
}
function _reuDiaCurt(data) {
  const m = String(data || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(data || '');
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return ['dg', 'dl', 'dm', 'dc', 'dj', 'dv', 'ds'][d.getDay()] + ' ' + (+m[3]) + '/' + (+m[2]);
}
function _reuAvisAplica(llista) {
  _reuProperes = Array.isArray(llista) ? llista : [];
  try { localStorage.setItem(_REU_CACHE, JSON.stringify(_reuProperes)); } catch (e) {}
  const noves = _reuNoves();
  const avisades = new Set(_reuLlegeix(_REU_AVISADES));
  const perAvisar = noves.filter(x => !avisades.has(_reuClau(x)));
  if (perAvisar.length) {
    const x = perAvisar[0];
    showToast(perAvisar.length === 1
      ? '📅 Reunió reservada: ' + x.nom + ', ' + _reuDiaCurt(x.data) + ' a les ' + x.inici + '. La tens a l\'Inici.'
      : '📅 Tens ' + perAvisar.length + ' reunions noves reservades. Les tens a l\'Inici.', 'success');
    const ara = new Set(_reuEncaraVenen().map(_reuClau));
    const queden = [...avisades].filter(k => ara.has(k)).concat(perAvisar.map(_reuClau));
    try { localStorage.setItem(_REU_AVISADES, JSON.stringify(queden)); } catch (e) {}
  }
  try { _reuAvisPinta(); } catch (e) {}
}
function _reuAvisPinta() {
  let el = document.getElementById('homeReunionsNoves');
  const noves = _reuNoves();
  if (!noves.length) { if (el) el.remove(); return; }
  if (!el) {
    const hero = document.querySelector('#page-home .hero');
    if (!hero) return;
    el = document.createElement('div');
    el.id = 'homeReunionsNoves';
    el.className = 'reu-avis';
    el.setAttribute('role', 'status');
    hero.insertAdjacentElement('afterend', el);
  }
  const n = noves.length;
  el.innerHTML =
    '<div class="reu-avis-cap">📅 <strong>' + (n === 1 ? 'Tens una reunió nova reservada' : 'Tens ' + n + ' reunions noves reservades') + '</strong></div>' +
    '<ul class="reu-avis-llista">' + noves.slice(0, 6).map(x =>
      '<li><strong>' + escapeHtml(x.nom || 'Algú') + '</strong> — ' + escapeHtml(_reuDiaCurt(x.data)) + ', ' + escapeHtml(x.inici || '') +
      (x.titol ? ' <span class="reu-avis-titol">· ' + escapeHtml(x.titol) + '</span>' : '') +
      (x.alCalendari ? '' : ' <span class="reu-avis-no">(no és al teu calendari: apunta-la)</span>') + '</li>').join('') + '</ul>' +
    (n > 6 ? '<p class="reu-avis-mes">…i ' + (n - 6) + ' més.</p>' : '') +
    '<div class="reu-avis-botons">' +
      '<button type="button" class="btn btn-primary btn-sm" onclick="_reuAvisVeure()">Veure-les</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" onclick="_reuAvisEntesos()">Entesos</button>' +
    '</div>';
}
/* Les dona per vistes (totes les que encara han de venir). */
function _reuAvisEntesos() {
  try { localStorage.setItem(_REU_VISTES, JSON.stringify(_reuEncaraVenen().map(_reuClau))); } catch (e) {}
  _reuAvisPinta();
}
function _reuAvisVeure() { _reuAvisEntesos(); showPage('reunions'); }

/* --- AVUI: horari del dia del planning --- */
function _renderHomeAvui() {
  const avui = new Date();
  const dies = ['Diumenge','Dilluns','Dimarts','Dimecres','Dijous','Divendres','Dissabte'];
  const mesos = ['gener','febrer','març','abril','maig','juny','juliol','agost','setembre','octubre','novembre','desembre'];
  const label = dies[avui.getDay()] + ', ' + avui.getDate() + ' ' + dePreposicio(mesos[avui.getMonth()]);
  document.getElementById('homeAvuiLabel').textContent = 'Avui — ' + label;

  const diaId = ['dl','dm','dc','dj','dv','',''][avui.getDay() === 0 ? 6 : avui.getDay() - 1] || null;
  const wKey  = getPlanWeekId(0);
  const franges = PLAN_FRANGES;
  const el = document.getElementById('homeHorari');

  _renderHomeAvuiDestacats(avui, diaId);

  if (!diaId) {
    el.innerHTML = '<p class="home-empty-hint">Cap dia lectiu avui.</p>';
    return;
  }

  let html = '';
  let teContingut = false;
  franges.forEach(f => {
    const key  = 'plan_' + wKey + '_' + diaId + '_' + f.id;
    const data = JSON.parse(localStorage.getItem(key) || 'null');
    if (!data) return;

    if (data.tipus === 'festa') {
      html += `<div class="home-franja home-franja-festa">
        <span class="home-franja-hora">${f.hora}</span>
        <span class="home-franja-pill" style="background:#E5E7EB;color:#374151">${escapeHtml(data.event||'FESTA')}</span>
      </div>`;
      teContingut = true; return;
    }
    if (data.tipus === 'especial' || data.tipus === 'sortida') {
      const bg = data.tipus==='especial' ? '#FEF9C3' : '#DCFCE7';
      const fc = data.tipus==='especial' ? '#92400E'  : '#065F46';
      html += `<div class="home-franja">
        <span class="home-franja-hora">${f.hora}</span>
        <span class="home-franja-pill" style="background:${bg};color:${fc}">⚠ ${escapeHtml(data.event||'')}</span>
        ${_planEnllacos(data).map(l=>`<a class="home-franja-link" href="${_enllacSegur(l.url)}" target="_blank" rel="noopener" title="${escapeHtml(l.nom || l.url)}">📄</a>`).join('')}
      </div>`;
      teContingut = true; return;
    }
    if (data.assig || data.alerta) {
      const col = _assigColor(data.assig);
      /* ⚠ A la portada el resum del dia ha de ser d'una línia: si el subtext
         en té més d'una (des del 29/9/2026 s'hi pot fer Enter), `_planSubUnaLinia`
         les ajunta amb un punt volat en comptes d'estirar la fila.

         ⚠⚠ I AQUEST COMENTARI VA AQUÍ, NO A DINS DE L'HTML DE SOTA. El
         29/9/2026 es va escriure dins de la cadena `...` i, com que allà
         dins un comentari no és un comentari sinó text, el comentari sencer
         sortia imprès a CADA franja de la portada d'en Pol. Ho va veure ell
         a la pantalla d'inici. Ara ho busca `eines/comprova-controls.js`. */
      html += `<div class="home-franja">
        <span class="home-franja-hora">${f.hora}</span>
        <div class="home-franja-body">
          ${data.alerta?`<span class="home-franja-alerta">⚠ ${escapeHtml(data.alerta)}</span>`:''}
          <span class="home-franja-pill" style="background:${col.bg};color:${col.color}">${escapeHtml(data.assig||'')}</span>
          ${data.sub?`<span class="home-franja-sub">${escapeHtml(_planSubUnaLinia(data.sub))}</span>`:''}
        </div>
        ${_planEnllacos(data).map(l=>`<a class="home-franja-link" href="${_enllacSegur(l.url)}" target="_blank" rel="noopener" title="${escapeHtml(l.nom || l.url)}">📄</a>`).join('')}
      </div>`;
      teContingut = true;
    }
  });

  el.innerHTML = teContingut ? html : '<p class="home-empty-hint">No hi ha res al planning d\'avui. <a onclick="showPage(\'planning\')" style="cursor:pointer;color:var(--crimson)">Obrir planning →</a></p>';
}

/* --- AVUI, el que no és una franja: aniversaris i notes del dia ---

   Fins ara l'apartat «Avui» de la portada només ensenyava l'horari del dia.
   Qui feia anys sortia al planning i enlloc més, i el que la mestra havia
   apuntat al dia («avui ve la logopeda», «recordar els permisos») també: si
   no obria el planning, no s'assabentava d'allò que havia apuntat ella
   mateixa justament perquè no se li passés. Ara ho té a la portada, a dalt
   del tot de l'«Avui».

   Els aniversaris, encara que sigui dissabte: un nen pot fer anys en cap de
   setmana i val més saber-ho el dilluns que no pas gens. Les notes del dia,
   en canvi, van lligades a un dia de la setmana del planning, i en cap de
   setmana no n'hi ha. */
function _renderHomeAvuiDestacats(avui, diaId) {
  const cont = document.getElementById('homeAvuiDestacats');
  if (!cont) return;
  let html = '';

  /* Dins d'un `try`: a qui no té tutoria, els aniversaris es demanen al
     servidor en segon pla i aquesta funció es pot cridar abans que hi
     siguin. Que no hi siguin encara no pot deixar la portada a mitges. */
  let aniv = [];
  try { if (typeof aniversarisDelDia === 'function') aniv = aniversarisDelDia(avui) || []; }
  catch (e) { aniv = []; }
  aniv.forEach(nom => {
    html += `<div class="home-avui-dest home-avui-dest-aniv">
      <span class="home-avui-dest-icona" aria-hidden="true">🎂</span>
      <span class="home-avui-dest-text">Avui fa anys <strong>${escapeHtml(nom)}</strong></span>
    </div>`;
  });

  /* Les buides es treuen abans: una nota a què no li queda res escrit no ha
     de deixar una fila buida a la portada. */
  const notes = (diaId ? planDayNotesDeSetmana(diaId, 0) : [])
    .map(n => String(n || '').trim())
    .filter(Boolean);
  notes.forEach(textNota => {
    html += `<div class="home-avui-dest home-avui-dest-nota">
      <span class="home-avui-dest-icona" aria-hidden="true">⚠</span>
      <span class="home-avui-dest-text">${escapeHtml(textNota)}</span>
    </div>`;
  });

  cont.innerHTML = html;
  cont.style.display = html ? '' : 'none';
}

/* --- RECORDATORIS: tasques d'avui + del calendari + notes del planning --- */
function _renderHomeRecordatoris() {
  const avui   = new Date();
  const avuiStr = avui.toISOString().split('T')[0];
  const el     = document.getElementById('homeRecordatoris');
  let html = '';

  // 1. Tasques pendents urgents (avui o vençudes)
  const tasques = tqLoad ? tqLoad() : JSON.parse(localStorage.getItem('tasques')||'[]');
  const tasqPend = tasques.filter(t => !t.feta && !t.fromGoogle);
  const tasqAvui = tasqPend.filter(t => t.data === avuiStr);
  const tasqVenc = tasqPend.filter(t => t.data && t.data < avuiStr);
  const tasqProx = tasqPend.filter(t => t.data && t.data > avuiStr)
    .sort((a,b) => a.data.localeCompare(b.data)).slice(0,3);

  if (tasqVenc.length) {
    html += `<div class="home-rec-section-label" style="color:#991B1B">⚠ Vençudes</div>`;
    tasqVenc.forEach(t => {
      const cat = TQ_CATS?.[t.cat] || {color:'#6B7280',nom:t.cat};
      html += `<div class="home-rec-item home-rec-urgent" onclick="showPage('tasques')">
        <span class="home-rec-dot" style="background:${cat.color}"></span>
        <span class="home-rec-nom">${escapeHtml(t.titol)}</span>
        <span class="home-rec-meta">${t.data?new Date(t.data).toLocaleDateString('ca-ES',{day:'numeric',month:'short'}):''}</span>
      </div>`;
    });
  }
  if (tasqAvui.length) {
    html += `<div class="home-rec-section-label">Tasques d'avui</div>`;
    tasqAvui.forEach(t => {
      const cat = TQ_CATS?.[t.cat] || {color:'#6B7280'};
      html += `<div class="home-rec-item" onclick="showPage('tasques')">
        <span class="home-rec-dot" style="background:${cat.color}"></span>
        <span class="home-rec-nom">${escapeHtml(t.titol)}</span>
      </div>`;
    });
  }

  // 2. Events del calendari d'avui i propers (fins 7 dies) — locals + Google Calendar
  const prox7 = new Date(avui); prox7.setDate(avui.getDate() + 7);
  const prox7Str = prox7.toISOString().split('T')[0];
  // Recull events de tots dos orígens per al rang de dates
  /* ⚠ LA PORTADA NO DEIA RES DE LES COLÒNIES MENTRE S'ESTAVEN FENT.

     Segona auditoria (8/9/2026). El filtre mirava només el dia en què l'event
     COMENÇA: unes colònies de dimarts a dijous desapareixien de la portada el
     dimecres, que és justament el dia que la mestra hi és. I només es llegia
     l'any actual, o sigui que un event de cap d'any tampoc no hi sortia el 2
     de gener. Ara es mira si l'event TOCA la finestra dels set dies. */
  let _calProp = (cal2LoadEvents ? cal2LoadEvents(avui.getFullYear()) : []).slice();
  if (cal2LoadEvents) _calProp = _calProp.concat(cal2LoadEvents(avui.getFullYear() - 1) || []);
  Object.values(_cal2GCalCache || {}).forEach(arr => { _calProp = _calProp.concat(arr || []); });
  const calEvents = _calProp
    .filter(e => {
      if (!e || !e.data) return false;
      const fi = (e.dataFi && e.dataFi >= e.data) ? e.dataFi : e.data;
      return e.data <= prox7Str && fi >= avuiStr;   // se solapen els dos trams
    })
    .sort((a,b) => (a.data + (a.hora||'')).localeCompare(b.data + (b.hora||'')));

  if (calEvents.length) {
    html += `<div class="home-rec-section-label">Calendari proper</div>`;
    calEvents.slice(0,5).forEach(e => {
      const cat = e.fromGCal ? { color: e.calColor || '#4285F4' } : (cal2CatById ? cal2CatById(e.catId) : {color:'#4285F4'});
      /* Un event que ja ha començat i encara dura és «avui», encara que
         comencés dilluns: si no, la portada deia «14 set.» un dimecres 16 i
         semblava una cosa futura. */
      const _fi = (e.dataFi && e.dataFi >= e.data) ? e.dataFi : e.data;
      const datStr = (e.data <= avuiStr && _fi >= avuiStr)
        ? (_fi > avuiStr ? 'avui i fins al ' + new Date(_fi).toLocaleDateString('ca-ES',{day:'numeric',month:'short'}) : 'avui')
        : new Date(e.data).toLocaleDateString('ca-ES',{day:'numeric',month:'short'});
      html += `<div class="home-rec-item" onclick="showPage('calendari')">
        <span class="home-rec-dot" style="background:${cat.color}"></span>
        <span class="home-rec-nom">${escapeHtml(e.titol)}</span>
        <span class="home-rec-meta">${datStr}${e.hora?' · '+e.hora:''}</span>
      </div>`;
    });
  }

  // 3. Notes de la setmana del planning
  const notesSetm = localStorage.getItem('plan_notes_' + getPlanWeekId(0));
  if (notesSetm) {
    html += `<div class="home-rec-section-label">Notes de la setmana</div>`;
    notesSetm.trim().split('\n').filter(n=>n.trim()).slice(0,4).forEach(n => {
      html += `<div class="home-rec-item">
        <span class="home-rec-dot" style="background:#F59E0B"></span>
        <span class="home-rec-nom">${escapeHtml(n.trim())}</span>
      </div>`;
    });
  }

  // 4. Tasques properes (sense data d'avui)
  if (!tasqAvui.length && tasqProx.length) {
    html += `<div class="home-rec-section-label">Properes tasques</div>`;
    tasqProx.forEach(t => {
      const cat = TQ_CATS?.[t.cat] || {color:'#6B7280'};
      const datStr = new Date(t.data).toLocaleDateString('ca-ES',{day:'numeric',month:'short'});
      html += `<div class="home-rec-item" onclick="showPage('tasques')">
        <span class="home-rec-dot" style="background:${cat.color}"></span>
        <span class="home-rec-nom">${escapeHtml(t.titol)}</span>
        <span class="home-rec-meta">${datStr}</span>
      </div>`;
    });
  }

  el.innerHTML = html || '<p class="home-empty-hint">Tot tranquil per avui.</p>';
}

/* --- SETMANA: vista ràpida dels 5 dies --- */
function _renderHomeSetmana() {
  const avui  = new Date();
  // Cache de tasques per evitar llegir localStorage múltiples vegades
  const _homeTasksCache = tqLoad ? tqLoad() : [];
  const dowAvui = avui.getDay(); // 0=dg
  const dl = new Date(avui);
  dl.setDate(avui.getDate() - (dowAvui === 0 ? 6 : dowAvui - 1));

  const wKey = getPlanWeekId(0);
  const DIES_NOM_CURTS = ['Dl','Dm','Dc','Dj','Dv'];
  const DIES_IDS = ['dl','dm','dc','dj','dv'];

  let html = '';
  DIES_IDS.forEach((diaId, i) => {
    const d = new Date(dl); d.setDate(dl.getDate() + i);
    const isAvui = d.toDateString() === avui.toDateString();
    const dNum   = d.getDate();

    // Contingut del planning
    let pills = '';
    let hasExtra = false;
    /* ⚠ El MATEIX rètol, un sol cop. Unes colònies ocupen les vuit franges
       del dia i aquí sortien vuit vegades seguides, totes dient el mateix:
       és el mateix mal d'ulls que les caselles repetides del planning. */
    const _vistos = {};
    const _pill = (clau, html) => { if (_vistos[clau]) return; _vistos[clau] = true; pills += html; };
    PLAN_FRANGES.forEach(f => {
      const data = JSON.parse(localStorage.getItem('plan_' + wKey + '_' + diaId + '_' + f.id) || 'null');
      if (!data) return;
      if (data.tipus === 'festa') {
        _pill('festa', `<span class="home-setm-pill" style="background:#E5E7EB;color:#374151">FESTA</span>`); hasExtra=true; return;
      }
      if ((data.tipus==='especial'||data.tipus==='sortida') && data.event) {
        _pill('ev:' + data.event, `<span class="home-setm-pill home-setm-pill-extra">⚠ ${escapeHtml(data.event)}</span>`); hasExtra=true; return;
      }
      if (data.alerta) {
        _pill('al:' + data.alerta, `<span class="home-setm-pill home-setm-pill-alerta">⚠ ${escapeHtml(data.alerta)}</span>`); hasExtra=true;
      }
    });

    // Events del calendari en aquest dia (locals + Google Calendar)
    const dStr = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(dNum).padStart(2,'0');
    const evs  = allEventsForDate(dStr);
    evs.slice(0,2).forEach(e => {
      const cat = e.fromGCal ? { color: e.calColor || '#4285F4' } : (cal2CatById ? cal2CatById(e.catId) : {color:'#8B5CF6'});
      _pill('cal:' + (e.titol || ''), `<span class="home-setm-pill" style="background:${cat.color}20;color:${cat.color}">${escapeHtml(e.titol)}</span>`);
    });

    // Tasques del dia (ja carregades fora del loop)
    const tasqDia = _homeTasksCache ? _homeTasksCache.filter(t=>!t.feta&&t.data===dStr) : [];
    tasqDia.forEach(t => {
      const cat = TQ_CATS?.[t.cat]||{color:'#6B7280'};
      _pill('tq:' + (t.titol || ''), `<span class="home-setm-pill" style="background:${cat.color}20;color:${cat.color}">✓ ${escapeHtml(t.titol)}</span>`);
    });

    html += `<div class="home-setm-dia${isAvui?' home-setm-avui':''}">
      <div class="home-setm-nom">${DIES_NOM_CURTS[i]}</div>
      <div class="home-setm-num">${dNum}</div>
      <div class="home-setm-pills">${pills||'<span class="home-setm-normal">Normal</span>'}</div>
    </div>`;
  });

  document.getElementById('homeSetmana').innerHTML = html;
}

/* ============================================================
   ASSOLIMENTS
   Objectius: localStorage: assim_obj_{materia}_{trim} → [{id,text}]
   Avaluació: localStorage: assim_{materia}_{trim}_{studentId}_{objId}
              → 'mba' | 'ass' | 'aaj' | 'nass' | null (no avaluat)

   ⚠ ELS QUATRE NIVELLS, I PER QUÈ (12/11/2026).

   Fins ara això eren tres estats —✓ assolit, ~ parcial, ✗ no assolit— i un
   % al final. El generador de comentaris, en canvi, sempre ha anat amb els
   quatre nivells del butlletí: MBA, AS, AAJ i NA. Mentre no parlessin la
   mateixa llengua, el que la mestra marcava aquí no servia allà: havia de
   tornar a escriure els objectius al generador i tornar a marcar-los un per
   un. En Pol, 12/11/2026: «fes que assoliments també s'avaluïn amb mba, as,
   aaj, na».

   Ara es desa la clau del nivell i el generador de comentaris ho llegeix
   directament.

   ⚠ EL QUE JA HI HAVIA DESAT NO ES TOCA. Al navegador i als fulls de les
   mestres hi ha milers de `true`, `false` i `"partial"` d'aquestes setmanes.
   No es migren (una migració que falli a mig fer deixa la graella a mitges):
   es tradueixen EN LLEGIR, amb `_assimNivell()`. Un ✓ d'abans és un AS, un ~
   és un AAJ i un ✗ és un NA. MBA és nou i abans no es podia dir.
   ============================================================ */

/* Els quatre nivells, en l'ordre en què es marquen. Les claus són les
   mateixes que les de `NIVELL_INFO` (el generador de comentaris): és
   justament el que fa que una cosa serveixi per a l'altra. */
const ASSIM_NIVELLS = [
  { key: 'mba',  curt: 'MBA', nom: 'Molt ben assolit',   cls: 'assim-cell mba'  },
  { key: 'ass',  curt: 'AS',  nom: 'Assolit',            cls: 'assim-cell ass'  },
  { key: 'aaj',  curt: 'AAJ', nom: 'Assolit amb ajuda',  cls: 'assim-cell aaj'  },
  { key: 'nass', curt: 'NA',  nom: 'No assolit',         cls: 'assim-cell nass' },
];

/* El nivell d'un valor desat, sigui dels nous o dels vells. Torna null si no
   està avaluat. Tot el que llegeixi assoliments ha de passar per aquí. */
function _assimNivell(v) {
  if (v === true)      return 'ass';    // el ✓ de sempre
  if (v === false)     return 'nass';   // el ✗ de sempre
  if (v === 'partial') return 'aaj';    // el ~ de sempre
  if (v === 'mba' || v === 'ass' || v === 'aaj' || v === 'nass') return v;
  return null;
}

function _assimNivellInfo(key) {
  for (let i = 0; i < ASSIM_NIVELLS.length; i++) if (ASSIM_NIVELLS[i].key === key) return ASSIM_NIVELLS[i];
  return null;
}

/* El resum del final de cada fila: el percentatge d'assoliment, amb els
   pesos de `_assimPes`. El recompte per nivells («3 MBA · 5 AS…») es queda
   com a rètol del ratolí: hi és per a qui el vulgui, sense ocupar lloc. */
function _assimPctFila(compte, total) {
  if (!total) return 0;
  let punts = 0;
  ASSIM_NIVELLS.forEach(n => { punts += _assimPes(n.key) * (compte[n.key] || 0); });
  return Math.round(punts / total * 100);
}

function _assimResumCel(compte, total) {
  const pct = _assimPctFila(compte, total);
  const color   = pct >= 80 ? '#065F46' : pct >= 50 ? '#92400E' : '#991B1B';
  const bgColor = pct >= 80 ? '#D1FAE5' : pct >= 50 ? '#FEF3C7' : '#FEE2E2';
  const detall = ASSIM_NIVELLS
    .filter(n => compte[n.key])
    .map(n => compte[n.key] + ' ' + n.curt).join(' · ');
  const títol = detall ? detall + ' (de ' + total + ')' : 'Encara no has marcat res d\'aquest alumne';
  return '<span class="assim-resum-pct-pill" title="' + escapeHtml(títol) + '"'
       + ' style="background:' + bgColor + ';color:' + color + '">' + pct + '%</span>';
}

/* Quant compta cada nivell en el percentatge. En Pol, 12/11/2026: «MBA és
   100%, AS és 75%, AAJ és 50% i NA és 0%».

   ⚠ Això fa BAIXAR el percentatge del que ja hi hagi marcat: el ✓ d'abans
   ara és un AS i, per tant, un 75 i no un 100. És a posta i és el que es va
   decidir: amb quatre nivells, si el MBA i l'AS valguessin igual el
   percentatge no els distingiria i no serviria de res tenir-ne quatre.

   El mateix número el fan servir la graella, la fitxa de l'alumne, la vista
   de grup i el full visible: han de dir tots el mateix del mateix nen. */
function _assimPes(key) {
  if (key === 'mba')  return 1;
  if (key === 'ass')  return 0.75;
  if (key === 'aaj')  return 0.5;
  return 0;
}

let _assimTrim    = 1;
let _assimMateria = '';   // cap assignatura inventada: la posa el perfil
let _assimEditObjId = null;

const ASSIM_MATERIES = {
  matematiques: 'Matemàtiques',
  catala:       'Català',
  medi:         'Medi Natural',
  musica:       'Música',
  angles:       'Anglès',
};

/* --- Persistència --- */

/* LA CLAU AMB QUÈ ES DESA UN ASSOLIMENT — ha de portar el GRUP.

   Trobat a l'auditoria del 6/9/2026. Les assignatures «d'altres cursos» del
   perfil van indexades per CURS, no per grup: la clau de Música a 3r era
   `musica__3r` per a 3r A, 3r B i 3r C alhora. Les tres línies compartien la
   mateixa graella —el que posaves a l'una sortia a l'altra i la trepitjava—
   i a direcció encara era pitjor: amb el perfil buit la clau no portava ni
   curs (`matematiques`), i els divuit grups compartien les mateixes marques.

   Aquí s'hi afegeix el grup on s'està treballant, i NOMÉS quan la clau no en
   porta ja. Les de tutoria (`catala__2nc`) es queden igual a posta: així les
   rúbriques i les valoracions que les mestres ja tenen desades no es mouen
   de lloc el dia que s'actualitzin. */
/* El paràmetre `mat` és per al generador de comentaris, que ha de poder
   llegir els assoliments d'una assignatura sense obrir-ne la pantalla. Sense
   paràmetre, es comporta exactament com sempre. */
function _assimClauMat(mat) {
  const m = (mat === undefined || mat === null) ? _assimMateria : mat;
  const g = (typeof _grupDeTreball === 'function') ? (_grupDeTreball() || '') : '';
  if (!g || typeof m !== 'string') return m;
  /* El Tallers de la pròpia tutoria (`grupFix`) no és d'un altre curs: la
     seva clau ja porta el grup i es desa on s'ha desat sempre. */
  const esDAltreCurs = (typeof _assigDesdobMap !== 'undefined') && !!_assigDesdobMap[m] && !_assigDesdobMap[m].grupFix;
  const jaPortaGrup = m.indexOf('__') !== -1 && !esDAltreCurs;
  if (jaPortaGrup) return m;
  return m + '@' + g.toString().toLowerCase().replace(/[^a-z0-9]/g, '');
}

/* Llegeix amb la clau nova i, si encara no hi ha res, amb la vella. Així el
   que una mestra ja tingués desat no desapareix el dia de l'actualització. */
function _assimLlegeix(nova, vella) {
  const v = localStorage.getItem(nova);
  return v !== null ? v : localStorage.getItem(vella);
}

function assimObjKey(mat, trim)      { return `assim_obj_${_assimClauMat(mat)}_${trim === undefined ? _assimTrim : trim}`; }
function assimObjKeyVella(mat, trim) { return `assim_obj_${(mat === undefined || mat === null) ? _assimMateria : mat}_${trim === undefined ? _assimTrim : trim}`; }

/* ---------- ELS OBJECTIUS OFICIALS DE DIRECCIÓ ----------

   Els objectius de cada curs, trimestre i àrea els publica direcció i viuen
   dins l'app (`js/objectius.js`). La mestra no els ha d'escriure: entra, els
   troba fets i només marca cada alumne.

   Els seus (els que s'afegeixi ella amb «+ Afegir objectiu») van DARRERE i es
   desen al navegador com sempre. Els oficials no es desen enlloc: si direcció
   en canvia la redacció, la propera versió de l'app ja porta la bona i les
   marques es queden al seu lloc (veure `_objId` a js/objectius.js). */

/* El curs i el nom de debò d'una assignatura del selector d'Assoliments.
   «Música · 3r A» no serveix per buscar: cal «3r» i «Música». */
function _assimCursINom(matKey) {
  const k = matKey || _assimMateria;
  const nom = (typeof _assigNomMap !== 'undefined' && _assigNomMap[k]) ? _assigNomMap[k] : '';
  const dd = (typeof _assigDesdobMap !== 'undefined') ? _assigDesdobMap[k] : null;
  if (dd && dd.curs) return { curs: dd.curs, nom: dd.assig || nom };
  const g = (typeof _assigGrupMap !== 'undefined' && _assigGrupMap[k]) ? _assigGrupMap[k] : '';
  /* El grup s'escriu «2n C»: el curs és el primer tros. Si no hi ha grup
     associat (p. ex. la tutoria), es fa servir el curs del perfil. */
  let curs = (g || '').toString().trim().split(/\s+/)[0] || '';
  if (!curs && typeof _perfil !== 'undefined' && _perfil && _perfil.tutorCurs) curs = _perfil.tutorCurs;
  return { curs, nom };
}

/* Tots els oficials d'aquesta assignatura, sense filtrar per taller. */
function _assimOficialsTots(mat, trim) {
  if (typeof objectiusOficials !== 'function') return [];
  const m = (mat === undefined || mat === null) ? _assimMateria : mat;
  const t = (trim === undefined) ? _assimTrim : trim;
  const { curs, nom } = _assimCursINom(m);
  if (!curs || !nom) return [];
  try { return objectiusOficials(curs, t, nom) || []; } catch (e) { return []; }
}

/* ---------- QUIN TALLER FA ELLA ----------

   En Pol, 9/11/2026: «en els assoliments de tallers hi surten un llistat de
   tots els tallers que es fan. Un mestre només en fa un d'aquests […] el dels
   altres no es pot pas avaluar».

   Els documents de direcció posen els objectius de Tallers per BLOCS —
   Plàstica, Robòtica, Teatre, Taller d'estampació, Stop Motion…— i cada
   mestra en fa un. Sense triar, a 4t li sortien 33 objectius de quatre
   tallers i només nou eren seus.

   No va per assignatura, va per BLOCS: així la barra surt sola a qualsevol
   assignatura que en porti més d'un, sense haver d'escriure «Tallers» enlloc
   ni tornar-hi el dia que direcció parteixi una altra àrea.

   ⚠ ES DESA AL PERFIL, no al navegador: és una cosa d'ella, no d'aquell
   ordinador (regla 4 del CLAUDE.md, i el mateix que fa `_desdobSetGrup` amb
   el grup de desdoblament). Si ho desés al navegador, al mòbil li tornarien
   a sortir els quatre tallers. */
function _assimBlocClau(mat) {
  const { curs, nom } = _assimCursINom((mat === undefined || mat === null) ? _assimMateria : mat);
  return _objNorm(curs) + '|' + _objNorm(nom);
}

function _assimBlocsDisponibles(mat, trim) {
  const vistos = [];
  _assimOficialsTots(mat, trim).forEach(o => {
    if (o.bloc && vistos.indexOf(o.bloc) === -1) vistos.push(o.bloc);
  });
  return vistos;
}

/* El que ha triat, si encara existeix.

   ⚠ La segona meitat importa: els objectius són provisionals i direcció pot
   reanomenar un taller d'un trimestre a l'altre. Si el desat ja no hi és, no
   mana: val més ensenyar-los tots i que ella ho torni a triar que no pas
   deixar-li la graella buida sense dir-li per què. */
function assimBlocTriat(mat, trim) {
  const m = (typeof _perfil !== 'undefined' && _perfil && _perfil.assimBloc) ? _perfil.assimBloc : null;
  if (!m) return '';
  const b = m[_assimBlocClau(mat)];
  if (!b) return '';
  return _assimBlocsDisponibles(mat, trim).indexOf(b) !== -1 ? b : '';
}

function assimTriaBloc(bloc) {
  if (typeof _perfil === 'undefined' || !_perfil) return;
  if (!_perfil.assimBloc || typeof _perfil.assimBloc !== 'object') _perfil.assimBloc = {};
  if (bloc) _perfil.assimBloc[_assimBlocClau()] = bloc;
  else delete _perfil.assimBloc[_assimBlocClau()];
  /* No s'espera el servidor: triar el teu taller ha de ser instantani. Si el
     desat falla, al navegador ja hi és i es tornarà a desar al proper canvi.
     Mateix criteri que `_desdobSetGrup`, i per la mateixa porta: si el perfil
     encara no ha arribat del full, no s'hi envia un de buit. */
  if (typeof _perfilDesaSol === 'function') _perfilDesaSol('assimBloc');
  renderAssoliments();
}

function assimObjOficials(mat, trim) {
  const tots = _assimOficialsTots(mat, trim);
  const b = assimBlocTriat(mat, trim);
  return b ? tots.filter(o => o.bloc === b) : tots;
}

/* La barra per triar el taller propi, just sota la del grup. Només surt si hi
   ha més d'un bloc: a Matemàtiques o a Català no hi ha res a triar. */
function _renderAssimBlocBar() {
  const el = document.getElementById('assimBlocBar');
  if (!el) return;
  const blocs = _assimBlocsDisponibles();
  if (blocs.length < 2) { el.innerHTML = ''; return; }

  const triat = assimBlocTriat();
  const { nom } = _assimCursINom(_assimMateria);
  const esTaller = _objNorm(nom) === 'tallers';
  const etiqueta = esTaller ? 'El teu taller' : 'El teu bloc';

  /* ⚠ Els botons es munten amb concatenació, no amb una variable que pugui
     valdre '': veure «Botons que no fan res» al CLAUDE.md. */
  let html = '<div class="desdob-bar desdob-bar-bloc">'
           + '<span class="desdob-bar-label">' + etiqueta + ':</span>';
  blocs.forEach(b => {
    html += '<button type="button" class="desdob-chip' + (b === triat ? ' actiu' : '') + '"'
         +  ' onclick="assimTriaBloc(\'' + _idJs(b) + '\')">' + escapeHtml(b) + '</button>';
  });
  html += '<button type="button" class="desdob-chip' + (triat ? '' : ' actiu') + '"'
       +  ' onclick="assimTriaBloc(\'\')" title="Veure els objectius de tots els tallers">Tots</button>';
  if (!triat) {
    html += '<span class="desdob-bar-nota">Tria el teu i només avaluaràs els seus objectius.</span>';
  }
  html += '</div>';
  el.innerHTML = html;
}

/* Deixa constància de quin curs i assignatura hi ha darrere d'aquesta clau,
   perquè el full visible d'assoliments pugui tornar a trobar els objectius
   oficials d'una assignatura que ara mateix no està oberta. Només s'hi desa
   el curs i el nom: el text dels objectius surt sempre de l'app. */
function _assimRecordaOficials() {
  const { curs, nom } = _assimCursINom(_assimMateria);
  if (!curs || !nom) return;
  /* Hi va també el taller triat: si no, el full visible li tornaria a posar
     els objectius dels tallers de les altres mestres, que és justament el que
     s'acabava de treure de la pantalla. */
  const bloc = (typeof assimBlocTriat === 'function') ? assimBlocTriat() : '';
  try {
    localStorage.setItem(`assim_ofi_${_assimClauMat()}_${_assimTrim}`, JSON.stringify({ curs, nom, bloc }));
  } catch (e) { /* navegador sense espai: tant se val, és només per al full */ }
}

/* Els de la mestra, i prou. */
function assimObjPropis(mat, trim) {
  try { return JSON.parse(_assimLlegeix(assimObjKey(mat, trim), assimObjKeyVella(mat, trim)) || '[]') || []; }
  catch (e) { return []; }
}

/* Tots els que ha de veure: primer els de direcció, després els seus. */
function assimObjLoad(mat, trim) { return assimObjOficials(mat, trim).concat(assimObjPropis(mat, trim)); }

function assimObjSave(v) {
  /* ⚠ ELS OFICIALS NO ES DESEN MAI AL NAVEGADOR. Si s'hi colessin, el dia que
     direcció en corregís la redacció la mestra es quedaria amb la vella per
     sempre, i amb còpies repetides a la graella. */
  const propis = (v || []).filter(o => o && !o.oficial);
  localStorage.setItem(assimObjKey(), JSON.stringify(propis));
  _assimSaveObjToSheets(_assimClauMat(), _assimTrim);   // dades ocultes (sync)
  _autoSyncAssimSheet(_assimTrim);                    // full visible bonic
}

function assimValKey(sid, objId, mat, trim)      { return `assim_${_assimClauMat(mat)}_${trim === undefined ? _assimTrim : trim}_${sid}_${objId}`; }
function assimValKeyVella(sid, objId, mat, trim) { return `assim_${(mat === undefined || mat === null) ? _assimMateria : mat}_${trim === undefined ? _assimTrim : trim}_${sid}_${objId}`; }
// Identificador ESTABLE d'un alumne per als assoliments: rowId si existeix
// (estable entre càrregues), si no l'id de posició (compatibilitat).
function _assimSid(s) {
  if (s && s.rowId !== undefined && s.rowId !== null && s.rowId !== '') return s.rowId;
  if (typeof s === 'object' && s) return s.id;
  /* ⚠ AQUEST `===` ERA EL QUE FEIA QUE LES NOTES D'ACTITUD NO ES DESESSIN.

     Reportat per la directora el 23/10/2026: «ella posa les notes i no li
     surten». I passava a tothom.

     `s.id` és un NÚMERO (la posició a la llista) i el que ve d'una casella de
     la pantalla és TEXT («0»), perquè surt d'un atribut del DOM. Amb `===`,
     `0 === '0'` és fals: no trobava l'alumne i tornava el text tal qual. O
     sigui que el panell d'actitud DESAVA per posició i la graella i el full
     LLEGIEN pel codi de l'alumne. Dues claus diferents.

     El primer cop no es notava —la clau del codi encara no existia i es
     migrava la de la posició—, però a partir de la primera arrencada
     següent, amb la clau del codi ja plena del que hi ha al servidor, tot el
     que la mestra hi escrivia es desava en un lloc que ningú no llegeix: la
     pantalla seguia ensenyant el número d'abans i el full també. Deia
     «Actitud guardada» cada vegada.

     Comparat com a text, l'alumne es troba sempre i totes dues bandes fan
     servir el codi permanent. Veure `_actitudKey` (js/notes.js). */
  const st = students.find(x => String(x.id) === String(s));
  if (st && st.rowId !== undefined && st.rowId !== null && st.rowId !== '') return st.rowId;
  return s;
}
/* Torna sempre la CLAU DEL NIVELL ('mba'|'ass'|'aaj'|'nass') o null, tradueixi
   o no el que hi hagi desat (veure `_assimNivell`). */
function assimValGet(sid, objId, mat, trim) {
  const v = _assimLlegeix(assimValKey(sid, objId, mat, trim), assimValKeyVella(sid, objId, mat, trim));
  if (v === null) return null;
  try { return _assimNivell(JSON.parse(v)); } catch (e) { return null; }
}
function assimValSet(sid, objId, val, mat, trim) {
  const t = (trim === undefined) ? _assimTrim : trim;
  if (val === null) localStorage.removeItem(assimValKey(sid, objId, mat, t));
  else localStorage.setItem(assimValKey(sid, objId, mat, t), JSON.stringify(val));
  /* Quins objectius i quins alumnes: es miren ARA, no d'aquí a un segon quan
     surti el desat (veure `_assimSaveValsToSheets`). */
  let _objs = null;
  try { _objs = assimObjLoad(mat, t); } catch (e) { _objs = null; }
  _assimSaveValsToSheets(_assimClauMat(mat), t, _objs);  // dades ocultes (sync)
  _autoSyncAssimSheet(t);                         // full visible bonic
}

/* --- Render --- */
function renderAssoliments() {
  // Trimestre automàtic (mateixa regla que notes)
  const trimActual = getTrimestreActual();
  if (trimActual !== null && _assimTrim !== trimActual) {
    _assimTrim = trimActual;
    document.querySelectorAll('#assimTrimSelector .trim-sel-btn').forEach(b => {
      b.classList.toggle('active', parseInt(b.dataset.trim) === trimActual);
    });
  }
  _assimSincronitzaBotons();
  _renderAssimBlocBar();
  _renderAssimTable();
  _renderAssimResum();
}

/* ⚠ EL BOTÓ ENCÈS SEMPRE HA DE SER EL DE LA GRAELLA QUE ES VEU.

   L'arranjament de debò és a `_perfilRenderAssimSelector` (js/perfil.js), que
   era qui encenia el primer botó cada vegada que es repintava. Això d'aquí és
   la xarxa de sota: es crida a cada pintada de la graella, o sigui que si
   algun dia una altra cosa torna a repintar el selector, el que es veu i el
   que està encès no es poden separar. Val més una línia de més que no pas que
   en Pol es torni a trobar els objectius de Mates amb l'Anglès encès. */
function _assimSincronitzaBotons() {
  document.querySelectorAll('#assimMateriaSelector .trim-sel-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.mat === _assimMateria);
  });
  document.querySelectorAll('#assimTrimSelector .trim-sel-btn').forEach(b => {
    b.classList.toggle('active', parseInt(b.dataset.trim, 10) === _assimTrim);
  });
}

async function selectAssimTrim(trim, btn) {
  const trimActual = getTrimestreActual();
  if (trimActual !== null && trim !== trimActual && !trimAlertSuprimida()) {
    const ok = await showTrimAlert(trimActual, trim);
    if (!ok) return; // no canvia
  }
  _assimTrim = trim;
  document.querySelectorAll('#assimTrimSelector .trim-sel-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  _renderAssimTable();
  _renderAssimResum();
}

async function selectAssimMateria(mat, btn) {
  _assimMateria = mat;
  document.querySelectorAll('#assimMateriaSelector .trim-sel-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  // Carrega els alumnes del grup d'aquesta assignatura ABANS de renderitzar
  await _assimLoadGrupStudents(mat, true);
}

// Inicialitza la pàgina d'Assoliments: genera el selector i carrega els
// alumnes del grup de l'assignatura seleccionada (crític: han de ser els correctes)
async function _initAssolimentsPage() {
  if (typeof _perfilRenderAssimSelector === 'function') _perfilRenderAssimSelector();
  await _assimLoadGrupStudents(_assimMateria, true);
}

// Carrega els alumnes del grup associat a l'assignatura d'assoliments seleccionada
async function _assimLoadGrupStudents(matKey, laTriaLaMestra) {
  // Assegura't que els mapes estan poblats (selector generat)
  if ((typeof _assigGrupMap === 'undefined' || Object.keys(_assigGrupMap).length === 0)
      && typeof _perfilRenderAssimSelector === 'function') {
    _perfilRenderAssimSelector();
  }
  // Assignatura de desdoblament rotatori (p. ex. Tallers 3r): mostra el
  // selector de grup i carrega el grup actual (barrejant classes).
  const dd = (typeof _assigDesdobMap !== 'undefined') ? _assigDesdobMap[matKey] : null;
  /* ⚠ Que no s'avaluïn els nens d'una altra classe mentre arriba la llista
     bona (el cas de la Mireia, 6/10/2026: veure `_netejaAlumnesSiSonDUnAltre`). */
  if (laTriaLaMestra && typeof _netejaAlumnesSiSonDUnAltre === 'function') {
    const _g = (typeof _assigGrupMap !== 'undefined') ? _assigGrupMap[matKey] : null;
    _netejaAlumnesSiSonDUnAltre(dd ? null : _g, dd);
  }
  if (dd) {
    if (typeof _renderDesdobControl === 'function') _renderDesdobControl('assimDesdobBar', dd, () => _assimLoadGrupStudents(matKey));
    if (typeof _loadDesdobStudents === 'function') await _loadDesdobStudents(dd.curs, dd.assig);
    renderAssoliments();
    return;
  }
  const _bar = document.getElementById('assimDesdobBar'); if (_bar) _bar.innerHTML = '';

  const grup = (typeof _assigGrupMap !== 'undefined') ? _assigGrupMap[matKey] : null;
  const nomBase = (typeof _assigNomMap !== 'undefined') ? _assigNomMap[matKey] : null;
  if (!grup) {
    // Sense grup associat: usa el grup de tutoria
    if (typeof _restoreTutoriaStudents === 'function') _restoreTutoriaStudents();
    renderAssoliments();
    return;
  }
  if (typeof _ensureGrupStudents === 'function') {
    // _ensureGrupStudents ja aplica el desdoblament si l'assignatura n'és
    await _ensureGrupStudents(grup, nomBase || matKey);
    renderAssoliments();
  }
}

function _renderAssimTable() {
  /* Sense assignatura triada (perfil buit) no hi ha res a avaluar: val mes
     dir-ho que no pas ensenyar la taula d'una assignatura inventada. */
  if (!_assimMateria || typeof ASSIM_MATERIES === 'undefined' || !ASSIM_MATERIES[_assimMateria]) {
    const w0 = document.getElementById('assimTableWrap');
    /* ⚠ ABANS CULPAVA SEMPRE EL PERFIL (6/10/2026).
       A una app acabada de donar, aquí hi deia «digues quines assignatures
       fas» encara que el perfil estigués bé i el que faltés fos la connexió.
       La mestra anava al perfil, no hi trobava res per arreglar i trucava.
       `_motiuSenseAlumnes()` ja mira la connexió primer: es fa servir. */
    const _m = (typeof _motiuSenseAlumnes === 'function') ? _motiuSenseAlumnes() : null;
    if (w0) w0.innerHTML = (!config.scriptUrl && _m)
      ? '<div class="tasques-empty"><p><strong>' + _m.titol + '.</strong><br>' + _m.text + '</p></div>'
      : '<div class="tasques-empty"><p>Primer digues quines assignatures fas a <strong>El meu perfil</strong>.</p></div>';
    const c0 = document.getElementById('assimObjCount'); if (c0) c0.textContent = '';
    return;
  }
  _assimRecordaOficials();
  const objectius = assimObjLoad();
  const wrap = document.getElementById('assimTableWrap');
  const countEl = document.getElementById('assimObjCount');
  if (countEl) countEl.textContent = objectius.length + ' objectiu' + (objectius.length !== 1 ? 's' : '');

  if (!objectius.length) {
    wrap.innerHTML = `<div class="tasques-empty">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" width="36" height="36"><circle cx="12" cy="12" r="10"/><polyline points="16 8 10 14 7 11"/></svg>
      <p>Sense objectius per <strong>${ASSIM_MATERIES[_assimMateria]}</strong> al ${getTrimLabel(_assimTrim)}.<br>
      Clica <strong>+ Afegir objectiu</strong> per crear-ne.</p>
    </div>`;
    return;
  }

  /* Si els objectius els ha posat direcció, es diu d'on surten —i que encara
     són provisionals— perquè la mestra no es pensi que els ha escrit ella ni
     que són definitius. */
  const oficials = objectius.filter(o => o.oficial);
  let html = '';

  /* ⚠ SI DIRECCIÓ HA CANVIAT LA LLISTA SENCERA, S'HA DE DIR.

     Les marques van per posició, i això és bo quan es corregeix la redacció
     d'un objectiu: no es perd res. Però quan direcció en reescriu la llista
     de dalt a baix —el 9/11/2026 ho va fer amb Matemàtiques de 2n: de quinze
     objectius a dotze i no els mateixos— les marques es queden a la seva
     casella i ara són d'un objectiu que diu una altra cosa. L'app no ho pot
     endevinar ni arreglar: només ho pot dir. Veure `canvis` a
     js/objectius.js. */
  if (typeof objectiusCanvi === 'function') {
    const { curs, nom } = _assimCursINom(_assimMateria);
    const canvi = (curs && nom) ? objectiusCanvi(curs, _assimTrim, nom) : null;
    if (canvi) {
      html += '<div class="assim-ofi-avis assim-ofi-canvi">'
           +  '<strong>Atenció: aquests objectius han canviat'
           +  (canvi.data ? ' (' + escapeHtml(canvi.data) + ')' : '') + '.</strong> '
           +  escapeHtml(canvi.que || '')
           +  ' Si ja n’havies marcat abans, <strong>repassa-ho</strong>: les marques '
           +  'es queden al seu número d’objectiu i ara poden ser d’un objectiu que diu una altra cosa.'
           +  '</div>';
    }
  }

  if (oficials.length) {
    const prov = oficials.some(o => o.provisional);
    html += '<div class="assim-ofi-avis' + (prov ? ' assim-ofi-prov' : '') + '">'
          + (prov
             ? '<strong>Objectius provisionals.</strong> Són els de direcció per al '
               + getTrimLabel(_assimTrim) + ', però encara s’estan revisant: la redacció pot canviar. '
               + 'El que marquis no es perd quan es corregeixin.'
             : '<strong>Objectius de direcció</strong> del ' + getTrimLabel(_assimTrim)
               + '. Només els has de marcar.')
          + '</div>';
  }

  html += _assimPasHtml(objectius);
  wrap.innerHTML = html;
}

/* ============================================================
   UN OBJECTIU CADA VEGADA (en Pol, 23/11/2026)
   ------------------------------------------------------------
   «Ara mateix és una pluja de botons, és un mareig […] entre els scrolls
   laterals que et fan perdre d'un lloc a un altre, no saps de quin alumne
   estàs. L'assoliment està mig escrit que has d'apretar el botó
   d'informació per poder-lo llegir sencer.»

   Abans era una graella: una columna per objectiu (fins a 33 a Tallers),
   cada casella amb quatre botons, el text de l'objectiu retallat a dalt i
   la taula llisquent de costat. Ara surt UN objectiu, sencer i ben gran, i
   a sota la llista de tots els alumnes del grup, cadascun amb el seu % i
   els quatre botons. «Anterior» i «Següent» passen d'objectiu, i la tira
   de números de dalt diu quins ja estan acabats i deixa saltar a qualsevol.

   On és la mestra es recorda per l'IDENTIFICADOR de l'objectiu, no per la
   posició: si tria un altre taller, si n'afegeix un de seu o si arriben les
   dades del full i es repinta tot, no la fa saltar a un altre objectiu.
   La primera vegada que obre una assignatura, comença pel primer objectiu
   on encara queda algun alumne per marcar.

   Com es desa no ha canviat gens: les mateixes claus i el mateix full. Els
   quatre botons són els de la v378 (`_assimCasella4` i `assimPosa`).
   ============================================================ */
const _assimOnSoc = {};   // «clau de l'assignatura|trimestre» → id de l'objectiu que es mira

function _assimOnClau() { return _assimClauMat() + '|' + _assimTrim; }

/* Quants alumnes tenen marcat aquest objectiu. */
function _assimMarcats(obj) {
  let n = 0;
  students.forEach(s => { if (assimValGet(_assimSid(s), obj.id)) n++; });
  return n;
}

/* L'índex de l'objectiu que es mira, dins de la llista que es veu ara. */
function _assimIdxActual(objectius) {
  if (!objectius.length) return 0;
  const id = _assimOnSoc[_assimOnClau()];
  let i = id ? objectius.findIndex(o => o.id === id) : -1;
  if (i === -1) {
    /* Primer cop (o l'objectiu ja no hi és): el primer on falta algú. */
    i = students.length ? objectius.findIndex(o => _assimMarcats(o) < students.length) : 0;
    if (i === -1) i = 0;
    _assimOnSoc[_assimOnClau()] = objectius[i].id;
  }
  return i;
}

/* L'objectiu que es mira ara (el fan servir les proves i l'avís d'error). */
function _assimObjActual() {
  const objectius = assimObjLoad();
  return objectius.length ? objectius[_assimIdxActual(objectius)] : null;
}

/* Saltar a l'objectiu i-èssim (la tira de números). */
function assimVesA(i) {
  const objectius = assimObjLoad();
  if (!objectius.length) return;
  const j = Math.max(0, Math.min(objectius.length - 1, i));
  _assimOnSoc[_assimOnClau()] = objectius[j].id;
  _renderAssimTable();
}

/* «Anterior» i «Següent». Els de sota tornen a pujar a dalt de l'objectiu:
   si no, la mestra es queda a baix de la llista i no veu el text nou. */
function assimPas(delta, puja) {
  const objectius = assimObjLoad();
  if (!objectius.length) return;
  assimVesA(_assimIdxActual(objectius) + delta);
  if (puja) {
    const e = document.querySelector('#assimTableWrap .assim-pas');
    if (e && e.scrollIntoView) e.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}

function _assimTiraEstat(obj) {
  if (!students.length) return '';
  const n = _assimMarcats(obj);
  return n >= students.length ? ' fet' : (n ? ' mig' : '');
}

function _assimPasHtml(objectius) {
  const i = _assimIdxActual(objectius);
  const obj = objectius[i];
  const total = objectius.length;
  const marcats = _assimMarcats(obj);

  /* ⚠ Els botons es munten amb concatenació, mai amb una variable que pugui
     valdre '' dins d'un `onclick` (el parany del 2/9/2026). */
  const navega = (peu) =>
    '<div class="assim-pas-nav' + (peu ? ' assim-pas-peu' : '') + '">'
    + '<button type="button" class="btn btn-ghost assim-pas-ant"' + (i === 0 ? ' disabled' : '')
    +   ' onclick="assimPas(-1,' + (peu ? 'true' : 'false') + ')">‹ Anterior</button>'
    + (peu ? '' : '<span class="assim-pas-on">Objectiu <strong>' + (i + 1) + '</strong> de ' + total + '</span>')
    + '<button type="button" class="btn ' + (peu ? 'btn-primary' : 'btn-ghost') + ' assim-pas-seg"'
    +   (i === total - 1 ? ' disabled' : '')
    +   ' onclick="assimPas(1,' + (peu ? 'true' : 'false') + ')">'
    +   (peu ? 'Següent objectiu ›' : 'Següent ›') + '</button>'
    + '</div>';

  let h = '<div class="assim-pas" data-idx="' + i + '" data-total="' + total + '">';
  h += navega(false);

  /* La tira: un número per objectiu. Ple, si tots els alumnes ja el tenen
     marcat; a mitges, si n'hi ha algun. El text sencer, al rètol. */
  h += '<div class="assim-tira" role="navigation" aria-label="Objectius">';
  objectius.forEach((o, k) => {
    h += '<button type="button" class="assim-tira-num' + (k === i ? ' actual' : '') + _assimTiraEstat(o) + '"'
      +  (o.bloc ? ' data-bloc="' + escapeHtml(o.bloc) + '"' : '')
      +  (k === i ? ' aria-current="true"' : '')
      +  ' title="' + escapeHtml((k + 1) + '. ' + (o.nom ? o.nom + ' — ' : '') + _assimObjTextComplet(o)) + '"'
      +  ' onclick="assimVesA(' + k + ')">' + (k + 1) + '</button>';
  });
  h += '</div>';

  /* L'objectiu, sencer. */
  h += '<div class="assim-obj-fitxa' + (obj.oficial ? ' assim-obj-oficial' : '') + '">';
  if (obj.bloc) h += '<div class="assim-obj-bloc">' + escapeHtml(obj.bloc) + '</div>';
  if (!obj.oficial && obj.nom) h += '<div class="assim-obj-nom">' + escapeHtml(obj.nom) + '</div>';
  h += '<p class="assim-obj-text">' + escapeHtml(obj.text || obj.nom || ('Objectiu ' + (i + 1))) + '</p>';
  h += '<div class="assim-obj-peu"><span class="assim-obj-compte">'
    +  (students.length ? marcats + ' de ' + students.length + ' alumnes marcats' : '') + '</span>';
  if (!obj.oficial) {
    h += '<button type="button" class="btn btn-ghost btn-sm assim-obj-edit" onclick="openAssimObj(\'' + _idJs(obj.id) + '\')">✎ Editar</button>'
      +  '<button type="button" class="btn btn-ghost btn-sm assim-obj-esborra" onclick="deleteAssimObjDirect(\'' + _idJs(obj.id) + '\')">Esborrar</button>';
  }
  h += '</div></div>';

  /* Els alumnes: nom, el seu % de tots els objectius, i els quatre botons. */
  if (!students.length) {
    h += '<p class="home-empty-hint">Encara no hi ha alumnes en aquest grup.</p>';
  } else {
    h += '<div class="assim-alumnes">';
    students.forEach(s => {
      const sid = _assimSid(s);
      const compte = { mba: 0, ass: 0, aaj: 0, nass: 0 };
      objectius.forEach(o => { const v = assimValGet(sid, o.id); if (v) compte[v]++; });
      const info = _assimNivellInfo(assimValGet(sid, obj.id));
      h += '<div class="assim-alumne" data-sid="' + escapeHtml(String(sid)) + '">'
        +  '<span class="assim-al-nom">' + escapeHtml(nomAlumne(s)) + '</span>'
        +  '<span class="assim-al-pct">' + _assimResumCel(compte, total) + '</span>'
        +  _assimCasella4(sid, obj.id, info, 'div')
        +  '</div>';
    });
    h += '</div>';
  }

  h += navega(true);
  h += '</div>';
  return h;
}

/* Després de marcar: el comptador de l'objectiu i el seu número de la tira,
   sense repintar res (que la pantalla no salti mentre es marca). */
function _assimRefrescaProgres() {
  const pas = document.querySelector('#assimTableWrap .assim-pas');
  if (!pas) return;
  const obj = _assimObjActual();
  if (!obj) return;
  const n = _assimMarcats(obj);
  const c = pas.querySelector('.assim-obj-compte');
  if (c) c.textContent = n + ' de ' + students.length + ' alumnes marcats';
  const num = pas.querySelector('.assim-tira-num.actual');
  if (num) {
    num.classList.toggle('fet', n >= students.length);
    num.classList.toggle('mig', n > 0 && n < students.length);
  }
}

function _renderAssimResum() {
  const objectius = assimObjLoad();
  const list = document.getElementById('assimResum');
  if (!list) return; // el resum no es mostra en aquesta pantalla: no facis res
  if (!objectius.length || !students.length) {
    list.innerHTML = '<p class="home-empty-hint">Afegeix objectius per veure el resum.</p>';
    return;
  }

  list.innerHTML = students.map(s => {
    let puntsR = 0;
    objectius.forEach(obj => {
      puntsR += _assimPes(assimValGet(_assimSid(s), obj.id));
    });
    const pct = Math.round(puntsR / objectius.length * 100);
    const color = pct >= 80 ? '#065F46' : pct >= 50 ? '#92400E' : '#991B1B';
    const barBg = pct >= 80 ? '#22C55E' : pct >= 50 ? '#F59E0B' : '#EF4444';

    return `<div class="assim-resum-item">
      <div class="assim-resum-nom">${escapeHtml(nomAlumne(s))}</div>
      <div class="assim-resum-bar-wrap">
        <div class="assim-resum-bar" style="width:${pct}%;background:${barBg}"></div>
      </div>
      <span class="assim-resum-pct" style="color:${color}">${pct}%</span>
    </div>`;
  }).join('');
}

/* ============================================================
   UNA CASELLA, QUATRE BOTONS (en Pol, 22/11/2026)
   ------------------------------------------------------------
   «Es fa molt pesat haver d'anar clicant la casella fins a trobar l'opció
   que vols. El que has de fer és dividir cada una de les caselles en les 4
   opcions.»

   Abans la casella anava passant — → MBA → AS → AAJ → NA → —: per posar un
   NA calien quatre clics, i si te'n passaves, quatre més. Ara cada casella
   porta els quatre nivells i un sol toc posa el que vols. Tocar el que ja
   hi és el treu (és com s'esmena una marca posada sense voler).

   La casella continua sent `.assim-cell` amb la classe del nivell (el color
   de fons es veu d'una ullada, com abans), i el nivell també hi és a
   `data-nivell`. Els botons no tenen cap altra feina: tota la lògica és a
   `assimPosa`.
   ============================================================ */
function _assimCasella4(sid, objId, info, etiqueta) {
  const tag = etiqueta || 'td';
  const cls = info ? info.cls : 'assim-cell buit';
  const sidJs = _idJs(sid), objJs = _idJs(objId);
  const botons = ASSIM_NIVELLS.map(n => {
    const on = info && info.key === n.key;
    return '<button type="button" class="assim-op ' + n.key + (on ? ' on' : '') + '"'
         + ' aria-pressed="' + (on ? 'true' : 'false') + '"'
         + ' title="' + escapeHtml(n.nom) + (on ? ' (toca-ho per treure-ho)' : '') + '"'
         + ' onclick="assimPosa(\'' + sidJs + '\',\'' + objJs + '\',\'' + n.key + '\',this)">'
         + n.curt + '</button>';
  }).join('');
  return '<' + tag + ' class="' + cls + ' assim-cell4" data-nivell="' + (info ? info.curt : '') + '"'
       + ' title="' + (info ? escapeHtml(info.nom) : 'Sense avaluar') + '">'
       + '<div class="assim-4">' + botons + '</div></' + tag + '>';
}

/* Un toc a un dels quatre botons: posa aquell nivell, o el treu si ja hi era. */
function assimPosa(sid, objId, key, btn) {
  const cur = _assimNivell(assimValGet(sid, objId));
  const next = (cur === key) ? null : key;
  assimValSet(sid, objId, next);
  const td = btn && btn.closest ? btn.closest('.assim-cell4') : null;
  if (td) _applyAssimCell(td, next);
  _updateAssimRowPct(sid);
  _assimRefrescaProgres();
}

/* --- Clicar una casella sencera: — → MBA → AS → AAJ → NA → — ---
   Ja no hi ha cap casella que ho faci (ara són quatre botons: veure
   `assimPosa`). Es queda per a qui la cridi des de fora. */
function toggleAssim(sid, objId, cell) {
  const cur = assimValGet(sid, objId);
  const i = ASSIM_NIVELLS.findIndex(n => n.key === cur);
  /* Sense marcar (i === -1) comença pel primer; l'últim torna a buidar-la,
     que és com s'esmena una marca posada sense voler. */
  const next = (i === -1) ? ASSIM_NIVELLS[0].key
             : (i + 1 < ASSIM_NIVELLS.length) ? ASSIM_NIVELLS[i + 1].key
             : null;

  assimValSet(sid, objId, next);
  _applyAssimCell(cell, next);
  _updateAssimRowPct(sid);
}

function _applyAssimCell(cell, val) {
  const info = _assimNivellInfo(_assimNivell(val));
  cell.title = info ? info.nom : 'Sense avaluar';
  // La casella de quatre botons: es mouen els botons, no el text.
  if (cell.classList && cell.classList.contains('assim-cell4')) {
    cell.className = (info ? info.cls : 'assim-cell buit') + ' assim-cell4';
    cell.setAttribute('data-nivell', info ? info.curt : '');
    cell.querySelectorAll('.assim-op').forEach(b => {
      const on = !!(info && b.classList.contains(info.key));
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      const n = ASSIM_NIVELLS.find(x => b.classList.contains(x.key));
      if (n) b.title = n.nom + (on ? ' (toca-ho per treure-ho)' : '');
    });
    return;
  }
  cell.className  = info ? info.cls : 'assim-cell buit';
  cell.textContent = info ? info.curt : '—';
}

function _updateAssimRowPct(sid) {
  const objectius = assimObjLoad();
  /* La llista d'un objectiu cada vegada (23/11/2026): cada fila porta el
     codi de l'alumne a `data-sid`. */
  document.querySelectorAll('#assimTableWrap .assim-alumne').forEach(fila => {
    if (fila.getAttribute('data-sid') !== String(sid)) return;
    const compte = { mba: 0, ass: 0, aaj: 0, nass: 0 };
    objectius.forEach(obj => { const v = assimValGet(sid, obj.id); if (v) compte[v]++; });
    const pct = fila.querySelector('.assim-al-pct');
    if (pct) pct.innerHTML = _assimResumCel(compte, objectius.length);
  });
  const rows = document.querySelectorAll('.assim-table tbody tr');
  rows.forEach(tr => {
    const nomCell = tr.querySelector('.assim-td-nom');
    if (!nomCell) return;
    /* ⚠ Dues coses que aquí fallaven en silenci (segona auditoria, 8/9/2026):

       · La cel·la del nom pinta `nomAlumne(s)`, que als noms repetits hi
         afegeix «(1)» i «(2)». Buscant per `x.nom` pelat, aquells dos nens
         no es trobaven mai i el seu % no es refrescava.
       · El codi ara arriba com a cadena des de l'atribut; comparar-lo amb
         `!==` contra un número no quadrava mai. Es comparen com a text. */
    const s = students.find(x => nomAlumne(x) === nomCell.textContent) ||
              students.find(x => x.nom === nomCell.textContent);
    if (!s || String(_assimSid(s)) !== String(sid)) return;
    const compte = { mba: 0, ass: 0, aaj: 0, nass: 0 };
    objectius.forEach(obj => {
      const v = assimValGet(_assimSid(s), obj.id);
      if (v) compte[v]++;
    });
    const pctCell = tr.querySelector('.assim-td-pct');
    if (pctCell) pctCell.innerHTML = _assimResumCel(compte, objectius.length);
  });
}

/* El text sencer que es veu a la ⓘ: si l'objectiu és d'un bloc (Plàstica,
   Robòtica, Teatre…), es diu de quin. */
function _assimObjTextComplet(obj) {
  if (!obj) return '';
  const t = obj.text || '';
  return obj.bloc ? (obj.bloc + ' · ' + t) : t;
}

/* --- Modal objectiu --- */
function showAssimObjInfo(objId, event) {
  event.stopPropagation();
  const obj = assimObjLoad().find(o => o.id === objId);
  if (!obj || !obj.text) return;
  // Mostra un tooltip posicionat
  let tip = document.getElementById('assimInfoTip');
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'assimInfoTip';
    tip.className = 'assim-info-tip';
    document.body.appendChild(tip);
    document.addEventListener('click', () => tip.style.display = 'none');
  }
  const capçalera = obj.oficial
    ? (obj.bloc ? obj.bloc : 'Objectiu de direcció') + (obj.provisional ? ' · provisional' : '')
    : (obj.nom || '');
  tip.innerHTML = `<strong>${escapeHtml(capçalera)}</strong><br>${escapeHtml(obj.text)}`;
  const r = event.target.getBoundingClientRect();
  tip.style.display = 'block';
  tip.style.top     = (r.bottom + window.scrollY + 6) + 'px';
  tip.style.left    = Math.min(r.left + window.scrollX, window.innerWidth - 280) + 'px';
}

/* Un objectiu que ve de direcció no es pot esborrar ni editar des d'aquí: no
   és seu, i si desaparegués d'una app i no de les altres ningú no entendria
   per què. Es diu, en comptes de no fer res. */
function _assimEsOficial(id) {
  return assimObjOficials().some(o => o.id === id);
}

function deleteAssimObjDirect(id) {
  if (_assimEsOficial(id)) {
    showToast('Aquest objectiu l’ha posat direcció: no es pot esborrar', 'info');
    return;
  }
  if (!confirm('Eliminar aquest objectiu i totes les seves avaluacions?')) return;
  _assimQuedatAlLloc(id);
  const objectius = assimObjPropis().filter(o => o.id !== id);
  students.forEach(s => localStorage.removeItem(assimValKey(_assimSid(s), id)));
  assimObjSave(objectius);
  renderAssoliments();
}

/* En esborrar l'objectiu que es mira, quedar-se al mateix lloc (el que ve
   darrere, o l'anterior si era l'últim) i no saltar al primer pendent. */
function _assimQuedatAlLloc(idQueMarxa) {
  const tots = assimObjLoad();
  const i = tots.findIndex(o => o.id === idQueMarxa);
  if (i === -1) return;
  const resten = tots.filter(o => o.id !== idQueMarxa);
  if (resten.length) _assimOnSoc[_assimOnClau()] = resten[Math.min(i, resten.length - 1)].id;
}

function openAssimObj(id) {
  if (id && _assimEsOficial(id)) {
    showToast('Aquest objectiu l’ha posat direcció: no es pot editar', 'info');
    return;
  }
  _assimEditObjId = id;
  const del = document.getElementById('assimObjDelBtn');
  document.getElementById('assimObjTitle').textContent = id ? 'Editar objectiu' : 'Nou objectiu';
  document.getElementById('assimObjSub').textContent   = `${ASSIM_MATERIES[_assimMateria]} · ${getTrimLabel(_assimTrim)}`;
  del.style.display = id ? 'inline-flex' : 'none';

  if (id) {
    const obj = assimObjLoad().find(o => o.id === id);
    document.getElementById('assimObjNom').value  = obj ? (obj.nom  || '') : '';
    document.getElementById('assimObjText').value = obj ? (obj.text || '') : '';
  } else {
    document.getElementById('assimObjNom').value  = '';
    document.getElementById('assimObjText').value = '';
  }
  document.getElementById('assimObjOverlay').classList.add('open');
  setTimeout(() => document.getElementById('assimObjText').focus(), 100);
}

function closeAssimObj() { document.getElementById('assimObjOverlay').classList.remove('open'); }

function saveAssimObj() {
  const nom  = document.getElementById('assimObjNom').value.trim();
  const text = document.getElementById('assimObjText').value.trim();
  /* ⚠ Sense nom, aixo posava el cursor al camp i prou: el boto semblava
     espatllat (auditoria 6/9/2026). Ara es diu que hi falta. */
  if (!nom) { showToast('Posa-li un nom a l’objectiu', 'error'); document.getElementById('assimObjNom').focus(); return; }
  const objectius = assimObjPropis();
  if (_assimEditObjId) {
    const obj = objectius.find(o => o.id === _assimEditObjId);
    if (obj) { obj.nom = nom; obj.text = text; }
  } else {
    const id = Date.now().toString();
    objectius.push({ id, nom, text });
    _assimOnSoc[_assimOnClau()] = id;   // el nou, a la vista: és el que es vol marcar
  }
  assimObjSave(objectius);
  closeAssimObj();
  renderAssoliments();
}

function deleteAssimObj() {
  if (!_assimEditObjId || !confirm('Eliminar aquest objectiu i totes les seves avaluacions?')) return;
  _assimQuedatAlLloc(_assimEditObjId);
  const objectius = assimObjPropis().filter(o => o.id !== _assimEditObjId);
  // Elimina les avaluacions d'aquest objectiu
  students.forEach(s => localStorage.removeItem(assimValKey(_assimSid(s), _assimEditObjId)));
  assimObjSave(objectius);
  closeAssimObj();
  renderAssoliments();
}

/* ============================================================
   AVÍS D'ERROR ALS ASSOLIMENTS
   ------------------------------------------------------------
   Des que els objectius els publica direcció, la mestra NO els pot
   arreglar: si un surt tallat, repetit o a l'assignatura que no toca,
   abans l'editava i ara no. Aquest és el camí per dir-ho.

   Hi va a dins el curs, el trimestre i l'assignatura, perquè «hi ha un
   objectiu malament» sol no serveix de res: amb 683 objectius de sis
   cursos, saber on mirar és la meitat de la feina.
   ============================================================ */
function _assimErrorUbicacio() {
  const { curs, nom } = _assimCursINom(_assimMateria);
  const assig = nom || (typeof ASSIM_MATERIES !== 'undefined' ? ASSIM_MATERIES[_assimMateria] : '') || '(cap assignatura)';
  const trim = (typeof getTrimLabel === 'function') ? getTrimLabel(_assimTrim) : (_assimTrim + 'r trimestre');
  /* I quin objectiu tenia a la vista: ara se'n veu un cada vegada, i sol ser
     aquell el que està malament. */
  let obj = '';
  try {
    const tots = assimObjLoad();
    if (tots.length) { const i = _assimIdxActual(tots); obj = 'objectiu ' + (i + 1) + ' de ' + tots.length; }
  } catch (e) { obj = ''; }
  return [curs || '(curs desconegut)', assig, trim].concat(obj ? [obj] : []).join(' · ');
}

function openAssimError() {
  const sub = document.getElementById('assimErrorSub');
  if (sub) sub.textContent = _assimErrorUbicacio();
  const t = document.getElementById('assimErrorText');
  if (t) t.value = '';
  document.getElementById('assimErrorOverlay').classList.add('open');
  setTimeout(() => { const e = document.getElementById('assimErrorText'); if (e) e.focus(); }, 100);
}

function closeAssimError() {
  document.getElementById('assimErrorOverlay').classList.remove('open');
}

async function enviaAssimError() {
  const camp = document.getElementById('assimErrorText');
  const text = (camp ? camp.value : '').trim();
  /* ⚠ Sense text, això no feia res i el botó semblava espatllat: es diu. */
  if (!text) { showToast('Explica què hi veus malament', 'error'); if (camp) camp.focus(); return; }
  if (!config.scriptUrl) { showToast('Sense connexió al Google Sheets no es pot enviar', 'error'); return; }

  const botó = document.getElementById('assimErrorEnvia');
  if (botó) { botó.disabled = true; botó.textContent = 'Enviant…'; }
  try {
    /* Nom I COGNOM, com a «Tinc una idea!»: al claustre hi ha mestres que es
       diuen igual. */
    const p = (typeof _perfil !== 'undefined' && _perfil) ? _perfil : {};
    const qui = [(p.nom || '').trim(), (p.cognom || '').trim()].filter(x => x).join(' ');
    const r = await appsScriptPost({
      action: 'enviaErrorAssoliments', qui: qui, text: text, ubicacio: _assimErrorUbicacio(),
    });
    if (r && r.ok) {
      closeAssimError();
      showToast('Avís enviat. Gràcies ✓', 'success');
    } else {
      showToast((r && r.error) ? r.error : 'No s’ha pogut enviar', 'error');
    }
  } catch (e) {
    showToast('Error de connexió', 'error');
  } finally {
    if (botó) { botó.disabled = false; botó.textContent = 'Enviar-ho'; }
  }
}

/* Sincronitza tots els assoliments del trimestre actual al Sheets */
// Recull totes les dades d'assoliments d'un trimestre per al full visible
/* ⚠ AIXÒ MIRAVA CINC ASSIGNATURES QUE JA NO EXISTEIXEN.

   Trobat a l'auditoria del 6/9/2026: la llista d'assignatures estava escrita
   a mà (`matematiques`, `catala`, `medi`, `musica`, `angles`) i les claus de
   debò fa temps que porten el grup a dins (`catala__2nc`). O sigui que aquí
   no es trobava mai res: «Assoliments sincronitzats al Sheets ✓» i el full
   `1T_Assoliments` es quedava buit —i, a sobre, s'esborrava i es tornava a
   crear a cada sincronització.

   Ara no s'endevina res: es miren les claus que hi ha de debò al navegador
   per a aquest trimestre. Així també hi entren les assignatures que es facin
   demà, sense haver de tocar aquesta llista mai més. I l'alumne s'identifica
   amb `_assimSid`, que és amb el que s'han desat les valoracions. */
/* ⚠ I TAMBÉ HI HAN D'ENTRAR ELS OBJECTIUS DE DIRECCIÓ (8/11/2026).

   Des que els objectius els publica direcció i viuen dins l'app, una mestra
   pot avaluar un trimestre sencer sense haver escrit mai cap objectiu seu: al
   navegador no hi hauria cap clau `assim_obj_…` i el full `1T_Assoliments`
   d'aquella assignatura hauria sortit buit. Per això cada assignatura que
   s'obre deixa constància del seu curs i nom a `assim_ofi_…`
   (`_assimRecordaOficials`) i aquí es tornen a demanar a `js/objectius.js`.
   Al navegador no s'hi desa cap text: si direcció en corregeix la redacció,
   el full la porta bona a la primera sincronització. */
function _buildAssimSheetData(trim) {
  const data = {};
  const prefix = 'assim_obj_';
  const prefixOfi = 'assim_ofi_';
  const sufix = '_' + trim;
  const claus = [];          // claus d'assignatura amb objectius propis
  const ofi = {};            // clau d'assignatura → { curs, nom }
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || k.slice(-sufix.length) !== sufix) continue;
    if (k.indexOf(prefix) === 0) claus.push(k);
    else if (k.indexOf(prefixOfi) === 0) {
      const mat = k.slice(prefixOfi.length, k.length - sufix.length);
      if (!mat) continue;
      try { ofi[mat] = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { /* res */ }
      if (claus.indexOf(prefix + mat + sufix) === -1) claus.push(prefix + mat + sufix);
    }
  }
  claus.forEach(k => {
    const mat = k.slice(prefix.length, k.length - sufix.length);
    if (!mat) return;
    let objectius = [];
    try { objectius = JSON.parse(localStorage.getItem(k) || '[]') || []; } catch (e) { objectius = []; }
    const info = ofi[mat];
    if (info && info.curs && info.nom && typeof objectiusOficials === 'function') {
      try {
        let ofs = objectiusOficials(info.curs, trim, info.nom) || [];
        /* Només el taller que fa ella: el full ha d'ensenyar el mateix que la
           pantalla, no els objectius dels tallers de les companyes. */
        if (info.bloc) ofs = ofs.filter(o => o.bloc === info.bloc);
        objectius = ofs.concat(objectius);
      } catch (e) { /* si no n'hi ha, es queden només els seus */ }
    }
    if (!objectius.length) return;
    /* ⚠ CADA ASSIGNATURA AMB ELS SEUS ALUMNES, NO AMB ELS DE LA PANTALLA
       (auditoria del 14/11/2026). Aquí es feia servir `students` —el grup que
       es mira ara— per a TOTES les assignatures: marcant un nivell a «Música
       · 3r A», la secció de «Música · 2n A» de la pestanya es refeia amb els
       nens de 3r A i sense cap nivell. Ara cada assignatura fa servir la
       llista que tenia l'últim cop que s'hi va marcar res; la que es mira
       ara, la de la pantalla; i una de la qual no se sap la llista no
       s'envia (val més no tocar-la que escriure-hi els nens d'un altre grup). */
    let llista = _assimAlumnesRecordats(mat, trim);
    const esLaDAra = (typeof _assimClauMat === 'function') && mat === _assimClauMat() && String(trim) === String(_assimTrim);
    if (esLaDAra && students.length &&
        !(typeof _llistaDAssignatura !== 'undefined' && _llistaDAssignatura === null && llista && llista.length)) {
      llista = students.map(s => ({ sid: (typeof _assimSid === 'function') ? _assimSid(s) : s.id, id: s.id, nom: s.nom }));
    }
    if (!llista || !llista.length) return;
    const alumnes = llista.map(a => {
      const vals = {};
      objectius.forEach(obj => {
        const v = localStorage.getItem(`assim_${mat}_${trim}_${a.sid}_${obj.id}`);
        vals[obj.id] = v !== null ? JSON.parse(v) : null;
      });
      return { id: a.id, nom: a.nom, vals };
    });
    data[mat] = { objectius, alumnes };
  });
  return data;
}

// Sincronització automàtica i silenciosa del full visible (amb debounce).
// Es crida sola cada vegada que es marca una cel·la o s'edita un objectiu.
function _autoSyncAssimSheet(trim) {
  if (!config.scriptUrl) return;
  const t = trim || _assimTrim;
  debounce('assimSheet_' + t, () => {
    const data = _buildAssimSheetData(t);
    _desaAlFull({ action: 'syncAssoliments', trimestre: t, data }, { callat: true });
  }, 2500);
}

// Sincronització manual (botó) — amb avís visible
async function syncAssimToSheets() {
  if (!config.scriptUrl) { showToast('Configura el Google Sheets primer', 'error'); return; }
  showToast('Sincronitzant assoliments…', 'info');
  try {
    const r = await appsScriptPost({ action: 'syncAssoliments', trimestre: _assimTrim, data: _buildAssimSheetData(_assimTrim) });
    if (r.ok) showToast('Assoliments sincronitzats al Sheets ✓', 'success');
    else showToast('Error en sincronitzar', 'error');
  } catch(e) {
    showToast('Error de connexió', 'error');
  }
}

/* ============================================================
   CAPA DE SINCRONITZACIÓ AL SHEETS
   Cada funció: llegeix del cache local (instant) i sincronitza
   al Sheets en segon pla sense bloquejar la UI.
   ============================================================ */

/* --- PLANNING --- */
function _planningWeekData(weekId) {
  // Recull totes les cel·les i les notes d'una setmana en un sol objecte
  const data = {};
  const prefix = 'plan_' + weekId + '_';
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(prefix)) {
      const subkey = k.slice(prefix.length); // ex: 'dl_f1'
      try { data[subkey] = JSON.parse(localStorage.getItem(k)); } catch(e) { data[subkey] = localStorage.getItem(k); }
    }
  }
  // Notes setmana
  const notesKey = 'plan_notes_' + weekId;
  const notesVal = localStorage.getItem(notesKey);
  if (notesVal) data['_notes'] = notesVal;
  // Notes del dia
  ['dl','dm','dc','dj','dv'].forEach(d => {
    const dk = 'plan_daynote_' + weekId + '_' + d;
    const dv = localStorage.getItem(dk);
    if (dv) data['_daynote_' + d] = dv;
  });
  return data;
}

/* ============================================================
   EL PLANNING ENTRE DOS APARELLS (auditoria del 14/11/2026)
   ------------------------------------------------------------
   La mestra fa el planning a l'ordinador de l'aula i el mira (i el retoca)
   al mòbil. Fins ara això fallava de quatre maneres, totes sense cap avís:

     · una setmana que el navegador ja «tenia» no es tornava a demanar mai:
       el mòbil es quedava amb la versió vella per sempre;
     · en desar s'enviava la setmana SENCERA, i el servidor es creia cada
       casella que arribava: una casella vella del mòbil trepitjava la que
       s'havia canviat a l'ordinador;
     · una casella esborrada en un aparell es quedava a l'altre, i el seu
       desat següent la tornava a pujar;
     · una casella escrita des de l'altre aparell no es podia esborrar
       (tornava), perquè en arrencar no s'apuntava «fins aquí ho he vist».

   Ara cada setmana té una FOTO de l'última vegada que el navegador i el
   full van quedar iguals (`plan_sync_<setmana>`):
     · en DESAR s'envia només la diferència amb la foto —el que s'ha canviat
       i el que s'ha esborrat—, i el servidor toca només allò;
     · en REBRE una setmana, el que ve del full substitueix el que hi havia
       (també el que ja no hi és), i a sobre s'hi torna a posar el que aquí
       s'ha canviat i encara no ha pujat;
     · en anar a una setmana, es torna a demanar sempre.
   Amb un servidor d'abans (que no entén la diferència) es desa com sempre.
   ============================================================ */
function _planSyncGet(wid) {
  try { return JSON.parse(localStorage.getItem('plan_sync_' + wid) || 'null'); } catch (e) { return null; }
}
function _planSyncSet(wid, data) {
  try { localStorage.setItem('plan_sync_' + wid, JSON.stringify(data || {})); } catch (e) {}
}
/* Què hi ha al navegador que no és a la foto: { canvis: {clau: valor}, fora: [claus] }. */
function _planDiferencia(wid, foto) {
  const ara = _planningWeekData(wid);
  const canvis = {}, fora = [];
  Object.keys(ara).forEach(k => {
    if (k === '__ts') return;
    if (!foto || JSON.stringify(ara[k]) !== JSON.stringify(foto[k])) canvis[k] = ara[k];
  });
  if (foto) Object.keys(foto).forEach(k => { if (k !== '__ts' && !(k in ara)) fora.push(k); });
  return { canvis, fora, ara };
}
/* Escriu una setmana al navegador, treient-ne tot el que hi hagués. */
function _planEscriuSetmana(wid, data) {
  const prefix = 'plan_' + wid + '_';
  const treu = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && (k.startsWith(prefix) || k === 'plan_notes_' + wid || k.startsWith('plan_daynote_' + wid + '_'))) treu.push(k);
  }
  treu.forEach(k => localStorage.removeItem(k));
  Object.entries(data || {}).forEach(([subkey, val]) => {
    if (subkey === '__ts' || val === undefined || val === null) return;
    if (subkey === '_notes') localStorage.setItem('plan_notes_' + wid, val);
    else if (subkey.startsWith('_daynote_')) localStorage.setItem('plan_daynote_' + wid + '_' + subkey.replace('_daynote_', ''), val);
    else localStorage.setItem(prefix + subkey, typeof val === 'string' ? val : JSON.stringify(val));
  });
}
/* Arriba una setmana del full. */
function _planRepSetmana(wid, delFull) {
  const net = {};
  Object.keys(delFull || {}).forEach(k => { if (k !== '__ts') net[k] = delFull[k]; });
  const foto = _planSyncGet(wid);
  let final = net;
  if (foto) {
    // el que aquí s'ha tocat i encara no ha pujat, a sobre del que ve
    const d = _planDiferencia(wid, foto);
    final = Object.assign({}, net, d.canvis);
    d.fora.forEach(k => { delete final[k]; });
  } else if (_pendentsTe('savePlanning')) {
    return;        // sense foto i amb un desat pendent: val més no tocar res
  }
  _planEscriuSetmana(wid, final);
  _planSyncSet(wid, net);
  try { localStorage.setItem('plan_base_' + wid, String(_araDelServidor())); } catch (e) {}
}
/* L'hora del SERVIDOR de l'última arrencada (veure `result.ara` al Code.gs),
   o la d'aquí si el servidor encara no la diu. Serveix per apuntar «fins
   aquí ho he vist» amb el mateix rellotge amb què el servidor compara. */
let _araServidor = 0, _araServidorQuan = 0;
function _araDelServidor() {
  return _araServidor ? _araServidor + (Date.now() - _araServidorQuan) : Date.now();
}

const _planCua = {};      // setmana → l'últim desat (van un darrere l'altre)
function syncPlanningWeek(weekId) {
  if (!config.scriptUrl) return;
  const wid = weekId || getPlanWeekId(_planWeekOffset);
  debounce('planning_' + wid, () => {
    _planCua[wid] = (_planCua[wid] || Promise.resolve()).then(() => _planDesaAra(wid)).catch(() => {});
  }, 800);
}
async function _planDesaAra(wid) {
  /* El  diu al servidor què havia vist aquest navegador d aquesta
     setmana. Sense això, desar s emporta per davant el que hagi escrit
     l altre dispositiu (auditoria 6/9/2026). */
  const _base = localStorage.getItem('plan_base_' + wid) || '';
  const _sapParcial = typeof _numVersio === 'function' && _backendVersio && _numVersio(_backendVersio) >= 366;
  const foto = _planSyncGet(wid);
  const d = _planDiferencia(wid, foto);
  let cos;
  if (_sapParcial) {
    if (!Object.keys(d.canvis).length && !d.fora.length) return;
    cos = { action: 'savePlanning', weekId: wid, data: d.canvis, esborra: d.fora, parcial: true, base: _base };
  } else {
    cos = { action: 'savePlanning', weekId: wid, data: d.ara, base: _base };
  }
  const r = await _desaAlFull(cos);
  if (r && r.ok) {
    if (r.ts) { try { localStorage.setItem('plan_base_' + wid, String(r.ts)); } catch (e) {} }
    /* La foto passa a ser el que s'ha enviat (no el que hi hagi ara: si
       mentrestant s'ha tocat una altra casella, ha de sortir al desat
       següent). */
    const novaFoto = Object.assign({}, foto || {}, d.canvis);
    if (!_sapParcial) Object.keys(novaFoto).forEach(k => { if (!(k in d.ara)) delete novaFoto[k]; });
    d.fora.forEach(k => { delete novaFoto[k]; });
    _planSyncSet(wid, novaFoto);
  }
}

async function loadPlanningWeekFromSheets(weekId) {
  if (!config.scriptUrl) return false;
  try {
    const _t0 = Date.now();
    let r = await appsScriptGet({ action: 'loadPlanning', weekId });
    /* Si mentre viatjava s'ha desat res, aquesta resposta és d'abans: es
       torna a demanar quan ja no s'escrigui (veure `_hiHaEscripturaDesDe`). */
    if (r && r.ok && _hiHaEscripturaDesDe(_t0)) {
      for (let i = 0; i < 20 && _escriptEnMarxa > 0; i++) await new Promise(x => setTimeout(x, 400));
      r = await appsScriptGet({ action: 'loadPlanning', weekId });
    }
    if (!r.ok || !r.data) return false;
    const abans = JSON.stringify(_planningWeekData(weekId));
    _planRepSetmana(weekId, r.data);
    // Des d ara, tot el que canviï al full serà posterior a aquest moment.
    if (r.base) { try { localStorage.setItem('plan_base_' + weekId, String(r.base)); } catch (e) {} }
    return JSON.stringify(_planningWeekData(weekId)) !== abans;
  } catch(e) { return false; }
}

/* --- TASQUES --- */
function _tqSaveToSheets() {
  if (!config.scriptUrl) return;
  debounce('tasques', () => {
    const data = JSON.parse(localStorage.getItem('tasques') || '[]');
    const _b = localStorage.getItem('tasques_base') || '';
    _desaAlFull({ action: 'saveTasques', data, base: _b })
      .then(r => { if (r && r.ok && r.ts) { try { localStorage.setItem('tasques_base', String(r.ts)); } catch (e) {} } });
  }, 800);
}

async function _tqLoadFromSheets() {
  if (!config.scriptUrl) return;
  try {
    const r = await appsScriptGet({ action: 'loadTasques' });
    if (r.ok && r.data && r.data.length) {
      localStorage.setItem('tasques', JSON.stringify(r.data));
    }
  } catch(e) {}
}

/* --- CALENDARI --- */
function _calSaveToSheets(year) {
  if (!config.scriptUrl) return;
  const data = JSON.parse(localStorage.getItem('cal2_events_' + year) || '[]');
  const _b = localStorage.getItem('cal_base_' + year) || '';
  _desaAlFull({ action: 'saveCalendari', year, data, base: _b })
    .then(r => { if (r && r.ok && r.ts) { try { localStorage.setItem('cal_base_' + year, String(r.ts)); } catch (e) {} } });
}

function _calSaveCatsToSheets() {
  if (!config.scriptUrl) return;
  const data = JSON.parse(localStorage.getItem('cal2_cats') || 'null');
  if (data) _desaAlFull({ action: 'saveCalendariCats', data });
}

async function _calLoadFromSheets(year) {
  if (!config.scriptUrl) return;
  try {
    const [evR, catR] = await Promise.all([
      appsScriptGet({ action: 'loadCalendari', year }),
      appsScriptGet({ action: 'loadCalendariCats' }),
    ]);
    if (evR.ok && evR.data && evR.data.length) localStorage.setItem('cal2_events_' + year, JSON.stringify(evR.data));
    /* La marca de fins on hem llegit. Va SEMPRE que el servidor contesti,
       encara que no porti cap acte: si no, el primer desat d'aquest aparell
       surt amb base='' i el servidor entén que tot el que ell té i no li
       arriba és cosa esborrada. És el mateix que es va arreglar per a les
       tasques el 8/9/2026. */
    if (evR.ok && !_pendentsTe('saveCalendari')) {
      try { localStorage.setItem('cal_base_' + year, String(evR.base || Date.now())); } catch (e) {}
    }
    if (catR.ok && catR.data) localStorage.setItem('cal2_cats', JSON.stringify(catR.data));
    _lastCalLoad = Date.now();
  } catch(e) {}
}

/* --- ASSOLIMENTS --- */
function _assimSaveObjToSheets(materia, trimestre) {
  if (!config.scriptUrl) return;
  const data = JSON.parse(localStorage.getItem(`assim_obj_${materia}_${trimestre}`) || '[]');
  _desaAlFull({ action: 'saveAssimObjectius', materia, trimestre, data });
}

/* ⚠ ELS NIVELLS DELS OBJECTIUS OFICIALS NOMÉS ES DESAVEN AL NAVEGADOR
   (auditoria del 14/11/2026).

   Aquí es recorrien els objectius de `assim_obj_…`, que són NOMÉS els que
   la mestra ha afegit pel seu compte. Els de direcció —que són gairebé tots—
   no hi són, o sigui que els seus nivells no viatjaven mai al full: vivien
   en aquell navegador i prou. En obrir l'app en un altre aparell (o després
   d'esborrar les dades del navegador) no hi eren, i el primer clic d'allà
   refeia la pestanya visible sense ells.

   Ara hi van TOTS els objectius que es veuen (oficials i propis). I dues
   coses més que feien mal amb el servidor lent:
     · els alumnes i els objectius es miren en el moment de marcar, no un
       segon després, quan surt el desat i la pantalla pot ser d'un altre grup;
     · s'envien només els alumnes d'aquesta llista, i el servidor els SUMA al
       que ja té: abans substituïa tot el paquet de l'assignatura, i en una
       assignatura amb grups (Tallers, un desdoblament) desar-ne un esborrava
       de l'altre. */
function _assimRecordaAlumnes(materia, trimestre) {
  const llista = students.map(s => ({ sid: _assimSid(s), id: s.id, nom: s.nom }));
  if (llista.length) {
    try { localStorage.setItem(`assim_al_${materia}_${trimestre}`, JSON.stringify(llista)); } catch (e) {}
  }
  return llista;
}
function _assimAlumnesRecordats(materia, trimestre) {
  try { return JSON.parse(localStorage.getItem(`assim_al_${materia}_${trimestre}`) || 'null'); }
  catch (e) { return null; }
}
const _assimPerDesar = {};      // «matèria_trim» → { sid → alumne } que encara no han sortit
function _assimSaveValsToSheets(materia, trimestre, objsAra) {
  if (!config.scriptUrl) return;
  const clau = materia + '_' + trimestre;
  const llista = _assimRecordaAlumnes(materia, trimestre);
  const propis = JSON.parse(localStorage.getItem(`assim_obj_${materia}_${trimestre}`) || '[]');
  const objs = (objsAra && objsAra.length) ? objsAra : propis;
  if (!_assimPerDesar[clau]) _assimPerDesar[clau] = { alumnes: {}, objs: {} };
  llista.forEach(a => { _assimPerDesar[clau].alumnes[a.sid] = true; });
  objs.forEach(o => { _assimPerDesar[clau].objs[o.id] = true; });
  // Debounce: agrupa marcatges ràpids en una sola crida
  debounce('assimVals_' + clau, () => {
    const paquet = _assimPerDesar[clau] || { alumnes: {}, objs: {} };
    delete _assimPerDesar[clau];
    const data = {};
    Object.keys(paquet.alumnes).forEach(sid => {
      data[sid] = {};
      Object.keys(paquet.objs).forEach(objId => {
        const v = localStorage.getItem(`assim_${materia}_${trimestre}_${sid}_${objId}`);
        data[sid][objId] = v !== null ? JSON.parse(v) : null;
      });
    });
    _desaAlFull({ action: 'saveAssimValors', materia, trimestre, data });
  });
}

async function _assimLoadFromSheets(materia, trimestre) {
  if (!config.scriptUrl) return;
  try {
    const [objR, valR] = await Promise.all([
      appsScriptGet({ action: 'loadAssimObjectius', materia, trimestre }),
      appsScriptGet({ action: 'loadAssimValors', materia, trimestre }),
    ]);
    if (objR.ok && objR.data && objR.data.length) {
      localStorage.setItem(`assim_obj_${materia}_${trimestre}`, JSON.stringify(objR.data));
    }
    if (valR.ok && valR.data) {
      Object.entries(valR.data).forEach(([sid, vals]) => {
        if (vals) Object.entries(vals).forEach(([objId, val]) => {
          if (val !== null) localStorage.setItem(`assim_${materia}_${trimestre}_${sid}_${objId}`, JSON.stringify(val));
        });
      });
    }
  } catch(e) {}
}

/* --- ACTITUD --- */
function _actitudSaveToSheets(materia, trimestre) {
  if (!config.scriptUrl) return;
  /* ⚠ ELS ALUMNES D'ARA, NO ELS D'AQUÍ A UN SEGON (29/11/2026).

     El desat espera 1,2 s i llegia la llista d'alumnes LLAVORS. A Tallers,
     qui desava l'actitud d'un grup i passava de seguida al següent enviava
     la llista del grup nou, que encara no en tenia: arribava `{}` al full i
     les del primer grup no hi arribaven mai. Es queden fotografiats aquí,
     que és quan la mestra ha desat. */
  const _llista = students.slice();
  debounce('actitud_' + materia + '_' + trimestre, () => {
    const students = _llista;
    const data = {};
    /* Pel codi permanent de l'alumne, no per la seva posició (veure
       `_actitudKey` a js/notes.js). I es desa l'actitud de TOTS, encara que
       algun no en tingui: si només s'hi posaven els que sí, un aparell amb
       la memòria neta que desés abans d'haver carregat esborrava la de la
       resta de la classe, perquè aquesta acció substitueix el farcell
       sencer. Trobat al QA de l'11/9/2026. */
    students.forEach(s => {
      const sid = _assimSid(s);
      const v = localStorage.getItem(`actitud_${materia}_${trimestre}_${sid}`) ||
                localStorage.getItem(`actitud_${materia}_${trimestre}_${s.id}`);
      if (v) data[sid] = JSON.parse(v);
    });
    _desaAlFull({ action: 'saveActitud', materia, trimestre, data });
  });
}

async function _actitudLoadFromSheets(materia, trimestre) {
  if (!config.scriptUrl) return;
  try {
    const r = await appsScriptGet({ action: 'loadActitud', materia, trimestre, _fons: true });
    if (r.ok && r.data) {
      Object.entries(r.data).forEach(([sid, dades]) => {
        localStorage.setItem(`actitud_${materia}_${trimestre}_${sid}`, JSON.stringify(dades));
      });
    }
  } catch(e) {}
}

/* Timestamp de l'última càrrega global; evita recàrregues redundants en obrir seccions */
let _lastFullLoadTs = 0;
let _lastCalLoad = 0;
// True si el bootstrap ha portat TOTES les dades fa poc: els carregadors per
// pàgina (perfil/horari/post-its/seients) el fan servir per no refer una crida
// redundant en navegar (segueixen pintant del cache local igualment).
function _recentFullLoad() { return _lastFullLoadTs > 0 && Date.now() - _lastFullLoadTs < 60000; }

/* --- CÀRREGA INICIAL COMPLETA (una sola crida consolidada) --- */
async function loadAllFromSheets() {
  if (!config.scriptUrl) return;
  const year = new Date().getFullYear();
  const weekIds = [getPlanWeekId(-1), getPlanWeekId(0), getPlanWeekId(1)];

  try {
    const r = await appsScriptGet({ action: 'loadAppData', weekIds: JSON.stringify(weekIds) });
    if (!r.ok) return;
    _processAppData(r);
    _lastFullLoadTs = Date.now();
  } catch(e) { /* offline: usa el cache local */ }
}

// Processa les dades de planning/tasques/calendari/assoliments/actitud
// (compartit entre loadAllFromSheets i _applyBootstrap)
function _processAppData(r) {
  if (r && r.ara) { _araServidor = Number(r.ara) || 0; _araServidorQuan = Date.now(); }
  // Planning (mai per damunt del que encara no s ha pogut pujar)
  if (r.planning) {
    /* Les tres setmanes que es demanen sempre (l'anterior, aquesta i la
       següent): si el full no en torna una, és que és BUIDA, i s'ha de
       buidar aquí també (veure «El planning entre dos aparells»). */
    const _setmanes = new Set(Object.keys(r.planning));
    [-1, 0, 1].forEach(o => { try { _setmanes.add(getPlanWeekId(o)); } catch (e) {} });
    _setmanes.forEach(weekId => { try { _planRepSetmana(weekId, r.planning[weekId] || {}); } catch (e) {} });
  }
  /* Tasques. Si n hi ha cap de pendent de pujar, NO es toca res: el que ve
     del servidor encara no la porta, i escriure-hi a sobre la faria
     desapareixer de la pantalla i del navegador (auditoria 6/9/2026). */
  /* ⚠ I LA PROTECCIÓ CONTRA DOS APARELLS NO S'ARMAVA MAI EL PRIMER DIA.

     Segona auditoria (8/9/2026). La marca `tasques_base` només s'escrivia si
     el servidor havia portat com a mínim UNA tasca. Amb la llista buida —el
     cas de qui encara no n'ha apuntat cap— no s'escrivia, i llavors el desat
     enviava base='': el servidor ho llegia com «no hi havia res» i entenia
     que tot el que ell tenia i no arribava a la llista nova era una cosa que
     la mestra havia esborrat. Amb dos aparells, el primer que apuntava una
     tasca la perdia.

     La llista pot ser buida i la marca hi ha de ser igual: «buida» també és
     una versió del full. */
  if (r.tasques && !_pendentsTe('saveTasques')) {
    localStorage.setItem('tasques', JSON.stringify(r.tasques));
    try { localStorage.setItem('tasques_base', String(_araDelServidor())); } catch (e) {}
  }
  // Calendari
  if (r.calCats && !_pendentsTe('saveCalendariCats')) localStorage.setItem('cal2_cats', JSON.stringify(r.calCats));
  if (r.calEvents && !_pendentsTe('saveCalendari')) Object.entries(r.calEvents).forEach(([y, evs]) => {
    if (evs && evs.length) localStorage.setItem('cal2_events_' + y, JSON.stringify(evs));
  });
  /* I la marca del calendari, igual que la de les tasques: sempre, i també
     per a l'any en curs encara que el servidor no n'hagi portat cap acte.
     Sense això la fusió del calendari no protegeix res i el segon aparell
     esborra el que ha apuntat el primer (auditoria 11/9/2026). */
  if (!_pendentsTe('saveCalendari')) {
    const _anys = new Set(Object.keys(r.calEvents || {}));
    _anys.add(String(new Date().getFullYear()));
    _anys.forEach(y => { try { localStorage.setItem('cal_base_' + y, String(_araDelServidor())); } catch (e) {} });
  }
  // Sembra el calendari escolar (un cop per mestre; una còpia nova ja el porta)
  if (typeof _calSeedEscola === 'function') _calSeedEscola();
  // Els ajustos propis (enllaços de la portada, «per agendar»)
  if (r.ajustos && !_pendentsTe('saveAjustosPropis')) _ajustosAplica(r.ajustos);
  // Les reunions reservades per les famílies (avís de l'Inici)
  if (Array.isArray(r.reunionsProperes)) { try { _reuAvisAplica(r.reunionsProperes); } catch (e) {} }
  try { _ajustosDemanaSiCal(r); } catch (e) {}
  // Assoliments
  if (r.assim) Object.entries(r.assim).forEach(([key, val]) => {
    if (key.startsWith('obj_')) {
      localStorage.setItem('assim_obj_' + key.slice(4), val);
    } else if (key.startsWith('vals_')) {
      const matTrim = key.slice(5);
      const parsed = JSON.parse(val);
      Object.entries(parsed).forEach(([sid, vals]) => {
        if (vals) Object.entries(vals).forEach(([objId, v]) => {
          if (v !== null) localStorage.setItem(`assim_${matTrim}_${sid}_${objId}`, JSON.stringify(v));
          /* Un nivell TRET en un altre aparell també s'ha de treure aquí: si
             no, hi quedava marcat per sempre (i el desat següent el tornava a
             pujar). Només si aquí no hi ha res esperant per desar-se. */
          else if (!_pendentsTe('saveAssimValors') && !_debounceFns['assimVals_' + matTrim]) {
            localStorage.removeItem(`assim_${matTrim}_${sid}_${objId}`);
          }
        });
      });
    }
  });
  // Actitud
  if (r.actitud) Object.entries(r.actitud).forEach(([matTrim, val]) => {
    let parsed = {};
    try { parsed = JSON.parse(val) || {}; } catch (e) { parsed = {}; }
    Object.entries(parsed).forEach(([sid, dades]) => {
      localStorage.setItem(`actitud_${matTrim}_${sid}`, JSON.stringify(dades));
    });
  });
  if (r.actitud) { try { _actitudRescata(r.actitud); } catch (e) {} }
}

/* ⚠ L'ACTITUD QUE NOMÉS HI HAVIA AL NAVEGADOR (29/11/2026).

   Fins a la v391, a Tallers, qui desava l'actitud d'un grup i passava de
   seguida al següent no l'enviava mai al full (veure `_actitudSaveToSheets`),
   i desar l'actitud del segon grup esborrava la del primer (veure
   `saveActitudData` al Code.gs). A en Pol li van desaparèixer les de Tallers
   de 3r: al full hi quedava «{}».

   En tots dos casos les notes es quedaven al navegador on s'havien escrit.
   Aquí, en arrencar, el que aquest navegador té i el full no té gens es torna
   a enviar. Només els alumnes que el full NO té: si el full en té alguna cosa
   —encara que sigui «{}», que vol dir que a un altre aparell se li ha tret—,
   mana el full.

   ⚠ NOMÉS AMB UN SERVIDOR QUE SUMA (v392 o més nou). Un d'abans substitueix
   el paquet sencer: enviar-li només els que falten esborraria tota la resta. */
function _actitudRescata(delFull) {
  if (!config.scriptUrl) return;
  if (typeof _numVersio !== 'function' || !(_numVersio(_backendVersio) >= 392)) return;
  if (typeof calcMitjanaActitud !== 'function') return;
  const alFull = {};
  Object.keys(delFull || {}).forEach(k => {
    try { alFull[k] = JSON.parse(delFull[k]) || {}; } catch (e) { alFull[k] = {}; }
  });
  const perEnviar = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    /* actitud_<assignatura>_<trimestre>_<codi de l'alumne>. Les claus per
       POSICIÓ (un número) són d'abans de l'11/9/2026 i no se sap de quin nen
       són: no es toquen. */
    const m = /^actitud_(.+)_([123])_([^_]+)$/.exec(k || '');
    if (!m || /^\d+$/.test(m[3])) continue;
    const matTrim = m[1] + '_' + m[2];
    if (alFull[matTrim] && Object.prototype.hasOwnProperty.call(alFull[matTrim], m[3])) continue;
    let dades = null;
    try { dades = JSON.parse(localStorage.getItem(k)); } catch (e) { dades = null; }
    if (!dades || typeof dades !== 'object' || calcMitjanaActitud(dades) === null) continue;
    if (!perEnviar[matTrim]) perEnviar[matTrim] = { materia: m[1], trimestre: m[2], data: {} };
    perEnviar[matTrim].data[m[3]] = dades;
  }
  Object.keys(perEnviar).forEach(mt => {
    const p = perEnviar[mt];
    _desaAlFull({ action: 'saveActitud', materia: p.materia, trimestre: p.trimestre, data: p.data });
  });
}

// Aplica TOT el que retorna la crida única bootstrap
function _applyBootstrap(boot) {
  // 0) El servidor està al dia? Enganxar el Code.gs nou al Apps Script NO
  //    n'hi ha prou: cal desplegar-ne una versió nova, i si no es fa tot es
  //    veu malament sense que res ho digui. Va passar el 4 de setembre del
  //    2026: la pàgina de les famílies ensenyava "UNDEFINED, NAN DE
  //    UNDEFINED" i dates de 1899 perquè servia codi vell.
  _avisaBackendVell(boot && boot.backendVersio);
  /* ⚠ I es recorda, per poder-la ENSENYAR a Configuració.

     Cada cop que s'enganxa la biblioteca al Apps Script no hi havia manera
     de saber si havia arribat: l'única pista era l'avís de «servidor
     endarrerit», que només surt quan l'app ja no hi pot funcionar. Ara hi
     ha el número a la vista. Demanat implícitament el 30/9/2026, després de
     la quarta enganxada del dia. */
  if (boot && boot.backendVersio) {
    _backendVersio = boot.backendVersio;
    try { localStorage.setItem('vedruna_backend_versio', _backendVersio); } catch (e) {}
    if (typeof _cfgPintaBackend === 'function') _cfgPintaBackend();
  }

  /* Quins documents llegeix aquest servidor. Es el servidor qui ho sap, i
     fins ara el navegador s ho inventava: el boto «Aspectes generals grup»
     portava al full «Grups» (segona auditoria, 8/9/2026). */
  if (boot && boot.docsIds) {
    config.docsIds = boot.docsIds;
    try { localStorage.setItem('vedruna_docs_ids', JSON.stringify(boot.docsIds)); } catch (e) {}
    try { _posaEnllacosDocs(); } catch (e) {}
  }

  // 1) Perfil (i menú d'assignatures)
  /* Per `_perfilArribaDelFull` (js/perfil.js): un perfil BUIT del full no
     trepitja el bo d'aquest aparell, i el que l'app hagi desat sola mentre
     no arribava s'hi afegeix. Veure «EL PERFIL BUIT QUE ESBORRAVA EL BO».
     ⚠ Dins d'un try (22/11/2026): si pintar el perfil fallava, l'error se
     n'emportava també els alumnes i l'horari de sota, i l'app deia «No es
     pot connectar». Ara es diu al Diagnòstic i la resta es carrega igual. */
  try {
  const _pfFull = boot.profile
    ? ((typeof _perfilMigrar === 'function')
        ? _perfilMigrar(Object.assign({ nom:'', tutorCurs:null, tutorLinia:null, classes:{} }, boot.profile))
        : boot.profile)
    : null;
  const _pf = (typeof _perfilArribaDelFull === 'function') ? _perfilArribaDelFull(_pfFull) : _pfFull;
  if (_pf) {
    _perfil = _pf;
    try { localStorage.setItem('vedruna_perfil', JSON.stringify(_perfil)); } catch(e) {}
    if (typeof _perfilRender === 'function') _perfilRender();
    if (typeof _perfilUpdateNav === 'function') _perfilUpdateNav();
    if (typeof perfilRenderAllSelectors === 'function') perfilRenderAllSelectors();
    /* Aquí `_perfil` també s'ha reemplaçat sencer, i les incidències
       comunicades hi viuen a dins: si recarrega amb una fitxa oberta, el
       compte s'ha de tornar a pintar amb el que acaba d'arribar. */
    try { if (window.Incidencies) Incidencies.refresca(); } catch (e) {}
  }
  } catch (e) {
    if (typeof diagApunta === 'function') diagApunta('En aplicar el perfil: ' + ((e && e.message) || e));
  }

  // 2) Alumnes: prioritza els del grup de tutoria (full "Grups").
  // Protecció: no toquis la llista d'alumnes si l'usuari està editant ara mateix.
  /* ⚠ LA PRIMERA CÀRREGA ES SALTAVA LA LLISTA D'ALUMNES SI HI HAVIA UN QUADRE
     OBERT (14/11/2026). «No toquis la llista si la mestra està editant» té
     sentit quan ja n'hi ha una a la pantalla. Però si l'app arrencava amb el
     perfil obert, o amb l'avís de «versió nova» al davant —que surt als 2,5 s,
     just quan arriba la resposta—, la llista no s'aplicava i a Alumnes hi
     deia «Encara no hi ha cap alumne», amb «Sincronitzat» a dalt. Si encara
     no hi ha cap alumne, no hi ha res a protegir: s'aplica. I si s'ha hagut
     de saltar, es torna a provar quan es tanqui el que hi havia obert. */
  const editant = (typeof _isEditing === 'function') && _isEditing() && students.length > 0;
  if (editant) { try { _alumnesQuanAcabi(); } catch (e) {} }
  /* Un grup de tutoria BUIT tambe s ha d aplicar: el servidor diu
     grupAlumnesOk quan ha pogut obrir el full de l escola. Si no es feia,
     una tutora que canviava de grup al setembre es quedava els alumnes del
     grup anterior sota el nom del grup nou (auditoria 6/9/2026). */
  const boot_grupOk = boot.grupAlumnesOk !== false;
  const teTutoria = boot.tutorGrup && boot.grupAlumnes && (boot.grupAlumnes.length || boot_grupOk);
  if (teTutoria && !editant) {
    if (typeof _aplicaTutoriaAlumnes === 'function') {
      _tutoriaGrup = boot.tutorGrup;
      _aplicaTutoriaAlumnes(boot.grupAlumnes, boot_grupOk);
      try { localStorage.setItem('tutoriacache_' + boot.tutorGrup, JSON.stringify({ alumnes: boot.grupAlumnes, ts: Date.now(), v: (window.versioApp && window.versioApp.actual) || '' })); } catch(e) {}
    }
  } else if (boot.alumnes && boot.alumnes.length && !editant && !boot.tutorGrup && !_rolDireccio()) {
    // (a direcció, els alumnes són sempre els del grup triat, mai els del
    //  full personal: si no, en arrencar hi sortiria una llista que no és
    //  de cap grup i s'hi podrien escriure dades a qui no toca)
    students = boot.alumnes;
    if (boot.personal) {
      personal = {};
      boot.personal.forEach(function(p) {
        personal[p.id] = { tutor1: p.tutor1, correu1: p.correu1, tutor2: p.tutor2, correu2: p.correu2, telefons: p.telefons, obs: p.obs, pi: p.pi||'', am: p.am||'', especific: p.especific||'' };
      });
    }
  }

  // 3) Registre i observacions
  /* ⚠ A DIRECCIÓ I A LES ESPECIALISTES, AQUEST REFRESC ELS BUIDAVA EL GRUP
     (auditoria del 13/11/2026).

     El registre i les observacions que porta aquesta resposta són els del
     full PERSONAL de la mestra (o els de la seva tutoria). Però qui no té
     tutoria treballa amb el grup que ha triat, i el que té a la pantalla
     —les columnes del registre d'aquell grup, les observacions d'aquells
     nens— ha vingut per un altre camí. Posar-hi a sobre el full personal,
     que per a elles és buit, les hi esborrava de la memòria cada tres
     minuts i cada cop que tornaven a la pestanya: a Alumnes i a les fitxes
     els nens quedaven «sense observacions» fins que es tornava a triar el
     grup, i el generador de comentaris treballava sense tenir-les.

     Ara, per a elles, el del grup triat no es toca: el posa al dia qui el
     va portar (`_rolCarregaGrupTreball`, `_dirCarregaGrup`). */
  const _senseTutoria = (typeof esEspecialista === 'function' && esEspecialista()) || _rolDireccio();
  const _registreDeGrup = _senseTutoria && typeof _registreGrup === 'function' && !!_registreGrup();
  if (boot.registre && !_registreDeGrup) { const _rr = _registreRemap(boot.registre); registreItems = _rr.items; registreData = _rr.data; }
  // Observacions: prioritza les compartides del full "Grups" (per rowId → id)
  if (boot.grupObs && boot.grupAlumnes && boot.grupAlumnes.length) {
    observacions = {};
    _obsCarregatDe = '';
    _obsAmo = {};
    const rowIdToId = {};
    boot.grupAlumnes.forEach(a => {
      rowIdToId[String(a.rowId)] = a.id;
      if (a.rowId !== undefined && a.rowId !== null && a.rowId !== '') _obsAmo[a.id] = String(a.rowId);
    });
    Object.keys(boot.grupObs).forEach(rowId => {
      const id = rowIdToId[String(rowId)];
      if (id !== undefined) observacions[id] = boot.grupObs[rowId];
    });
  } else if (boot.observacions && !_senseTutoria) {
    observacions = boot.observacions;
    _obsAmo = {};
  }

  /* Les observacions d'abans de la v303 no són a la columna «Observacions»
     del full: la còpia només es fa en desar. Es repassen un sol cop, aquí,
     perquè cap mestra no hagi de tornar a escriure el que ja té escrit. */
  try { _obsRepassaFull(); } catch (e) {}
  try { _obsArreglaGrups(); } catch (e) {}

  // 4) Planning/tasques/calendari/assoliments/actitud
  _processAppData(boot);
  _lastFullLoadTs = Date.now();

  // 5) Seients
  if (boot.seients && typeof _applySeientsData === 'function') {
    try { _applySeientsData(boot.seients); } catch(e) {}
  }

  // 6) Post-its
  if (boot.postits && Array.isArray(boot.postits)) {
    try {
      /* Mai per damunt d un post-it que encara no ha pogut pujar */
      /* ⚠ I la còpia del navegador, tampoc (14/11/2026): l'`if` protegia la
         llista en memòria però la línia de sota escrivia igualment al
         navegador, que és d'on es llegeix en obrir l'app. Un post-it que
         encara no havia pogut pujar desapareixia del tauler en reobrir-la.
         I s'apunta «fins aquí ho he vist» (`postits_base`): sense això, un
         post-it esborrat tornava si l'altre aparell havia desat res abans. */
      if (!_pendentsTe('savePostits')) {
        if (typeof _postits !== 'undefined') _postits = boot.postits;
        localStorage.setItem('postits', JSON.stringify(boot.postits));
        localStorage.setItem('postits_base', String(_araDelServidor()));
      }
    } catch(e) {}
  }
  if (boot.horari && typeof boot.horari === 'object') {
    try {
      if (typeof _horari !== 'undefined') _horari = boot.horari;
      localStorage.setItem('horari', JSON.stringify(boot.horari));
    } catch(e) {}
  }
}

/* ============================================================
   SISTEMA DE NOTIFICACIONS
   Recull tasques, alertes planning i events del calendari del
   dia d'avui i programa una notificació per les 7:00 del matí.
   ============================================================ */

let _swReg = null; // registre del service worker

/* Demana permís i registra el SW */
async function initNotifications() {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return;
  try {
    _swReg = await navigator.serviceWorker.ready;
  } catch(e) { return; }

  /* ⚠ AIXÒ HA DE PASSAR ENCARA QUE NO HI HAGI PERMÍS NI RES A PROGRAMAR.

     Amb l'avís del matí aturat, el que queda per fer és DESREGISTRAR el
     que ja estigui registrat al mòbil de cada mestra. Si es deixés dins
     del camí de sota —que surt abans si no hi ha permís—, els aparells
     que el tenien posat el conservarien per sempre. Veure
     `_registraSyncDiari()`. */
  try { await _registraSyncDiari(); } catch (e) {}

  const perm = Notification.permission;
  if (perm === 'denied') return;
  if (perm === 'default') {
    // Demanem el permís quan l'usuari va a configuració
    return;
  }
  // Ja tenim permís → programa la notificació d'avui
  _scheduleDaily();
}

/* Demana el permís explícitament (crida des del botó de config) */
async function requestNotifPermission() {
  if (!('Notification' in window)) {
    showToast('Aquest navegador no suporta notificacions', 'error'); return;
  }
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    showToast('Notificacions activades ✓', 'success');
    await initNotifications();
    _scheduleDaily();
  } else {
    showToast('Permís denegat. Activa-les des del navegador.', 'error');
  }
  _renderNotifStatus();
}

/* Desactiva les notificacions */
function cancelNotifications() {
  if (_swReg) _swReg.active?.postMessage({ type: 'CANCEL_NOTIF' });
  localStorage.removeItem('notifEnabled');
  showToast('Notificacions desactivades', 'info');
  _renderNotifStatus();
}

/* Renderitza l'estat al botó de configuració */
function _renderNotifStatus() {
  const btn = document.getElementById('notifToggleBtn');
  if (!btn) return;
  const perm = ('Notification' in window) ? Notification.permission : 'unsupported';
  if (perm === 'unsupported') {
    btn.textContent = '🔔 No disponible en aquest navegador';
    btn.disabled = true;
  } else if (perm === 'granted') {
    /* ⚠ Abans deia «actives» a seques i prometia les 7:00 en punt, i no
       arribava mai res (auditoria 6/9/2026). Ara es diu el que hi ha: qui
       decideix el moment és el navegador, i només si l'app està
       instal·lada. Prometre una hora exacta era el problema. */
    btn.innerHTML = '🔔 Notificacions activades — <u style="cursor:pointer" onclick="cancelNotifications()">desactivar</u>';
    _pintaNotifDetall();
  } else if (perm === 'denied') {
    btn.textContent = '🔕 Notificacions bloquejades (activa-les al navegador)';
    btn.disabled = true;
  } else {
    btn.textContent = '🔔 Avisar-me al matí del que tinc aquell dia';
    btn.onclick = requestNotifPermission;
  }
}

/* Diu com està de debò l avís del matí, sense prometre cap hora. */
async function _pintaNotifDetall() {
  const btn = document.getElementById('notifToggleBtn');
  if (!btn) return;
  let txt;
  const ok = await _registraSyncDiari();
  if (ok) {
    txt = 'T arribarà al matí, quan el navegador el desperti (no a una hora exacta).';
  } else if (_swReg && _swReg.periodicSync) {
    txt = 'Per rebre l avís al matí cal tenir l app INSTAL·LADA (menú del navegador → «Instal·lar aplicació»). Mentre no ho estigui, només la veuràs si tens l app oberta.';
  } else {
    txt = 'Aquest navegador no sap despertar l app pel seu compte: només veuràs l avís si tens l app oberta. Al Chrome d Android i d ordinador sí que va.';
  }
  let p = document.getElementById('notifDetall');
  if (!p) {
    p = document.createElement('div');
    p.id = 'notifDetall';
    p.className = 'modal-hint';
    btn.parentNode.insertBefore(p, btn.nextSibling);
  }
  p.textContent = txt;
}

/* Recull totes les coses del dia d'avui */
function _collectTodayItems() {
  const avui  = new Date();
  const any   = avui.getFullYear();
  const mes   = avui.getMonth() + 1;
  const dia   = avui.getDate();
  const avuiStr = `${any}-${String(mes).padStart(2,'0')}-${String(dia).padStart(2,'0')}`;
  const items = [];

  // 1. Tasques del dia
  const tasques = JSON.parse(localStorage.getItem('tasques') || '[]');
  tasques.filter(t => !t.feta && t.data === avuiStr).forEach(t => {
    /* ⚠ L'AVÍS DEL MATÍ DEIA «📋 undefined».

       Trobat a la segona auditoria (8/9/2026): aquí es demanava `t.text` i
       el camp d'una tasca es diu `titol`. La mestra rebia l'avís de les 7
       del matí sense saber de què li parlava. Els events del calendari sí
       que feien servir el camp bo, per això aquells sortien bé. */
    items.push(`📋 ${t.titol || t.text || 'Tasca sense títol'}`);
  });

  // 2. Alertes del planning (franja amb alerta al dia d'avui)
  const weekId = getPlanWeekId(0);
  const dow    = avui.getDay(); // 0=dg,1=dl...5=dv
  const diaIds = ['','dl','dm','dc','dj','dv'];
  const diaId  = dow >= 1 && dow <= 5 ? diaIds[dow] : null;
  if (diaId) {
    PLAN_FRANGES.forEach(f => {
      const key  = `plan_${weekId}_${diaId}_${f.id}`;
      const data = JSON.parse(localStorage.getItem(key) || 'null');
      if (!data) return;
      if (data.alerta) items.push(`⚠️ ${data.alerta} (${f.hora})`);
      if (data.tipus && data.tipus !== 'normal' && data.event) {
        // Només afegeix la primera franja de l'event (no repetir)
        const prev = `plan_${weekId}_${diaId}_${PLAN_FRANGES[PLAN_FRANGES.indexOf(f)-1]?.id}`;
        const prevData = prev ? JSON.parse(localStorage.getItem(prev) || 'null') : null;
        if (!prevData || prevData.event !== data.event) {
          items.push(`📅 ${data.event}${data.eventSub ? ' – ' + data.eventSub : ''}`);
        }
      }
    });
    // Notes del dia
    const dayNotes = planDayNoteLoad(diaId);
    dayNotes.forEach(n => items.push(`📌 ${n}`));
  }

  // 3. Events del calendari d'avui
  const calEvs = JSON.parse(localStorage.getItem(`cal2_events_${any}`) || '[]');
  calEvs.filter(ev => {
    const d = new Date(ev.data || ev.start || ev.date || '');
    return d.getFullYear() === any && d.getMonth()+1 === mes && d.getDate() === dia;
  }).forEach(ev => {
    items.push(`🗓 ${ev.titol || ev.title || ev.nom || 'Event'}`);
  });

  return { avuiStr, items };
}

/* Programa la notificació per les 7:00 del matí (del dia actual o del dia vinent)

   ⚠ ATURAT A POSTA (27/10/2026). El motiu sencer és al `checkAndNotify()`
   del sw.js: l'avís arribava quan volia el Chrome —a en Pol li va sortir
   un «Bon dia» a les quatre de la tarda— i al navegador no hi ha manera
   de demanar una hora. Es reprèn quan l'enviï un servidor.

   Es queda tot el càlcul fet i provat: per tornar-ho a engegar, treure
   aquest `return` i el de `_registraSyncDiari()`. */
function _scheduleDaily() {
  return;

  /* eslint-disable no-unreachable */
  if (!_swReg || Notification.permission !== 'granted') return;

  const { avuiStr, items } = _collectTodayItems();

  // Calcula quan és les 7:00 del matí (si ja ha passat, programa per demà)
  const now   = new Date();
  const fire7 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 7, 0, 0, 0);
  if (fire7 <= now) fire7.setDate(fire7.getDate() + 1); // demà

  // Si avui no hi ha res, no cal notificació
  if (!items.length && fire7.toDateString() === now.toDateString()) {
    _swReg.active?.postMessage({ type: 'CANCEL_NOTIF' });
    return;
  }

  const n = items.length;
  const payload = {
    fireAt: fire7.getTime(),
    title:  n > 0 ? `Bon dia! Tens ${n} ${n > 1 ? 'coses' : 'cosa'} avui` : 'Bon dia!',
    body:   items.slice(0, 4).map(i => '• ' + i).join('\n') + (n > 4 ? `\n… i ${n - 4} més` : ''),
    items,
  };
  payload.avui = avuiStr;
  _swReg.active?.postMessage({ type: 'SCHEDULE_NOTIF', payload });
  localStorage.setItem('notifEnabled', '1');
  _registraSyncDiari();
}

/* ⚠ SENSE AIXÒ, L AVÍS DEL MATÍ NO ARRIBA MAI.

   El service worker no pot tenir un temporitzador de dotze hores: el
   navegador el mata molt abans. L única manera que el Chrome el desperti
   és el , i ningú no el registrava (auditoria 6/9/2026).

   ⚠ El moment el decideix el navegador: arriba al matí, no a les 7:00 en
   punt. I només si l app està instal·lada. És el que hi ha; el que no es
   pot fer és prometre una hora exacta. */
async function _registraSyncDiari() {
  /* ⚠ ATURAT: mentre l'avís del matí estigui parat, no es registra res i,
     a més, es treu el que ja hi hagi. Sense això, els mòbils de les
     mestres que ja el tenien registrat seguirien despertant l'app cada
     dia per no res —i, amb una versió vella del service worker encara a
     sobre, seguirien rebent el «Bon dia» a deshora. */
  try {
    if (_swReg && _swReg.periodicSync) {
      const tags = await _swReg.periodicSync.getTags();
      if (tags.indexOf('daily-notif') !== -1) await _swReg.periodicSync.unregister('daily-notif');
    }
  } catch (e) {}
  return false;

  /* eslint-disable no-unreachable */
  try {
    if (!_swReg || !_swReg.periodicSync) return false;
    if (navigator.permissions && navigator.permissions.query) {
      const p = await navigator.permissions.query({ name: 'periodic-background-sync' });
      if (p.state !== 'granted') return false;
    }
    const jaHi = await _swReg.periodicSync.getTags();
    if (jaHi.indexOf('daily-notif') === -1) {
      await _swReg.periodicSync.register('daily-notif', { minInterval: 12 * 60 * 60 * 1000 });
    }
    return true;
  } catch (e) { return false; }
}

/* Envia una notificació de prova immediatament */
function testNotification() {
  if (!_swReg) { showToast('Service worker no disponible', 'error'); return; }
  const { items } = _collectTodayItems();
  const n = items.length;
  _swReg.active?.postMessage({
    type: 'TEST_NOTIF',
    payload: {
      title: n > 0 ? `Bon dia! Tens ${n} ${n > 1 ? 'coses' : 'cosa'} avui` : 'Bon dia! No tens res pendent avui',
      body:  items.slice(0, 4).map(i => '• ' + i).join('\n') || 'Dia lliure 🎉',
      items,
    },
  });
}

/* Re-programa cada cop que es guarden dades (tasques, planning...) */
function _rescheduleIfNeeded() {
  if (Notification.permission === 'granted') _scheduleDaily();
}

/* ============================================================
   GENERADOR DE COMENTARIS
   Rubriques per assignatura (format: { nom, nivells:[MBA,ASS,AAJ,NA] })
   ============================================================ */
/* Els objectius d'avaluació de cada assignatura.
   BUIT a posta: aquesta és la plantilla mare. Cada mestra es fa els seus
   des del generador de comentaris → "Editar objectius" (o els importa d'un
   document), i es desen al SEU full. Quan l'app els carrega, rubriques.js
   els posa aquí dins amb la mateixa forma { nom, objectius: [...] }.
   Mentre una assignatura no en tingui, el generador ho diu clarament en
   comptes d'inventar-se res. */
const RUBRIQUES = {};

const NIVELL_INFO = [
  { key: 'mba',  label: 'Molt ben assolit', short: 'MBA',  cls: 'badge-mba'  },
  { key: 'ass',  label: 'Assolit',          short: 'AS',   cls: 'badge-ass'  },
  { key: 'aaj',  label: 'Assolit amb ajuda',short: 'AAJ',  cls: 'badge-aaj'  },
  { key: 'nass', label: 'No assolit',        short: 'NA',   cls: 'badge-nass' },
];

let _comentAssig   = 'matematiques';
let _comentAlumne  = null;
let _comentSeleccions = {}; // { objIdx: nivellIdx (0-3) }

async function selectComentAssig(assig, btn) {
  _comentAssig = assig;
  document.querySelectorAll('#comentAssigSelector .trim-sel-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  _comentSeleccions = {};
  /* ⚠ CANVIAR D'ASSIGNATURA ET DEIXAVA UN ALTRE NEN TRIAT.

     Trobat a l'auditoria del 6/9/2026. L'alumne triat es guarda pel seu
     número dins de la llista (0, 1, 2…), i cada assignatura pot ser d'un
     grup diferent. En canviar d'assignatura, `_comentOmpleAlumnes` veia que
     el número 3 «encara hi era» i el deixava seleccionat —però el número 3
     de 5è B no és el mateix nen que el número 3 de 4t A. La mestra
     continuava avaluant creient que parlava del mateix. Ara, en canviar
     d'assignatura, es deixa sense triar i s'ha de tornar a dir de qui es
     tracta. */
  _comentAlumne = null;
  /* I si la finestra del comentari era oberta, se'n va: era d'un altre alumne
     i d'una altra assignatura, i quedava a la pantalla com si fos d'aquesta
     (auditoria 6/9/2026). */
  const _ov = document.getElementById('comentResultOverlay');
  if (_ov && _ov.classList.contains('open')) { _comentDesaAra(); _comentTextOriginal = ''; _ov.classList.remove('open'); }
  renderComentRubrica();
  try { _comentPintaApunts(); } catch (e) {}
  // Cada assignatura pot ser d'un grup diferent: canvia també els alumnes.
  await _comentCarregaAlumnesDelGrup(assig, true);
  renderComentRubrica();
}

function onComentAlumneChange() {
  const sel = document.getElementById('comentAlumneSelect');
  _comentAlumne = sel.value || null;
  /* No es buida: es va a buscar el que ja tingui marcat a Assoliments
     d'aquest nen. És tota la gràcia del canvi del 12/11/2026. */
  _comentPrefill();
  renderComentRubrica();
  try { _comentPintaApunts(); } catch (e) {}
  _comentPintaDesat();
}

/* ============================================================
   D'ON SURTEN ELS OBJECTIUS DEL GENERADOR DE COMENTARIS
   ------------------------------------------------------------
   Fins al 12/11/2026 sortien d'una rúbrica que s'havia d'escriure a part:
   la mestra obria el generador i li deia «Encara no has escrit els objectius
   d'Anglès», quan a Assoliments ja els tenia tots, posats per direcció i
   marcats alumne per alumne. En Pol: «no hauria de ser així. Ha d'agafar els
   assoliments, que es generen automàticament».

   Ara surten d'Assoliments: els oficials de direcció més els que ella hi
   hagi afegit, del mateix trimestre i de la mateixa assignatura. La rúbrica
   escrita a mà només es fa servir si allà no hi ha res (un curs o un
   trimestre que direcció encara no ha publicat), i així a ningú no se li
   perd el que ja tenia escrit.
   ============================================================ */
function _comentObjectius() {
  const trim = (typeof _comentTrimActual === 'function') ? _comentTrimActual() : 1;
  let dAssim = [];
  try {
    if (_comentAssig && typeof assimObjLoad === 'function') dAssim = assimObjLoad(_comentAssig, trim) || [];
  } catch (e) { dAssim = []; }

  if (dAssim.length) {
    return dAssim.map(o => ({
      /* El que va al comentari és el text sencer de l'objectiu, no el nom
         curt de la columna: el nom curt («Monedes») no diu res a la IA. */
      nom: o.text || o.nom || '',
      bloc: o.bloc || '',
      assimId: o.id,
      nivells: null,
    }));
  }

  const r = _comentAssig ? RUBRIQUES[_comentAssig] : null;
  return (r && r.objectius) ? r.objectius.map(o => ({
    nom: o.nom, bloc: '', assimId: null, nivells: o.nivells,
  })) : [];
}

/* El nom de l'assignatura, vingui d'on vingui la llista. */
function _comentNomAssig() {
  const r = _comentAssig ? RUBRIQUES[_comentAssig] : null;
  if (r && r.nom) return r.nom;
  if (typeof MATERIES !== 'undefined' && MATERIES[_comentAssig]) return MATERIES[_comentAssig];
  const b = document.querySelector('#comentAssigSelector .trim-sel-btn.active');
  return (b && b.textContent.trim()) || _comentAssig || '';
}

/* Posa a la graella el que la mestra ja tingui marcat a Assoliments d'aquest
   alumne. Si no ha marcat res, els botons surten buits i els pot marcar
   aquí: el que marqui es desa als Assoliments, que és on viu. */
function _comentPrefill() {
  _comentSeleccions = {};
  if (!_comentAlumne || typeof assimValGet !== 'function') return;
  const alumne = students.find(s => String(s.id) === String(_comentAlumne));
  if (!alumne) return;
  const sid  = (typeof _assimSid === 'function') ? _assimSid(alumne) : alumne.id;
  const trim = (typeof _comentTrimActual === 'function') ? _comentTrimActual() : 1;
  _comentObjectius().forEach((o, i) => {
    if (!o.assimId) return;
    const niv = assimValGet(sid, o.assimId, _comentAssig, trim);
    if (!niv) return;
    const j = NIVELL_INFO.findIndex(n => n.key === niv);
    if (j >= 0) _comentSeleccions[i] = j;
  });
}

/* Clicar un nivell aquí ÉS marcar l'assoliment: es desa al mateix lloc que
   la graella d'Assoliments, i per tant també va al full. Si no hi hagués
   aquest desat, la mestra marcaria dues vegades el mateix i les dues
   pantalles acabarien dient coses diferents del mateix nen. */
function comentMarcaNivell(i, j) {
  _comentSeleccions[i] = j;
  try {
    const o = _comentObjectius()[i];
    const alumne = students.find(s => String(s.id) === String(_comentAlumne));
    if (o && o.assimId && alumne) {
      const sid  = (typeof _assimSid === 'function') ? _assimSid(alumne) : alumne.id;
      const trim = (typeof _comentTrimActual === 'function') ? _comentTrimActual() : 1;
      assimValSet(sid, o.assimId, NIVELL_INFO[j].key, _comentAssig, trim);
    }
  } catch (e) { /* si no es pot desar, almenys el comentari es podrà generar */ }
  renderComentRubrica();
}

function renderComentRubrica() {
  const objectius = _comentObjectius();
  const container = document.getElementById('comentRubrica');
  const genBtn    = document.getElementById('comentGenBtn');

  // Sense perfil no hi ha assignatura: es diu on s'arregla i no s'ensenya res més.
  if (!_comentAssig) {
    /* El mateix que als Assoliments: si el que falta és la connexió, no se li
       pot dir que vagi al perfil (6/10/2026). */
    const _m = (typeof _motiuSenseAlumnes === 'function') ? _motiuSenseAlumnes() : null;
    container.innerHTML = (!config.scriptUrl && _m)
      ? `<div class="tasques-empty" style="margin-top:12px"><p><strong>${_m.titol}.</strong><br>${_m.text}</p></div>`
      : `<div class="tasques-empty" style="margin-top:12px">
        <p>Encara no has dit quines assignatures fas.<br>
        Ves a <strong>El meu perfil</strong> i digues-hi què fas i a quins grups: llavors aquí
        podràs triar l'assignatura i escriure'n els objectius.</p>
      </div>`;
    if (genBtn) genBtn.disabled = true;
    return;
  }

  /* Sense objectius enlloc: ni direcció n'ha publicat d'aquest curs i
     trimestre, ni ella n'ha escrit cap. Llavors sí que se li ofereix
     d'escriure'ls. */
  if (!objectius.length) {
    const nomAssig = _comentNomAssig();
    container.innerHTML =
      `<div class="tasques-empty" style="margin-top:12px">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" width="36" height="36"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
        <p>Encara no hi ha objectius de <strong>${escapeHtml(nomAssig)}</strong> per a aquest trimestre.<br>
        Els de direcció arriben sols a <strong>Assoliments</strong> quan els publiquen. Mentrestant,
        pots escriure'ls tu.</p>
        <button class="btn btn-primary btn-sm" style="margin-top:10px"
          onclick="rubriques && rubriques.obreEditor()">Editar objectius</button>
      </div>`;
    if (genBtn) genBtn.disabled = true;
    return;
  }
  if (!_comentAlumne) {
    container.innerHTML = '<p class="fitxa-empty-field" style="margin-top:12px">Selecciona un alumne per continuar.</p>';
    if (genBtn) genBtn.disabled = true;
    return;
  }

  const venenDAssim = objectius.some(o => o.assimId);
  let html = '';
  if (venenDAssim) {
    html += '<p class="coment-dassim">Són els objectius d\'<strong>Assoliments</strong>, '
         +  'amb el que ja hi tens marcat. El que canviïs aquí també s\'hi desa.</p>';
  }
  objectius.forEach((obj, i) => {
    const sel = _comentSeleccions[i] ?? -1;
    const etiqueta = (obj.bloc ? obj.bloc + ' · ' : '') + obj.nom;
    html += `<div class="coment-objectiu-row">
      <div class="coment-obj-nom-compact" title="${escapeHtml(etiqueta)}">${i+1}. ${escapeHtml(etiqueta)}</div>
      <div class="coment-nivells-row">`;
    NIVELL_INFO.forEach((niv, j) => {
      const active = sel === j ? ' active' : '';
      /* Els objectius de direcció no porten una frase per nivell: el rètol
         del botó ja diu què vol dir. Els de la rúbrica escrita a mà sí, i
         es continuen ensenyant en passar-hi el ratolí. */
      const tooltip = escapeHtml((obj.nivells || [])[j] || niv.label).replace(/"/g, '&quot;');
      html += `<button type="button" class="coment-niv-btn ${niv.cls}${active}"
        onclick="comentMarcaNivell(${i},${j})"
        title="${tooltip}">${niv.short}</button>`;
    });
    html += '</div></div>';
  });
  container.innerHTML = html;
  _updateComentBtn();
}

function _updateComentBtn() {
  const genBtn  = document.getElementById('comentGenBtn');
  if (!genBtn) return;
  const omplerts = Object.keys(_comentSeleccions).length;
  // Activat amb almenys 1 objectiu marcat; si en falten t'avisarà per pop-up
  genBtn.disabled = omplerts === 0;
  genBtn.title = '';
}

/* Torna a agafar el que hi ha als Assoliments. Abans això buidava la
   graella; ara, buidar-la deixaria la pantalla dient que no has avaluat res
   quan sí que ho has fet, a l'altra pantalla. */
/* ⚠ REINICIAR DEMANA PERMÍS (12/11/2026, demanat per en Pol).

   Abans era un clic i avall: el que tenies marcat a la pantalla marxava i
   tornava el que hi ha desat a Assoliments, sense dir res. El botó és al
   costat de «Generar comentari», o sigui que una errada de punteria et
   desfeia la feina.

   Què fa de debò, i és el que explica la finestra: torna a portar aquí el
   que hi ha desat a Assoliments d'aquest alumne, aquesta assignatura i
   aquest trimestre. A Assoliments NO s'hi esborra res —marcar un nivell
   aquí ja s'hi desa— i el comentari ja generat tampoc no es toca. El que
   es perd és el que hi hagi marcat aquí i no estigui desat allà. */
function resetComentRubrica() {
  const ov = document.getElementById('comentResetOverlay');
  if (!ov) { _comentReiniciaAra(); return; }   // sense la finestra, no es pot quedar sense fer-se
  const que = document.getElementById('comentResetQue');
  if (que) {
    const ara = Object.keys(_comentSeleccions || {}).filter(k => (_comentSeleccions[k] ?? -1) >= 0).length;
    const desats = _comentQuantsDesats();
    que.innerHTML = ara === desats
      ? `Ara hi tens <strong>${ara}</strong> objectiu${ara === 1 ? '' : 's'} marcat${ara === 1 ? '' : 's'}, i és el mateix que hi ha desat a Assoliments: no hauria de canviar res.`
      : `Ara hi tens <strong>${ara}</strong> objectiu${ara === 1 ? '' : 's'} marcat${ara === 1 ? '' : 's'} en aquesta pantalla. En reiniciar en quedaran <strong>${desats}</strong>, els que tens desats a Assoliments.`;
  }
  ov.classList.add('open');
  setTimeout(() => { const b = document.getElementById('comentResetOk'); if (b) b.focus(); }, 60);
}

/* Quants en tornarien d'Assoliments. És el mateix càlcul que `_comentPrefill`,
   però sense tocar res: serveix per dir-ho abans de fer-ho. */
function _comentQuantsDesats() {
  try {
    if (!_comentAlumne || typeof assimValGet !== 'function') return 0;
    const alumne = students.find(s => String(s.id) === String(_comentAlumne));
    if (!alumne) return 0;
    const sid  = (typeof _assimSid === 'function') ? _assimSid(alumne) : alumne.id;
    const trim = (typeof _comentTrimActual === 'function') ? _comentTrimActual() : 1;
    let n = 0;
    _comentObjectius().forEach(o => {
      if (!o.assimId) return;
      const niv = assimValGet(sid, o.assimId, _comentAssig, trim);
      if (niv && NIVELL_INFO.findIndex(x => x.key === niv) >= 0) n++;
    });
    return n;
  } catch (e) { return 0; }
}

function tancaComentReset() {
  const ov = document.getElementById('comentResetOverlay');
  if (ov) ov.classList.remove('open');
}

function comentResetConfirma() {
  tancaComentReset();
  _comentReiniciaAra();
  if (typeof showToast === 'function') showToast('Tornat al que tens a Assoliments', 'success');
}

function _comentReiniciaAra() {
  _comentPrefill();
  renderComentRubrica();
}

/* Construeix l'esborrany base.

   Amb la rúbrica escrita a mà, cada objectiu porta una frase per nivell i
   l'esborrany és aquelles frases enganxades. Amb els objectius de direcció
   no n'hi ha cap: el que hi ha és l'objectiu i el nivell que s'hi ha posat.
   Llavors l'esborrany és la llista d'objectius de cada nivell, que és
   exactament el que la IA necessita per escriure el comentari. */
function _buildEsborrany(rubrica, alumne) {
  const grups = { mba: [], ass: [], aaj: [], nass: [] };
  (rubrica.objectius || []).forEach((obj, i) => {
    const nivIdx = _comentSeleccions[i] ?? -1;
    if (nivIdx < 0) return;
    const niv = NIVELL_INFO[nivIdx].key;
    const frase = (obj.nivells && obj.nivells[nivIdx]) ? obj.nivells[nivIdx] : obj.nom;
    if (frase) grups[niv].push(frase);
  });
  const CONN = {
    mba:  ['En aquest trimestre, ', 'A més, ', 'També destaca que ', 'Cal afegir que '],
    ass:  ['Pel que fa al treball d\'aquest trimestre, ', 'Així mateix, ', 'D\'altra banda, ', 'També '],
    aaj:  ['Tot i això, ', 'Pel que fa als aspectes a reforçar, ', 'D\'altra banda, ', 'A més, '],
    nass: ['Cal continuar treballant alguns aspectes: ', 'D\'altra banda, ', 'A més, ', 'També caldria reforçar que '],
  };
  function ferParagraf(frases, connectors) {
    if (!frases.length) return '';
    return frases.map((f, i) => {
      let frase = f.trim();
      frase = frase.charAt(0).toLowerCase() + frase.slice(1);
      /* ⚠ L'ESBORRANY SORTIA SENSE PUNTS.

         Trobat a l'auditoria del 6/9/2026: els criteris de la rúbrica els
         escriu la mestra, i molts no acaben en punt («treballa amb autonomia»).
         Aquí s'enganxaven un darrere l'altre amb un espai, i sortia una
         paràgraf sense cap punt: «En aquest trimestre, treballa amb autonomia
         A més, llegeix amb fluïdesa». Sense clau de Gemini, això és el que la
         mestra copia i enganxa a l'informe. */
      if (!/[.!?…]$/.test(frase)) frase += '.';
      return connectors[Math.min(i, connectors.length - 1)] + frase;
    }).join(' ');
  }
  /* ⚠ ELS OBJECTIUS DE DIRECCIÓ ESTAN EN INFINITIU.

     «Escoltar amb respecte les audicions musicals» no es pot encastar dins
     d'una frase com si fos un criteri de la rúbrica: en sortiria «En aquest
     trimestre, la Berta escoltar amb respecte…». Per a la IA tant se val
     —li arriben com a idees—, però l'esborrany sense IA és el que la mestra
     copia a l'informe quan no hi ha clau de Gemini.

     Per això, quan els objectius no porten frase pròpia per nivell, no es
     fa veure que és una redacció: es fa una llista per nivells, que es
     llegeix bé i no inventa res. */
  const teFrases = (rubrica.objectius || []).some(o => o.nivells && o.nivells.length);
  if (!teFrases) {
    const llista = [];
    NIVELL_INFO.forEach(n => {
      const items = grups[n.key];
      if (!items.length) return;
      llista.push(n.label + ': ' + items.map(f => {
        let t = f.trim();
        return t.replace(/[.;]+$/, '');
      }).join('; ') + '.');
    });
    return llista.join('\n');
  }

  const parts = [
    ferParagraf(grups.mba, CONN.mba),
    ferParagraf(grups.ass, CONN.ass),
    ferParagraf(grups.aaj, CONN.aaj),
    ferParagraf(grups.nass, CONN.nass),
  ].filter(p => p);
  let text = parts.join(' ');
  const nomCurt = alumne.nom.split(' ')[0];
  const nomAmbArticle = _articleNom(nomCurt, alumne.genere) + nomCurt;
  text = text.replace(/^(En aquest trimestre, )(.)/, (m, intro, lletra) =>
    `En aquest trimestre, ${nomAmbArticle} ` + lletra.toLowerCase()
  );
  return text;
}

// Mostra el resultat (esborrany o text final de la IA)
/* ⚠ EL COMENTARI RETOCAT QUE ES PERDIA.

   Trobat a l'auditoria del 6/9/2026. La caixa del comentari es pot editar, i
   és el que fa tothom: la IA el redacta i la mestra hi passa deu minuts
   arreglant-lo. Però clicar «Regenerar» —o tancar la finestra— el
   substituïa sense dir res, i deu minuts de feina se n'anaven en un clic mal
   posat. Ara, si l'ha tocat, s'avisa abans. */
let _comentTextOriginal = '';
function _comentTeCanvis() {
  const box = document.getElementById('comentTextBox');
  if (!box) return false;
  const ara = (box.innerText || box.textContent || '').trim();
  return !!ara && ara !== _comentTextOriginal.trim();
}

function _mostrarComentari(text, rubrica, alumne, ambIA) {
  let consell = ambIA
    ? '✅ Redactat amb l\'ajuda a escriure. Revisa-ho i edita si cal.'
    : '💡 Esborrany sense IA. Configura la clau Gemini a Configuració per redactar automàticament.';
  /* El preu de l'última crida, per a qui ho tingui encès al seu
     `js/personal.js` (ara mateix, només en Pol). És l'única manera de
     saber què costa de debò abans de donar-ho a vint-i-cinc mestres:
     comptar-ho de les crides que es fan, no estimar-ho. */
  try {
    if (window.IA_COST && ambIA && _iaUltimUs) {
      const u = _iaUltimUs;
      /* ⚠ Amb cèntims sencers, el primer comentari deia «0 cèntims» i no
         es podia mesurar res: costa menys de mig cèntim. Amb dos decimals
         es veu des del primer, i la mitjana és el número que de debò
         serveix per decidir si això aguanta vint-i-cinc mestres. */
      const cent = (typeof u.dolars === 'number')
        ? ' · aquest mes ' + (u.dolars * 100).toFixed(2) + ' cèntims en ' + u.crides +
          ' comentaris (' + (u.dolars * 100 / Math.max(1, u.crides)).toFixed(2) + ' cada un)'
        : '';
      consell += '  [' + u.entrada + ' + ' + u.sortida + ' tokens' + cent + ']';
    } else if (window.IA_COST && ambIA && _iaUltimError) {
      /* Ho ha escrit el Gemini perquè l'altra no ha pogut. Qui mesura ha de
         saber-ho, i sobretot ha de saber PER QUÈ. */
      consell += '  [Claude no ha pogut: ' + _iaUltimError + ' — ho ha escrit el Gemini]';
    }
  } catch (e) {}
  const overlay = document.getElementById('comentResultOverlay');
  /* El títol diu de quin TRIMESTRE és: abans no ho deia enlloc i el text
     parlava d'«aquest trimestre» sense que ningú sabés quin (auditoria
     6/9/2026). */
  const _tNom = ['', '1r trimestre', '2n trimestre', '3r trimestre'][
    (typeof _comentTrimActual === 'function') ? _comentTrimActual() : 1] || '';
  document.getElementById('comentResultTitle').textContent =
    `${rubrica.nom} · ${nomAlumne(alumne)}` + (_tNom ? ' · ' + _tNom : '');
  document.getElementById('comentTextBox').innerHTML = escapeHtml(text);
  document.getElementById('comentResultConsell').textContent = consell;
  _comentTextOriginal = String(text || '');
  overlay.classList.add('open');
  /* De qui és el que hi ha a la finestra: es mira ARA, perquè si després
     canvien d'assignatura o de grup el desat ha d'anar a aquest. */
  _comentFinestra = _comentCtxDe(alumne);
  if (ambIA) _comentDesa(_comentFinestra, text);      // l'esborrany sense IA, només si el retoca
  else _comentPintaEstatDesat();
}

/* Regenerar amb avís: el que ha escrit la mestra mana per damunt de la IA. */
function regenerarComentari() {
  if (_comentTeCanvis() &&
      !confirm('Has retocat aquest comentari. Si el regeneres, el nou substituirà el que has escrit (i el que tens desat).\n\nVols regenerar-lo igualment?')) return;
  _comentDesaAra();
  generarComentari({ regenerar: true });
}

/* Tancar ja no perd res: el que hi ha a la finestra es desa (v385). Abans
   preguntava «encara no l'has copiat, es perdrà». */
function closeComentResult() {
  _comentDesaAra();
  _comentTextOriginal = '';
  document.getElementById('comentResultOverlay').classList.remove('open');
}

/* ============================================================
   ELS COMENTARIS ES DESEN (en Pol, 23/11/2026)
   ------------------------------------------------------------
   «Els comentaris generats es guarden a algun lloc?» No: vivien a la
   finestra i en tancar-la desapareixien. «Sí, que es desin, a tothom.»

   Ara cada comentari es desa sol al full de la mestra, a la pestanya
   «Comentaris» (una fila per alumne, assignatura i trimestre): en
   generar-lo, mentre ella el retoca, en copiar-lo i en tancar la finestra.
   En tornar a triar l'alumne surt el que ja hi té, i al desplegable els que
   ja en tenen porten un ✓.

   ⚠ NO VA PER LA CUA GENERAL DE DESATS. Allà, una acció que el servidor no
   coneix es llença (és el que cal per no encallar la cua). Aquí, fins que en
   Pol enganxi la biblioteca nova, el servidor no sap desar comentaris, i un
   comentari no es pot perdre: es queda en aquest aparell (`coment_desats`)
   marcat com a pendent i es torna a enviar sol cada vegada que s'obre el
   generador. El full és el que mana: quan arriba, substitueix el d'aquí
   (tret dels pendents, que són més nous).

   La clau de cada comentari és «trimestre|assignatura|codi de l'alumne».
   El codi és el permanent del full (`_assimSid`), que no canvia si la llista
   es reordena i és únic encara que el grup barregi classes (Tallers).
   ============================================================ */
const _COMENT_DESATS_CLAU = 'coment_desats';
let _comentDesats = null;          // clau → { text, quan, pendent, motiu, trimestre, assignatura, alumne }
let _comentFinestra = null;        // de qui és el comentari de la finestra oberta
let _comentDesaRellotge = null;

function _comentDesatsLlegeix() {
  if (_comentDesats) return _comentDesats;
  try { _comentDesats = JSON.parse(localStorage.getItem(_COMENT_DESATS_CLAU) || '{}') || {}; }
  catch (e) { _comentDesats = {}; }
  return _comentDesats;
}
function _comentDesatsGuarda() {
  try { localStorage.setItem(_COMENT_DESATS_CLAU, JSON.stringify(_comentDesats || {})); } catch (e) {}
}

/* El context d'un comentari: de quin alumne, assignatura i trimestre. */
function _comentCtxDe(alumne) {
  if (!alumne || !_comentAssig) return null;
  const trim = _comentTrimActual();
  return {
    clau: trim + '|' + _comentAssig + '|' + _assimSid(alumne),
    trimestre: trim,
    assignatura: (typeof _comentNomAssig === 'function' ? _comentNomAssig() : '') || '',
    alumne: (typeof nomAlumne === 'function') ? nomAlumne(alumne) : (alumne.nom || ''),
  };
}
function _comentDesatDe(alumne) {
  const ctx = _comentCtxDe(alumne);
  if (!ctx) return null;
  const e = _comentDesatsLlegeix()[ctx.clau];
  return (e && String(e.text || '').trim()) ? e : null;
}

/* Desa el text d'un comentari (buit = esborrar-lo). */
async function _comentDesa(ctx, text) {
  if (!ctx || !ctx.clau) return;
  const t = String(text || '').trim();
  const d = _comentDesatsLlegeix();
  const abans = d[ctx.clau];
  if (abans && !abans.pendent && String(abans.text || '').trim() === t) { _comentPintaEstatDesat(); return; }
  if (!abans && !t) return;
  d[ctx.clau] = { text: t, quan: new Date().toISOString(), pendent: true,
                  trimestre: ctx.trimestre, assignatura: ctx.assignatura, alumne: ctx.alumne };
  _comentDesatsGuarda();
  _comentPintaEstatDesat();
  await _comentEnvia(ctx.clau);
  _comentPintaEstatDesat();
  _comentPintaDesat();
  _comentMarcaDesplegable();
}

/* El que hi ha ara a la finestra, desat de seguida (tancar, copiar, canviar). */
function _comentDesaAra() {
  if (_comentDesaRellotge) { clearTimeout(_comentDesaRellotge); _comentDesaRellotge = null; }
  const ov = document.getElementById('comentResultOverlay');
  const box = document.getElementById('comentTextBox');
  if (!_comentFinestra || !ov || !ov.classList.contains('open') || !box) return;
  if (box.querySelector('.coment-loading')) return;               // encara s'està redactant
  const ara = (box.innerText || box.textContent || '').trim();
  const e = _comentDesatsLlegeix()[_comentFinestra.clau];
  // Un esborrany sense IA que no s'ha tocat no és cap comentari seu
  if (!e && ara === String(_comentTextOriginal || '').trim()) return;
  _comentDesa(_comentFinestra, ara);
}

/* Mentre el retoca: es desa sol un segon i mig després de deixar d'escriure. */
function _comentRetocat() {
  if (_comentDesaRellotge) clearTimeout(_comentDesaRellotge);
  _comentDesaRellotge = setTimeout(() => { _comentDesaRellotge = null; _comentDesaAra(); }, 1500);
}

async function _comentEnvia(clau) {
  const d = _comentDesatsLlegeix();
  const e = d[clau];
  if (!e || !e.pendent) return;
  if (!config || !config.scriptUrl) { e.motiu = 'xarxa'; _comentDesatsGuarda(); return; }
  const enviat = String(e.text || '');
  try {
    const r = await appsScriptPost({ action: 'saveComentari', clau: clau, trimestre: e.trimestre,
      assignatura: e.assignatura, alumne: e.alumne, text: enviat });
    const ara = d[clau];
    if (r && r.ok) {
      // Mentrestant pot haver continuat escrivint: només es dona per desat si és el mateix
      if (ara && String(ara.text || '') === enviat) {
        if (!enviat.trim()) delete d[clau];
        else { ara.pendent = false; delete ara.motiu; if (r.quan) ara.quan = r.quan; }
      }
    } else if (ara) {
      ara.motiu = (r && /acci[oó] desconeguda/i.test(String(r.error || ''))) ? 'servidor' : 'error';
    }
  } catch (err) {
    if (d[clau]) d[clau].motiu = 'xarxa';
  }
  _comentDesatsGuarda();
}

async function _comentEnviaPendents() {
  const d = _comentDesatsLlegeix();
  for (const clau of Object.keys(d)) {
    if (d[clau] && d[clau].pendent) await _comentEnvia(clau);
  }
}

/* Els comentaris que hi ha al full (el que mana), i de passada s'envien
   els que aquest aparell tenia pendents. */
async function _comentDesatsDelFull() {
  if (!config || !config.scriptUrl) return;
  try {
    const r = await appsScriptGet({ action: 'loadComentaris', _fons: true });
    if (r && r.ok && Array.isArray(r.comentaris)) {
      const d = _comentDesatsLlegeix();
      const alFull = {};
      r.comentaris.forEach(c => {
        if (!c || !c.clau) return;
        alFull[c.clau] = true;
        if (d[c.clau] && d[c.clau].pendent) return;              // el d'aquí és més nou
        d[c.clau] = { text: String(c.text || ''), quan: c.quan || '', pendent: false };
      });
      // Els que ja no hi són (esborrats al full) i no estan pendents, fora
      Object.keys(d).forEach(k => { if (!alFull[k] && d[k] && !d[k].pendent) delete d[k]; });
      _comentDesatsGuarda();
    }
  } catch (e) { /* sense full: es queda el que hi ha en aquest aparell */ }
  await _comentEnviaPendents();
  _comentPintaDesat();
  _comentMarcaDesplegable();
  _comentPintaEstatDesat();
}

/* Sota el text de la finestra: si està desat, i on. */
function _comentPintaEstatDesat() {
  const el = document.getElementById('comentDesatEstat');
  if (!el) return;
  const e = _comentFinestra ? _comentDesatsLlegeix()[_comentFinestra.clau] : null;
  if (!e || !String(e.text || '').trim()) {
    el.textContent = _comentFinestra ? 'Si el retoques, es desarà sol.' : '';
    el.className = 'coment-desat-estat';
    return;
  }
  if (!e.pendent) {
    el.textContent = '✓ Desat al full, a la pestanya «Comentaris». Si el retoques, es desa sol.';
    el.className = 'coment-desat-estat ok';
  } else if (e.motiu === 'servidor') {
    el.textContent = '💾 Desat en aquest aparell. Al full s\'hi passarà sol quan en Pol actualitzi el servidor.';
    el.className = 'coment-desat-estat pendent';
  } else if (e.motiu) {
    el.textContent = '💾 Desat en aquest aparell. El passaré al full sol quan hi hagi connexió.';
    el.className = 'coment-desat-estat pendent';
  } else {
    el.textContent = 'Desant…';
    el.className = 'coment-desat-estat';
  }
}

/* A la pàgina, en triar l'alumne: el comentari que ja té. */
function _comentPintaDesat() {
  const caixa = document.getElementById('comentDesatCaixa');
  if (!caixa) return;
  const alumne = _comentAlumne ? students.find(s => String(s.id) === String(_comentAlumne)) : null;
  const e = alumne ? _comentDesatDe(alumne) : null;
  if (!e) { caixa.hidden = true; caixa.innerHTML = ''; return; }
  let quan = '';
  try { if (e.quan) quan = new Date(e.quan).toLocaleDateString('ca-ES', { day: 'numeric', month: 'numeric', year: 'numeric' }); } catch (x) {}
  const tros = String(e.text).length > 160 ? String(e.text).slice(0, 160).replace(/\s+\S*$/, '') + '…' : String(e.text);
  caixa.innerHTML = '<div class="coment-desat-cap"><strong>📝 Ja té un comentari desat</strong>'
    + (quan ? ' <span class="coment-desat-quan">(' + escapeHtml(quan) + ')</span>' : '')
    + (e.pendent ? ' <span class="coment-desat-quan">· encara no és al full</span>' : '') + '</div>'
    + '<p class="coment-desat-tros">' + escapeHtml(tros) + '</p>'
    + '<button type="button" class="btn btn-ghost btn-sm" onclick="comentObreDesat()">Obrir-lo</button>';
  caixa.hidden = false;
}

/* Obre a la finestra el comentari desat de l'alumne triat. */
function comentObreDesat() {
  const alumne = _comentAlumne ? students.find(s => String(s.id) === String(_comentAlumne)) : null;
  const e = alumne ? _comentDesatDe(alumne) : null;
  if (!e) { showToast('Aquest alumne encara no té cap comentari desat', 'info'); return; }
  const _tNom = ['', '1r trimestre', '2n trimestre', '3r trimestre'][_comentTrimActual()] || '';
  document.getElementById('comentResultTitle').textContent =
    (_comentNomAssig() || '') + ' · ' + nomAlumne(alumne) + (_tNom ? ' · ' + _tNom : '');
  document.getElementById('comentTextBox').innerHTML = escapeHtml(e.text);
  document.getElementById('comentResultConsell').textContent = 'És el comentari que tens desat. Pots retocar-lo, copiar-lo o tornar-lo a generar.';
  _comentTextOriginal = String(e.text || '');
  _comentFinestra = _comentCtxDe(alumne);
  document.getElementById('comentResultOverlay').classList.add('open');
  _comentPintaEstatDesat();
}

/* Al desplegable, un ✓ als que ja tenen comentari d'aquesta assignatura i trimestre. */
function _comentMarcaDesplegable() {
  const sel = document.getElementById('comentAlumneSelect');
  if (!sel || !sel.options || typeof sel.options.length !== 'number') return;
  Array.prototype.slice.call(sel.options).forEach(o => {
    if (!o.value) return;
    const s = students.find(x => String(x.id) === String(o.value));
    if (!s) return;
    const nom = nomAlumne(s);
    o.textContent = (_comentDesatDe(s) ? '✓ ' : '') + nom;
  });
}

/* ============================================================
   COM ES DEMANA EL COMENTARI A LA IA
   ------------------------------------------------------------
   El problema d'abans: el prompt era SEMPRE identic ("un unic paragraf
   de 5-8 linies"), o sigui que els 25 comentaris d'un grup sortien tots
   amb la mateixa forma. I deia "mestre de 2n de Primaria" escrit a ma,
   quan cada mestre fa un curs diferent.

   Ara:
   - El curs surt del perfil del mestre.
   - L'estructura VARIA a cada comentari (obertura, ordre, paragrafs).
   - El mestre pot definir el seu estil, i sobretot ENGANXAR comentaris
     seus perque la IA els imiti. Aixo es el que fa que soni a ell.
   - La nota real de l'alumne entra al comentari com a context.
   ============================================================ */

// Estil de redaccio del mestre (es desa al seu full; el gestiona rubriques.js)
function comentEstilLlegeix() {
  try { return JSON.parse(localStorage.getItem('coment_estil') || '{}') || {}; }
  catch (e) { return {}; }
}

// Curs del mestre, del perfil. Sense perfil, res inventat.
function _comentCursText() {
  try {
    if (typeof _perfil !== 'undefined' && _perfil && _perfil.tutorCurs) {
      return _perfil.tutorCurs + ' de Primaria';
    }
    // Sense tutoria (especialista): el curs surt del grup de l'assignatura
    // que té triada ara mateix. Abans deia nomes "Primaria".
    var k = (typeof _comentAssig !== 'undefined') ? _comentAssig : null;
    if (k) {
      var g = (typeof _assigGrupMap !== 'undefined' && _assigGrupMap[k]) ? _assigGrupMap[k] : null;
      if (!g && typeof _assigDesdobMap !== 'undefined' && _assigDesdobMap[k]) g = _assigDesdobMap[k].curs;
      if (g) return g.toString().split(' ')[0] + ' de Primaria';
    }
  } catch (e) {}
  return 'Primaria';
}

// Estructures possibles. Se n'agafa una a l'atzar perque dos comentaris
// seguits no tinguin la mateixa forma.
var _COMENT_FORMES = [
  { id: 'fortalesa', pauta: 'Comenca destacant allo que li surt millor i despres passa al que encara ha de consolidar.' },
  { id: 'progres',   pauta: 'Comenca per com ha anat el trimestre en conjunt i despres concreta-ho en dues o tres idees.' },
  { id: 'proces',    pauta: 'Comenca per la manera de treballar i l\'actitud a l\'aula, i despres entra en els continguts.' },
  { id: 'directe',   pauta: 'Entra directament en els continguts treballats, sense preambul, i tanca amb una mirada endavant.' },
  { id: 'evolucio',  pauta: 'Explica-ho com una evolucio: d\'on partia, on es ara i cap on ha d\'anar.' },
];
var _COMENT_LONG = {
  /* Amb línies sols, el model no sabia on parar: el 23/11/2026 un «mitjà»
     va sortir de 220 paraules. Les paraules són el que de debò compta. */
  curt:   'Entre 3 i 4 linies (uns 40-60 paraules). Ves al gra.',
  mitja:  'Entre 5 i 7 linies (uns 60-90 paraules).',
  llarg:  'Entre 8 i 10 linies (uns 90-130 paraules), amb mes detall.',
};
var _COMENT_FORMA_ULT = null;

function _comentTriaForma() {
  var opcions = _COMENT_FORMES.filter(function (f) { return f.id !== _COMENT_FORMA_ULT; });
  var f = opcions[Math.floor(Math.random() * opcions.length)] || _COMENT_FORMES[0];
  _COMENT_FORMA_ULT = f.id;
  return f;
}

// Construeix el prompt: esborrany + estil del mestre + nota + forma variable
/* El nom d'un alumne, sense accents, sense el «(1)» dels noms repetits i
   sense comes: el full de l'escola i el navegador no els escriuen igual.
   Es normalitzen ELS DOS COSTATS amb aquesta mateixa funcio. */
function _comentNetNom(n) {
  return String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/\([^)]*\)/g, '').replace(/[,*]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

/* Un apunt del servidor, es d'aquesta assignatura?

   El servidor els torna amb el nom de la PESTANYA: «Matematiques» per a les
   de la tutoria i «Musica__5ea_5e A» per a les dels altres cursos. Aqui es
   compara amb la clau de l'assignatura («musica__5ea») i, si no, amb el seu
   nom («Matematiques»). NOMES aixo: amb una regla mes ampla, la Musica de 3r
   A i la de 5e A acabarien al mateix comentari. */
function _comentNetClau(x) {
  return String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function _comentMateixaAssig(c, matKey, nomExplicit) {
  var a = _comentNetClau(c && c.assig);
  if (!a || !matKey) return false;
  if (a.indexOf(_comentNetClau(matKey)) === 0) return true;
  var nom = nomExplicit || ((typeof _assigNomMap !== 'undefined') ? _assigNomMap[matKey] : '');
  if (nom && a === _comentNetClau(nom)) return true;
  return false;
}

/* ---- Apunts que el mestre ha escrit activitat per activitat ----
   Son el material mes valuos que hi ha per al comentari: son seus i concrets.

   ⚠ ABANS NOMES ES MIRAVA EL CACHE DEL NAVEGADOR, i per aixo deia que un
   alumne no en tenia cap quan si que en tenia (en Pol, 12/11/2026).
   `notescache_…` nomes existeix si en aquest aparell s'ha obert la pantalla
   de Notes d'aquella assignatura i d'aquell trimestre. Des d'un altre
   ordinador, o despres de buidar el navegador, no hi havia res a mirar i el
   generador es pensava que no n'hi havia.

   Ara es mira primer el SERVIDOR (`_comentarisActivitats`, el mateix que fa
   servir la fitxa de l'alumne), que els te tots, i el cache nomes s'hi
   afegeix per si hi ha algun apunt escrit fa un moment que encara no ha
   pujat. Els repetits es descarten. */
function comentApuntsActivitats(nomAlumne, matKey, nomesTrim, nomAssig) {
  if (!nomAlumne || !matKey) return [];
  var out = [], vistos = {};
  function afegeix(activitat, text) {
    var t = String(text || '').trim();
    if (!t) return;
    var k = (activitat || '') + '\u00a7' + t;
    if (vistos[k]) return;
    vistos[k] = 1;
    out.push({ activitat: activitat || 'Activitat', text: t });
  }

  var trims = nomesTrim ? [String(nomesTrim)] : ['1', '2', '3'];
  var clauNom = _comentNetNom(nomAlumne);

  // 1) Del servidor: hi son tots, de tots els aparells.
  if (Array.isArray(_comentarisActivitats)) {
    _comentarisActivitats.forEach(function (c) {
      if (!c || _comentNetNom(c.nom) !== clauNom) return;
      if (trims.indexOf(String(c.trim)) === -1) return;
      if (!_comentMateixaAssig(c, matKey, nomAssig)) return;
      afegeix(c.activitat, c.text);
    });
  }

  // 2) Del cache d'aquest navegador: el que s'acaba d'escriure.
  var _pos = (typeof _fitxaPosPerNom === 'function') ? _fitxaPosPerNom : null;
  trims.forEach(function (trim) {
    // Pot estar desat amb grup o sense: mirem les dues formes
    var claus = Array.from({ length: localStorage.length }, function (_, i) { return localStorage.key(i); }).filter(function (k) {
      return k.indexOf('notescache_' + matKey + '_' + trim) === 0;
    });
    claus.forEach(function (clau) {
      var c = null;
      try { c = JSON.parse(localStorage.getItem(clau) || 'null'); } catch (e) {}
      if (!c || !c.comentaris || !c.rowNoms) return;
      var idx = _pos ? _pos(nomAlumne, c.rowNoms) : -1;
      if (idx === -1) return;
      (c.items || []).forEach(function (it) {
        afegeix(it.nom, (c.comentaris[it.id] || {})[idx]);
      });
    });
  });
  return out;
}

/* ---- ELS APUNTS DE LA CARPETA VIATGERA ----

   En Pol, 12/11/2026: «tenim un problema amb els apunts de carpeta viatgera.
   Com que son deures, una barreja d'exercicis de mates i catala, hi podem
   arribar a posar apunts de cada una de les assignatures, pero consta com a
   assignatura "Carpeta viatgera", de la qual no posem nota ni comentari.
   Es a un dels llocs on mes posem comentaris, per tant s'ha de tenir en
   compte a l'assignatura que toca: si es un comentari relacionat en
   matematiques, ha de tenir-se en compte al comentari de matematiques.»

   La Carpeta Viatgera ja es una cosa que l'app coneix (`esClauCarpeta`, i al
   servidor `MATERIES_AMB_CARPETA`): es la pestanya dels deures, i la seva
   nota ja compta a Mates i a Catala. El que faltava eren els APUNTS.

   ⚠ QUI DECIDEIX DE QUINA AREA ES CADA APUNT? Ningu, aqui. Un apunt de
   deures pot ser de mates, de catala o de qualsevol cosa, i endevinar-ho pel
   titol de l'activitat seria jugar-se-la: «Fitxa 12» no diu res. Per tant
   s'envien TOTS al comentari de cada area, i el prompt diu clarament que
   nomes faci servir els que parlin d'aquella area i que ignori la resta.
   Qui ho sap triar es qui llegeix el text, no una regla nostra.

   Sense IA no canvia res: l'esborrany no porta mai els apunts. */
function _comentApuntsCarpeta(nomAlumne, matKey, trim) {
  // A la Carpeta mateixa no se li escriu cap comentari: no te sentit.
  if (!matKey || (typeof esClauCarpeta === 'function' && esClauCarpeta(String(matKey).split('__')[0]))) return [];

  var grup = (typeof _assigGrupMap !== 'undefined') ? _assigGrupMap[matKey] : null;
  var claus = [];

  /* Primer, la Carpeta del seu perfil que sigui del MATEIX grup: aixi no
     s'hi cola la carpeta d'una altra classe. */
  if (typeof _perfilEntradesAmbGrup === 'function') {
    (_perfilEntradesAmbGrup() || []).forEach(function (e) {
      if (!e || !e.key) return;
      if (typeof esClauCarpeta !== 'function' || !esClauCarpeta(String(e.key).split('__')[0])) return;
      if (grup && e.grup && e.grup !== grup) return;
      claus.push({ key: e.key, nom: e.nom });
    });
  }
  /* I si no la te al perfil (pero hi escriu igualment), es prova amb el nom
     de sempre: la pestanya es diu «1T_Carpeta Viatgera». */
  if (!claus.length) {
    claus.push({ key: 'carpetaviatgera__' + _comentNetClau(grup || ''), nom: 'Carpeta Viatgera' });
    claus.push({ key: 'carpeta__' + _comentNetClau(grup || ''), nom: 'Carpeta Viatgera' });
  }

  var out = [], vistos = {};
  claus.forEach(function (c) {
    comentApuntsActivitats(nomAlumne, c.key, trim, c.nom).forEach(function (a) {
      var k = a.activitat + '\u00a7' + a.text;
      if (vistos[k]) return;
      vistos[k] = 1;
      out.push(a);
    });
  });
  return out;
}

/* ---- Observacions escrites a l'apartat d'Observacions ----
   En Pol, 12/11/2026: «el generador de comentari ha de tenir en compte les
   observacions, tant si estan fetes directament a l'apartat d'observacions
   com si estan fetes des del comentari d'alguna activitat».

   Les de l'activitat son les de sobre. Aquestes son les altres: es desen a
   `observacions[id]['<trim>_<assignatura>']` i les veu tot el claustre.
   S'hi agafen les d'AQUESTA assignatura i les GENERALS del mateix
   trimestre —les generals parlen del nen, no de l'area, i son les que
   expliquen per que una cosa va com va. */
function comentObservacions(studentId, matKey, trim) {
  if (studentId === null || studentId === undefined) return [];
  var obs = _comentObsDeLAlumne(studentId) || {};
  var out = [];
  Object.keys(obs).forEach(function (clau) {
    var text = obs[clau];
    if (!text || !String(text).trim()) return;
    var tall = clau.indexOf('_');
    if (tall === -1) return;
    if (clau.slice(0, tall) !== String(trim)) return;
    var mat = clau.slice(tall + 1);
    if (mat === matKey) out.push({ general: false, text: String(text).trim() });
    else if (mat === 'general') out.push({ general: true, text: String(text).trim() });
  });
  // Primer les de l'assignatura, que son les que toquen mes de prop.
  out.sort(function (a, b) { return (a.general ? 1 : 0) - (b.general ? 1 : 0); });
  return out;
}

/* L'interruptor dels apunts: si mai no s'ha tocat, ENCES.

   Abans el valor de sortida era apagat, i per tant el generador no feia
   servir ni un sol apunt de ningu que no hagues anat a buscar la casella.
   Qui l'hagi apagat a posta te un `false` desat i es respecta. */
function comentUsaApunts() {
  var e = comentEstilLlegeix();
  return e.usarApunts === undefined ? true : !!e.usarApunts;
}

// Interruptor: es recorda amb la resta de preferencies de redaccio
function comentToggleApunts(valor) {
  var e = {};
  try { e = JSON.parse(localStorage.getItem('coment_estil') || '{}') || {}; } catch (err) {}
  e.usarApunts = !!valor;
  try { localStorage.setItem('coment_estil', JSON.stringify(e)); } catch (err) {}
  if (typeof config !== 'undefined' && config.scriptUrl) {
    appsScriptPost({ action: 'saveComentEstil', data: e }).catch(function () {});
  }
  _comentPintaApunts();
}

/* ============================================================
   TRIAR QUINS APUNTS I QUINES OBSERVACIONS ENTREN AL COMENTARI
   ------------------------------------------------------------
   En Pol, 12/11/2026: «vull que primer de tot hi hagi l'opció de veure
   tots els apunts o totes les observacions d'aquell alumne que es
   tindran en compte […] i que puguis marcar o desmarcar algun comentari
   o algun apunt que no vols que es tingui en compte».

   Abans la casella deia «Es faran servir 7 apunts i 3 observacions» i
   prou: no es veien, i si un no hi tenia res a veure —un apunt d'un dia
   dolent, una observació que ja no toca— l'única sortida era apagar-ho
   TOT i perdre també els sis que sí que servien.

   ⚠ LES TRIES NO ES DESEN ENLLOC, I ÉS A POSTA.
   Valen mentre l'app està oberta i es recorden per alumne, assignatura i
   trimestre, o sigui que pots anar i tornar sense perdre-les. En tornar-hi
   un altre dia hi són tots altra vegada, que és el costat segur de
   l'error: val més que t'hi surti un apunt que no volies que no pas que
   un apunt teu deixi d'entrar per sempre sense que te'n recordis.
   ============================================================ */
var _comentApuntsFora = {};     // clau d'alumne → { clau d'item: true }
var _comentApuntsCache = null;  // el que hi ha pintat ara, per poder clicar-hi

function _comentApuntsClauAlumne() {
  var trim = (typeof _comentTrimActual === 'function') ? _comentTrimActual() : 1;
  return String(_comentAlumne || '') + '|' + String(_comentAssig || '') + '|' + trim;
}
function _comentApuntsClauItem(tipus, item) {
  return tipus + '§' + String(item.activitat || (item.general ? 'general' : '')) +
         '§' + String(item.text || '');
}
/* Si un apunt entra o no al comentari. De sèrie, SÍ: res no es queda fora
   sense que la mestra ho hagi dit. */
function comentApuntEntra(tipus, item) {
  var fora = _comentApuntsFora[_comentApuntsClauAlumne()];
  return !(fora && fora[_comentApuntsClauItem(tipus, item)]);
}

/* Les tres fonts d'una tacada. `nomes` les deixa ja filtrades pel que la
   mestra hagi desmarcat: és el que fa servir el prompt. */
function _comentFonts(alumne, trim, nomes) {
  var out = { ap: [], cv: [], ob: [] };
  if (!alumne) return out;
  try { out.ap = comentApuntsActivitats(alumne.nom, _comentAssig, trim) || []; } catch (e) {}
  try { out.cv = _comentApuntsCarpeta(alumne.nom, _comentAssig, trim) || []; } catch (e) {}
  try { out.ob = comentObservacions(alumne.id, _comentAssig, trim) || []; } catch (e) {}
  if (nomes) {
    out.ap = out.ap.filter(function (x) { return comentApuntEntra('ap', x); });
    out.cv = out.cv.filter(function (x) { return comentApuntEntra('cv', x); });
    out.ob = out.ob.filter(function (x) { return comentApuntEntra('ob', x); });
  }
  return out;
}

function _comentAlumneActual() {
  if (typeof students === 'undefined' || !_comentAlumne) return null;
  return students.find(function (s) { return String(s.id) === String(_comentAlumne); }) || null;
}

/* Obrir i tancar la llista */
function comentApuntsVeure() {
  var cont = document.getElementById('comentApuntsLlista');
  var btn  = document.getElementById('comentApuntsVeure');
  if (!cont) return;
  var obert = !cont.hidden;
  cont.hidden = obert;
  if (btn) {
    btn.textContent = obert ? 'Veure\'ls i triar-los' : 'Amagar-los';
    btn.setAttribute('aria-expanded', obert ? 'false' : 'true');
  }
  if (!obert) _comentPintaLlistaApunts();
}

function comentApuntsTot(entren) {
  if (!_comentApuntsCache) return;
  var clau = _comentApuntsClauAlumne();
  if (entren) { delete _comentApuntsFora[clau]; }
  else {
    var fora = _comentApuntsFora[clau] = _comentApuntsFora[clau] || {};
    ['ap', 'cv', 'ob'].forEach(function (t) {
      (_comentApuntsCache[t] || []).forEach(function (x) { fora[_comentApuntsClauItem(t, x)] = true; });
    });
  }
  _comentPintaLlistaApunts();
  _comentPintaApunts();
}

function comentApuntsToggle(tipus, i) {
  if (!_comentApuntsCache) return;
  var item = (_comentApuntsCache[tipus] || [])[i];
  if (!item) return;
  var clau = _comentApuntsClauAlumne();
  var fora = _comentApuntsFora[clau] = _comentApuntsFora[clau] || {};
  var k = _comentApuntsClauItem(tipus, item);
  if (fora[k]) delete fora[k]; else fora[k] = true;
  _comentPintaLlistaApunts();
  _comentPintaApunts();
}

function _comentPintaLlistaApunts() {
  var cont = document.getElementById('comentApuntsLlista');
  if (!cont || cont.hidden) return;
  var al = _comentAlumneActual();
  if (!al) {
    _comentApuntsCache = null;
    cont.innerHTML = '<p class="coment-apunts-buit">Tria un alumne per veure què hi ha.</p>';
    return;
  }
  var trim = (typeof _comentTrimActual === 'function') ? _comentTrimActual() : 1;
  var f = _comentFonts(al, trim, false);
  _comentApuntsCache = f;

  var total = f.ap.length + f.cv.length + f.ob.length;
  if (!total) {
    cont.innerHTML = '<p class="coment-apunts-buit">D\'aquest alumne no hi ha cap apunt ni cap ' +
      'observació d\'aquesta assignatura en aquest trimestre.</p>';
    return;
  }
  var dins = f.ap.filter(function (x) { return comentApuntEntra('ap', x); }).length
           + f.cv.filter(function (x) { return comentApuntEntra('cv', x); }).length
           + f.ob.filter(function (x) { return comentApuntEntra('ob', x); }).length;

  function pintaGrup(tipus, titol, llista, nota) {
    if (!llista.length) return '';
    var h = '<div class="coment-ap-grup"><h4>' + escapeHtml(titol) + '</h4>';
    if (nota) h += '<p class="coment-ap-grup-nota">' + nota + '</p>';
    llista.forEach(function (x, i) {
      var entra = comentApuntEntra(tipus, x);
      var de = x.activitat || (x.general ? 'Observació general' : 'Observació d\'aquesta assignatura');
      h += '<label class="coment-ap-item' + (entra ? '' : ' fora') + '">' +
        '<input type="checkbox" ' + (entra ? 'checked' : '') +
          ' onchange="comentApuntsToggle(\'' + tipus + '\',' + i + ')"' +
          ' aria-label="Tenir en compte aquest apunt">' +
        '<span><span class="coment-ap-de">' + escapeHtml(de) + '</span>' +
        '<span class="coment-ap-text">' + escapeHtml(x.text) + '</span></span></label>';
    });
    return h + '</div>';
  }

  cont.innerHTML =
    '<div class="coment-apunts-eines">' +
      '<strong>' + dins + ' de ' + total + '</strong> entraran al comentari' +
      '<button class="btn btn-ghost btn-sm" onclick="comentApuntsTot(true)">Marcar-ho tot</button>' +
      '<button class="btn btn-ghost btn-sm" onclick="comentApuntsTot(false)">Desmarcar-ho tot</button>' +
    '</div>' +
    pintaGrup('ap', 'Els meus apunts d\'activitats', f.ap, '') +
    pintaGrup('cv', 'Apunts dels deures (Carpeta Viatgera)', f.cv,
         'Als deures hi ha feina de diverses àrees barrejada: només se\'n farà servir el que parli d\'aquesta assignatura.') +
    pintaGrup('ob', 'Observacions', f.ob, '');
}

// Diu quants apunts te aquest alumne, perque el mestre sapiga si serviran
function _comentPintaApunts() {
  var info = document.getElementById('comentApuntsInfo');
  var cb = document.getElementById('comentUsarApunts');
  if (!info || !cb) return;
  cb.checked = comentUsaApunts();

  var veure = document.getElementById('comentApuntsVeure');
  var al = _comentAlumneActual();
  if (!al) {
    info.textContent = 'Tria un alumne per veure què hi ha.';
    if (veure) veure.disabled = true;
    _comentPintaLlistaApunts();
    return;
  }
  /* ⚠ DEL TRIMESTRE QUE S'ESTÀ ESCRIVINT, no de tot el curs: si no, el
     número d'aquí no és el que el comentari farà servir de debò. */
  var trim = (typeof _comentTrimActual === 'function') ? _comentTrimActual() : 1;
  var tot = _comentFonts(al, trim, false);
  var usa = _comentFonts(al, trim, true);
  var total = tot.ap.length + tot.cv.length + tot.ob.length;
  if (veure) veure.disabled = !total;

  if (!total) {
    info.textContent = 'D\'aquest alumne no hi ha cap apunt ni observació d\'aquesta assignatura en aquest trimestre.';
    _comentPintaLlistaApunts();
    return;
  }

  var trossos = [];
  if (usa.ap.length) trossos.push(usa.ap.length === 1 ? '1 apunt d\'activitat' : usa.ap.length + ' apunts d\'activitats');
  if (usa.ob.length) trossos.push(usa.ob.length === 1 ? '1 observació' : usa.ob.length + ' observacions');
  var txt = trossos.length ? 'Es faran servir ' + trossos.join(' i ') + '.' : '';
  if (usa.cv.length) {
    /* Els deures no són d'una àrea: s'hi envien tots i es fa servir el que
       hi tingui a veure. Val més dir-ho que no pas que es pensi que els dos
       números s'han de sumar. */
    txt += (txt ? ' I ' : 'Hi ha ') + (usa.cv.length === 1 ? '1 apunt dels deures' : usa.cv.length + ' apunts dels deures') +
           ' (Carpeta Viatgera): s\'hi farà servir el que parli d\'aquesta assignatura.';
  }
  /* ⚠ EL QUE HA QUEDAT FORA S'HA DE DIR.
     Si no, d'aquí a una setmana la mestra no recorda que va desmarcar-ne
     tres i es pensa que el comentari els ha tingut en compte. */
  var queden = usa.ap.length + usa.cv.length + usa.ob.length;
  var fora = total - queden;
  if (!queden) txt = 'Els has deixat tots fora: el comentari no en farà servir cap.';
  else if (fora) {
    txt += (txt ? ' ' : '') + (fora === 1 ? 'N\'has deixat 1 fora.' : 'N\'has deixat ' + fora + ' fora.');
  }
  info.textContent = txt;
  _comentPintaLlistaApunts();
}

function _comentPrompt(rubrica, alumne, esborrany) {
  var estil   = comentEstilLlegeix();
  var nomCurt = alumne.nom.split(' ')[0];
  var article = _articleNom(nomCurt, alumne.genere);
  var forma   = _comentTriaForma();
  var llarg   = _COMENT_LONG[estil.llargada] || _COMENT_LONG.mitja;

  var parts = [];
  var _trim = (typeof _comentTrimActual === 'function') ? _comentTrimActual() : 1;
  var _trimNom = ['', 'primer', 'segon', 'tercer'][_trim] || 'primer';
  parts.push('Ets un mestre de ' + _comentCursText() + ' a Catalunya i escrius el comentari del ' +
             _trimNom + ' trimestre de ' + article + nomCurt + ' per a l\'area de ' + rubrica.nom + '.');

  // Exemples del mestre: el que de debo fa que soni a ell
  if (estil.exemples && estil.exemples.trim()) {
    parts.push('\nAQUESTS son comentaris escrits per MI en altres ocasions. Fixa\'t en com escric ' +
               '(vocabulari, longitud de les frases, com comenco i com tanco, com dic les coses ' +
               'delicades) i escriu com escriuria jo. NO en copiis el contingut, nomes la manera:\n"""\n' +
               estil.exemples.trim() + '\n"""');
  }

  parts.push('\nEL QUE HE MARCAT D\'AQUEST ALUMNE, objectiu per objectiu i per nivells. Es la base ' +
             'del comentari, pero NO cal que hi surti cada objectiu:\n"""\n' + esborrany + '\n"""');

  /* El que el mestre ha escrit d'aquest nen, de les dues bandes. En Pol,
     12/11/2026: «ha de tenir en compte les observacions, tant si estan fetes
     directament a l'apartat d'observacions com si estan fetes des del
     comentari d'alguna activitat». Son dues coses i al prompt hi van per
     separat, perque no volen dir el mateix: una es d'un dia i d'una feina
     concreta, l'altra es del nen. */
  if (comentUsaApunts()) {
    /* ⚠ NOMÉS EL QUE ELLA HA DEIXAT MARCAT.
       El que hagi desmarcat a la llista no arriba ni a la IA: si hi
       arribés, la tria no serviria de res i el comentari parlaria
       d'allò que havia dit que no volia. */
    var _f = _comentFonts(alumne, _trim, true);
    var ap = _f.ap;
    if (ap.length) {
      parts.push('\nAPUNTS MEUS D\'AQUEST ALUMNE, activitat per activitat. Son coses ' +
        'que he escrit jo mentre corregia. Fes-los servir per concretar el comentari amb coses ' +
        'que han passat de debo, pero NO els copiïs literalment ni anomenis les activitats ' +
        'una per una:\n"""\n' +
        ap.map(function (a) { return '- ' + a.activitat + ': ' + a.text; }).join('\n') +
        '\n"""');
    }
    /* Els deures de la Carpeta Viatgera. Hi van TOTS i el prompt diu que
       nomes faci servir els que parlin d'aquesta area: veure
       `_comentApuntsCarpeta`. */
    var cv = _f.cv;
    if (cv.length) {
      parts.push('\nAPUNTS MEUS DELS DEURES (la Carpeta Viatgera). La carpeta son els deures ' +
        'i hi ha feina de diverses arees barrejada, o sigui que aqui n\'hi ha que NO son de ' +
        rubrica.nom + '. FES SERVIR NOMES els que parlin de ' + rubrica.nom + '; els altres, ' +
        'ignora\'ls del tot i no els mencionis ni de passada. Si cap no hi te a veure, no ' +
        'diguis res dels deures:\n"""\n' +
        cv.map(function (a) { return '- ' + a.activitat + ': ' + a.text; }).join('\n') +
        '\n"""');
    }
    var ob = _f.ob;
    if (ob.length) {
      parts.push('\nOBSERVACIONS D\'AQUEST ALUMNE que hem apuntat els mestres aquest ' +
        'trimestre. Parlen de com va i de com treballa, i son el context del comentari. ' +
        'Tenles en compte, pero NO les copiïs ni en facis un apartat a part; i si alguna ' +
        'es delicada, digues-ho amb cura:\n"""\n' +
        ob.map(function (o) { return '- ' + (o.general ? '(general) ' : '') + o.text; }).join('\n') +
        '\n"""');
    }
  }

  // La nota real, com a context
  var nota = (typeof notaAlumneMateria === 'function') ? notaAlumneMateria(alumne.nom, _comentAssig, _trim) : null;
  if (nota !== null && !isNaN(nota)) {
    var qual = (typeof qualificacioText === 'function') ? qualificacioText(nota) : null;
    parts.push('\nCONTEXT: la seva nota mitjana en aquesta area es ' + (Math.round(nota * 10) / 10) +
               ' sobre 10' + (qual ? ' (' + qual + ')' : '') + '. El to del comentari ha de ser coherent amb ' +
               'aquesta nota, pero NO la mencionis ni parlis de xifres.');
  }

  parts.push('\nCOM HO HAS D\'ESCRIURE:');
  parts.push('- ' + forma.pauta);
  parts.push('- ' + llarg);
  /* ⚠ ABANS AQUÍ DEIA «Conserva TOTES les idees, no te'n deixis cap».
     En Pol, 23/11/2026, amb un comentari de robòtica a la mà: tretze
     objectius en NA i el model, obligat a dir-los tots, en va fer una
     llista de tretze coses que el nen no sap fer, encadenades amb «per
     això» inventats, amb noms de programes, i 220 paraules. «Per fer-ho
     així val més no fer-ho.» Un comentari per a una família no és la
     graella passada a prosa. */
  parts.push('- NO enumeris els objectius un per un. Agrupa\'ls en dues o tres idees de fons i ' +
             'digues-les amb paraules de familia.');
  parts.push('- Si n\'hi ha cap de marcat com a MBA, AS o AAJ, la primera cosa que diguis de l\'alumne ' +
             'ha de ser una que li vagi be. Si no n\'hi ha cap, comenca per com ha anat el trimestre, ' +
             'sense inventar-te res de bo.');
  parts.push('- De les dificultats, parla com a molt de DUES, les mes importants. La resta no cal dir-les.');
  parts.push('- No enumeris eines, programes, aplicacions ni materials, i no facis servir tecnicismes ' +
             '(sensor, actuador, algoritme, esdeveniment…): digues-ho amb paraules de cada dia.');
  parts.push('- No relacionis una cosa amb una altra com si en fos la causa («aixo fa que…», «per aixo…») ' +
             'si no t\'ho he dit jo.');
  parts.push('- Els apunts i les observacions son per entendre l\'alumne, no per citar-los: no expliquis ' +
             'cap episodi negatiu concret.');
  parts.push('- Tanca amb una sola frase, concreta i en positiu, del que farem el trimestre vinent.');
  parts.push('- No afegeixis res que no surti del que t\'he donat, ni bo ni dolent.');
  parts.push('- Anomena\'l ' + article + nomCurt + ' una sola vegada; despres evita repetir el nom.');
  if (estil.to === 'proper')      parts.push('- To proper i calid, com qui parla amb la familia de tu a tu.');
  else if (estil.to === 'formal') parts.push('- To formal i professional.');
  else                            parts.push('- To professional pero proper, adequat per a families.');
  parts.push('- Catala correcte i natural. Res de formules fetes ni de llenguatge de manual.');
  parts.push('- NO comencis amb la mateixa formula que faria servir tothom ("Al llarg d\'aquest trimestre...", ' +
             '"Cal destacar que..."). Busca una obertura propia.');
  parts.push('- Nomes el text del comentari: sense titol, sense encapcalament i sense firma.');
  if (estil.extra && estil.extra.trim()) parts.push('- ' + estil.extra.trim());

  return parts.join('\n');
}

async function generarComentari(opcions) {
  /* Els objectius surten d'Assoliments (veure `_comentObjectius`). Es munta
     un objecte amb la mateixa forma que tenia la rúbrica escrita a mà,
     perquè tot el que ve després —l'esborrany i el prompt— no ha de saber
     d'on venen. */
  const rubrica = { nom: _comentNomAssig(), objectius: _comentObjectius() };
  const alumne  = students.find(s => s.id == _comentAlumne);
  if (!rubrica.objectius.length || !alumne) return;

  // Comprova si hi ha objectius sense avaluar
  const sensAvaluar = rubrica.objectius
    .map((o, i) => _comentSeleccions[i] === undefined ? (i+1) + '. ' + o.nom : null)
    .filter(x => x);
  /* ⚠ SENSE CAP OBJECTIU AVALUAT, S'OBRIA UNA FINESTRA BUIDA.

     Segona auditoria (8/9/2026). Si no s'havia avaluat res, l'esborrany
     sortia buit i s'ensenyava igualment: un quadre de text completament en
     blanc, sense cap explicació. La mestra no sabia si havia petat alguna
     cosa o si l'app no sabia què dir. Ara es diu el que passa i on es toca. */
  if (sensAvaluar.length === rubrica.objectius.length) {
    showToast('Encara no has avaluat cap objectiu d\'aquest alumne. Marca\'n com a mínim un ' +
              'a la graella de sobre i el comentari ja es podrà escriure sol.', 'error');
    return;
  }
  if (sensAvaluar.length > 0) {
    const msg = `Hi ha ${sensAvaluar.length} objectiu${sensAvaluar.length>1?'s':''} sense avaluar:\n\n` +
      sensAvaluar.map(s => '• ' + s).join('\n') +
      '\n\nVols generar el comentari igualment? (Es generarà amb els objectius avaluats)';
    if (!confirm(msg)) return;
  }

  /* Si ja en té un de desat, generar-ne un de nou el substitueix: s'avisa.
     Des de «Regenerar» no, que ja és el que vol. */
  if (!(opcions && opcions.regenerar) && _comentDesatDe(alumne) &&
      !confirm(nomAlumne(alumne) + ' ja té un comentari desat d\'aquesta assignatura i trimestre.\n\n' +
               'Si en generes un de nou, substituirà el que tens. Vols generar-ne un de nou?')) return;

  const esborrany = _buildEsborrany(rubrica, alumne);
  const nomCurt   = alumne.nom.split(' ')[0];
  const article   = _articleNom(nomCurt, alumne.genere);

  // Es prova sempre de generar amb IA (clau local o backend). Si no n'hi ha
  // cap disponible o falla, el catch mostrarà l'esborrany directament.

  // Mostra spinner al modal mentre la IA redacta
  document.getElementById('comentResultTitle').textContent = 'Generant…';
  document.getElementById('comentTextBox').innerHTML = '<div class="coment-loading"><div class="coment-spinner"></div>S\'està redactant el comentari…</div>';
  document.getElementById('comentResultConsell').textContent = '';
  document.getElementById('comentResultOverlay').classList.add('open');

  const prompt = _comentPrompt(rubrica, alumne, esborrany);

  const _callGemini = async () => {
    return await _iaGenerate(prompt);
  };

  try {
    let text;
    try {
      text = await _callGemini();
    } catch(e) {
      if (e.is429 || e.isBusy) {
        // Saturat o massa peticions: son casos temporals. Avisem en catala i
        // reintentem sol (fins a 2 cops), que sol ser prou per resoldre'l.
        const _espera = e.isBusy ? 3000 : 4000;
        const _txt = e.isBusy
          ? 'La IA de Google va plena ara mateix. Ho torno a provar…'
          : 'Límit de peticions assolit, reintentant…';
        let _ok = false;
        for (let _i = 0; _i < 2 && !_ok; _i++) {
          document.getElementById('comentTextBox').innerHTML =
            '<div class="coment-loading"><div class="coment-spinner"></div>' + _txt + '</div>';
          await new Promise(r => setTimeout(r, _espera));
          try { text = await _callGemini(); _ok = true; }
          catch(e2) { if (!(e2.is429 || e2.isBusy) || _i === 1) throw e2; }
        }
      } else throw e;
    }
    /* ⚠ PARAULES TRENCADES (en Pol, 23/11/2026: «repetthem» per
       «repeticions», enmig d'un comentari per a una família). Passa poc,
       però no pot arribar mai a l'informe. Si se'n troba cap, es demana una
       altra vegada; si encara n'hi ha, es diu quina a sota del text. */
    let _sospites = _comentParaulesEstranyes(text, alumne);
    if (_sospites.length) {
      try {
        const t2 = await _iaGenerate(prompt + '\n- Revisa que totes les paraules siguin catalanes i ben escrites.');
        if (t2) { text = t2; _sospites = _comentParaulesEstranyes(t2, alumne); }
      } catch (e3) { /* es queda amb el primer, amb l'avís */ }
    }
    _mostrarComentari(text, rubrica, alumne, true);
    if (_sospites.length) {
      const c = document.getElementById('comentResultConsell');
      if (c) c.textContent = '⚠ Revisa ' + (_sospites.length > 1 ? 'aquestes paraules' : 'aquesta paraula') +
        ', que sembla mal escrita: «' + _sospites.join('», «') + '». ' + c.textContent;
    }
  } catch(e) {
    _mostrarComentari(esborrany, rubrica, alumne, false);
    /* ⚠ Sense clau de Gemini, aixo treia un toast vermell amb text tecnic
       («…configurada al backend») just quan la finestra ja deia, ben dit, que
       era un esborrany sense IA. Dues coses alhora, i una en informatic. Ara
       aquest cas no fa soroll: la finestra ja ho explica (auditoria 6/9/2026). */
    if (/clau de gemini|no hi ha clau|api key not valid|no s.ha configurat/i.test(String(e && e.message || ''))) return;
    const msg = e.isBusy
      ? "La IA de Google està saturada en aquest moment. T'he deixat l'esborrany de la rúbrica; torna-ho a provar d'aquí un minut."
      : e.is429
      ? 'Gemini: massa peticions seguides. Espera uns segons i torna a intentar-ho.'
      : 'Error Gemini: ' + errorHuma(e);
    showToast(msg, 'error');
  }
}

/* Paraules que no poden ser catalanes: «th», «tt», «ck» o «ph» dins d'una
   paraula en minúscula (els noms propis, com Scratch o Thiago, comencen en
   majúscula i no es miren). Prou estret perquè no salti amb paraules bones
   («deshonest», «web»), i prou per caçar el que va passar el 23/11/2026. */
function _comentParaulesEstranyes(text, alumne) {
  const noms = new Set(String((alumne && alumne.nom) || '').toLowerCase().split(/\s+/).filter(Boolean));
  const out = [];
  (String(text || '').match(/[A-Za-zÀ-ÖØ-öø-ÿ·]+/g) || []).forEach(w => {
    if (!/^[a-zà-öø-ÿ]/.test(w)) return;
    const l = w.toLowerCase();
    if (noms.has(l)) return;
    if (/th|tt|ck|ph/.test(l) && out.indexOf(w) === -1) out.push(w);
  });
  return out;
}

// Retorna l'article català correcte: "en ", "la ", "l'"
function _articleNom(nom, genere) {
  if (!nom) return '';
  const primera = nom.charAt(0).toLowerCase();
  const vocals  = ['a','e','i','o','u','à','è','é','í','ò','ó','ú'];
  const muts    = ['h']; // h muda → també l'
  if (vocals.includes(primera) || muts.includes(primera)) return 'l\'';
  const g = (genere || 'm').toString().toLowerCase().charAt(0);
  return g === 'f' ? 'la ' : 'en ';
}

function copiarComentari() {
  const box = document.getElementById('comentTextBox');
  if (!box) return;
  const text = box.innerText || box.textContent;
  _comentDesaAra();
  // Ja el té: tancar la finestra no li ha de tornar a demanar permís.
  _comentTextOriginal = String(text || '');
  navigator.clipboard.writeText(text).then(() => showToast('Comentari copiat! ✓', 'success')).catch(() => {
    // Fallback per navegadors antics
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); document.body.removeChild(ta);
    showToast('Comentari copiat! ✓', 'success');
  });
}

/* ⚠ EL COMENTARI NO SABIA DE QUIN TRIMESTRE PARLAVA.

   Trobat a l auditoria del 6/9/2026: el generador no demanava el trimestre
   enlloc, pero el text que en sortia deia «en aquest trimestre» i la nota de
   context era la MITJANA DELS TRES. Al gener, el comentari del 1r trimestre
   sortia amb la nota de tot el curs. Ara es tria, i es diu clar. */
let _comentTrim = null;
function _comentTrimActual() {
  if (_comentTrim) return _comentTrim;
  _comentTrim = (typeof getTrimestreProposat === 'function') ? getTrimestreProposat() : 1;
  return _comentTrim;
}
function selectComentTrim(t, btn) {
  _comentTrim = t;
  document.querySelectorAll('#comentTrimSelector .trim-sel-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  // Els objectius i les marques són d'un trimestre: canviant-lo, canvien tots dos.
  _comentPrefill();
  renderComentRubrica();
  /* I els apunts i les observacions també són d'un trimestre: si no es
     repinten, la llista es queda ensenyant els de l'altre. */
  try { _comentPintaApunts(); } catch (e) {}
  _comentMarcaDesplegable();
  _comentPintaDesat();
}
function _comentPintaTrim() {
  const t = _comentTrimActual();
  document.querySelectorAll('#comentTrimSelector .trim-sel-btn').forEach(b => {
    b.classList.toggle('active', String(b.dataset.trim) === String(t));
  });
}

function initComentaris() {
  _comentPintaTrim();
  // Botons d'assignatura: des del perfil (grup de tutoria), no una llista fixa.
  // Així no surt "Música" si no la fas, i hi surten les teves (Castellà, L'art
  // del traç…). Les que encara no tenen rúbrica ho indiquen en seleccionar-les.
  const selBar = document.getElementById('comentAssigSelector');
  if (selBar) {
    // Abans això només mirava les assignatures de la TUTORIA. Una especialista
    // (sense tutoria) es quedava amb la llista de reserva —Matemàtiques, Català,
    // Medi, Anglès— i no podia triar la seva assignatura de cap manera.
    // Ara fem servir la mateixa font que Assoliments i el Generador de grups:
    // totes les seves entrades, tutoria i altres cursos.
    const entrades = (typeof _perfilEntradesAmbGrup === 'function') ? _perfilEntradesAmbGrup() : [];
    if (entrades.length) {
      entrades.forEach(e => {
        if (typeof MATERIES !== 'undefined' && !MATERIES[e.key]) MATERIES[e.key] = e.label;
        if (typeof _registraEntrada === 'function') _registraEntrada(e);
        if (typeof _assigNomMap !== 'undefined') _assigNomMap[e.key] = e.nom;
      });
      if (!entrades.some(e => e.key === _comentAssig)) _comentAssig = entrades[0].key;
      selBar.innerHTML = entrades.map(e =>
        `<button class="trim-sel-btn${e.key===_comentAssig?' active':''}" data-assig="${e.key}" onclick="selectComentAssig('${_idJs(e.key)}',this)">${escapeHtml(e.label)}</button>`
      ).join('');
    } else {
      /* ⚠ I L'ASSIGNATURA INVENTADA ES QUEDAVA IGUALMENT.

         Segona auditoria (8/9/2026). L'avís del 6/9 es va posar a la barra de
         botons, però `_comentAssig` continuava valent «matematiques» per
         defecte i `renderComentRubrica()` el feia servir igual: la mestra
         llegia «omple el teu perfil» i, tot seguit, una graella de
         Matemàtiques on podia escriure objectius d'una assignatura que
         potser no fa. Ara, sense perfil, no hi ha cap assignatura triada. */
      _comentAssig = null;
      selBar.innerHTML = '<span class="modal-hint">Omple el teu perfil per triar assignatura.</span>';
    }
  }
  // Deixa l interruptor dels apunts i el seu avis al dia
  try { _comentPintaApunts(); } catch (e) {}
  _comentOmpleAlumnes();
  // Carrega els alumnes del grup d'aquesta assignatura (una especialista no en
  // té cap de "seu": els seus alumnes són els del curs on fa classe).
  _comentCarregaAlumnesDelGrup(_comentAssig);
  // Els comentaris desats al full (i els pendents d'aquest aparell, cap allà)
  _comentDesatsDelFull();
}

/* Omple el desplegable amb els alumnes que hi ha ara a `students`. */
function _comentOmpleAlumnes() {
  const sel = document.getElementById('comentAlumneSelect');
  if (!sel) return;
  const anterior = sel.value;
  sel.innerHTML = '<option value="">— Selecciona un alumne —</option>' +
    students.map(s => `<option value="${s.id}">${escapeHtml(nomAlumne(s))}</option>`).join('');
  /* ⚠ EL DESPLEGABLE ENSENYAVA UN ALUMNE QUE JA NO ERA D'AQUEST GRUP.

     Segona auditoria (8/9/2026). En canviar d'assignatura, `selectComentAssig`
     posa `_comentAlumne = null` —ja no hi ha ningú triat—, però aquí es
     restaurava `sel.value = anterior` i els ids són POSICIONS (0, 1, 2…), que
     existeixen a tots els grups: el desplegable ensenyava el nom del nen que
     ara ocupa aquella posició, com si estigués triat, i no ho estava. La
     mestra clicava «Generar» i no passava res.

     Si no hi ha ningú triat de debò, el desplegable ha de dir que no n'hi ha. */
  _comentMarcaDesplegable();
  if (!_comentAlumne) { sel.value = ''; _comentPintaDesat(); return; }
  if (anterior && students.some(s => String(s.id) === String(anterior))) sel.value = anterior;
  if (!students.some(s => String(s.id) === String(_comentAlumne))) { _comentAlumne = null; sel.value = ''; }
  _comentPintaDesat();
}

/* Han triat un altre grup de Tallers (o del desdoblament) al generador. */
async function _comentCanviaGrup(matKey) {
  if (matKey !== _comentAssig) return;            // ja n'han obert una altra
  _comentAlumne = null;                            // era d'un altre grup
  _comentSeleccions = {};
  const _ov = document.getElementById('comentResultOverlay');
  if (_ov && _ov.classList.contains('open')) { _comentDesaAra(); _comentTextOriginal = ''; _ov.classList.remove('open'); }
  if (typeof _grupStudentsCarregat !== 'undefined') _grupStudentsCarregat = null;
  _comentOmpleAlumnes();
  renderComentRubrica();
  try { _comentPintaApunts(); } catch (e) {}
  await _comentCarregaAlumnesDelGrup(matKey, true);
  renderComentRubrica();
  try { _comentPintaApunts(); } catch (e) {}
}

/* Els alumnes que toquen per a l'assignatura triada, igual que fa Assoliments,
   i tot seguit el material del comentari (apunts i observacions). */
async function _comentCarregaAlumnesDelGrup(matKey, laTriaLaMestra) {
  await _comentCarregaAlumnesFer(matKey, laTriaLaMestra);
  _comentCarregaContext(matKey);
}

/* ⚠ EL GENERADOR DEIA QUE UN ALUMNE NO TENIA APUNTS QUAN SÍ QUE EN TENIA.

   En Pol, 12/11/2026. Els apunts es miraven només al cache del navegador, i
   les observacions no es miraven gens perquè `observacions` només s'omple a
   les pantalles d'Alumnes i d'Observacions: entrant al generador des de
   qualsevol altre lloc, estava buit.

   Aquí es demanen totes dues coses en obrir l'assignatura:

   · Els apunts d'activitats, UNA crida per sessió (ja els guarda
     `carregaComentarisActivitats`, el mateix que fa servir la fitxa).
   · Les observacions del grup, una crida per grup.

   ⚠ I LES OBSERVACIONS NO ES DESEN A `observacions`, encara que allà és on
   viuen per a la resta de l'app. Es desen aquí, en una còpia que només
   llegeix el generador.

   El motiu és un error que va sortir al banc dels tres rols: `observacions`
   és de tota l'app i `_carregaObsDelsAlumnes` la BUIDA abans de tornar-la a
   omplir. Demanar-la des d'aquí vol dir que una resposta que arriba tard
   —mentre la direcció ja ha canviat de grup— hi deixa les observacions del
   grup d'abans. Una còpia pròpia no pot fer mal a ningú. */
let _comentObsPropies   = {};     // 'grup#rowId' → { '1_mat': text }
let _comentObsDemanades = {};     // grup → true, per no demanar-lo dos cops

function _comentCarregaContext(matKey) {
  try {
    if (typeof carregaComentarisActivitats === 'function') {
      carregaComentarisActivitats().then(function () {
        try { _comentPintaApunts(); } catch (e) {}
      }).catch(function () {});
    }
  } catch (e) {}

  try {
    if (typeof config === 'undefined' || !config.scriptUrl) return;
    if (typeof students === 'undefined' || !students.length) return;
    /* Els grups dels NENS que hi ha a la pantalla, no el de l'assignatura:
       en un grup partit els nens surten de dues o tres classes i les seves
       observacions són als farcells d'aquelles (veure
       `_carregaObsDelsAlumnes`, que ho fa igual per a la seva banda). */
    var grups = (typeof _obsGrupsDelsAlumnes === 'function')
      ? _obsGrupsDelsAlumnes((typeof _assigGrupMap !== 'undefined') ? _assigGrupMap[matKey] : null)
      : [];
    grups.forEach(function (g) {
      /* Només s'atura si ja n'hi ha una de camí. Abans es demanaven UN sol
         cop per sessió: una observació apuntada després (per ella mateixa o
         per una companya) no entrava al comentari fins que es recarregava
         l'app. Tornar-les a demanar no costa res: les lectures es guarden un
         minut i qualsevol desat les fa caducar (auditoria del 13/11/2026). */
      if (_comentObsDemanades[g]) return;
      _comentObsDemanades[g] = true;
      appsScriptGet({ action: 'getGrupObs', grup: g }).then(function (r) {
        _comentObsDemanades[g] = false;
        if (!r || r.ok === false || !r.obs) return;
        // Les d'aquest grup, de nou: una d'esborrada no s'ha de quedar.
        Object.keys(_comentObsPropies).forEach(function (k) {
          if (k.indexOf(g + '#') === 0) delete _comentObsPropies[k];
        });
        Object.keys(r.obs).forEach(function (rowId) {
          _comentObsPropies[g + '#' + rowId] = r.obs[rowId];
        });
        try { _comentPintaApunts(); } catch (e) {}
      }).catch(function () { _comentObsDemanades[g] = false; });
    });
  } catch (e) {}
}

/* Les observacions d'aquest alumne, vinguin d'on vinguin: si una altra
   pantalla ja les ha carregades a `observacions`, d'allà; si no, de la
   còpia del generador. */
function _comentObsDeLAlumne(studentId) {
  /* Per `_obsDe`, no per `observacions[...]` a pèl: aquí la llista és la de
     l'assignatura, que sovint NO és la llista per a la qual es van carregar
     les observacions de l'app, i el mateix número és un altre nen. */
  if (typeof _obsDe === 'function') {
    var d = _obsDe(studentId);
    if (d && Object.keys(d).length) return d;
  }
  var p = (typeof personal !== 'undefined') ? personal[studentId] : null;
  if (!p || p.rowId === undefined || p.rowId === null) return {};
  var g = p.grupOrigen || '';
  return _comentObsPropies[g + '#' + p.rowId] || {};
}

async function _comentCarregaAlumnesFer(matKey, laTriaLaMestra) {
  if (!matKey) return;
  const dd = (typeof _assigDesdobMap !== 'undefined') ? _assigDesdobMap[matKey] : null;
  /* ⚠ El comentari d'informe el llegirà una família: que no es generi amb la
     llista d'una altra classe mentre arriba la bona (6/10/2026). */
  if (laTriaLaMestra && typeof _netejaAlumnesSiSonDUnAltre === 'function') {
    const _g = (typeof _assigGrupMap !== 'undefined') ? _assigGrupMap[matKey] : null;
    _netejaAlumnesSiSonDUnAltre(dd ? null : _g, dd);
  }
  /* ⚠ A TALLERS NO ES PODIA TRIAR DE QUIN GRUP ERA EL COMENTARI.

     En Pol, 22/11/2026: «en assignatures com tallers, en les que pots tenir
     més d'un grup diferent en un trimestre, has de poder triar de quin grup
     vols generar els comentaris i que després se't carregui tota la info i
     llistat d'aquell grup».

     Aquí es carregava el grup que hi hagués triat a Notes o a Assoliments,
     però no hi havia cap selector: per fer els comentaris d'un altre grup
     s'havia de sortir, canviar-lo en una altra pantalla i tornar. Ara hi ha
     el mateix selector que a Notes i a Assoliments (i el grup que s'hi tria
     és el mateix per a totes tres). En canviar-lo, es treu l'alumne triat
     —era d'un altre grup— i es torna a carregar la llista i el material. */
  const barra = document.getElementById('comentDesdobBar');
  if (dd) {
    if (typeof _renderDesdobControl === 'function') {
      _renderDesdobControl('comentDesdobBar', dd, () => _comentCanviaGrup(matKey));
    }
    if (typeof _loadDesdobStudents === 'function') await _loadDesdobStudents(dd.curs, dd.assig);
    _comentOmpleAlumnes();
    return;
  }
  if (barra) barra.innerHTML = '';
  const grup = (typeof _assigGrupMap !== 'undefined') ? _assigGrupMap[matKey] : null;
  const nomBase = (typeof _assigNomMap !== 'undefined') ? _assigNomMap[matKey] : null;
  if (!grup) {
    if (typeof _restoreTutoriaStudents === 'function') _restoreTutoriaStudents();
    _comentOmpleAlumnes();
    return;
  }
  if (typeof _ensureGrupStudents === 'function') {
    await _ensureGrupStudents(grup, nomBase || matKey);
    _comentOmpleAlumnes();
  }
}

/* ============================================================
   EL SERVIDOR ESTÀ AL DIA?
   ------------------------------------------------------------
   L'app (aquest codi) s'actualitza sola des del GitHub Pages.
   El Code.gs, en canvi, viu al Apps Script i NO s'actualitza
   sol: s'hi ha d'enganxar el codi nou i, sobretot, desplegar-ne
   una VERSIÓ NOVA. Si això no es fa, l'app nova parla amb un
   servidor vell i surten coses rares —dates de 1899, pantalles
   buides— sense que res ho expliqui.

   Aquest avís ho fa visible. Surt a dalt de tot i no se'n va
   fins que el servidor està al dia.
   ============================================================ */
/* De 'v153' a 153. Torna null si no ho sap llegir. */
function _numVersio(v) {
  const m = /^v(\d+)$/.exec(String(v || '').trim());
  return m ? parseInt(m[1], 10) : null;
}

function _avisaBackendVell(versioServidor) {
  const va = (typeof window.versioApp === 'object' && window.versioApp) || {};
  const meva = va.actual || null;
  const id = 'avisBackendVell';
  const vell = document.getElementById(id);

  // ⚠ NO es compara la igualtat, sinó el MÍNIM que aquesta app necessita.
  // Amb la igualtat, un canvi de només CSS ja treia la franja groga i
  // obligava a redesplegar el servidor per no res.
  const minim = _numVersio(va.minimServidor);
  const servidor = _numVersio(versioServidor);
  const prouNou = (minim === null || servidor === null) ? true : servidor >= minim;

  // Sense resposta del servidor, sense saber la nostra versió, o amb un
  // servidor prou nou: no diem res.
  if (!meva || !versioServidor || prouNou) { if (vell) vell.remove(); return; }
  if (vell) return;                                  // ja hi és

  const d = document.createElement('div');
  d.id = id;
  d.className = 'avis-backend';
  d.setAttribute('role', 'status');
  /* ⚠ Aquesta franja la veu UNA MESTRA, i abans li deia que obrís l'Apps
     Script, hi enganxés el codi nou del servidor i el tornés a publicar. Era
     del temps que aquell codi vivia dins del full de cadascuna.

     Ara viu en un sol lloc per a tota l'escola i li arriba sol: ella no ho pot
     arreglar ni ho ha d'arreglar. Dir-li que ho faci només aconsegueix dues
     coses, totes dues dolentes: que perdi l'estona buscant menús que no li
     toquen, o que ho provi i es quedi sense adreça. */
  d.innerHTML =
    '<strong>El servidor s\'ha quedat enrere.</strong> ' +
    'L\'app és la ' + escapeHtml(meva) + ' i el servidor encara serveix la ' +
    escapeHtml(versioServidor) + ', o sigui que hi pot haver coses que es vegin' +
    ' malament (dates estranyes, pantalles buides).' +
    '<span class="avis-backend-com">No has de fer res: això s\'arregla des d\'un' +
    ' sol lloc per a tota l\'escola i et vindrà sol. Si demà encara hi és,' +
    ' digues-ho en Pol.</span>';
  /* ⚠ DINS DEL CONTINGUT, no al body. El body de l'app és un flex en FILA
     (barra lateral | contingut): una franja penjada del body hi entra com
     un element més de la fila i, en comptes d'una banda a dalt, es
     converteix en una COLUMNA de tota l'alçada que empeny l'app fora de la
     pantalla —mesurat: 997 × 1453 px, amb el contingut reduït a 0 d'ample.

     I això passa justament el primer dia d'una app nova, abans d'enganxar
     la biblioteca, que és quan més falta fa poder-la fer servir. Trobat al
     QA de l'11/9/2026 obrint l'app d'especialistes. Dins de #contingut, el
     `position: sticky` del CSS fa el que s'havia pensat: quedar-se a dalt
     mentre es baixa. */
  const _host = document.getElementById('contingut') || document.body;
  _host.insertBefore(d, _host.firstChild);
}

/* ⚠ Aquí hi havia «Portar les llistes de l'escola» i «Alumnes que l'app no
   sap qui són». Van fora el 5/9/2026, a petició d'en Pol: «són coses que
   només he de poder tocar jo com a desenvolupador des de l'script».

   No s'han perdut: viuen a l'Apps Script, que és on toca —`provaLlistes()`
   i `grupsSincronitzaDEBO()` per a les llistes; `veureAlies()`, `posaAlies()`
   i `aplicaFitxesDEBO()` per als alumnes que no se sap qui són. I des de la
   v183 tot plegat ja es fa sol cada quart d'hora, o sigui que ni ell hi ha
   d'anar gairebé mai. */

/* ============================================================
   EL QUE EL LECTOR NO HA ENTÈS DEL DOCUMENT «ASPECTES GENERALS»
   ------------------------------------------------------------
   En Pol, 5/9/2026: «si dues hores després encara estàs trobant errors, no
   creus que hauríem de buscar una altra manera més fiable?». Sí. El camí de
   fer el lector més llest no s'acaba mai —el document és prosa de divuit
   mestres—, i el defecte de debò no era que s'equivoqués: era que
   s'equivocava EN SILENCI.

   Ara, el que no entén no ho escriu a la fitxa de ningú i ho deixa aquí,
   a la pàgina d'Alumnes, perquè ho miri el TUTOR d'aquell grup: és qui
   coneix aquells nens i qui ho pot dir en dos segons.

   N'hi ha de dues menes:
   · «no sé qui és aquest nom» — o bé és un nen del grup escrit d'una altra
     manera (es tria i queda dit per sempre), o bé és un nen que ja no hi és
     i el que toca és treure'l del document;
   · «no sé què vol dir aquesta casella» — això tampoc no ho arregla l'app:
     s'ha d'escriure al document dins d'un apartat que ja conegui.

   ⚠ En tots dos casos el remei de debò és el DOCUMENT, no l'app. Per això
   cada targeta hi porta l'enllaç: si no, la mestra arregla aquí una cosa
   que demà tornarà a sortir.
   ============================================================ */

let _dubtes = [];
const DUBTES_AMAGATS = 'dubtes_amagats';

function _dubtesAmagats() {
  try { return JSON.parse(localStorage.getItem(DUBTES_AMAGATS) || '{}') || {}; }
  catch (e) { return {}; }
}
function _dubtesAmaga(clau) {
  const d = _dubtesAmagats();
  d[clau] = 1;
  try { localStorage.setItem(DUBTES_AMAGATS, JSON.stringify(d)); } catch (e) {}
}
function _dubteClau(d) {
  return (d.grup || '') + '|' + (d.mena || 'nom') + '|' + (d.etiqueta || '') + '|' +
         (d.text || '') + '|' + (d.tros || '');
}

/* ⚠ ELS TRES DOCUMENTS DE L'ESCOLA ANAVEN ESCRITS A L'HTML.

   Trobat a l'auditoria del 6/9/2026. Les adreces d'«Aspectes generals grup»,
   «Desdoblaments grups» i «Llistat d'alumnes per grup» eren tres codis
   escrits a mà dins de l'index.html. El dia que l'escola en canviï un —o que
   una altra escola faci servir l'app— els botons portarien a un document que
   no és, o a un «no tens permís», i no hi hauria manera d'arreglar-ho des de
   l'app.

   Ara, si el servidor sap el codi de debò (que és el que ja fa servir per
   llegir-los), el botó hi apunta. Si no en sap, es queda el d'abans: així
   l'escola d'en Pol no nota cap canvi. */
function _posaEnllacosDocs() {
  const posa = (elId, sheetId) => {
    if (!sheetId) return;
    const a = document.getElementById(elId);
    if (!a) return;
    a.setAttribute('href', 'https://docs.google.com/spreadsheets/d/' + sheetId + '/edit');
  };
  /* ⚠ EL BOTO «ASPECTES GENERALS GRUP» PORTAVA AL DOCUMENT EQUIVOCAT.

     Trobat a la segona auditoria (8/9/2026). Aqui s hi posava
     `config.grupsSheetId`, que es el full «Grups» (el roster), no el
     document d aspectes que el servidor llegeix. La tutora que seguia la
     instruccio d un «dubte» («escriu-ho a Aspectes generals») escrivia en un
     document que el servidor no mira mai, i el dubte li tornava a sortir.

     Ara els identificadors els diu el servidor (`docsIds` del bootstrap),
     que es l unic que sap quins documents obre. Si el servidor es vell i no
     els envia, es deixa l adreca que ja hi ha escrita a l HTML: val mes una
     adreca antiga que una de segur equivocada. */
  const _ids = (config.docsIds && typeof config.docsIds === 'object') ? config.docsIds : {};
  posa('docAspectes',      _ids.aspectes || '');
  posa('docLlistat',       _ids.llistes  || '');
  posa('docDesdoblaments', config.desdobSheetId || localStorage.getItem('desdob_sheet_id_local'));
}

/* L'adreça del document surt del botó que ja hi ha a Alumnes, no d'una
   còpia aquí: si algun dia el document canvia de lloc, es canvia en un sol
   lloc i tot hi apunta igual. */
function _dubtesDocUrl() {
  const a = document.getElementById('docAspectes');
  const u = a && (a.getAttribute && a.getAttribute('href'));
  return u || '';
}
function _dubtesDocEnllac(text) {
  const u = _dubtesDocUrl();
  return u ? '<a href="' + u + '" target="_blank" rel="noopener">' + text + '</a>'
           : '<strong>' + text + '</strong>';
}

/* Qui ho ha de validar. El tutor d'aquell grup —i la direcció, que pot mirar
   qualsevol grup—, però no els especialistes: no són els responsables de la
   fitxa d'aquells nens i no els toca decidir de qui parla el document. */
function _dubtesEmToca() {
  return !(typeof esEspecialista === 'function' && esEspecialista());
}

/* Els alumnes del grup TAL COM ARRIBEN DEL SERVIDOR, amb el seu codi.
   ⚠ NO serveix la llista `students`: aquella només porta id, nom i gènere
   —`_aplicaTutoriaAlumnes` es queda amb això i llença la resta—, i sense
   codi el desplegable sortia BUIT. En Pol: «obro el desplegable que surt i
   no mostra res». La prova no ho va veure perquè li vaig posar el codi a mà
   als alumnes de mentida: la prova s'assemblava al codi, no a l'app. */
/* ⚠ DOS NENS QUE ES DIUEN IGUAL SORTIEN COM DUES LÍNIES IDÈNTIQUES.

   Segona auditoria (8/9/2026). Al desplegable dels «dubtes» —on la tutora
   diu de qui és una fitxa que el lector no ha sabut col·locar— el nom es
   muntava aquí a mà. `nomAlumne()` és qui hi afegeix el número quan la classe
   té dos «Marc Puig», i no s'hi passava: la tutora havia de triar a cegues
   entre dues línies exactament iguals, amb la fitxa d'un nen en joc. */
function _dubtesAlumnesDelGrup() {
  const _distingeix = (llista) => {
    const quants = {};
    llista.forEach(a => { quants[a.nom] = (quants[a.nom] || 0) + 1; });
    const vist = {};
    return llista.map(a => {
      if (quants[a.nom] < 2) return a;
      vist[a.nom] = (vist[a.nom] || 0) + 1;
      return { uid: a.uid, nom: a.nom + ' (' + vist[a.nom] + ')' };
    });
  };
  if (typeof _tutoriaAlumnes !== 'undefined' && _tutoriaAlumnes && _tutoriaAlumnes.length) {
    return _distingeix(_tutoriaAlumnes
      .map(a => ({ uid: a.uid || a.rowId, nom: ((a.nomPila || a.nom || '') + ' ' +
                                                (a.cognom || a.cognoms || '')).trim() }))
      .filter(a => a.uid && a.nom));
  }
  /* Reserva: el codi també viatja com a `rowId` dins de `personal`. */
  return _distingeix((typeof students !== 'undefined' ? students : [])
    .map(s => ({ uid: (typeof personal !== 'undefined' && personal[s.id] &&
                       personal[s.id].rowId) || '', nom: s.nom || '' }))
    .filter(a => a.uid && a.nom));
}

/* Es demana en obrir Alumnes, no en carregar l'app: és una crida al servidor
   i no ha de costar-la tothom cada matí. */
async function dubtesMira() {
  const avis = document.getElementById('dubtesAvis');
  if (!avis) return;
  const grup = grupActual();
  if (!grup || !config.scriptUrl || !_dubtesEmToca()) { avis.style.display = 'none'; return; }
  try {
    const r = await appsScriptPost({ action: 'fitxesDubtes', grup: grup });
    if (!r || !r.ok) { avis.style.display = 'none'; return; }
    const amagats = _dubtesAmagats();
    _dubtes = (r.dubtes || []).filter(d => !amagats[_dubteClau(d)]);
  } catch (e) { avis.style.display = 'none'; return; }
  _dubtesPintaAvis();
}

function _dubtesPintaAvis() {
  const avis = document.getElementById('dubtesAvis');
  const txt = document.getElementById('dubtesAvisText');
  if (!avis || !txt) return;
  const n = _dubtes.length;
  avis.style.display = n ? 'flex' : 'none';
  txt.innerHTML = (n === 1 ? 'Hi ha <strong>una cosa</strong>' : 'Hi ha <strong>' + n + ' coses</strong>') +
    ' del document «Aspectes generals» que no he sabut col·locar.';
}

function obreDubtes() {
  _dubtesRender();
  document.getElementById('dubtesOverlay').classList.add('open');
}
function tancaDubtes() {
  document.getElementById('dubtesOverlay').classList.remove('open');
  _dubtesPintaAvis();
}

function _dubtesRender() {
  const cont = document.getElementById('dubtesLlista');
  const sub = document.getElementById('dubtesSub');
  if (!cont) return;
  if (sub) sub.textContent = grupActual() || '';
  if (!_dubtes.length) {
    cont.innerHTML = '<p class="modal-hint">Ara mateix no n\'hi ha cap: tot el que diu el ' +
                     'document sobre aquest grup és a les fitxes.</p>';
    return;
  }
  const delGrup = _dubtesAlumnesDelGrup();
  cont.innerHTML = _dubtes.map((d, i) => {
    if (d.mena === 'tros') {
      /* Un bocí d'un apartat escrit en prosa. No l'hem escrit a ningú, i
         això no ho pot arreglar l'app: el que toca és escriure aquella
         línia del document d'una manera que es pugui repartir. */
      return '<article class="dubte">' +
        '<h3 class="dubte-titol">' + escapeHtml(d.etiqueta) + '</h3>' +
        '<p class="dubte-text">' + escapeHtml(d.text) + '</p>' +
        '<p class="dubte-motiu">D\'aquí n\'he sabut treure «<strong>' +
          escapeHtml(d.tros || '') + '</strong>»' +
          (d.dequi && d.dequi.length ? ' per a ' + escapeHtml(d.dequi.join(', ')) : '') +
          ', i això no diu res: ' + escapeHtml(d.motiu || '') + '. Per això <strong>no ho ' +
          'he posat a la fitxa de ningú</strong>.</p>' +
        '<p class="dubte-motiu">Si el que hi diu és important, val més escriure-ho a ' +
          _dubtesDocEnllac('Aspectes generals') + ' <strong>una línia per nen</strong> ' +
          '—«Nom: què li passa»—, com ja es fa a «Altres observacions». Llavors hi ' +
          'arribarà sol.</p>' +
        '<div class="dubte-botons">' +
          '<button type="button" class="btn btn-secondary btn-sm" onclick="dubteAmaga(' + i + ')">Ja ho he mirat</button>' +
        '</div>' +
      '</article>';
    }
    if (d.mena === 'casella') {
      /* Aquesta no la pot arreglar l'app: el rètol del document no es
         correspon amb cap apartat de la fitxa. */
      return '<article class="dubte">' +
        '<h3 class="dubte-titol">' + escapeHtml(d.etiqueta) + '</h3>' +
        '<p class="dubte-text">' + escapeHtml(d.text) + '</p>' +
        '<p class="dubte-motiu">No sé a quin apartat de la fitxa va, i per això no l\'he ' +
        'posat a ningú. Si és important, escriu-ho a ' +
        _dubtesDocEnllac('Aspectes generals') + ' dins d\'un apartat que l\'app ja conegui ' +
        '(per exemple «Família» o «Relació entre iguals»), o digues-ho a en Pol.</p>' +
        '<div class="dubte-botons">' +
          '<button type="button" class="btn btn-secondary btn-sm" onclick="dubteAmaga(' + i + ')">Ja ho he mirat</button>' +
        '</div>' +
      '</article>';
    }
    /* Un desplegable amb TOTS els nens del grup, i els que s'hi assemblen a
       dalt de tot. Amb només els candidats no n'hi havia prou: quan al
       document hi ha un nom mal escrit —i n'hi ha— no s'assembla a ningú i
       la mestra es quedava mirant un dubte que no podia resoldre. */
    const cands = (d.candidats || []).filter(c => c.uid);
    const dins = {};
    cands.forEach(c => { dins[c.uid] = 1; });
    const resta = delGrup.filter(a => !dins[a.uid]);
    const opcio = a => '<option value="' + escapeHtml(a.uid) + '">' + escapeHtml(a.nom) + '</option>';
    const llista = (cands.length ? '<optgroup label="S\'hi assemblen">' +
                     cands.map(c => opcio({ uid: c.uid, nom: (c.nom + ' ' + (c.cognoms || '')).trim() })).join('') +
                     '</optgroup>' : '') +
                   (resta.length ? '<optgroup label="' + (cands.length ? 'La resta del grup' : 'Alumnes del grup') +
                     '">' + resta.map(opcio).join('') + '</optgroup>' : '');
    return '<article class="dubte">' +
      '<h3 class="dubte-titol">' + escapeHtml(d.etiqueta) + '</h3>' +
      /* Sense dir d'on surt: el títol de la finestra ja diu de quin document
         parlem, i repetir-ho a cada targeta només allargava la frase. */
      '<p class="dubte-motiu">Surt a: ' + escapeHtml((d.on || []).join(', ')) +
        '. No sé de quin alumne parla' +
        (d.motiu ? ' (' + escapeHtml(d.motiu) + ')' : '') +
        ', i per això ara no és a la fitxa de ningú.</p>' +
      /* El cas que en Pol va trobar de seguida: un nom que no és cap nen
         d'aquesta classe. Si el servidor ha vist a quin grup és ara, es diu:
         és la diferència entre una targeta sense sortida i una que ja et
         dóna la resposta. */
      (d.araEs
        ? '<p class="dubte-motiu"><strong>' + escapeHtml(d.araEs.nom) + ' ara és a ' +
          escapeHtml(d.araEs.grup) + '.</strong> No triïs ningú: passa\'l al seu grup a ' +
          _dubtesDocEnllac('Aspectes generals') + ' i deixarà de sortir d\'aquí.</p>'
        : '<p class="dubte-motiu"><strong>Si aquest nen ja no és a ' +
          escapeHtml(grupActual() || 'la classe') + '</strong>, no triïs ningú: ' +
          'treu-lo de ' + _dubtesDocEnllac('Aspectes generals') + ' i deixarà de sortir. ' +
          'Si hi és però al document està escrit d\'una altra manera, tria\'l aquí.</p>') +
      (llista
        ? '<div class="dubte-botons">' +
            '<select class="modal-input dubte-select" id="dubteSel_' + i + '">' + llista + '</select>' +
            '<button type="button" class="btn btn-primary btn-sm" onclick="dubteEsAquest(' + i + ')">És aquest</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" onclick="dubteAmaga(' + i + ')">Ja ho he mirat</button>' +
          '</div>'
        : '<div class="dubte-botons">' +
            '<button type="button" class="btn btn-secondary btn-sm" onclick="dubteAmaga(' + i + ')">Ja ho he mirat</button>' +
          '</div>') +
    '</article>';
  }).join('');
}

function dubteAmaga(i) {
  const d = _dubtes[i];
  if (!d) return;
  _dubtesAmaga(_dubteClau(d));
  _dubtes.splice(i, 1);
  _dubtesRender();
  _dubtesPintaAvis();
}

async function dubteEsAquest(i) {
  const d = _dubtes[i];
  if (!d) return;
  const sel = document.getElementById('dubteSel_' + i);
  const uid = sel && sel.value;
  if (!uid) return;
  try {
    const r = await esperaVisual(appsScriptPost({
      action: 'fitxesPosaAlies', grup: d.grup, etiqueta: d.etiqueta, uid: uid,
    }), 'Posant-ho a la seva fitxa…');
    if (!r || !r.ok) throw new Error((r && r.error) || 'no s\'ha pogut desar');
    _dubtes.splice(i, 1);
    _dubtesRender();
    _dubtesPintaAvis();
    /* El servidor ja ha aplicat aquell grup: només falta tornar a demanar els
       alumnes perquè la fitxa que obri tot seguit ja ho digui. Si no, ho
       hauria desat bé i a la pantalla no s'hi veuria res: sembla que falli. */
    try {
      const a = await appsScriptGet({ action: 'getGrupAlumnes', grup: d.grup });
      if (a && a.ok && a.alumnes && typeof _aplicaTutoriaAlumnes === 'function') {
        _aplicaTutoriaAlumnes(a.alumnes, false, true);
        if (typeof renderAlumnesList === 'function') renderAlumnesList();
      }
    } catch (e) {}
    showToast('Fet: ara és a la fitxa de ' + (r.alumne || 'l\'alumne'), 'success');
  } catch (e) {
    showToast('No s\'ha pogut desar: ' + (errorHuma(e) || ''), 'error');
  }
}
