/* ============================================================
   PREPARAR, FER I RESUMIR L'ENTREVISTA — preparaentrevistes.js
   (3/12/2026)
   ------------------------------------------------------------
   En Pol: «que jo em pugui preparar les entrevistes i em serveixi
   a l'hora de fer l'entrevista […] que pugui apuntar les coses que
   anem dient […] i que després me'n faci un resum […] a l'escola
   ens obliga a ClickEdu a pujar una explicació d'aquella
   entrevista. Nosaltres en diem entrar l'entrevista.»

   Tres passos dins d'una mateixa finestra:
     1. PREPARAR-LA: el dia, el motiu i el guió («què li vull
        dir»), amb el que en sap l'app al costat (notes,
        assoliments, observacions, incidències i l'entrevista
        anterior). Un «+» ho passa al guió.
     2. DURANT: qui hi ha, el guió per anar-lo marcant, el que es
        parla i els acords.
     3. RESUM PER A CLICKEDU: un text muntat amb tot l'anterior
        (sense IA: el munta l'app), per copiar i enganxar. I la
        casella «Ja l'he entrat a ClickEdu».

   ⚠ EINA OPCIONAL, I NEIX APAGADA. Només la té qui tingui

       window.EINES_ENTREVISTES = true;

   al seu `js/personal.js`. A qui no la té, el botó de la targeta i
   la fitxa obren el quadre d'entrevista de sempre (js/entrevistes.js).
   L'entrada del catàleg (`js/millores.js`) porta
   `interruptor: 'EINES_ENTREVISTES'`.

   ------------------------------------------------------------
   ON VA CADA COSA (el detall és al Code.gs, a `saveEntrevista`)

   · La llista d'entrevistes del grup (dia, hora, motiu, si ja és a
     ClickEdu) és la de sempre: `entrevistes_<grup>` del full de la
     mestra.
   · El TEXT de cada entrevista (guió, el que es parla, acords i
     resum) va a la SEVA cel·la, perquè la llista no s'ompli i deixi
     de desar-se. Es demana a part (`loadEntrevistaCont`).
   · Res d'això surt mai cap a direcció: al compartit només hi va
     quantes entrevistes i quan, com sempre.

   ⚠ ES DESA SOL, I NO ES PERD SI FALLA LA XARXA.
   Dos segons després de l'última tecla s'envia al full. Mentre no
   hi arriba, el que hi ha escrit es guarda també en aquest aparell
   (`entr_esb_<grup>#<fila>`): si la wifi cau a mitja entrevista o
   es tanca la finestra, en tornar-la a obrir es recupera i es torna
   a enviar. Quan el full diu que ho té, l'esborrany s'esborra.
   ============================================================ */
