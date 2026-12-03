/* ============================================================
   POSSIBLES ACTUALITZACIONS — el catàleg de millores
   ------------------------------------------------------------
   En Pol, 5/9/2026: «hi ha gent que no té masses idees; així també obrim
   un ventall d'idees i possibilitats de l'app».

   Com funciona el circuit:
     1. Una mestra demana una cosa a la seva conversa i se li fa.
     2. Si en Pol creu que pot servir a més gent, en demana l'explicació.
     3. Aquella explicació entra AQUÍ, i llavors la veu tothom.
     4. Qui la vulgui clica «Jo la vull!» i li arriba un correu a en Pol
        amb el nom de la mestra i quina demana.
     5. En Pol va a la conversa d'aquella mestra i la hi fa.

   ⚠ MANA EN POL: aquí no hi entra res que ell no hagi aprovat. Que una
   millora existeixi no vol dir que hagi de sortir en aquesta llista.

   ------------------------------------------------------------
   COM S'HI AFEGEIX UNA (això és per a qui toqui el codi):

     {
       id: 'app-verda',              // ⚠ NO es canvia MAI: és el que
                                     //    identifica la petició al correu,
                                     //    i el que recorda si ja s'ha
                                     //    demanat. Canviar-lo faria que
                                     //    semblés una millora nova.
       titol: 'L\'app en verd',      // curt, com un titular
       ras: 'Canvia el granat…',     // ⚠ UNA frase, ben ras i curt: és
                                     //    l'única cosa que llegirà molta
                                     //    gent. Res de noms de fitxers.
       mes: [                        // el que surt a «Vull saber-ne més»
         'Què fa…',
         'Com es fa servir…',
       ],
       data: '2026-09-05',           // quan va entrar a la llista
       rols: ['tutor', 'direccio'],  // opcional: a qui s'ofereix.
                                     //   Si no hi és, la veu tothom.
     }

   Escriu `ras` i `mes` com a un mestre amb poc temps: què aconsegueix i on
   ho clica. Res de noms de fitxers ni de funcions.

   ⚠ NO s'hi posa MAI qui la va demanar. En Pol, 5/9/2026: «a l'explicació
   surt el nom del mestre que ha demanat primer aquella actualització. No ho
   vull. Només l'actualització». Una llista d'idees no ha de ser una llista
   de qui demana coses.

   ⚠ COM ESTÀ FETA cada millora NO va aquí: va a `MILLORES.md`. Aquest
   fitxer se'l baixa el navegador de cada mestra i no hi ha de portar coses
   que ella no veurà mai. La recepta tècnica és per a qui l'hagi de fer:
   quan algú digui «fes-me la del color verd», qui ho faci obre el
   `MILLORES.md`, hi troba com estava feta i no se l'ha d'inventar una altra
   vegada —que és com dues mestres acaben amb la mateixa cosa feta diferent.
   ============================================================ */

