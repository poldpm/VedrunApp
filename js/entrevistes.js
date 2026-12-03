/* ============================================================
   ENTREVISTES AMB LES FAMÍLIES — entrevistes.js
   ------------------------------------------------------------
   Marcar si s'ha quedat amb la família, quin dia i a quina hora,
   i apuntar com ha anat. Amb alguns alumnes se'n van fent de
   seguiment, per això cada alumne en pot tenir moltes.

   Això NO és el registre oficial (que va en una altra app): és
   per tenir-ho a mà i, sobretot, per veure d'un cop d'ull a
   quin alumne encara no se n'ha fet cap.

   ⚠ El que escrius de com ha anat es queda al TEU full. Al full
   compartit hi va només si se n'ha fet i quan, perquè direcció
   pugui portar el control sense llegir el que has apuntat d'una
   família. Això es decideix al Code.gs, no aquí.
   ============================================================ */

let _entrevistes = {};        // { rowId: [ {id,data,hora,nota}, … ] }
let _entrCarregades = null;   // de quin grup són les que tenim
let _entrAlumne = null;       // a qui estem editant
let _entrEditant = null;      // quina entrevista (null = de nova)

/* El grup del qual som tutor/a. Sense tutoria no hi ha entrevistes:
   les fa qui tutoritza la família. */
function _entrGrup() {
  return (typeof grupActual === 'function') ? grupActual() : null;
}

async function carregaEntrevistes(forca) {
  const grup = _entrGrup();
  if (!grup || !config.scriptUrl) { _entrevistes = {}; return {}; }
  if (!forca && _entrCarregades === grup) return _entrevistes;
  try {
    const r = await appsScriptGet({ action: 'loadEntrevistes', grup, _fons: true });
    if (r && r.ok) { _entrevistes = r.entrevistes || {}; _entrCarregades = grup; }
  } catch (e) { /* silenciós: es queda el que hi hagi */ }
  return _entrevistes;
}

/* Les d'un alumne, pel seu rowId del full compartit */
function _entrDe(studentId) {
  const rid = (personal[studentId] || {}).rowId;
  if (rid === undefined || rid === null) return [];
  return _entrevistes[String(rid)] || [];
}

function _entrDataText(d, h) {
  if (!d) return '';
  const p = String(d).split('-');
  if (p.length !== 3) return d;
  const MESOS = ['gener','febrer','març','abril','maig','juny','juliol','agost','setembre','octubre','novembre','desembre'];
  return (+p[2]) + ' ' + (typeof dePreposicio === 'function' ? dePreposicio(MESOS[+p[1] - 1] || '') : 'de ' + (MESOS[+p[1] - 1] || '')) + (h ? ' a les ' + h : '');
}

/* ---------- la secció de la fitxa ---------- */
function pintaEntrevistes(studentId) {
  const cont = document.getElementById('fitxaEntrevistes');
  if (!cont) return;
  if (!_entrGrup()) {
    cont.innerHTML = '<p class="fitxa-empty-field">Les entrevistes són del grup que tutoritzes.</p>';
    return;
  }
  const rid = (personal[studentId] || {}).rowId;
  if (rid === undefined || rid === null) {
    cont.innerHTML = '<p class="fitxa-empty-field">Aquest alumne encara no és al full del grup.</p>';
    return;
  }
  const l = _entrDe(studentId);
  /* Amb l'eina «Preparar l'entrevista» (js/preparaentrevistes.js) cada
     entrevista diu el motiu i si ja és a ClickEdu, i el botó l'obre allà. */
  const eina = _entrEinaNova();
  cont.innerHTML =
    (l.length
      ? '<ul class="entr-llista">' + l.map(e => `
          <li class="entr-item">
            <div class="entr-item-cap">
              <span class="entr-data">${escapeHtml(_entrDataText(e.data, e.hora))}${
                eina && e.motiu ? ` <span class="entr-motiu">· ${escapeHtml(e.motiu)}</span>` : ''}${
                eina ? ' ' + PreparaEntrevistes.xipEstat(e) : ''}</span>
              <span class="entr-accions">
                <button class="entr-mini" onclick="obreEntrevista('${_idJs(studentId)}','${_idJs(e.id)}')" title="${eina ? 'Obrir' : 'Editar'}">${eina ? 'Obrir' : 'Editar'}</button>
                <button class="entr-mini entr-mini-x" onclick="esborraEntrevista('${_idJs(studentId)}','${_idJs(e.id)}')" title="Esborrar">×</button>
              </span>
            </div>
            ${e.nota ? `<div class="entr-nota">${escapeHtml(e.nota)}</div>` : ''}
          </li>`).join('') + '</ul>'
      : '<p class="fitxa-empty-field">Encara no hi ha cap entrevista amb aquesta família.</p>') +
    `<button class="btn btn-secondary btn-sm entr-afegir" onclick="obreEntrevista('${_idJs(studentId)}')">
       ${eina ? '+ Preparar una entrevista' : '+ Apuntar una entrevista'}
     </button>`;
}