(function () {
  'use strict';

  /* ---- L'interruptor. Es llegeix EN DIRECTE: `js/personal.js` es
     carrega l'últim de tots. Les entrevistes les fa qui tutoritza la
     família: a una especialista no li surt. ---- */
  function hiEs() {
    try {
      if (window.EINES_ENTREVISTES !== true) return false;
      if (typeof esEspecialista === 'function' && esEspecialista()) return false;
      return true;
    } catch (e) { return false; }
  }

  /* Un servidor d'abans de la v404 llença el text sense dir res. Si se sap
     que és vell, no s'obre l'eina (s'obre el quadre de sempre). Si encara
     no se sap, s'obre: la desada ho comprova igualment (`r.contingut`). */
  var VERSIO_SERVIDOR = 404;
  function servidorBo() {
    try {
      var v = (typeof _numVersio === 'function' && typeof _backendVersio !== 'undefined') ? _numVersio(_backendVersio) : null;
      return v === null || v >= VERSIO_SERVIDOR;
    } catch (e) { return true; }
  }

  function byId(id) { return document.getElementById(id); }
  function esc(s) { return (typeof escapeHtml === 'function') ? escapeHtml(s) : String(s == null ? '' : s); }
  function js(s) { return (typeof _idJs === 'function') ? _idJs(s) : String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"); }
  function avisa(t, tipus) { if (typeof showToast === 'function') showToast(t, tipus || 'info'); }
  function errorText(e) { return (typeof errorHuma === 'function') ? errorHuma(e) : ((e && e.message) || ''); }
  function grup() { try { return (typeof _entrGrup === 'function') ? _entrGrup() : null; } catch (e) { return null; } }
  function rowIdDe(sid) {
    try { var r = (personal[sid] || {}).rowId; return (r === undefined || r === null || r === '') ? null : r; } catch (e) { return null; }
  }
  function alumne(sid) {
    try { return (typeof students !== 'undefined' && students) ? students.find(function (x) { return String(x.id) === String(sid); }) : null; }
    catch (e) { return null; }
  }
  function nomDe(s) { try { return (typeof nomAlumne === 'function') ? nomAlumne(s) : s.nom; } catch (e) { return (s && s.nom) || ''; } }
  function dosX(n) { return (n < 10 ? '0' : '') + n; }
  function avui() { var d = new Date(); return d.getFullYear() + '-' + dosX(d.getMonth() + 1) + '-' + dosX(d.getDate()); }
  function dataText(d, h) {
    if (typeof _entrDataText === 'function') return _entrDataText(d, h);
    return String(d || '') + (h ? ' a les ' + h : '');
  }
  function dataLlarga(d) {
    var p = String(d || '').split('-');
    return p.length === 3 ? dataText(d) + ' de ' + p[0] : String(d || '');
  }
  /* «a, b i c» */
  function llistaText(l) {
    if (l.length < 2) return l.join('');
    return l.slice(0, -1).join(', ') + ' i ' + l[l.length - 1];
  }
  function ambPunt(t) { t = String(t || '').trim(); return /[.!?…:]$/.test(t) ? t : t + '.'; }
  function qual(n) { return n >= 9 ? 'AE' : n >= 7 ? 'AN' : n >= 5 ? 'AS' : 'NA'; }
  function nota(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }
  function kn(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

  /* Els motius més freqüents, d'un toc. En Pol: «o és perquè hi ha alguna
     cosa greu o urgent que hem de comentar d'aquell nen, o que simplement
     és explicar les notes que ha tret». */
  var MOTIUS = ['Explicar les notes', 'Un tema urgent', 'Seguiment', 'Ho demana la família'];
  /* Qui hi és, de part de la família. El mestre no hi surt: hi és sempre. */
  var ASSISTENTS = ['La mare', 'El pare', 'L\'alumne/a', 'El tutor/a legal'];

  /* ============================================================
     L'ESTAT DE L'ENTREVISTA OBERTA
     Un objecte nou a cada obertura. Les desades que encara van pel
     camí escriuen al SEU objecte, no al de l'entrevista que s'hagi
     obert després.
     ============================================================ */
  var E = null;

  function contBuit() {
    return { punts: [], assistents: [], altres: '', parlat: '', acords: [], resum: '', resumEditat: false };
  }
  function netCont(c) {
    c = (c && typeof c === 'object') ? c : {};
    var b = contBuit();
    b.punts = Array.isArray(c.punts) ? c.punts.map(function (p) {
      return { t: String((p && p.t) || ''), fet: !!(p && p.fet) };
    }) : [];
    b.assistents = Array.isArray(c.assistents) ? c.assistents.map(String) : [];
    b.altres = String(c.altres || '');
    b.parlat = String(c.parlat || '');
    b.acords = Array.isArray(c.acords) ? c.acords.map(String) : [];
    b.resum = String(c.resum || '');
    b.resumEditat = c.resumEditat === true;
    return b;
  }

  /* ---- L'esborrany d'aquest aparell (veure a dalt) ----
     Un per alumne: és el cas real (una entrevista a mig desar), i així
     se'l troba encara que l'entrevista no hagi arribat mai al full. */
  function clauEsb(g, rid) { return 'entr_esb_' + g + '#' + rid; }
  function llegeixEsb(g, rid) {
    try {
      var v = JSON.parse(localStorage.getItem(clauEsb(g, rid)) || 'null');
      return (v && typeof v === 'object' && v.id) ? v : null;
    } catch (e) { return null; }
  }
  function desaEsb(S) {
    try {
      localStorage.setItem(clauEsb(S.grup, S.rid), JSON.stringify({
        id: S.id, nova: S.nova, ts: Date.now(), ent: S.ent, c: S.c, migraNota: S.migraNota
      }));
    } catch (e) { /* sense espai: queda la desada al full */ }
  }
  function treuEsb(g, rid, id) {
    try {
      var v = llegeixEsb(g, rid);
      if (v && String(v.id) === String(id)) localStorage.removeItem(clauEsb(g, rid));
    } catch (e) {}
  }

  /* ============================================================
     DESAR
     ============================================================ */
  function peticio(S) {
    /* El resum es refà a cada desada mentre no l'hagi retocat ella: així el
       que queda al full va sempre d'acord amb el que s'ha apuntat, encara
       que no hagi passat pel pas 3. */
    if (!S.c.resumEditat) S.c.resum = fesResum(S);
    var ent = {
      id: S.id, data: S.ent.data, hora: S.ent.hora || '',
      motiu: S.ent.motiu || '', clickedu: S.ent.clickedu || '',
      contingut: S.c
    };
    /* La nota del quadre de sempre ha passat a «el que es parla»: es buida
       a la mateixa desada que hi escriu el text, o sigui que no es pot perdre. */
    if (S.migraNota) ent.nota = '';
    return ent;
  }

  /* Un sol enviament. Torna true si el full ho té. */
  function desaUnCop(S) {
    var p = (async function () {
      if (!S.ent.data) { S.error = 'Posa-hi el dia de l\'entrevista: sense dia no es pot desar.'; pintaEstat(S); return false; }
      var versio = S.versio;
      var ent = peticio(S);
      S.error = null;
      pintaEstat(S);
      var ok = false, err = '';
      try {
        var r = await appsScriptPost({ action: 'saveEntrevista', grup: S.grup, rowId: S.rid, entrevista: ent });
        if (r && r.ok && r.contingut === true) {
          ok = true;
          posaLocal(S, r.id || S.id);
        } else if (r && r.ok) {
          err = 'El servidor encara no desa el text de les entrevistes (cal la biblioteca v404 o més nova). ' +
                'El que has escrit es queda guardat en aquest aparell.';
        } else {
          err = (r && r.error) || 'No s\'ha pogut desar.';
        }
      } catch (e) {
        err = 'No s\'ha pogut parlar amb el servidor (' + errorText(e) + '). El que has escrit es queda guardat en aquest aparell i es tornarà a provar.';
      }
      if (ok) {
        /* La primera desada: a baix, «Descartar» passa a ser «Esborrar». */
        if (S.nova) { S.nova = false; if (S === E && !S.tancada) pintaPeu(S); }
        if (ent.nota === '') S.migraNota = false;
        if (S.versio === versio) { S.brut = false; treuEsb(S.grup, S.rid, S.id); }
      } else {
        S.error = err;
      }
      S.enCurs = null;
      pintaEstat(S);
      return ok;
    })();
    S.enCurs = p;
    return p;
  }

  /* Desa fins que no queda res per desar (o falla). Es pot cridar alhora
     des del temporitzador i des de «Tancar»: mai van dues desades juntes. */
  async function desaAra(S) {
    clearTimeout(S.timer);
    for (var i = 0; i < 20; i++) {
      if (S.enCurs) { await S.enCurs; continue; }
      if (!S.brut) return !S.error;
      if (S.tancada) return false;
      var ok = await desaUnCop(S);
      if (!ok) return false;
    }
    return !S.brut;
  }

  function programa(S) {
    clearTimeout(S.timer);
    S.timer = setTimeout(function () { desaAra(S); }, 2000);
  }

  /* Qualsevol canvi passa per aquí. */
  function canvi() {
    var S = E;
    if (!S || S.bloquejat) return;
    S.brut = true;
    S.versio++;
    desaEsb(S);
    programa(S);
    pintaEstat(S);
  }

  /* La llista que ja tenim a la memòria (js/entrevistes.js), al dia sense
     tornar-la a demanar sencera a cada tecla. */
  function posaLocal(S, id) {
    try {
      if (typeof _entrevistes === 'undefined' || typeof _entrCarregades === 'undefined' || _entrCarregades !== S.grup) {
        if (typeof carregaEntrevistes === 'function') carregaEntrevistes(true).then(refrescaFora).catch(function () {});
        return;
      }
      var k = String(S.rid);
      var abans = (_entrevistes[k] || []).find(function (x) { return String(x.id) === String(id); }) || {};
      var e = { id: id, data: S.ent.data, hora: S.ent.hora || '', nota: S.migraNota ? '' : String(abans.nota || ''), det: true };
      if (S.ent.motiu) e.motiu = S.ent.motiu;
      if (S.ent.clickedu) e.clickedu = S.ent.clickedu;
      var l = (_entrevistes[k] || []).filter(function (x) { return String(x.id) !== String(id); });
      l.push(e);
      l.sort(function (a, b) { return String(b.data + (b.hora || '')).localeCompare(String(a.data + (a.hora || ''))); });
      _entrevistes[k] = l;
      refrescaFora();
    } catch (x) {}
  }

  /* La fitxa i la pàgina d'entrevistes, si són a la vista. */
  function refrescaFora() {
    try { if (E && typeof _entrPintaSiToca === 'function') _entrPintaSiToca(E.sid); } catch (e) {}
    try {
      var pg = byId('page-entrevistes');
      if (pg && !pg.classList.contains('page-hidden')) pintaLlista();
    } catch (e) {}
  }

  /* ============================================================
     OBRIR I TANCAR
     ============================================================ */
  async function obre(sid, id) {
    if (!hiEs()) return;
    var g = grup();
    var rid = rowIdDe(sid);
    if (!g) { avisa('Les entrevistes són del grup que tutoritzes.'); return; }
    if (rid === null) { avisa('Aquest alumne encara no és al full del grup.'); return; }
    if (E && byId('peOverlay') && byId('peOverlay').classList.contains('open')) await tanca();

    if (typeof carregaEntrevistes === 'function') { try { await carregaEntrevistes(); } catch (e) {} }

    /* Una entrevista d'aquest alumne que es va quedar a mig desar. Si no és
       la que es demana, s'intenta enviar primer: si no, el seu esborrany i
       el de la nova es trepitjarien (n'hi ha un per alumne). */
    var esb = llegeixEsb(g, rid);
    var avisEsb = '';
    if (esb && String(esb.id) !== String(id || '')) {
      var enviat = await enviaEsb(g, rid, esb);
      if (enviat) {
        avisEsb = 'L\'entrevista del ' + dataText((esb.ent && esb.ent.data) || avui()) +
                  ' s\'havia quedat a mig desar: ara ja és desada.';
        esb = null;
      } else {
        id = esb.id;
        avisEsb = 'Aquesta entrevista no s\'havia acabat de desar. Abans d\'obrir-ne cap altra s\'ha de desar aquesta: ja s\'hi està provant.';
      }
    }

    var l = (typeof _entrDe === 'function') ? _entrDe(sid) : [];
    var e = id ? l.find(function (x) { return String(x.id) === String(id); }) : null;

    E = {
      sid: sid, rid: rid, grup: g, nom: alumne(sid) ? nomDe(alumne(sid)) : '',
      id: id || ('e' + Date.now() + Math.random().toString(36).slice(2, 6)),
      nova: !e,
      ent: {
        data: e ? (e.data || '') : avui(), hora: e ? (e.hora || '') : '',
        motiu: e ? (e.motiu || '') : '', clickedu: e ? (e.clickedu || '') : ''
      },
      notaVella: e ? String(e.nota || '') : '',
      c: contBuit(),
      migraNota: false,
      pas: 1, brut: false, versio: 0, timer: null, enCurs: null, error: null,
      bloquejat: null, tancada: false, fonts: [],
    };
    var S = E;
    muntaFinestra();
    pintaCap(S);
    byId('peCos').innerHTML = '<p class="pe-carregant">Carregant l\'entrevista…</p>';
    byId('pePeu').innerHTML = '';
    byId('peOverlay').classList.add('open');

    if (esb && String(esb.id) === String(S.id)) {
      /* El d'aquest aparell és més nou que el del full: no s'ha arribat a desar. */
      S.nova = !!esb.nova && !e;
      S.ent = Object.assign(S.ent, esb.ent || {});
      S.c = netCont(esb.c);
      S.migraNota = !!esb.migraNota;
      if (!avisEsb) avisEsb = 'Hi havia canvis d\'aquesta entrevista que no s\'havien desat. Els he recuperat i ja es tornen a desar.';
      S.brut = true; S.versio = 1;
      programa(S);
    } else if (e && e.det) {
      try {
        var r = await appsScriptGet({ action: 'loadEntrevistaCont', grup: g, id: S.id });
        if (S !== E) return;
        if (r && r.ok) S.c = netCont(r.contingut);
        else S.bloquejat = (r && r.error) || 'No s\'ha pogut llegir el que hi havia escrit.';
      } catch (x) {
        if (S !== E) return;
        S.bloquejat = 'No s\'ha pogut carregar el que hi havia escrit d\'aquesta entrevista (' + errorText(x) + '). ' +
                      'Torna-ho a provar quan tinguis connexió: si s\'hi escrivia ara, es podria trepitjar.';
      }
    } else if (e && e.nota) {
      /* Una entrevista apuntada amb el quadre de sempre: la seva nota és
         «el que es parla». */
      S.c.parlat = e.nota;
      S.migraNota = true;
    }
    if (S !== E) return;

    /* On s'obre: on toca seguir. */
    var parlat = S.c.parlat.trim() || S.c.acords.length;
    if (S.ent.clickedu) S.pas = 3;
    else if (parlat) S.pas = (S.ent.data && S.ent.data < avui()) ? 3 : 2;
    else S.pas = 1;

    pintaCos(S);
    pintaEstat(S);
    if (avisEsb) avisa(avisEsb, 'info');
  }

  /* Envia un esborrany que no és el de l'entrevista oberta. */
  async function enviaEsb(g, rid, esb) {
    var ent = {
      id: esb.id, data: (esb.ent && esb.ent.data) || avui(), hora: (esb.ent && esb.ent.hora) || '',
      motiu: (esb.ent && esb.ent.motiu) || '', clickedu: (esb.ent && esb.ent.clickedu) || '',
      contingut: netCont(esb.c)
    };
    if (esb.migraNota) ent.nota = '';
    try {
      var r = await appsScriptPost({ action: 'saveEntrevista', grup: g, rowId: rid, entrevista: ent });
      if (r && r.ok && r.contingut === true) {
        treuEsb(g, rid, esb.id);
        if (typeof carregaEntrevistes === 'function') { try { await carregaEntrevistes(true); } catch (e) {} }
        return true;
      }
    } catch (e) {}
    return false;
  }

  async function tanca() {
    var S = E;
    var ov = byId('peOverlay');
    if (!S) { if (ov) ov.classList.remove('open'); return; }
    if (S.brut || S.enCurs) {
      pintaEstat(S, 'Desant…');
      var ok = await desaAra(S);
      if (!ok) {
        avisa('No s\'ha pogut desar l\'entrevista. El que has escrit es queda guardat en aquest aparell: ' +
              'torna-la a obrir quan tinguis connexió i es tornarà a desar.', 'error');
      }
    }
    clearTimeout(S.timer);
    S.tancada = true;
    if (S !== E) return;
    if (ov) ov.classList.remove('open');
    refrescaFora();
    E = null;
  }

  async function esborra() {
    var S = E;
    if (!S) return;
    if (S.nova) {
      if (!confirm('Vols descartar aquesta entrevista? Encara no s\'ha desat enlloc.')) return;
      clearTimeout(S.timer);
      if (S.enCurs) await S.enCurs;
      if (!S.nova) { avisa('Ja s\'havia desat: torna a prémer «Esborrar» si la vols treure.'); pintaPeu(S); return; }
      S.tancada = true; S.brut = false;
      treuEsb(S.grup, S.rid, S.id);
      byId('peOverlay').classList.remove('open');
      E = null;
      return;
    }
    /* Que no surti cap desada mentre s'esborra (la tornaria a crear). */
    clearTimeout(S.timer);
    if (S.enCurs) await S.enCurs;
    var ok = (typeof esborraEntrevista === 'function') ? await esborraEntrevista(S.sid, S.id) : false;
    if (!ok) { if (S.brut) programa(S); return; }
    S.tancada = true; S.brut = false;
    treuEsb(S.grup, S.rid, S.id);
    if (S === E) { byId('peOverlay').classList.remove('open'); E = null; }
    refrescaFora();
  }

  /* ============================================================
     LA FINESTRA
     ============================================================ */
  function muntaFinestra() {
    if (byId('peOverlay')) return;
    var ov = document.createElement('div');
    ov.className = 'modal-overlay pe-overlay';
    ov.id = 'peOverlay';
    /* Sense tancar clicant fora: a mitja entrevista, un clic de més no pot
       fer desaparèixer la pantalla. */
    ov.innerHTML =
      '<div class="modal pe-modal" role="dialog" aria-modal="true" aria-labelledby="peTitol">' +
        '<div class="modal-header">' +
          '<div class="pe-cap-text">' +
            '<div class="modal-header-title" id="peTitol">Entrevista</div>' +
            '<div class="modal-header-sub pe-cap-sub" id="peSub"></div>' +
          '</div>' +
          '<div class="pe-cap-dreta">' +
            '<span class="pe-estat" id="peEstat" role="status" aria-live="polite"></span>' +
            '<button class="modal-close" type="button" onclick="peTanca()" aria-label="Tancar">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>' +
            '</button>' +
          '</div>' +
        '</div>' +
        '<div class="pe-passos" role="tablist" aria-label="Passos de l\'entrevista">' +
          '<button type="button" class="pe-pas" role="tab" id="pePasB1" onclick="pePas(1)"><span class="pe-pas-n">1</span><span>Preparar-la</span></button>' +
          '<button type="button" class="pe-pas" role="tab" id="pePasB2" onclick="pePas(2)"><span class="pe-pas-n">2</span><span>Durant<span class="pe-pas-llarg"> l\'entrevista</span></span></button>' +
          '<button type="button" class="pe-pas" role="tab" id="pePasB3" onclick="pePas(3)"><span class="pe-pas-n">3</span><span>Resum<span class="pe-pas-llarg"> per a ClickEdu</span></span></button>' +
        '</div>' +
        '<div class="pe-error" id="peError" hidden></div>' +
        '<div class="modal-body pe-cos" id="peCos"></div>' +
        '<div class="modal-footer pe-peu" id="pePeu"></div>' +
      '</div>';
    /* Els quadres de text creixen amb el que s'hi escriu. */
    ov.addEventListener('input', function (ev) {
      var t = ev.target;
      if (t && t.classList && t.classList.contains('pe-auto')) autoAlt(t);
    });
    document.body.appendChild(ov);
  }
  function autoAlt(t) {
    try { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; } catch (e) {}
  }
  function autoAltTots() {
    var ov = byId('peOverlay');
    if (!ov) return;
    [].forEach.call(ov.querySelectorAll('textarea.pe-auto'), function (t) {
      if (t.offsetParent !== null) autoAlt(t);
    });
  }

  function pintaCap(S) {
    byId('peTitol').textContent = 'Entrevista · ' + S.nom;
    var parts = [];
    if (S.ent.data) parts.push(dataText(S.ent.data, S.ent.hora));
    if (S.ent.motiu) parts.push(S.ent.motiu);
    if (S.ent.clickedu) parts.push('✓ Entrada a ClickEdu');
    byId('peSub').textContent = parts.join(' · ');
  }

  function pintaEstat(S, forca) {
    if (!S || S !== E) return;
    var el = byId('peEstat');
    if (!el) return;
    var t = '', cls = '';
    if (S.bloquejat) { t = ''; }
    else if (forca) { t = forca; cls = 'desant'; }
    else if (S.enCurs) { t = 'Desant…'; cls = 'desant'; }
    else if (S.error) { t = 'Sense desar'; cls = 'mal'; }
    else if (S.brut) { t = 'Canvis per desar'; cls = 'desant'; }
    else if (!S.nova) { t = 'Desat ✓'; cls = 'ok'; }
    el.textContent = t;
    el.className = 'pe-estat' + (cls ? ' ' + cls : '');
    var er = byId('peError');
    if (er) {
      if (S.error && !S.bloquejat) {
        er.hidden = false;
        er.innerHTML = '<span>' + esc(S.error) + '</span>' +
          '<button type="button" class="btn btn-secondary btn-sm" onclick="peReintenta()">Tornar-ho a provar</button>';
      } else { er.hidden = true; er.innerHTML = ''; }
    }
  }

  /* Els tres passos es munten un sol cop per obertura i després només
     s'amaguen i s'ensenyen: així el que s'escriu no perd el cursor ni es
     torna a demanar res al servidor en canviar de pas. */
  function pintaCos(S) {
    var cos = byId('peCos');
    if (S.bloquejat) {
      cos.innerHTML = '<div class="callout-app warn pe-bloquejat"><strong>No es pot obrir aquesta entrevista.</strong><br>' + esc(S.bloquejat) + '</div>';
      byId('pePeu').innerHTML = '<button class="btn btn-secondary" type="button" onclick="peTanca()">Tancar</button>';
      [1, 2, 3].forEach(function (n) { var b = byId('pePasB' + n); if (b) b.disabled = true; });
      return;
    }
    [1, 2, 3].forEach(function (n) { var b = byId('pePasB' + n); if (b) b.disabled = false; });
    cos.innerHTML =
      '<div class="pe-pas-cos" id="pePas1" role="tabpanel" aria-labelledby="pePasB1">' + htmlPreparar(S) + '</div>' +
      '<div class="pe-pas-cos" id="pePas2" role="tabpanel" aria-labelledby="pePasB2">' + htmlDurant(S) + '</div>' +
      '<div class="pe-pas-cos" id="pePas3" role="tabpanel" aria-labelledby="pePasB3">' + htmlResum(S) + '</div>';
    pintaMotius(S);
    pintaPunts(S);
    pintaAssistents(S);
    pintaAcords(S);
    S.dadesPintades = false;
    mostraPas(S, S.pas);
  }

  function mostraPas(S, n) {
    S.pas = n;
    [1, 2, 3].forEach(function (i) {
      var c = byId('pePas' + i), b = byId('pePasB' + i);
      if (c) c.hidden = (i !== n);
      if (b) { b.classList.toggle('actiu', i === n); b.setAttribute('aria-selected', i === n ? 'true' : 'false'); }
    });
    if (n === 1 && !S.dadesPintades) { S.dadesPintades = true; pintaDades(S); }
    if (n === 3) refesResumSiToca(S);
    pintaPeu(S);
    var cos = byId('peCos');
    if (cos) cos.scrollTop = 0;
    setTimeout(autoAltTots, 0);
  }

  function pintaPeu(S) {
    var p = byId('pePeu');
    if (!p) return;
    var esq = '<button class="btn btn-secondary pe-esborra" type="button" onclick="peEsborra()">' +
              (S.nova ? 'Descartar' : 'Esborrar l\'entrevista') + '</button>';
    var dre = '';
    if (S.pas === 1) dre = '<button class="btn btn-primary" type="button" onclick="pePas(2)">Començar l\'entrevista →</button>';
    if (S.pas === 2) dre = '<button class="btn btn-secondary" type="button" onclick="pePas(1)">← Preparació</button>' +
                           '<button class="btn btn-primary" type="button" onclick="pePas(3)">Fer el resum →</button>';
    if (S.pas === 3) dre = '<button class="btn btn-secondary" type="button" onclick="pePas(2)">← Durant</button>' +
                           '<button class="btn btn-primary" type="button" onclick="peTanca()">Tancar</button>';
    p.innerHTML = esq + '<span class="pe-peu-esp"></span>' + dre;
  }

  /* ---------- 1. PREPARAR-LA ---------- */
  function htmlPreparar(S) {
    var incid = false;
    try { incid = !!(window.Incidencies && Incidencies.hiEs && Incidencies.hiEs()); } catch (e) {}
    var T = (typeof getTrimestreProposat === 'function') ? getTrimestreProposat() : 1;
    var tl = (typeof getTrimLabel === 'function') ? getTrimLabel(T).toLowerCase() : '';
    return '<div class="pe-dues">' +
      '<section class="pe-col">' +
        '<div class="pe-fila2">' +
          '<div class="modal-field"><label class="modal-label" for="peData">Quin dia</label>' +
            '<input class="modal-input" id="peData" type="date" value="' + esc(S.ent.data) + '" oninput="peCamp(\'data\', this.value)"></div>' +
          '<div class="modal-field"><label class="modal-label" for="peHora">A quina hora <span class="reu-opc">(opcional)</span></label>' +
            '<input class="modal-input" id="peHora" type="time" value="' + esc(S.ent.hora) + '" oninput="peCamp(\'hora\', this.value)"></div>' +
        '</div>' +
        '<div class="modal-field">' +
          '<div class="modal-label" id="peMotiuLbl">Per què la fas</div>' +
          '<div class="pe-xips" id="peMotius" role="group" aria-labelledby="peMotiuLbl"></div>' +
          '<input class="modal-input pe-motiu-altre" id="peMotiuAltre" maxlength="60" placeholder="O escriu-ne un altre" ' +
            'aria-label="Un altre motiu" value="' + esc(MOTIUS.indexOf(S.ent.motiu) === -1 ? S.ent.motiu : '') + '" oninput="peMotiuText(this.value)">' +
        '</div>' +
        '<div class="modal-field">' +
          '<div class="modal-label">Què li vull dir</div>' +
          '<ol class="pe-punts" id="pePunts"></ol>' +
          '<div class="pe-afegeix">' +
            '<input class="modal-input" id="pePuntNou" placeholder="Escriu un punt i prem Retorn" aria-label="Punt nou del guió" ' +
              'onkeydown="if (event.key === \'Enter\') { event.preventDefault(); pePuntAfegeix(\'pePuntNou\'); }">' +
            '<button class="btn btn-secondary btn-sm" type="button" onclick="pePuntAfegeix(\'pePuntNou\')">Afegir</button>' +
          '</div>' +
          '<div class="modal-hint">Durant l\'entrevista els podràs anar marcant a mesura que els dius.</div>' +
        '</div>' +
      '</section>' +
      '<aside class="pe-col pe-dades" aria-label="El que en sap l\'app">' +
        '<div class="pe-dades-cap">El que en sap l\'app <span>· el <strong>+</strong> ho passa al guió</span></div>' +
        '<details class="pe-bloc" open><summary>Notes</summary><div id="peNotesGuio"></div><div id="peNotes" class="pe-notes"></div></details>' +
        '<details class="pe-bloc" open><summary>Assoliments' + (tl ? ' · ' + esc(tl) : '') + '</summary><div id="peAssim"></div></details>' +
        '<details class="pe-bloc" open><summary>Observacions</summary><div id="peObs"></div></details>' +
        (incid ? '<details class="pe-bloc" open><summary>Incidències comunicades</summary><div id="peInc"></div></details>' : '') +
        '<details class="pe-bloc" open><summary>L\'entrevista anterior</summary><div id="peAnt"></div></details>' +
      '</aside>' +
    '</div>';
  }

  function pintaMotius(S) {
    var el = byId('peMotius');
    if (!el) return;
    el.innerHTML = MOTIUS.map(function (m, i) {
      var on = S.ent.motiu === m;
      return '<button type="button" class="pe-xip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" onclick="peMotiu(' + i + ')">' + esc(m) + '</button>';
    }).join('');
  }

  function pintaPunts(S) {
    var ol = byId('pePunts');
    if (ol) {
      ol.innerHTML = S.c.punts.length ? S.c.punts.map(function (p, i) {
        return '<li class="pe-punt">' +
          '<textarea class="pe-punt-text pe-auto" rows="1" aria-label="Punt ' + (i + 1) + ' del guió" oninput="pePuntText(' + i + ', this.value)">' + esc(p.t) + '</textarea>' +
          '<button type="button" class="pe-x" onclick="pePuntTreu(' + i + ')" aria-label="Treure el punt ' + (i + 1) + '" title="Treure">×</button>' +
        '</li>';
      }).join('') : '<li class="pe-buit">Encara no hi ha res. Escriu-ho aquí sota o passa-hi el que vulguis de la dreta.</li>';
    }
    var ul = byId('peCheck');
    if (ul) {
      ul.innerHTML = S.c.punts.length ? S.c.punts.map(function (p, i) {
        return '<li><label class="pe-check-item' + (p.fet ? ' fet' : '') + '">' +
          '<input type="checkbox"' + (p.fet ? ' checked' : '') + ' onchange="pePuntFet(' + i + ', this.checked)">' +
          '<span>' + esc(p.t) + '</span></label></li>';
      }).join('') : '<li class="pe-buit">No has preparat cap punt. Pots afegir-ne aquí sota o tornar a <button type="button" class="pe-enllac" onclick="pePas(1)">Preparar-la</button>.</li>';
    }
    setTimeout(autoAltTots, 0);
  }

  /* ---------- El que en sap l'app ---------- */
  /* Cada «+» porta el seu text en aquesta llista: el botó només en diu el
     número, i així no hi ha cap text de l'alumne dins d'un `onclick`. */
  function font(S, text) { S.fonts.push(String(text || '').trim()); return S.fonts.length - 1; }
  function botoMes(S, text) {
    var i = font(S, text);
    return '<button type="button" class="pe-mes" onclick="peGuio(' + i + ')" title="Passar-ho al guió" aria-label="Passar-ho al guió">+</button>';
  }

  function pintaDades(S) {
    S.fonts = [];
    pintaNotes(S);
    pintaAssim(S);
    pintaObs(S);
    pintaInc(S);
    pintaAnterior(S);
  }

  async function pintaNotes(S) {
    var cont = byId('peNotes');
    if (!cont) return;
    try { if (typeof loadFitxaNotes === 'function') await loadFitxaNotes(S.sid, cont); }
    catch (e) { cont.innerHTML = '<p class="fitxa-empty-field">No s\'han pogut carregar les notes.</p>'; }
    if (S !== E) return;
    var l = null;
    try { l = await liniaNotes(S); } catch (e) { l = null; }
    if (S !== E) return;
    var g = byId('peNotesGuio');
    if (g) g.innerHTML = l
      ? '<div class="pe-dada pe-dada-notes"><span>' + esc(l) + '</span>' + botoMes(S, l) + '</div>'
      : '';
  }

  /* Les notes del trimestre en una línia, per al guió (i per al resum):
     les seves i les de les altres mestres que ja les han publicades. */
  async function liniaNotes(S) {
    var T = (typeof getTrimestreProposat === 'function') ? getTrimestreProposat() : 1;
    var tg = (typeof _perfilTutorGrupKey === 'function') ? _perfilTutorGrupKey() : null;
    var parts = [], fluixes = [], meves = [];
    if (typeof _fitxaNotesDades === 'function' && typeof _notesResumCache !== 'undefined' && _notesResumCache) {
      var d = _fitxaNotesDades(S.sid, _notesResumCache, _notesResumMats, tg);
      d.MATS_SHOW.forEach(function (k) {
        meves.push(kn(k)); meves.push(kn(d.LBL[k]));
        var r = d.resultat[k] && d.resultat[k][T];
        var n = r ? r.arrod : null;
        if (n === null || n === undefined || isNaN(n)) return;
        parts.push(d.LBL[k] + ' ' + nota(n) + ' (' + qual(n) + ')');
        if (n < 5) fluixes.push(d.LBL[k]);
      });
    }
    if (typeof carregaNotesCompartides === 'function') {
      var assigs = null;
      try { assigs = await carregaNotesCompartides(S.grup); } catch (e) { assigs = null; }
      (assigs || []).forEach(function (a) {
        if (!a || !a.compartit) return;
        if (meves.indexOf(kn(a.key)) !== -1 || meves.indexOf(kn(a.nom)) !== -1) return;
        var v = ((a.alumnes && a.alumnes[String(S.rid)]) || {})[String(T)];
        if (v === null || v === undefined || v === '') return;
        var n = parseFloat(String(v).replace(',', '.'));
        parts.push(a.nom + ' ' + String(v).replace('.', ',') + (isNaN(n) ? '' : ' (' + qual(n) + ')'));
        if (!isNaN(n) && n < 5) fluixes.push(a.nom);
      });
    }
    if (!parts.length) return null;
    var tl = (typeof getTrimLabel === 'function') ? getTrimLabel(T).toLowerCase() : 'trimestre';
    return 'Notes del ' + tl + ': ' + parts.join(', ') + '.' +
      (fluixes.length ? ' A millorar: ' + llistaText(fluixes) + '.' : '');
  }

  function entrades() {
    var es = [];
    try { es = (typeof _perfilEntradesAmbGrup === 'function') ? _perfilEntradesAmbGrup() : []; } catch (e) { es = []; }
    es.forEach(function (e) {
      try { _registraEntrada(e); } catch (x) {}
      try { _registraEntrada(e, _navMateriaKey(e)); } catch (x) {}
    });
    return es;
  }

  /* Els assoliments de les assignatures que fa a la tutoria, del trimestre
     d'ara: el recompte i els objectius que encara no té assolits. Amb les
     mateixes funcions que la pantalla d'Assoliments (`assimObjLoad`,
     `assimValGet`), o sigui amb la mateixa clau. */
  function pintaAssim(S) {
    var cont = byId('peAssim');
    if (!cont) return;
    var T = (typeof getTrimestreProposat === 'function') ? getTrimestreProposat() : 1;
    var tg = (typeof _perfilTutorGrupKey === 'function') ? _perfilTutorGrupKey() : null;
    var es = entrades().filter(function (e) { return tg && e.grup === tg && !e.altres; });
    if (!es.length) {
      cont.innerHTML = '<p class="fitxa-empty-field">Per veure-hi els assoliments, digues quines assignatures fas a <strong>El meu perfil</strong>.</p>';
      return;
    }
    var s = alumne(S.sid);
    var sid = (typeof _assimSid === 'function') ? _assimSid(s || S.sid) : S.rid;
    var html = '';
    es.forEach(function (e) {
      var objs = [];
      try { objs = (typeof assimObjLoad === 'function') ? (assimObjLoad(e.key, T) || []) : []; } catch (x) { objs = []; }
      if (!objs.length) return;
      var c = { mba: 0, ass: 0, aaj: 0, nass: 0 }, buits = 0, fluixos = [];
      objs.forEach(function (o) {
        var v = null;
        try { v = assimValGet(sid, o.id, e.key, T); } catch (x) { v = null; }
        if (v && c[v] !== undefined) c[v]++; else buits++;
        if (v === 'nass' || v === 'aaj') fluixos.push({ o: o, v: v });
      });
      var marcats = c.mba + c.ass + c.aaj + c.nass;
      var compte = marcats
        ? ['mba', 'ass', 'aaj', 'nass'].filter(function (k) { return c[k]; }).map(function (k) {
            var inf = (typeof _assimNivellInfo === 'function') ? _assimNivellInfo(k) : null;
            return c[k] + ' ' + (inf ? inf.curt : k);
          }).join(' · ') + (buits ? ' · ' + buits + ' sense marcar' : '')
        : 'Encara no n\'has marcat cap';
      html += '<div class="pe-assim">' +
        '<div class="pe-assim-cap"><strong>' + esc(e.nom) + '</strong><span>' + esc(compte) + '</span></div>';
      if (fluixos.length) {
        html += '<ul class="pe-llista">' + fluixos.map(function (f) {
          var txt = String(f.o.text || f.o.nom || '').trim();
          var nom = f.v === 'nass' ? 'no assolit' : 'assolit amb ajuda';
          return '<li class="pe-dada"><span><span class="pe-niv ' + f.v + '">' + (f.v === 'nass' ? 'NA' : 'AAJ') + '</span> ' + esc(txt) + '</span>' +
            botoMes(S, e.nom + ': ' + txt + ' (' + nom + ')') + '</li>';
        }).join('') + '</ul>';
      }
      html += '</div>';
    });
    cont.innerHTML = html || '<p class="fitxa-empty-field">Encara no hi ha objectius per a aquest trimestre.</p>';
  }

  /* Les observacions, del trimestre més nou al més vell: les que s'han
     escrit a Observacions i les apuntades corregint una activitat (les
     mateixes dues fonts que la fitxa). */
  async function pintaObs(S) {
    var cont = byId('peObs');
    if (!cont) return;
    function pinta() {
      if (S !== E || !byId('peObs')) return;
      var perTrim = { '1': [], '2': [], '3': [] };
      var obs = {};
      try { obs = (typeof _obsDe === 'function') ? (_obsDe(S.sid) || {}) : {}; } catch (e) { obs = {}; }
      Object.keys(obs).forEach(function (key) {
        var text = obs[key];
        if (!text || !String(text).trim()) return;
        var parts = key.split('_');
        var t = parts.shift();
        if (perTrim[t]) perTrim[t].push({ mat: parts.join('_'), text: String(text) });
      });
      try {
        if (typeof _comentarisDe === 'function') _comentarisDe(S.sid).forEach(function (c) {
          if (perTrim[String(c.trim)]) perTrim[String(c.trim)].push({ mat: c.mat || '', text: c.text, assig: c.assig, activitat: c.activitat });
        });
      } catch (e) {}
      var html = '';
      ['3', '2', '1'].forEach(function (t) {
        if (!perTrim[t].length) return;
        html += '<div class="pe-sub">' + esc((typeof TRIM_LABELS !== 'undefined' && TRIM_LABELS[t]) || (t + 'r trimestre')) + '</div>' +
          '<ul class="pe-llista">' + perTrim[t].map(function (o) {
            var et = o.mat ? ((typeof _matLabel === 'function') ? _matLabel(o.mat) : o.mat) : (o.assig || 'General');
            return '<li class="pe-dada"><span><strong>' + esc(et) + ':</strong> ' + esc(o.text) + '</span>' +
              botoMes(S, et + ': ' + String(o.text).trim()) + '</li>';
          }).join('') + '</ul>';
      });
      byId('peObs').innerHTML = html || '<p class="fitxa-empty-field">Sense observacions enregistrades.</p>';
    }
    pinta();
    if (typeof carregaComentarisActivitats === 'function') {
      try { await carregaComentarisActivitats(); } catch (e) {}
      pinta();
    }
  }

  function pintaInc(S) {
    var cont = byId('peInc');
    if (!cont) return;
    var l = [];
    try { l = (window.Incidencies && Incidencies.de) ? Incidencies.de(S.sid).slice() : []; } catch (e) { l = []; }
    l.sort(function (a, b) { return String(b.data || '').localeCompare(String(a.data || '')); });
    cont.innerHTML = l.length ? '<ul class="pe-llista">' + l.map(function (it) {
      var txt = String(it.text || '').trim();
      return '<li class="pe-dada"><span><strong>' + esc(dataText(it.data)) + ':</strong> ' + esc(txt || '(sense text)') + '</span>' +
        botoMes(S, 'Incidència del ' + dataText(it.data) + (txt ? ': ' + txt : '')) + '</li>';
    }).join('') + '</ul>' : '<p class="fitxa-empty-field">No s\'ha comunicat cap incidència a aquesta família.</p>';
  }

  /* L'última entrevista d'abans d'aquesta: què es va acordar i com va anar.
     Els acords, amb un «+» que els porta al guió per revisar-los. */
  async function pintaAnterior(S) {
    var cont = byId('peAnt');
    if (!cont) return;
    /* D'abans vol dir d'un dia anterior, o del mateix dia i d'una hora
       anterior. Si aquesta encara no té hora (una de nova no en té), totes
       les del mateix dia ja compten: si no, la que s'ha fet al matí no surt
       a la que es prepara a la tarda. */
    var dia = String(S.ent.data || ''), hora = String(S.ent.hora || '');
    var l = ((typeof _entrDe === 'function') ? _entrDe(S.sid) : []).filter(function (x) {
      if (String(x.id) === String(S.id)) return false;
      var d = String(x.data || '');
      return d < dia || (d === dia && (!hora || String(x.hora || '') <= hora));
    }).sort(function (a, b) { return String(b.data + (b.hora || '')).localeCompare(String(a.data + (a.hora || ''))); });
    var a = l[0];
    if (!a) { cont.innerHTML = '<p class="fitxa-empty-field">No n\'hi ha cap d\'anterior amb aquesta família.</p>'; return; }
    var cap = '<div class="pe-sub">' + esc(dataLlarga(a.data)) + (a.motiu ? ' · ' + esc(a.motiu) : '') + '</div>';
    if (!a.det) {
      cont.innerHTML = cap + (a.nota ? '<p class="pe-ant-nota">' + esc(a.nota) + '</p>' : '<p class="fitxa-empty-field">No hi ha res apuntat.</p>');
      return;
    }
    cont.innerHTML = cap + '<p class="fitxa-empty-field">Carregant…</p>';
    var c = null;
    try {
      var r = await appsScriptGet({ action: 'loadEntrevistaCont', grup: S.grup, id: a.id });
      if (r && r.ok) c = netCont(r.contingut);
    } catch (e) { c = null; }
    if (S !== E || !byId('peAnt')) return;
    if (!c) { byId('peAnt').innerHTML = cap + '<p class="fitxa-empty-field">No s\'ha pogut carregar.</p>'; return; }
    var html = cap;
    if (c.acords.length) {
      html += '<div class="pe-sub2">Acords</div><ul class="pe-llista">' + c.acords.map(function (ac) {
        return '<li class="pe-dada"><span>' + esc(ac) + '</span>' + botoMes(S, 'Revisar l\'acord: ' + ac) + '</li>';
      }).join('') + '</ul>';
    }
    var res = c.resum.trim() || c.parlat.trim();
    if (res) html += '<details class="pe-ant-resum"><summary>Com va anar</summary><p>' + esc(res) + '</p></details>';
    if (!c.acords.length && !res) html += '<p class="fitxa-empty-field">No hi ha res apuntat.</p>';
    byId('peAnt').innerHTML = html;
  }

  /* ---------- 2. DURANT ---------- */
  function htmlDurant(S) {
    return '<div class="pe-dues pe-durant">' +
      '<section class="pe-col">' +
        '<div class="modal-field">' +
          '<div class="modal-label" id="peQuiLbl">Qui hi ha</div>' +
          '<div class="pe-xips" id="peAssist" role="group" aria-labelledby="peQuiLbl"></div>' +
          '<input class="modal-input" id="peAltres" maxlength="400" placeholder="Algú més? (l\'àvia, la logopeda…)" aria-label="Algú més a l\'entrevista" ' +
            'value="' + esc(S.c.altres) + '" oninput="peCamp(\'altres\', this.value)">' +
        '</div>' +
        '<div class="modal-field">' +
          '<div class="modal-label">El meu guió <span class="reu-opc">(marca el que ja has dit)</span></div>' +
          '<ul class="pe-check" id="peCheck"></ul>' +
          '<div class="pe-afegeix">' +
            '<input class="modal-input" id="pePuntNou2" placeholder="Un punt que surt ara" aria-label="Punt nou del guió" ' +
              'onkeydown="if (event.key === \'Enter\') { event.preventDefault(); pePuntAfegeix(\'pePuntNou2\'); }">' +
            '<button class="btn btn-secondary btn-sm" type="button" onclick="pePuntAfegeix(\'pePuntNou2\')">Afegir</button>' +
          '</div>' +
        '</div>' +
      '</section>' +
      '<section class="pe-col">' +
        '<div class="modal-field">' +
          '<label class="modal-label" for="peParlat">El que es parla</label>' +
          '<textarea class="modal-input pe-parlat pe-auto" id="peParlat" rows="8" ' +
            'placeholder="El que explica la família, el que els preocupa, el que comenteu…" oninput="peCamp(\'parlat\', this.value)">' + esc(S.c.parlat) + '</textarea>' +
        '</div>' +
        '<div class="modal-field">' +
          '<div class="modal-label">Acords</div>' +
          '<ul class="pe-acords" id="peAcords"></ul>' +
          '<div class="pe-afegeix">' +
            '<input class="modal-input" id="peAcordNou" placeholder="Ex: Revisaran l\'agenda cada dia" aria-label="Acord nou" ' +
              'onkeydown="if (event.key === \'Enter\') { event.preventDefault(); peAcordAfegeix(); }">' +
            '<button class="btn btn-secondary btn-sm" type="button" onclick="peAcordAfegeix()">Afegir</button>' +
          '</div>' +
        '</div>' +
        '<div class="modal-hint">Es desa sol mentre escrius. Això <strong>només ho veus tu</strong>: a direcció només li arriba que has fet l\'entrevista i quan.</div>' +
      '</section>' +
    '</div>';
  }

  function pintaAssistents(S) {
    var el = byId('peAssist');
    if (!el) return;
    el.innerHTML = ASSISTENTS.map(function (a, i) {
      var on = S.c.assistents.indexOf(a) !== -1;
      return '<button type="button" class="pe-xip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" onclick="peAssist(' + i + ')">' + esc(a) + '</button>';
    }).join('');
  }

  function pintaAcords(S) {
    var el = byId('peAcords');
    if (!el) return;
    el.innerHTML = S.c.acords.length ? S.c.acords.map(function (a, i) {
      return '<li class="pe-punt">' +
        '<textarea class="pe-punt-text pe-auto" rows="1" aria-label="Acord ' + (i + 1) + '" oninput="peAcordText(' + i + ', this.value)">' + esc(a) + '</textarea>' +
        '<button type="button" class="pe-x" onclick="peAcordTreu(' + i + ')" aria-label="Treure l\'acord ' + (i + 1) + '" title="Treure">×</button>' +
      '</li>';
    }).join('') : '<li class="pe-buit">Encara no n\'hi ha cap.</li>';
    setTimeout(autoAltTots, 0);
  }

  /* ---------- 3. RESUM PER A CLICKEDU ---------- */
  function htmlResum(S) {
    return '<div class="pe-resum">' +
      '<div class="pe-resum-cap">' +
        '<label class="modal-label" for="peResum">El text per entrar-la a ClickEdu</label>' +
        '<span class="pe-resum-nota" id="peResumNota"></span>' +
      '</div>' +
      '<textarea class="modal-input pe-resum-text pe-auto" id="peResum" rows="12" oninput="peResumText(this.value)"></textarea>' +
      '<div class="pe-resum-accions">' +
        '<button class="btn btn-primary" type="button" onclick="peCopia()">Copiar el text</button>' +
        '<label class="pe-ce"><input type="checkbox" id="peCE"' + (S.ent.clickedu ? ' checked' : '') + ' onchange="peClickedu(this.checked)"> Ja l\'he entrat a ClickEdu</label>' +
      '</div>' +
      '<div class="modal-hint">L\'app <strong>no l\'envia enlloc</strong>: el copies i l\'enganxes a ClickEdu. ' +
        'El munta amb el que has apuntat; llegeix-lo i retoca\'l aquí mateix si cal.</div>' +
    '</div>';
  }

  function fesResum(S) {
    var L = [];
    L.push('Entrevista amb la família de ' + (S.nom || 'l\'alumne/a') + '.');
    if (S.ent.data) L.push('Data: ' + dataLlarga(S.ent.data) + (S.ent.hora ? ', a les ' + S.ent.hora : '') + '.');
    var qui = S.c.assistents.map(function (a) { return a.charAt(0).toLowerCase() + a.slice(1); });
    if (S.c.altres.trim()) qui.push(S.c.altres.trim());
    if (qui.length) L.push('Hi assisteixen: ' + llistaText(qui) + '.');
    if (S.ent.motiu) L.push('Motiu: ' + ambPunt(S.ent.motiu));
    /* Els temes: els que s'han marcat com a dits. Si no se n'ha marcat cap,
       tots (vol dir que no els ha anat marcant, no que no n'hagi dit cap). */
    var fets = S.c.punts.filter(function (p) { return p.fet && p.t.trim(); });
    var temes = (fets.length ? fets : S.c.punts).map(function (p) { return p.t.trim(); }).filter(Boolean);
    if (temes.length) { L.push(''); L.push('Temes tractats:'); temes.forEach(function (t) { L.push('- ' + t); }); }
    if (S.c.parlat.trim()) { L.push(''); L.push('El que s\'hi ha parlat:'); L.push(S.c.parlat.trim()); }
    var acords = S.c.acords.map(function (a) { return a.trim(); }).filter(Boolean);
    if (acords.length) { L.push(''); L.push('Acords:'); acords.forEach(function (a) { L.push('- ' + a); }); }
    return L.join('\n');
  }

  /* Només el pinta: mirar el resum no és cap canvi (una entrevista nova
     que només s'ha mirat no s'ha de desar). El que va al full el refà
     `peticio` en desar. */
  function refesResumSiToca(S) {
    if (!S.c.resumEditat) S.c.resum = fesResum(S);
    var t = byId('peResum');
    if (t && t.value !== S.c.resum) t.value = S.c.resum;
    pintaNotaResum(S);
  }

  function pintaNotaResum(S) {
    var n = byId('peResumNota');
    if (!n) return;
    n.innerHTML = S.c.resumEditat
      ? 'L\'has retocat tu: ja no es refà sol. <button type="button" class="pe-enllac" onclick="peResumRefes()">Tornar-lo a fer</button>'
      : 'Es refà sol amb el que apuntes.';
  }

  /* ============================================================
     EL QUE CRIDEN ELS BOTONS (a `window`, per als `onclick`)
     ============================================================ */
  function viu() { return E && !E.bloquejat && !E.tancada ? E : null; }

  window.peTanca = function () { return tanca(); };
  window.pePas = function (n) { var S = viu(); if (S) mostraPas(S, n); };
  window.peReintenta = function () {
    var S = viu(); if (!S) return;
    S.error = null; S.brut = true; desaAra(S);
  };
  window.peCamp = function (nom, v) {
    var S = viu(); if (!S) return;
    if (nom === 'data' || nom === 'hora') { S.ent[nom] = String(v || ''); pintaCap(S); }
    else if (nom === 'parlat' || nom === 'altres') S.c[nom] = String(v || '');
    else return;
    canvi();
  };
  window.peMotiu = function (i) {
    var S = viu(); if (!S || !MOTIUS[i]) return;
    S.ent.motiu = (S.ent.motiu === MOTIUS[i]) ? '' : MOTIUS[i];
    var a = byId('peMotiuAltre'); if (a) a.value = '';
    pintaMotius(S); pintaCap(S); canvi();
  };
  window.peMotiuText = function (v) {
    var S = viu(); if (!S) return;
    S.ent.motiu = String(v || '').slice(0, 60);
    pintaMotius(S); pintaCap(S); canvi();
  };
  window.pePuntAfegeix = function (idInput) {
    var S = viu(); if (!S) return;
    var inp = byId(idInput || 'pePuntNou');
    var t = inp ? String(inp.value || '').trim() : '';
    if (!t) { if (inp) inp.focus(); return; }
    S.c.punts.push({ t: t, fet: false });
    inp.value = '';
    pintaPunts(S); canvi();
    inp.focus();
  };
  window.pePuntText = function (i, v) {
    var S = viu(); if (!S || !S.c.punts[i]) return;
    S.c.punts[i].t = String(v || '');
    /* La llista de marcar del pas 2 es repinta en anar-hi; aquí no, que el
       quadre perdria el cursor. */
    var ul = byId('peCheck');
    if (ul && ul.children[i]) { var sp = ul.children[i].querySelector('span'); if (sp) sp.textContent = S.c.punts[i].t; }
    canvi();
  };
  window.pePuntFet = function (i, on) {
    var S = viu(); if (!S || !S.c.punts[i]) return;
    S.c.punts[i].fet = !!on;
    var ul = byId('peCheck');
    if (ul && ul.children[i]) { var lb = ul.children[i].querySelector('label'); if (lb) lb.classList.toggle('fet', !!on); }
    canvi();
  };
  window.pePuntTreu = function (i) {
    var S = viu(); if (!S || !S.c.punts[i]) return;
    S.c.punts.splice(i, 1);
    pintaPunts(S); canvi();
  };
  window.peGuio = function (i) {
    var S = viu(); if (!S) return;
    var t = S.fonts[i];
    if (!t) return;
    if (S.c.punts.some(function (p) { return p.t.trim() === t; })) { avisa('Ja és al guió.'); return; }
    S.c.punts.push({ t: t, fet: false });
    pintaPunts(S); canvi();
    avisa('Afegit al guió ✓', 'success');
  };
  window.peAssist = function (i) {
    var S = viu(); if (!S || !ASSISTENTS[i]) return;
    var a = ASSISTENTS[i], k = S.c.assistents.indexOf(a);
    if (k === -1) S.c.assistents.push(a); else S.c.assistents.splice(k, 1);
    /* En l'ordre de la llista, i no en el dels tocs: el resum queda igual
       el marquis com el marquis. */
    S.c.assistents = ASSISTENTS.filter(function (x) { return S.c.assistents.indexOf(x) !== -1; });
    pintaAssistents(S); canvi();
  };
  window.peAcordAfegeix = function () {
    var S = viu(); if (!S) return;
    var inp = byId('peAcordNou');
    var t = inp ? String(inp.value || '').trim() : '';
    if (!t) { if (inp) inp.focus(); return; }
    S.c.acords.push(t);
    inp.value = '';
    pintaAcords(S); canvi();
    inp.focus();
  };
  window.peAcordText = function (i, v) {
    var S = viu(); if (!S || S.c.acords[i] === undefined) return;
    S.c.acords[i] = String(v || '');
    canvi();
  };
  window.peAcordTreu = function (i) {
    var S = viu(); if (!S || S.c.acords[i] === undefined) return;
    S.c.acords.splice(i, 1);
    pintaAcords(S); canvi();
  };
  window.peResumText = function (v) {
    var S = viu(); if (!S) return;
    S.c.resum = String(v || '');
    if (!S.c.resumEditat) { S.c.resumEditat = true; pintaNotaResum(S); }
    canvi();
  };
  window.peResumRefes = function () {
    var S = viu(); if (!S) return;
    if (!confirm('Es tornarà a fer el text amb el que has apuntat, i es perdran els retocs que hi has fet. Endavant?')) return;
    S.c.resumEditat = false;
    refesResumSiToca(S);
    canvi();
    setTimeout(autoAltTots, 0);
  };
  window.peCopia = async function () {
    var S = viu(); if (!S) return;
    var t = byId('peResum');
    var text = t ? t.value : S.c.resum;
    if (!String(text || '').trim()) { avisa('Encara no hi ha res per copiar.'); return; }
    var ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; }
    } catch (e) { ok = false; }
    if (!ok && t) {
      try { t.focus(); t.select(); ok = document.execCommand('copy'); } catch (e) { ok = false; }
    }
    avisa(ok ? 'Copiat ✓ Ara enganxa\'l a ClickEdu.' : 'No s\'ha pogut copiar sol: selecciona el text i copia\'l a mà.', ok ? 'success' : 'error');
  };
  window.peClickedu = function (on) {
    var S = viu(); if (!S) return;
    S.ent.clickedu = on ? avui() : '';
    pintaCap(S); canvi();
    if (on) avisa('Marcada com a entrada a ClickEdu ✓', 'success');
  };
  window.peEsborra = function () { return esborra(); };
  window.peObre = function (sid, id) { return obre(sid, id || null); };
  window.peFiltre = function (f) { _filtre = f; pintaLlista(); };

  /* ============================================================
     LA PÀGINA «ENTREVISTES»: tota la classe d'un cop d'ull
     ============================================================ */
  var _filtre = 'totes';

  function estatDe(e) {
    if (e.clickedu) return { k: 'ce', text: 'A ClickEdu ✓' };
    if (e.data && e.data > avui()) return { k: 'prog', text: 'Programada' };
    return { k: 'pend', text: 'Per entrar a ClickEdu' };
  }

  /* El distintiu de cada entrevista, també per a la fitxa. */
  function xipEstat(e) {
    var st = estatDe(e);
    return '<span class="pe-estat-xip ' + st.k + '">' + esc(st.text) + '</span>';
  }

  async function obrePagina() {
    var cos = byId('peLlista');
    if (!cos) return;
    if (!grup()) {
      byId('peLlistaCap').innerHTML = '';
      cos.innerHTML = '<p class="fitxa-empty-field">Les entrevistes són del grup que tutoritzes. Digues quin és a <strong>El meu perfil</strong>.</p>';
      return;
    }
    try { if (typeof _restoreTutoriaStudents === 'function') _restoreTutoriaStudents(); } catch (e) {}
    cos.innerHTML = '<p class="pe-carregant">Carregant…</p>';
    try { if (typeof carregaEntrevistes === 'function') await carregaEntrevistes(true); } catch (e) {}
    pintaLlista();
  }

  function pintaLlista() {
    var cos = byId('peLlista'), cap = byId('peLlistaCap');
    if (!cos || !cap) return;
    var g = grup();
    if (!g) return;
    var al = [];
    try { al = (typeof students !== 'undefined' && students) ? students.slice() : []; } catch (e) { al = []; }
    var files = al.map(function (s) {
      var rid = rowIdDe(s.id);
      var l = (rid !== null && typeof _entrDe === 'function') ? _entrDe(s.id) : [];
      var esb = rid !== null ? llegeixEsb(g, rid) : null;
      return { s: s, rid: rid, l: l, esb: esb };
    });
    var nPend = 0, nProg = 0, nSense = 0;
    files.forEach(function (f) {
      if (f.rid === null) return;
      if (!f.l.length) nSense++;
      f.l.forEach(function (e) { var k = estatDe(e).k; if (k === 'pend') nPend++; if (k === 'prog') nProg++; });
    });
    var filtres = [
      { k: 'totes', t: 'Tota la classe' },
      { k: 'pend', t: 'Per entrar a ClickEdu (' + nPend + ')' },
      { k: 'prog', t: 'Programades (' + nProg + ')' },
      { k: 'sense', t: 'Sense cap entrevista (' + nSense + ')' },
    ];
    cap.innerHTML = '<div class="pe-filtres" role="group" aria-label="Quines vols veure">' + filtres.map(function (f) {
      var on = _filtre === f.k;
      return '<button type="button" class="pe-xip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" onclick="peFiltre(\'' + f.k + '\')">' + esc(f.t) + '</button>';
    }).join('') + '</div>';

    var visibles = files.filter(function (f) {
      if (_filtre === 'totes') return true;
      if (f.rid === null) return false;
      if (_filtre === 'sense') return !f.l.length;
      return f.l.some(function (e) { return estatDe(e).k === _filtre; });
    });
    if (!al.length) { cos.innerHTML = '<p class="fitxa-empty-field">Encara no hi ha alumnes a la llista de la classe.</p>'; return; }
    if (!visibles.length) { cos.innerHTML = '<p class="fitxa-empty-field">Cap alumne en aquesta llista.</p>'; return; }

    cos.innerHTML = '<ul class="pe-alumnes">' + visibles.map(function (f) {
      var nom = esc(nomDe(f.s));
      if (f.rid === null) {
        return '<li class="pe-al"><span class="pe-al-nom">' + nom + '</span>' +
          '<span class="pe-al-entr"><span class="pe-al-nota">Encara no és al full del grup.</span></span></li>';
      }
      var l = f.l;
      if (_filtre === 'pend' || _filtre === 'prog') l = l.filter(function (e) { return estatDe(e).k === _filtre; });
      var mostra = l.slice(0, 3);
      var xips = mostra.map(function (e) {
        var st = estatDe(e);
        return '<button type="button" class="pe-al-e ' + st.k + '" onclick="peObre(\'' + js(f.s.id) + '\',\'' + js(e.id) + '\')" ' +
          'title="Obrir l\'entrevista">' +
          '<span class="pe-al-e-data">' + esc(dataText(e.data)) + '</span>' +
          (e.motiu ? '<span class="pe-al-e-motiu">' + esc(e.motiu) + '</span>' : '') +
          '<span class="pe-al-e-estat">' + esc(st.text) + '</span></button>';
      }).join('');
      if (l.length > mostra.length) xips += '<span class="pe-al-nota">i ' + (l.length - mostra.length) + ' més (a la fitxa)</span>';
      if (!l.length) xips = '<span class="pe-al-nota">Cap entrevista</span>';
      if (f.esb) xips = '<span class="pe-al-avis">⚠ Una entrevista a mig desar</span>' + xips;
      return '<li class="pe-al">' +
        '<span class="pe-al-nom">' + nom + '</span>' +
        '<span class="pe-al-entr">' + xips + '</span>' +
        '<button type="button" class="btn btn-secondary btn-sm pe-al-nova" onclick="peObre(\'' + js(f.s.id) + '\')" ' +
          'aria-label="Preparar una entrevista amb la família de ' + nom + '">+ Preparar-ne una</button>' +
      '</li>';
    }).join('') + '</ul>';
  }

  function aplicaInterficie() {
    var b = byId('navEntrevistes');
    if (b) b.style.display = hiEs() ? '' : 'none';
  }

  window.PreparaEntrevistes = {
    hiEs: hiEs,
    servidorBo: servidorBo,
    obre: obre,
    tanca: tanca,
    obrePagina: obrePagina,
    aplicaInterficie: aplicaInterficie,
    xipEstat: xipEstat,
    /* Per a les proves (eines/comprova-entrevistes-eina.js) */
    _estat: function () { return E; },
    _fesResum: function () { return E ? fesResum(E) : ''; },
    _desaAra: function () { return E ? desaAra(E) : Promise.resolve(true); },
  };
})();