const MILLORES = [
  {
    id: 'la-meva-llibreta',
    titol: 'La meva llibreta',
    ras: 'Un lloc dins l\'app per apuntar-te el que no vols oblidar: el que es diu a les reunions, els acords, el que has de tenir en compte.',
    mes: [
      'S\'obre i s\'escriu, com una llibreta de paper: un quadre sempre a punt, amb el dia posat sol. El que escrius es queda tal com ho escrius, línia per línia.',
      'Tens un cercador: escrius «bus» i et surten totes les anotacions que en parlen, siguin de quan siguin. Això és el que la llibreta de paper no fa.',
      'De qualsevol línia en pots fer una tasca o un event del calendari amb un botó: s\'obre la finestra de sempre amb el text ja posat i només hi has de dir el dia.',
      'Hi pots posar etiquetes teves (reunió, sortides, famílies) per filtrar, però no cal: si no en poses, igual de bé.',
      'Es desa al teu full, com tota la resta: ho escrius al mòbil a la reunió i ho tens a l\'ordinador a la tarda.',
    ],
    data: '2026-11-13',
    /* Com se sap si ja la té: l'interruptor del seu `js/personal.js`. El codi
       arriba a totes les apps amb el sync, però neix apagat. */
    interruptor: 'EINES_LLIBRETA',
  },
  {
    id: 'incidencies-familia',
    titol: 'Avisar la família d\'una incidència',
    ras: 'Escrius en dues línies què ha passat i el correu per a la família surt redactat, a punt de revisar i enviar.',
    mes: [
      'A cada targeta d\'alumne hi ha un botó nou, un cercle vermell amb una exclamació. El cliques i s\'obre una finestra per escriure què ha passat.',
      'Abans d\'obrir res veus com quedarà el correu sencer i a qui s\'enviarà: hi posa totes les adreces que hi hagi a la fitxa de l\'alumne.',
      'El text diu «el vostre fill» o «la vostra filla» segons el gènere de la fitxa. Si el missatge de sèrie no t\'agrada, el pots canviar des de la mateixa finestra i es queda canviat.',
      'No s\'envia sol: s\'obre el Gmail amb el correu escrit i l\'envies tu. A la fitxa de l\'alumne hi queda el compte de les que li has comunicat, amb la data i el que hi vas escriure.',
    ],
    data: '2026-09-05',
    rols: ['tutor', 'direccio'],
    /* Com se sap si ja la té: l'interruptor del seu `js/personal.js`. Des de
       la v274 el codi és al base i arriba a totes les apps, però neix
       apagat: sense això, «Possibles actualitzacions» l'hi oferiria tenint
       ja el botó a cada targeta d'alumne. */
    interruptor: 'EINES_INCIDENCIES',
  },
  {
    id: 'rubriques-avaluacio',
    titol: 'Rúbriques d\'avaluació d\'activitats',
    ras: 'Avalues una activitat amb els teus criteris i la nota va sola al registre de notes.',
    mes: [
      'Tu escrius els criteris que vulguis, amb el pes que vulguis, i els nivells (en venen quatre posats: Excel·lent, Notable, Suficient, Insuficient; pots canviar-los o tenir-ne més o menys).',
      'Avalues en una graella: un clic per posar el nivell (o els números del teclat), i un botó per posar el mateix nivell a tota una columna i corregir només les excepcions. La nota de cada alumne es va veient mentre cliques. Al mòbil, un alumne per pantalla.',
      'Quan acabes, l\'app crea la columna d\'aquella activitat al registre de notes i hi escriu la nota de cada alumne. Els que no has avaluat no reben cap zero.',
      'La mateixa rúbrica es pot copiar a altres grups d\'un sol cop, i si després canvies un nivell o un pes et diu a quants alumnes els canviarà la nota abans de tocar res.',
    ],
    data: '2026-09-29',
    /* Com se sap si ja la té: l'interruptor del seu `js/personal.js`. Sense
       això, «Possibles actualitzacions» l'hi oferiria amb l'app ja oberta
       al menú. */
    interruptor: 'EINES_RUBAVAL',
  },
  {
    id: 'aules-lliures',
    titol: 'Aules lliures',
    ras: 'Et diu quines aules auxiliars estan buides ara mateix, i fins a quina hora.',
    mes: [
      'A Eines \u2192 Aules lliures tries \u00abAra mateix\u00bb o un altre dia i hora, cliques Cercar i et surten les aules buides.',
      'De cada aula et diu fins a quina hora estar\u00e0 lliure, perqu\u00e8 sapigues si et d\u00f3na temps.',
      'Si no n\'hi ha cap de lliure, et diu quina s\'allibera abans i a quina hora.',
      'Mira l\'horari de les aules auxiliars que porta l\'escola. No \u00e9s una reserva: no apunta enlloc que hi vagis tu.',
    ],
    data: '2026-10-17',
    /* Com se sap si ja la t\u00e9: l'interruptor del seu `js/personal.js`. */
    interruptor: 'EINES_AULES',
  },
  {
    id: 'temporitzador',
    titol: 'Temporitzador',
    ras: 'Un compte enrere gran per projectar a la pissarra digital.',
    mes: [
      'A Eines \u2192 Temporitzador. Cliques els minuts que vols (1, 2, 5, 10\u2026) i ja compta.',
      'Pots tenir-ne uns quants alhora i posar-los nom, i al costat hi ha un rellotge de broques amb l\u2019hora escrita en catal\u00e0 (\u00abdos quarts de tres\u00bb), que pots amagar.',
      'Hi ha un bot\u00f3 per omplir la pantalla, i quan s\u2019acaba fa un so i el n\u00famero es posa vermell.',
      'Mentre compta, la pantalla no s\u2019apaga, i funciona sense connexi\u00f3.',
    ],
    data: '2026-10-29',
    /* Com se sap si ja la t\u00e9: l'interruptor del seu `js/personal.js`. */
    interruptor: 'EINES_TEMPORITZADOR',
  },
  {
    id: 'analisi-curs',
    titol: 'Anàlisi del curs',
    ras: 'Com va la classe, en gràfics: qui aprova, qui no, què costa més i qui cal mirar.',
    mes: [
      'A Eines \u2192 Anàlisi del curs. Tries la tutoria, una assignatura o totes, i el trimestre (o tot el curs).',
      'Quants aproven i suspenen, quants NA, AS, AN i AE, les activitats que han anat pitjor, els NE, qui puja i qui baixa i els objectius que costen més.',
      'Una llista d\u2019alumnes a mirar i la feina que et queda: notes per posar, objectius per marcar i comentaris per fer.',
      'Surt tot de les notes i els assoliments que ja tens posats: no has d\u2019escriure res.',
    ],
    data: '2026-11-24',
    /* Com se sap si ja la té: l'interruptor del seu `js/personal.js`. */
    interruptor: 'EINES_ANALISI',
  },
  {
    id: 'preparar-entrevistes',
    titol: 'Preparar l\u2019entrevista',
    ras: 'Prepara cada entrevista amb la família, apunta el que es parla i en surt el text per entrar-la a ClickEdu.',
    mes: [
      'Abans: escrius què li vols dir, amb les notes, els assoliments, les observacions i els acords de l\u2019última entrevista a la vista (un clic i passen al guió).',
      'Durant: marques el que ja has dit i apuntes el que explica la família i el que acordeu.',
      'Després: el text per a ClickEdu ja muntat; el copies, l\u2019enganxes i la marques com a entrada.',
      'A Eines \u2192 Entrevistes, tota la classe: les que tens per entrar a ClickEdu, les programades i qui no en té cap.',
    ],
    data: '2026-12-03',
    rols: ['tutor'],
    /* Com se sap si ja la té: l'interruptor del seu `js/personal.js`. */
    interruptor: 'EINES_ENTREVISTES',
  },
];