/* L'eina «Preparar l'entrevista» (opcional, js/preparaentrevistes.js). */
function _entrEinaNova() {
  try { return !!(window.PreparaEntrevistes && PreparaEntrevistes.hiEs()); } catch (e) { return false; }
}

/* Refresca l'apartat de la fitxa, però NOMÉS si la fitxa oberta és d'aquest
   alumne. Ve del botó de la targeta: des de la llista es pot apuntar una
   entrevista a qualsevol nen, i abans d'això la llista de la fitxa (que és
   amagada, d'un altre alumne) se li omplia amb les del nen de la targeta. */
function _entrPintaSiToca(studentId) {
  const c = document.getElementById('fitxaEntrevistes');
  if (!c) return;
  const de = c.getAttribute('data-alumne');
  if (de !== null && String(de) !== String(studentId)) return;
  pintaEntrevistes(studentId);
}

/* ---------- el botó de la targeta de l'alumne ---------- */
/* Un accés directe per apuntar una entrevista sense haver d'obrir la fitxa:
   des de la llista de la classe, un clic i ja s'hi pot escriure. Va al
   costat dels altres botons de la targeta, amb el mateix marc i la mateixa
   mida (i la mateixa àrea del dit al mòbil).

   Un calendari amb un vist: el primer que demana el quadre és quin dia. Les
   altres icones de la targeta són una persona (dades) i un globus
   (observacions), o sigui que no es poden confondre.

   ⚠ A la targeta NO hi va cap número. Qui vulgui veure quantes se n'han fet
   ho té a la fitxa. */
const ENTR_SVG_BOTO =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
       'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="3" y="5" width="18" height="16" rx="2"/>' +
    '<path d="M8 3v4M16 3v4M3 10h18"/>' +
    '<path d="M9.3 15.2l2.1 2.1 3.6-3.6"/>' +
  '</svg>';

function afegeixBotoEntrevistes(card, s) {
  if (!card || !s) return;
  const zona = card.querySelector('.alumne-card-actions');
  if (!zona || zona.querySelector('.entr-card-btn')) return;
  /* Sense tutoria no hi ha entrevistes a fer: millor cap botó que un botó
     que, en clicar-lo, només sap dir que això no va amb tu. */
  if (!_entrGrup()) return;

  let nom = '';
  try { nom = (typeof nomAlumne === 'function') ? nomAlumne(s) : String(s.nom || ''); } catch (e) {}

  const b = document.createElement('button');
  b.className = 'alumne-card-btn entr-card-btn';
  b.type = 'button';
  b.setAttribute('aria-label', 'Apuntar una entrevista amb la família de ' + nom);
  b.title = 'Apuntar una entrevista amb la família';
  b.innerHTML = ENTR_SVG_BOTO;
  b.addEventListener('click', e => { e.stopPropagation(); obreEntrevista(s.id); });
  zona.appendChild(b);
}

