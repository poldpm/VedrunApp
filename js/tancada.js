/* ============================================================
   L'APP VELLA S'HA TANCAT — tancada.js   (14/12/2026)
   ------------------------------------------------------------
   Des del 14/12/2026 VedrunApp és a https://escorialvic.org/vedrunapp/ i
   les dades de cada mestra ja hi són. Aquesta adreça de GitHub ja no
   obre l'app: porta a la nova.

   L'única cosa que no es pot perdre és el que l'app vella encara no havia
   enviat al full quan es va tancar (sense connexió, per exemple). Això viu
   NOMÉS al navegador d'aquell aparell, a quatre claus:
     · vedruna_pendents  — la cua de desats
     · vedruna_caselles  — caselles de notes apuntades i no enviades
     · vedruna_envol     — el que viatjava quan es va tancar l'app
     · coment_desats     — comentaris amb «pendent»
   Des de la v382 (js/memoria.js) cada app les guarda amb el nom de la seva
   carpeta al davant: `[/vedrunapp-lauravila/]vedruna_pendents`.

   Si n'hi ha, la pàgina NO porta a l'app nova sola: ho diu i ofereix obrir
   l'app vella (app-vella.html) només per enviar-ho. No s'esborra res del
   navegador, mai.

   ⚠ Aquest fitxer s'ha de carregar ABANS de js/memoria.js: guarda el
   `getItem` de debò del navegador, perquè memoria.js el canvia.
   ============================================================ */
(function () {
  'use strict';
  var NOVA = 'https://escorialvic.org/vedrunapp/';
  var CLAUS = ['vedruna_pendents', 'vedruna_caselles', 'vedruna_envol', 'coment_desats'];

  var mem = null, cruGet = null;
  try { mem = window.localStorage; cruGet = Storage.prototype.getItem; } catch (e) { mem = null; }

  var CARPETA = (String(location.pathname || '/').replace(/[^/]*$/, '') || '/').toLowerCase();
  var P = '[' + CARPETA + ']';

  function llegeix(k) {
    if (!mem || !cruGet) return null;
    try { return cruGet.call(mem, k); } catch (e) { return null; }
  }
  function quants(k, text) {
    if (!text) return 0;
    var v;
    try { v = JSON.parse(text); } catch (e) { return 1; }      // no s'entén: millor dir-ho
    if (!v) return 0;
    if (Array.isArray(v)) return v.length;
    if (typeof v !== 'object') return 0;
    if (k === 'coment_desats') {
      return Object.keys(v).filter(function (c) { return v[c] && v[c].pendent; }).length;
    }
    return Object.keys(v).length;
  }
  /* Quants canvis d'aquesta app hi ha en aquest aparell sense enviar.
     Si aquí no hi ha la marca de memoria.js, l'app podia guardar-les
     encara sense el nom de la carpeta: també es compten. */
  function pendents() {
    var n = 0;
    var ambMarca = llegeix('{' + CARPETA + '}memoria') !== null;
    CLAUS.forEach(function (k) {
      n += quants(k, llegeix(P + k));
      if (!ambMarca) n += quants(k, llegeix(k));
    });
    return n;
  }

  function frase(n) { return n === 1 ? '1 canvi' : n + ' canvis'; }

  /* ---------- app-vella.html: només per enviar el que queda ---------- */
  function vella() {
    if (pendents() === 0) { location.replace('./'); return; }
    function franja() {
      var f = document.getElementById('tancadaFranja');
      if (!f) {
        f = document.createElement('div');
        f.id = 'tancadaFranja';
        f.setAttribute('role', 'status');
        f.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483000;' +
          'background:#810023;color:#fff;font:500 15px/1.4 Inter,system-ui,sans-serif;' +
          'padding:12px 16px calc(12px + env(safe-area-inset-bottom));display:flex;' +
          'flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:center;text-align:center;' +
          'box-shadow:0 -2px 12px rgba(0,0,0,.25)';
        document.body.appendChild(f);
      }
      var n = pendents();
      var text = n > 0
        ? 'Aquesta app ja no es fa servir. Està oberta només per enviar ' +
          (n === 1 ? 'l’últim canvi' : 'els ' + frase(n)) + ' d’aquest aparell: entra-hi i espera.'
        : 'Ja s’ha enviat tot. Avisa l’Equip de Gestió IA perquè ho passi a VedrunApp.';
      if (f.getAttribute('data-n') === String(n)) return;
      f.setAttribute('data-n', String(n));
      f.textContent = '';
      var s = document.createElement('span');
      s.textContent = text;
      f.appendChild(s);
      if (n === 0) {
        var a = document.createElement('a');
        a.href = NOVA;
        a.textContent = 'Obre VedrunApp';
        a.style.cssText = 'background:#fff;color:#810023;font-weight:700;padding:8px 16px;' +
          'border-radius:8px;text-decoration:none;white-space:nowrap';
        f.appendChild(a);
      }
    }
    function engega() { franja(); setInterval(franja, 2000); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', engega);
    else engega();
  }

  window.tancada = { nova: NOVA, pendents: pendents, frase: frase, vella: vella };
})();