/* A qui s'ofereix cada millora. Sense `rols`, a tothom.
   ⚠ Això no és cap secret ni cap permís: és per no ensenyar a una mestra
   una cosa que a la seva app no tindria sentit. Una especialista no té
   tutoria ni és qui escriu a les famílies, i oferir-li «avisar la família»
   només seria fer-li demanar una cosa que després no li serviria. */
function _milloraEsMeva(m) {
  if (!m.rols || !m.rols.length) return true;
  const meu = (typeof APP_ROL !== 'undefined' && APP_ROL) ? APP_ROL : 'tutor';
  return m.rols.indexOf(meu) !== -1;
}
function _milloresMeves() { return MILLORES.filter(_milloraEsMeva); }

/* ⚠ LI OFERIA UNA COSA QUE JA TENIA.

   Trobat el 29/9/2026, just després d'encendre les rúbriques a una mestra:
   la seva app ja les tenia al menú i «Possibles actualitzacions» les hi
   seguia oferint amb el botó «Jo la vull!». O sigui que demanava una cosa
   que ja feia servir, i en Pol rebia el correu. A ell li passava igual, que
   és qui les té totes enceses.

   Les millores que s'encenen amb un interruptor (`window.EINES_…` al seu
   `js/personal.js`) el diuen aquí. Si està encès, la millora se segueix
   veient —perquè es pugui llegir què fa— però amb un «Ja la tens» en lloc
   del botó, i no compta com a novetat. Les que no en tenen es comporten
   exactament com abans. */
function _milloraJaLaTe(m) {
  if (!m.interruptor) return false;
  try { return window[m.interruptor] === true; } catch (e) { return false; }
}