/* ---------- el formulari ---------- */
function obreEntrevista(studentId, id) {
  /* ⚠ Des de la targeta de l'alumne s'hi arriba SENSE passar per la fitxa,
     que és on es comprovava que hi hagués tutoria i que l'alumne fos al full
     del grup. Si no es comprova aquí, el quadre s'obre, s'omple, i en desar
     diu que no s'ha pogut desar: feina per res. Es diu abans d'obrir-lo. */
  const _rid = ((typeof personal !== 'undefined' ? personal[studentId] : null) || {}).rowId;
  const _avisa = t => { if (typeof showToast === 'function') showToast(t, 'info'); };
  if (!_entrGrup()) { _avisa('Les entrevistes són del grup que tutoritzes.'); return; }
  if (_rid === undefined || _rid === null) { _avisa('Aquest alumne encara no és al full del grup.'); return; }

  /* Amb l'eina «Preparar l'entrevista», s'obre allà. Si el servidor encara és
     d'abans de la v404 (no desaria el text), el quadre de sempre: val més
     això que una pantalla que no desa. */
  if (_entrEinaNova()) {
    if (PreparaEntrevistes.servidorBo()) { PreparaEntrevistes.obre(studentId, id || null); return; }
    _avisa('Per preparar l\'entrevista amb l\'eina nova cal que el servidor estigui al dia (v404). De moment, el quadre de sempre.');
  }

  _entrAlumne = studentId;
  _entrEditant = id || null;
  const l = _entrDe(studentId);
  const e = id ? l.find(x => String(x.id) === String(id)) : null;

  let ov = document.getElementById('entrOverlay');
  if (!ov) ov = _entrMuntaModal();

  const s = (typeof students !== 'undefined') ? students.find(x => String(x.id) === String(studentId)) : null;
  document.getElementById('entrSub').textContent = s ? s.nom : '';
  document.getElementById('entrTitol').textContent = e ? 'Editar l\'entrevista' : 'Apuntar una entrevista';

  const avui = new Date();
  const p = n => (n < 10 ? '0' : '') + n;
  document.getElementById('entrData').value = e ? (e.data || '')
    : avui.getFullYear() + '-' + p(avui.getMonth() + 1) + '-' + p(avui.getDate());
  document.getElementById('entrHora').value = e ? (e.hora || '') : '';
  document.getElementById('entrNota').value = e ? (e.nota || '') : '';

  ov.classList.add('open');
  setTimeout(() => document.getElementById('entrData').focus(), 80);
}
function tancaEntrevista() {
  const ov = document.getElementById('entrOverlay');
  if (ov) ov.classList.remove('open');
}