/* ON ES GUARDA EL QUE JA HA DEMANAT O JA HA VIST.

   AL SEU PERFIL, que viatja pel servidor —no al navegador.

   En Pol, 6/9/2026: «ahir vaig demanar una actualització des del PC, avui
   l'he obert amb el mòbil i em sortia l'alerta de nova actualització, i em
   permetia tornar a demanar-la, com si no ho hagués fet».

   Estava al `localStorage`, que és d'aquell navegador i d'aquell aparell. A
   l'escola tothom fa servir l'ordinador de classe i el mòbil, i llavors
   l'avís no vol dir res: surt encara que ja ho hagis mirat, i et deixa
   demanar dues vegades el mateix. Un avís que no marxa mai deixa de ser un
   avís.

   El perfil ja va i ve del full de cada mestra a cada arrencada, o sigui que
   no cal cap peça nova: només posar-ho on toca.                              */
const MILLORES_CLAU = 'millores_demanades';
const MILLORES_VISTES = 'millores_vistes';

function _milloresCalaix() {
  if (typeof _perfil === 'undefined' || !_perfil) return null;
  if (!_perfil.millores) _perfil.millores = {};
  return _perfil.millores;
}

function _milloresLlegeix(clau) {
  const c = _milloresCalaix();
  if (c && c[clau]) return c[clau];
  /* Sense perfil encara (o el primer cop després d'actualitzar), el que hi
     hagués al navegador. Així ningú no torna a veure com a nou el que ja
     havia mirat abans d'aquesta versió. */
  try { return JSON.parse(localStorage.getItem(clau) || '{}') || {}; }
  catch (e) { return {}; }
}

function _milloresDesa(clau, d) {
  const c = _milloresCalaix();
  if (c) c[clau] = d;
  /* Al navegador també: així es veu bé de seguida i encara que no hi hagi
     connexió en aquell moment. */
  try { localStorage.setItem(clau, JSON.stringify(d)); } catch (e) {}
  if (c) {
    /* En segon pla: això no ha de fer esperar ningú, i si falla es tornarà a
       enviar el proper cop que es desi el perfil.
       ⚠ Per `_perfilDesaSol` (js/perfil.js), i no a pèl: va ser això el que va
       deixar buit el perfil de la Mireia (22/11/2026). Marcar l'avís de
       l'inici en un aparell nou, abans que arribés el perfil, enviava el
       perfil BUIT de la memòria i trepitjava el bo del full. */
    if (typeof _perfilDesaSol === 'function') {
      _perfilDesaSol('millores');
    } else {
      try { localStorage.setItem('vedruna_perfil', JSON.stringify(_perfil)); } catch (e) {}
    }
  }
}
function _milloresDemanades() { return _milloresLlegeix(MILLORES_CLAU); }
function _milloresVistes()    { return _milloresLlegeix(MILLORES_VISTES); }

function _milloresMarca(id) {
  const d = _milloresDemanades();
  d[id] = new Date().toISOString().slice(0, 10);
  _milloresDesa(MILLORES_CLAU, d);
}

/* Obrir la llista ja és haver-les llegides: a partir d'aquí deixen de ser
   noves. Es marquen les que hi ha ARA, no totes per sempre, perquè la que
   s'hi afegeixi demà torni a avisar. */
function _milloresMarcaVistes() {
  const v = _milloresVistes();
  const avui = new Date().toISOString().slice(0, 10);
  _milloresMeves().forEach(m => { if (!v[m.id]) v[m.id] = avui; });
  _milloresDesa(MILLORES_VISTES, v);
}

/* Quantes són NOVES per a ella: ni vistes, ni demanades, ni ja enceses. */
function milloresNoves() {
  const d = _milloresDemanades(), v = _milloresVistes();
  return _milloresMeves().filter(m => !d[m.id] && !v[m.id] && !_milloraJaLaTe(m)).length;
}

/* Al botó de l'inici, l'estrella es converteix en el número quan n'hi ha de
   noves, i torna a ser estrella quan ja no en queda cap. */
function _milloresPintaBotoInici() {
  const n = milloresNoves();
  const estrella = document.getElementById('homeMilloresEstrella');
  const compte = document.getElementById('homeMilloresCompte');
  if (estrella) estrella.style.display = n ? 'none' : '';
  if (compte) {
    compte.style.display = n ? 'flex' : 'none';
    compte.textContent = String(n);
    compte.setAttribute('aria-label', n === 1 ? '1 actualització nova' : n + ' actualitzacions noves');
  }
}

/* ---------- La finestra ---------- */

function obreMillores() {
  _milloresRender();
  document.getElementById('milloresOverlay').classList.add('open');
  /* Marcar-les DESPRÉS de pintar-les: així encara es poden ensenyar com a
     noves aquesta vegada, i la propera ja no ho seran. */
  _milloresMarcaVistes();
}
function tancaMillores() {
  document.getElementById('milloresOverlay').classList.remove('open');
  _milloresPintaBotoInici();
}

function _milloresRender() {
  const cont = document.getElementById('milloresLlista');
  if (!cont) return;
  const meves = _milloresMeves();
  if (!meves.length) {
    /* L'estat buit ha de dir què hi haurà i com hi arriba, no un «no hi ha
       res»: si no, sembla una pantalla espatllada. */
    cont.innerHTML =
      '<div class="millores-buit">' +
        '<p><strong>Encara no n\'hi ha cap.</strong></p>' +
        '<p>Aquí hi aniran sortint coses que altres mestres ja fan servir. ' +
        'Quan algú demana una millora que pot servir a més gent, s\'explica ' +
        'aquí i llavors la pot demanar qui vulgui.</p>' +
        '<p class="modal-hint">Si tens una idea, digues-la-hi a en Pol directament: ' +
        'd\'aquí surten les que després veurà tothom.</p>' +
      '</div>';
    return;
  }
  const demanades = _milloresDemanades();
  const vistes = _milloresVistes();
  cont.innerHTML = meves.map(m => {
    const teLa = _milloraJaLaTe(m);
    const ja = !teLa && demanades[m.id];
    const nova = !teLa && !ja && !vistes[m.id];
    return '' +
      '<article class="millora' + (teLa ? ' demanada' : '') + (ja ? ' demanada' : '') + (nova ? ' nova' : '') + '">' +
        '<h3 class="millora-titol">' + escapeHtml(m.titol) +
          (nova ? '<span class="millora-nova">Nova</span>' : '') + '</h3>' +
        '<p class="millora-ras">' + escapeHtml(m.ras) + '</p>' +
        '<div class="millora-mes" id="milloraMes_' + m.id + '" hidden>' +
          (m.mes || []).map(p => '<p>' + escapeHtml(p) + '</p>').join('') +
        '</div>' +
        '<div class="millora-botons">' +
          ((m.mes && m.mes.length) ?
            '<button type="button" class="btn btn-secondary btn-sm" ' +
              'id="milloraMesBtn_' + m.id + '" aria-expanded="false" ' +
              'aria-controls="milloraMes_' + m.id + '" ' +
              'onclick="milloraMes(\'' + m.id + '\')">Vull saber-ne més</button>' : '') +
          (teLa
            ? '<span class="millora-feta">Ja la tens ✓</span>'
            : ja
              ? '<span class="millora-feta">Demanada el ' + escapeHtml(_milloresData(ja)) + ' ✓</span>'
              : '<button type="button" class="btn btn-primary btn-sm" ' +
                'onclick="milloraVull(\'' + m.id + '\')">Jo la vull!</button>') +
        '</div>' +
      '</article>';
  }).join('');
}

function _milloresData(iso) {
  const p = String(iso || '').split('-');
  if (p.length !== 3) return String(iso || '');
  return p[2] + '/' + p[1] + '/' + p[0];
}

function milloraMes(id) {
  const cos = document.getElementById('milloraMes_' + id);
  const btn = document.getElementById('milloraMesBtn_' + id);
  if (!cos) return;
  const obert = !cos.hidden;
  cos.hidden = obert;
  if (btn) {
    btn.setAttribute('aria-expanded', String(!obert));
    btn.textContent = obert ? 'Vull saber-ne més' : 'Amagar-ho';
  }
}

/* ---------- Demanar-la ---------- */

let _milloraDemanant = null;

function milloraVull(id) {
  const m = _milloresMeves().filter(x => x.id === id)[0];
  if (!m) return;
  _milloraDemanant = m;
  document.getElementById('milloraConfirmaQue').textContent = m.titol;
  document.getElementById('milloraNota').value = '';
  document.getElementById('milloraConfirmaOverlay').classList.add('open');
  setTimeout(() => { const n = document.getElementById('milloraNota'); if (n) n.focus(); }, 60);
}
function tancaMilloraConfirma() {
  document.getElementById('milloraConfirmaOverlay').classList.remove('open');
}