async function desaEntrevista() {
  const grup = _entrGrup();
  const rid = (personal[_entrAlumne] || {}).rowId;
  if (!grup || rid === undefined) { showToast('No s\'ha pogut desar', 'error'); return; }

  const data = document.getElementById('entrData').value;
  if (!data) { showToast('Posa-hi el dia', 'error'); document.getElementById('entrData').focus(); return; }

  const btn = document.getElementById('entrDesa');
  if (btn) { btn.disabled = true; btn.textContent = 'Desant…'; }
  try {
    // L'id d'una entrevista nova el fa el NAVEGADOR, no el servidor. Si la
    // desada triga massa i el navegador la torna a enviar, hi va el mateix
    // id i el servidor la reemplaça en comptes d'afegir-ne una segona.
    // Sense això sortien entrevistes duplicades, com va passar amb els
    // calendaris de reunions.
    const idEntrevista = _entrEditant || ('e' + Date.now() + Math.random().toString(36).slice(2, 6));
    const r = await appsScriptPost({
      action: 'saveEntrevista', grup, rowId: rid,
      entrevista: {
        id: idEntrevista,
        data,
        hora: document.getElementById('entrHora').value || '',
        nota: document.getElementById('entrNota').value || '',
      }
    });
    if (r && r.ok) {
      await carregaEntrevistes(true);
      _entrPintaSiToca(_entrAlumne);
      tancaEntrevista();
      showToast(r.compartit === false
        ? 'Apuntada ✓ (encara no s\'ha pogut compartir amb direcció)'
        : 'Entrevista apuntada ✓', r.compartit === false ? 'info' : 'success');
    } else {
      showToast((r && r.error) || 'No s\'ha pogut desar', 'error');
    }
  } catch (e) {
    /* ⚠ `appsScriptPost` llança quan no s'arriba al servidor, i aquí només hi
       havia un `finally`: el botó tornava a dir «Desar», el quadre es quedava
       obert i NO sortia cap missatge. La mestra el tancava convençuda que
       l'entrevista hi era. És el mateix que ja es va arreglar a «Convocar
       reunions» el 8/9/2026. Trobat a l'auditoria del 27/9/2026. */
    showToast('No s\'ha pogut desar l\'entrevista: ' +
              (typeof errorHuma === 'function' ? errorHuma(e) : ((e && e.message) || '')) +
              ' No s\'ha apuntat enlloc.', 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Desar'; }
  }
}

/* Torna true si s'ha esborrat (l'eina «Preparar l'entrevista» ho necessita
   per saber si pot tancar la seva finestra). */
async function esborraEntrevista(studentId, id) {
  const l = _entrDe(studentId);
  const e = l.find(x => String(x.id) === String(id));
  if (!e) return false;
  if (!confirm('Vols esborrar l\'entrevista del ' + _entrDataText(e.data, e.hora) + '?' +
               ((e.nota || e.det) ? ' També se n\'anirà el que hi has apuntat.' : ''))) return false;
  const grup = _entrGrup();
  const rid = (personal[studentId] || {}).rowId;
  /* Sense try/catch, confirmar l'esborrat no feia absolutament res quan el
     servidor no hi era: ni s'esborrava ni ho deia (auditoria 27/9/2026). */
  let r;
  try {
    r = await appsScriptPost({ action: 'deleteEntrevista', grup, rowId: rid, id });
  } catch (e) {
    r = { ok: false, error: 'no s\'ha pogut parlar amb el servidor: ' +
          (typeof errorHuma === 'function' ? errorHuma(e) : ((e && e.message) || '')) };
  }
  if (r && r.ok) {
    await carregaEntrevistes(true);
    _entrPintaSiToca(studentId);
    showToast('Esborrada', 'success');
    return true;
  }
  showToast((r && r.error) || 'No s\'ha pogut esborrar', 'error');
  return false;
}

function _entrMuntaModal() {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.id = 'entrOverlay';
  ov.addEventListener('mousedown', e => { if (e.target === ov) tancaEntrevista(); });
  ov.innerHTML = `
    <div class="modal" style="max-width:460px">
      <div class="modal-header">
        <div>
          <div class="modal-header-title" id="entrTitol">Apuntar una entrevista</div>
          <div class="modal-header-sub" id="entrSub"></div>
        </div>
        <button class="modal-close" onclick="tancaEntrevista()" aria-label="Tancar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="modal-body">
        <div class="entr-dos">
          <div class="modal-field">
            <label class="modal-label" for="entrData">Quin dia</label>
            <input class="modal-input" id="entrData" type="date">
          </div>
          <div class="modal-field">
            <label class="modal-label" for="entrHora">A quina hora <span class="reu-opc">(opcional)</span></label>
            <input class="modal-input" id="entrHora" type="time">
          </div>
        </div>
        <div class="modal-field">
          <label class="modal-label" for="entrNota">Com ha anat <span class="reu-opc">(opcional)</span></label>
          <textarea class="modal-input" id="entrNota" rows="4"
            placeholder="Ex: Els preocupa que li costi seguir el ritme a Matemàtiques. Quedem de tornar-nos a veure al febrer."></textarea>
          <div class="modal-hint">Això <strong>només ho veus tu</strong>. A direcció només li arriba que has fet l'entrevista i quan.</div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" onclick="tancaEntrevista()">Cancel·lar</button>
        <button class="btn btn-primary" id="entrDesa" onclick="desaEntrevista()">Desar</button>
      </div>
    </div>`;
  document.body.appendChild(ov);
  return ov;
}