async function milloraEnvia() {
  if (typeof _unSolCop === 'function') return _unSolCop('milloraEnvia', _milloraEnviaFer);
  return _milloraEnviaFer();
}
async function _milloraEnviaFer() {
  const m = _milloraDemanant;
  if (!m) return;
  if (!config.scriptUrl) {
    showToast('Cal estar connectat per demanar-la', 'error');
    return;
  }
  const nota = (document.getElementById('milloraNota').value || '').trim();
  /* Nom I COGNOM. En Pol, 5/9/2026: «hi ha mestres que tenen el mateix
     nom». Els dos camps ja són al perfil per separat; el que faltava era
     enviar-los tots dos. */
  const p = (typeof _perfil !== 'undefined' && _perfil) ? _perfil : {};
  const qui = [(p.nom || '').trim(), (p.cognom || '').trim()]
    .filter(function (x) { return x; }).join(' ');
  try {
    const r = await appsScriptPost({
      action: 'demanaMillora',
      millora: m.id, titol: m.titol, qui: qui, nota: nota,
    });
    if (!r || !r.ok) throw new Error((r && r.error) || 'no s\'ha pogut enviar');
    _milloresMarca(m.id);
    tancaMilloraConfirma();
    _milloresRender();
    _milloresPintaBotoInici();
    showToast('Demanada ✓ En Pol ja ho sap', 'success');
  } catch (e) {
    /* Si no ha sortit, NO es marca com a demanada: si no, es pensaria que
       en Pol ho sap i no ho sabria ningú. */
    showToast('No s\'ha pogut enviar: ' + ((typeof errorHuma === 'function' ? errorHuma(e) : (e && e.message) || '') || 'prova-ho més tard'), 'error');
  }
}

/* ============================================================
   L'AVÍS FORT DE L'INICI
   ------------------------------------------------------------
   La targeta vermella que hi ha just sobre «Possibles
   actualitzacions». És per dir una cosa que s'ha de llegir un cop
   i prou: es marca com a llegida i no torna a sortir mai més.

   Per què viu en aquest fitxer: on es desa el que ja s'ha llegit
   ja és aquí (`_milloresLlegeix` / `_milloresDesa`), i el que
   importa d'aquestes dues funcions és que **ho desen al perfil**,
   no al navegador. En Pol, 6/9/2026: una cosa marcada des del PC
   tornava a sortir al mòbil com si no s'hagués fet. Un avís que no
   marxa mai deixa de ser un avís.

   ⚠ NEIX AMAGAT. Només el veu qui el tingui encès al seu
   `js/personal.js` amb `window.AVIS_INICI = '<id>'`. Per això una app
   nova no l'hereta: no té sentit donar notícies velles a qui arriba
   ara. El text de l'avís viu a l'index.html.
   ============================================================ */
const AVIS_INICI_CLAU = 'avis_inici';

/* Quin avís toca ara, o res. El posa el `js/personal.js` de cada app:
   `window.AVIS_INICI = 'adeu-assistent'`. És un id i no un `true` perquè el
   dia que hi hagi un altre avís, qui ja hagués marcat aquest el torni a
   veure: el que es desa va per id. */
function _avisIniciId() {
  try {
    const v = window.AVIS_INICI;
    return (typeof v === 'string' && v) ? v : null;
  } catch (e) { return null; }
}
function _avisIniciJaLlegit(id) {
  return !!_milloresLlegeix(AVIS_INICI_CLAU)[id];
}

/* El botó «Marcar com a llegit». */
function avisIniciMarcaLlegit() {
  const id = _avisIniciId();
  if (!id) return;
  const d = _milloresLlegeix(AVIS_INICI_CLAU);
  d[id] = new Date().toISOString().slice(0, 10);
  _milloresDesa(AVIS_INICI_CLAU, d);
  _avisIniciPinta();
}

function _avisIniciPinta() {
  const c = document.getElementById('avisInici');
  if (!c) return;
  const id = _avisIniciId();
  c.style.display = (id && !_avisIniciJaLlegit(id)) ? 'flex' : 'none';
}
